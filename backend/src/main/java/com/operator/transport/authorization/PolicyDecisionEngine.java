package com.operator.transport.authorization;

import com.operator.transport.audit.AuditChainService;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Authoritative 7-step Policy Decision Engine (TRANSPORT-ERP-UX-SEC-002 Section 7).
 * Fail-closed: no wildcard permissions, no role-name shortcuts, withheld permissions always deny.
 */
@Service
public class PolicyDecisionEngine {

    private final JdbcClient jdbc;
    private final AuditChainService audit;

    public PolicyDecisionEngine(JdbcClient jdbc, AuditChainService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    public PolicyDecision decide(
            ActorContext actor,
            String permissionCode,
            String targetBranchId,
            UUID targetOwnerId,
            boolean isOfflineMode,
            UUID correlationId
    ) {
        if (actor == null || actor.principalId() == null) {
            return PolicyDecision.deny("DENY_UNAUTHENTICATED", "Valid authenticated principal required.", 1);
        }
        if (permissionCode == null || permissionCode.isBlank() || permissionCode.contains("*")) {
            audit.recordDecision(actor, permissionCode == null ? "UNKNOWN" : permissionCode, null, "DENY", "INVALID_WILDCARD_OR_EMPTY_PERMISSION", correlationId, "{}");
            return PolicyDecision.deny("DENY_INVALID_PERMISSION", "Wildcard or empty permissions are prohibited.", actor.policyRevision());
        }

        // Step 2: Verify active approved role_assignment in PostgreSQL (never trust client role/scope)
        Integer activeAssignments = jdbc.sql("""
            SELECT COUNT(*) FROM "authorization".role_assignment
            WHERE principal_id = :principalId
              AND role_code = :roleCode
              AND scope_id = :scopeId
              AND status = 'ACTIVE'
              AND valid_from <= now()
              AND (valid_to IS NULL OR valid_to > now())
            """)
            .param("principalId", actor.principalId())
            .param("roleCode", actor.actingRole())
            .param("scopeId", actor.scopeId())
            .query(Integer.class)
            .single();

        if (activeAssignments == null || activeAssignments == 0) {
            audit.recordDecision(actor, permissionCode, targetOwnerId != null ? targetOwnerId.toString() : null, "DENY", "INACTIVE_OR_UNAPPROVED_ASSIGNMENT", correlationId, "{}");
            return PolicyDecision.deny("DENY_NO_ACTIVE_ASSIGNMENT", "No active server-approved role assignment for requested scope.", actor.policyRevision());
        }

        // Step 3: Exact permission lookup in authorization.role_permission (withheld always denies)
        var rowOpt = jdbc.sql("""
            SELECT rp.grant_status, rp.withheld_reason, p.risk_tier, p.maker_checker_required
            FROM "authorization".role_permission rp
            JOIN "authorization".permission p ON p.code = rp.permission_code
            WHERE rp.role_code = :roleCode
              AND rp.permission_code = :permCode
              AND p.status = 'ACTIVE'
            ORDER BY rp.policy_version DESC
            LIMIT 1
            """)
            .param("roleCode", actor.actingRole())
            .param("permCode", permissionCode)
            .query((rs, rowNum) -> new PermGrantRow(
                rs.getString("grant_status"),
                rs.getString("withheld_reason"),
                rs.getString("risk_tier"),
                rs.getBoolean("maker_checker_required")
            ))
            .optional();

        if (rowOpt.isEmpty()) {
            audit.recordDecision(actor, permissionCode, null, "DENY", "NOT_GRANTED", correlationId, "{}");
            return PolicyDecision.deny("DENY_NOT_GRANTED", "Permission denied by default policy.", actor.policyRevision());
        }

        PermGrantRow grant = rowOpt.get();
        if ("WITHHELD".equals(grant.grantStatus()) || !"CONDITIONAL_ALLOW".equals(grant.grantStatus())) {
            audit.recordDecision(actor, permissionCode, null, "DENY", "WITHHELD_BY_SUPPLEMENT", correlationId, "{}");
            return PolicyDecision.deny("DENY_WITHHELD", grant.withheldReason() != null ? grant.withheldReason() : "Permission explicitly withheld by UX-SEC-002.", actor.policyRevision());
        }

        // Step 4: Branch / Self object scope verification
        if (targetBranchId != null && actor.scopeType().startsWith("ASSIGNED_BRANCH")) {
            if (!targetBranchId.equals(actor.scopeId())) {
                audit.recordDecision(actor, permissionCode, targetBranchId, "DENY", "FOREIGN_BRANCH_SCOPE", correlationId, "{}");
                return PolicyDecision.deny("DENY_SCOPE_MISMATCH", "Resource belongs to another branch outside active scope.", actor.policyRevision());
            }
        }
        if ("SELF_EMPLOYEE".equals(actor.scopeType()) && targetOwnerId != null && !targetOwnerId.equals(actor.employeeId())) {
            audit.recordDecision(actor, permissionCode, targetOwnerId.toString(), "DENY", "FOREIGN_EMPLOYEE_RECORD", correlationId, "{}");
            return PolicyDecision.deny("DENY_SCOPE_MISMATCH", "Access restricted strictly to own employee record.", actor.policyRevision());
        }
        if ("SELF_CUSTOMER".equals(actor.scopeType()) && targetOwnerId != null && !targetOwnerId.equals(actor.customerId())) {
            audit.recordDecision(actor, permissionCode, targetOwnerId.toString(), "DENY", "FOREIGN_CUSTOMER_RECORD", correlationId, "{}");
            return PolicyDecision.deny("DENY_SCOPE_MISMATCH", "Access restricted strictly to own customer record.", actor.policyRevision());
        }

        // Step 5 & 6: Risk-tier obligations (MFA / Offline Gate / Maker-Checker)
        List<String> obligations = new ArrayList<>();
        if ("T3_INDEPENDENT_APPROVAL".equals(grant.riskTier()) || grant.makerCheckerRequired()) {
            if (isOfflineMode) {
                audit.recordDecision(actor, permissionCode, null, "DENY", "T3_PROHIBITED_OFFLINE", correlationId, "{}");
                return PolicyDecision.deny("DENY_OFFLINE_PROHIBITED", "High-risk T3 approvals cannot execute in offline mode.", actor.policyRevision());
            }
            if (!actor.mfaRecent()) {
                audit.recordDecision(actor, permissionCode, null, "DENY", "STEP_UP_MFA_REQUIRED", correlationId, "{}");
                return PolicyDecision.deny("DENY_MFA_REQUIRED", "Recent MFA verification required for sensitive command.", actor.policyRevision());
            }
            obligations.add("REQUIRE_INDEPENDENT_CHECKER_APPROVAL");
            obligations.add("REQUIRE_IMMUTABLE_PAYLOAD_DIGEST");
        } else if ("T2_SENSITIVE".equals(grant.riskTier())) {
            if (isOfflineMode) {
                audit.recordDecision(actor, permissionCode, null, "DENY", "T2_PROHIBITED_OFFLINE", correlationId, "{}");
                return PolicyDecision.deny("DENY_OFFLINE_PROHIBITED", "Sensitive operations are blocked offline.", actor.policyRevision());
            }
            obligations.add("REQUIRE_REASON_AND_EVIDENCE");
        }

        audit.recordDecision(actor, permissionCode, targetOwnerId != null ? targetOwnerId.toString() : targetBranchId, "ALLOW", "POLICY_MATCH", correlationId, "{}");
        return PolicyDecision.allow(actor.policyRevision(), obligations);
    }

    private record PermGrantRow(String grantStatus, String withheldReason, String riskTier, boolean makerCheckerRequired) {}
}

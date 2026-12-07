package com.operator.transport.auto.governance;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ActorContextResolver;
import com.operator.transport.authorization.PolicyDecisionEngine;
import com.operator.transport.auto.inventory.StockRules;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * OPES AUTO Organization, RBAC Governance, Executive Dashboard, Audit, Document Log & Form Drafts Controller
 * (M01, M02, M20, M21, M23, M24).
 */
@RestController
@RequestMapping("/api/v1")
public class AutoOperationsAndGovernanceController {

    private final ActorContextResolver actorResolver;
    private final PolicyDecisionEngine policy;
    private final AuditChainService audit;
    private final JdbcClient jdbc;

    public AutoOperationsAndGovernanceController(
            ActorContextResolver actorResolver,
            PolicyDecisionEngine policy,
            AuditChainService audit,
            JdbcClient jdbc
    ) {
        this.actorResolver = actorResolver;
        this.policy = policy;
        this.audit = audit;
        this.jdbc = jdbc;
    }

    @GetMapping("/auto/org/summary")
    public Map<String, Object> getOrganizationSummary(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.org.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        var org = jdbc.sql("""
            SELECT id, legal_name, trade_name, niu, rccm, address, default_locale, currency, timezone, tax_regime, strict_sale_release_mode
            FROM auto_org.organization
            LIMIT 1
            """).query().listOfRows();

        var branches = jdbc.sql("""
            SELECT id, code, name, kind, city, address, status
            FROM branches.branch
            WHERE code LIKE 'BR-%'
            ORDER BY code
            """).query().listOfRows();

        var locations = jdbc.sql("""
            SELECT l.id, l.code, l.location_type, l.name, l.address, l.active, b.code AS branch_code
            FROM auto_org.location l
            JOIN branches.branch b ON b.id = l.branch_id
            ORDER BY l.location_type DESC, l.code
            """).query().listOfRows();

        var bins = jdbc.sql("""
            SELECT sb.id, l.code AS location_code, sb.zone, sb.rack, sb.shelf, sb.code, sb.stock_condition, sb.active
            FROM auto_org.storage_bin sb
            JOIN auto_org.location l ON l.id = sb.location_id
            ORDER BY l.code, sb.code
            """).query().listOfRows();

        var registers = jdbc.sql("""
            SELECT cr.id, l.code AS location_code, cr.code, cr.name, cr.active
            FROM auto_org.cash_register cr
            JOIN auto_org.location l ON l.id = cr.location_id
            ORDER BY cr.code
            """).query().listOfRows();

        var departments = jdbc.sql("""
            SELECT id, code, name_fr, name_en, cost_center_code, manager_name, active
            FROM auto_hr.department
            ORDER BY code
            """).query().listOfRows();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("organization", org.isEmpty() ? Map.of() : org.get(0));
        result.put("branches", branches);
        result.put("locations", locations);
        result.put("bins", bins);
        result.put("registers", registers);
        result.put("departments", departments);
        return result;
    }

    @PostMapping("/auto/org/locations")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> createLocation(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, String> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.org.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        String branchCode = body.getOrDefault("branchCode", "BR-DLA");
        UUID branchId = jdbc.sql("SELECT id FROM branches.branch WHERE code = :code LIMIT 1")
            .param("code", branchCode)
            .query(UUID.class)
            .optional()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Unknown branch code: " + branchCode));

        String code = body.getOrDefault("code", "").trim().toUpperCase();
        String name = body.getOrDefault("name", "").trim();
        String locType = body.getOrDefault("locationType", "WAREHOUSE").trim().toUpperCase();
        if (code.isBlank() || name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Location code and name are required.");
        }

        UUID locId = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO auto_org.location (id, branch_id, code, location_type, name, address, active)
            VALUES (:id, :branchId, :code, :type, :name, :addr, TRUE)
            """)
            .param("id", locId)
            .param("branchId", branchId)
            .param("code", code)
            .param("type", locType)
            .param("name", name)
            .param("addr", body.getOrDefault("address", ""))
            .update();

        audit.recordDecision(actor, "auto.org.manage", locId.toString(), "ALLOW", "LOCATION_CREATED", corrId, code);
        return Map.of("locationId", locId, "code", code, "branchCode", branchCode, "locationType", locType, "name", name);
    }

    @GetMapping("/auto/dashboard/summary")
    public Map<String, Object> getDashboardSummary(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.dashboard.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        long skuCount = jdbc.sql("SELECT COUNT(*) FROM auto_catalog.part WHERE lifecycle_status = 'PUBLISHED'")
            .query(Long.class).single();
        long physicalUnits = jdbc.sql("SELECT COALESCE(SUM(quantity), 0)::bigint FROM auto_inventory.stock_balance")
            .query(Long.class).single();
        long stockValuationXaf = jdbc.sql("SELECT COALESCE(SUM(total_value_xaf), 0)::bigint FROM auto_inventory.sku_cost")
            .query(Long.class).single();
        long pendingTransfers = jdbc.sql("SELECT COUNT(*) FROM auto_inventory.stock_transfer WHERE status IN ('SUBMITTED','APPROVED_RESERVED','DISPATCHED_IN_TRANSIT')")
            .query(Long.class).single();
        long openDiscrepancies = jdbc.sql("SELECT COUNT(*) FROM auto_inventory.stock_discrepancy WHERE status = 'OPEN'")
            .query(Long.class).single();
        long salesTotalXaf = jdbc.sql("SELECT COALESCE(SUM(total_xaf), 0)::bigint FROM auto_commerce.sale_order WHERE release_status <> 'CANCELLED'")
            .query(Long.class).single();
        long pendingReleaseCount = jdbc.sql("SELECT COUNT(*) FROM auto_commerce.sale_order WHERE release_status = 'AWAITING_MANAGER_APPROVAL'")
            .query(Long.class).single();
        long verifiedPayrollPacks = jdbc.sql("""
            SELECT COUNT(*) FROM auto_governance.statutory_rule_pack
            WHERE pack_type = 'CAMEROON_PAYROLL_CNPS' AND verification_status = 'VERIFIED_ACTIVE'
            """).query(Long.class).single();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("skuCount", skuCount);
        out.put("physicalUnits", physicalUnits);
        out.put("stockValuationXaf", stockValuationXaf);
        out.put("pendingTransfers", pendingTransfers);
        out.put("openDiscrepancies", openDiscrepancies);
        out.put("salesTotalXaf", salesTotalXaf);
        out.put("pendingReleaseCount", pendingReleaseCount);
        out.put("statutoryPayrollBlocked", verifiedPayrollPacks == 0);
        return out;
    }

    @GetMapping("/auto/governance/audit")
    public List<Map<String, Object>> listAutoAuditEvents(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.audit.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return jdbc.sql("""
            SELECT seq_num, event_key, acting_role, scope_id, command_code, decision, reason_code, checkpoint_digest, occurred_at
            FROM audit.event
            ORDER BY seq_num DESC
            LIMIT 100
            """).query().listOfRows();
    }

    @GetMapping("/auto/governance/rbac")
    public Map<String, Object> getRbacOverview(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.org.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        var rulePacks = jdbc.sql("""
            SELECT id, country_code, pack_type, version_tag, effective_from, verification_status, legal_source_ref
            FROM auto_governance.statutory_rule_pack
            ORDER BY created_at DESC
            """).query().listOfRows();
        var strictMode = jdbc.sql("SELECT strict_sale_release_mode FROM auto_org.organization LIMIT 1")
            .query(Boolean.class).optional().orElse(Boolean.TRUE);
        return Map.of("strictSaleReleaseMode", strictMode, "statutoryRulePacks", rulePacks);
    }

    @PostMapping("/auto/governance/strict-release")
    @Transactional
    public Map<String, Object> toggleStrictReleaseMode(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.admin.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        if (!"OWNER".equals(actor.actingRole())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only OWNER may change strict per-sale release mode.");
        }
        boolean enabled = Boolean.parseBoolean(String.valueOf(body.getOrDefault("enabled", true)));
        jdbc.sql("UPDATE auto_org.organization SET strict_sale_release_mode = :enabled, version = version + 1, updated_at = now()")
            .param("enabled", enabled)
            .update();
        audit.recordDecision(actor, "auto.admin.manage", "ORG_POLICY", "ALLOW", "STRICT_RELEASE_" + enabled, corrId, "{}");
        return Map.of("strictSaleReleaseMode", enabled);
    }

    @PostMapping("/auto/governance/documents/log")
    @Transactional
    public Map<String, Object> logDocumentPrint(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, String> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.documents.read", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        UUID id = UUID.randomUUID();
        String kind = body.getOrDefault("documentKind", "VOUCHER");
        String refNo = body.getOrDefault("referenceNo", "DOC-" + System.currentTimeMillis());
        jdbc.sql("""
            INSERT INTO auto_governance.document_print_log (id, document_kind, reference_no, printed_by)
            VALUES (:id, :kind, :ref, :actorId)
            """)
            .param("id", id)
            .param("kind", kind)
            .param("ref", refNo)
            .param("actorId", actor.principalId())
            .update();
        audit.recordDecision(actor, "auto.documents.read", refNo, "ALLOW", "DOCUMENT_PRINTED_" + kind, corrId, refNo);
        return Map.of("printLogId", id, "documentKind", kind, "referenceNo", refNo);
    }

    @PutMapping("/forms/drafts/{formKey}")
    @Transactional
    public Map<String, Object> saveFormDraft(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String formKey,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        String payloadJson = new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(body).toString();
        jdbc.sql("""
            INSERT INTO auto_governance.form_draft (principal_id, form_key, payload, updated_at)
            VALUES (:pid, :fk, CAST(:payload AS jsonb), now())
            ON CONFLICT (principal_id, form_key) DO UPDATE
            SET payload = EXCLUDED.payload, updated_at = now()
            """)
            .param("pid", actor.principalId())
            .param("fk", formKey)
            .param("payload", payloadJson)
            .update();
        return Map.of("formKey", formKey, "status", "SAVED");
    }

    @GetMapping("/forms/drafts/{formKey}")
    public Map<String, Object> getFormDraft(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String formKey
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var rows = jdbc.sql("""
            SELECT payload::text AS payload, updated_at
            FROM auto_governance.form_draft
            WHERE principal_id = :pid AND form_key = :fk
            """)
            .param("pid", actor.principalId())
            .param("fk", formKey)
            .query().listOfRows();
        if (rows.isEmpty()) {
            return Map.of("formKey", formKey, "found", false);
        }
        return Map.of("formKey", formKey, "found", true, "payload", rows.get(0).get("payload"), "updatedAt", rows.get(0).get("updated_at"));
    }
}

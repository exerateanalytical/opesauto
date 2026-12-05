package com.operator.transport.auto.commerce;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ActorContextResolver;
import com.operator.transport.authorization.PolicyDecisionEngine;
import com.operator.transport.auto.inventory.StockRules;
import com.operator.transport.finance.AccountingPostingService;
import com.operator.transport.platform.IdempotencyService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * OPES AUTO Commerce, Strict Per-Sale Stock Release & Statutory Payroll Rule-Pack Gate Controller (M09–M16, M27).
 */
@RestController
@RequestMapping("/api/v1/auto/commerce")
public class AutoCommerceController {

    private final ActorContextResolver actorResolver;
    private final PolicyDecisionEngine policy;
    private final AuditChainService audit;
    private final IdempotencyService idempotency;
    private final AccountingPostingService accounting;
    private final JdbcClient jdbc;

    public AutoCommerceController(
            ActorContextResolver actorResolver,
            PolicyDecisionEngine policy,
            AuditChainService audit,
            IdempotencyService idempotency,
            AccountingPostingService accounting,
            JdbcClient jdbc
    ) {
        this.actorResolver = actorResolver;
        this.policy = policy;
        this.audit = audit;
        this.idempotency = idempotency;
        this.accounting = accounting;
        this.jdbc = jdbc;
    }

    @PostMapping("/sales/{saleId}/approve-release")
    @Transactional
    public Map<String, Object> approveStrictSaleRelease(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID saleId,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @RequestHeader("If-Match") long expectedVersion
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.release.approve", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        var replay = idempotency.checkExistingOrReserve(actor, idempotencyKey, "RELEASE:" + saleId + ":" + expectedVersion);
        if (replay.isPresent()) {
            return Map.of("saleId", saleId, "status", "IDEMPOTENT_REPLAY");
        }

        var row = jdbc.sql("""
            SELECT cashier_id, release_status, payment_status, subtotal_xaf::bigint AS subtotal_xaf,
                   cogs_xaf::bigint AS cogs_xaf, total_xaf::bigint AS total_xaf, version
            FROM auto_commerce.sale_order
            WHERE id = :id
            FOR UPDATE
            """)
            .param("id", saleId)
            .query().singleRow();

        UUID cashierId = (UUID) row.get("cashier_id");
        long version = ((Number) row.get("version")).longValue();
        String releaseStatus = String.valueOf(row.get("release_status"));
        String paymentStatus = String.valueOf(row.get("payment_status"));
        long totalXaf = ((Number) row.get("total_xaf")).longValue();
        long cogsXaf = ((Number) row.get("cogs_xaf")).longValue();

        try {
            StockRules.distinct(cashierId, actor.principalId(), "SOD_CASHIER_CANNOT_SELF_APPROVE_RELEASE");
            StockRules.version(version, expectedVersion);
            StockRules.state(releaseStatus, "AWAITING_MANAGER_APPROVAL");
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, v.code());
        }

        if (!"PAID".equals(paymentStatus) && !"CREDIT_APPROVED".equals(paymentStatus)) {
            throw new ResponseStatusException(HttpStatus.PRECONDITION_FAILED, "Sale must be PAID or CREDIT_APPROVED before stock release.");
        }

        UUID glJournalId = null;
        if (totalXaf > 0) {
            String debitAcct = "CREDIT_APPROVED".equals(paymentStatus) ? "411100" : "571100";
            glJournalId = accounting.postBalancedJournal(
                actor,
                "SALE-" + saleId.toString().substring(0, 8).toUpperCase(),
                "OPES AUTO Retail Sale & Stock Release",
                List.of(
                    new AccountingPostingService.JournalLine(debitAcct, totalXaf, 0L, actor.scopeId()),
                    new AccountingPostingService.JournalLine("701100", 0L, totalXaf, actor.scopeId())
                )
            );
        }
        if (cogsXaf > 0) {
            accounting.postBalancedJournal(
                actor,
                "COGS-" + saleId.toString().substring(0, 8).toUpperCase(),
                "OPES AUTO COGS Inventory Valuation Posting",
                List.of(
                    new AccountingPostingService.JournalLine("603100", cogsXaf, 0L, actor.scopeId()),
                    new AccountingPostingService.JournalLine("311100", 0L, cogsXaf, actor.scopeId())
                )
            );
        }

        jdbc.sql("""
            UPDATE auto_commerce.sale_order
            SET release_approver_id = :approver, release_status = 'APPROVED_FOR_RELEASE',
                gl_journal_id = :glId, version = version + 1
            WHERE id = :id
            """)
            .param("approver", actor.principalId())
            .param("glId", glJournalId)
            .param("id", saleId)
            .update();

        idempotency.recordResponse(actor, idempotencyKey, "RELEASE:" + saleId + ":" + expectedVersion, 200, "\"" + saleId + "\"");
        audit.recordDecision(actor, "auto.release.approve", saleId.toString(), "ALLOW", "STRICT_SALE_RELEASE_APPROVED", corrId, String.valueOf(glJournalId));
        return Map.of("saleId", saleId, "releaseStatus", "APPROVED_FOR_RELEASE", "glJournalId", String.valueOf(glJournalId), "version", expectedVersion + 1);
    }

    /**
     * Fail-closed Statutory Payroll Finalization Gate (M27).
     * Blocks live payroll posting until an official Cameroon CNPS/IRPP rule pack has verification_status = VERIFIED_ACTIVE.
     */
    @PostMapping("/payroll/runs/{runId}/finalize")
    @Transactional
    public Map<String, Object> finalizePayrollRun(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID runId
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.payroll.finalize", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        Integer verifiedPacks = jdbc.sql("""
            SELECT COUNT(*) FROM auto_governance.statutory_rule_pack
            WHERE pack_type = 'CAMEROON_PAYROLL_CNPS'
              AND verification_status = 'VERIFIED_ACTIVE'
              AND effective_from <= CURRENT_DATE
              AND (effective_to IS NULL OR effective_to >= CURRENT_DATE)
            """)
            .query(Integer.class)
            .single();

        if (verifiedPacks == null || verifiedPacks == 0) {
            audit.recordDecision(actor, "auto.payroll.finalize", runId.toString(), "DENY", "UNVERIFIED_STATUTORY_RULE_PACK", corrId, "{}");
            throw new ResponseStatusException(
                HttpStatus.PRECONDITION_REQUIRED,
                "Live Cameroon payroll finalization is blocked: no VERIFIED_ACTIVE statutory CNPS/IRPP rule pack is configured."
            );
        }

        return Map.of("runId", runId, "status", "FINALIZED_WITH_VERIFIED_PACK");
    }
}

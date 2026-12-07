package com.operator.transport.auto.finance;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ActorContextResolver;
import com.operator.transport.authorization.PolicyDecisionEngine;
import com.operator.transport.finance.AccountingPostingService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * OPES AUTO Fixed Assets Depreciation, Branch Budgets/Cost Centres & Treasury Bank Reconciliation Controller (M29–M31).
 */
@RestController
@RequestMapping("/api/v1/auto/finance")
public class AutoTreasuryAssetsBudgetController {

    private final ActorContextResolver actorResolver;
    private final PolicyDecisionEngine policy;
    private final AuditChainService audit;
    private final AccountingPostingService accounting;
    private final JdbcClient jdbc;

    public AutoTreasuryAssetsBudgetController(
            ActorContextResolver actorResolver,
            PolicyDecisionEngine policy,
            AuditChainService audit,
            AccountingPostingService accounting,
            JdbcClient jdbc
    ) {
        this.actorResolver = actorResolver;
        this.policy = policy;
        this.audit = audit;
        this.accounting = accounting;
        this.jdbc = jdbc;
    }

    @GetMapping("/fixed-assets")
    public List<Map<String, Object>> listFixedAssets(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.assets.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        return jdbc.sql("""
            SELECT id, asset_code, label, syscohada_account, branch_code, acquisition_date,
                   acquisition_cost_xaf, accumulated_depr_xaf, useful_life_years, status
            FROM auto_treasury.fixed_asset
            ORDER BY asset_code
            """)
            .query()
            .listOfRows();
    }

    @PostMapping("/fixed-assets/{assetId}/depreciate")
    @Transactional
    public Map<String, Object> postMonthlyDepreciation(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID assetId
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.assets.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        var asset = jdbc.sql("""
            SELECT asset_code, branch_code, acquisition_cost_xaf::bigint AS cost_xaf,
                   accumulated_depr_xaf::bigint AS depr_xaf, useful_life_years
            FROM auto_treasury.fixed_asset
            WHERE id = :id AND status = 'IN_SERVICE'
            FOR UPDATE
            """)
            .param("id", assetId)
            .query().singleRow();

        long cost = ((Number) asset.get("cost_xaf")).longValue();
        long accum = ((Number) asset.get("depr_xaf")).longValue();
        int years = ((Number) asset.get("useful_life_years")).intValue();
        String branchCode = String.valueOf(asset.get("branch_code"));
        long monthlyCharge = Math.min(cost - accum, Math.max(1L, cost / (years * 12L)));

        if (monthlyCharge <= 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Asset is already fully depreciated.");
        }

        UUID glId = accounting.postDomainBalancedJournal(
            actor,
            "DEPR-" + asset.get("asset_code"),
            "OPES AUTO Monthly Fixed Asset Depreciation " + asset.get("asset_code"),
            List.of(
                new AccountingPostingService.JournalLine("681300", monthlyCharge, 0L, branchCode),
                new AccountingPostingService.JournalLine("284500", 0L, monthlyCharge, branchCode)
            )
        );

        jdbc.sql("""
            UPDATE auto_treasury.fixed_asset
            SET accumulated_depr_xaf = accumulated_depr_xaf + :charge, version = version + 1
            WHERE id = :id
            """)
            .param("charge", monthlyCharge)
            .param("id", assetId)
            .update();

        audit.recordDecision(actor, "auto.assets.manage", assetId.toString(), "ALLOW", "DEPRECIATION_POSTED", corrId, String.valueOf(glId));
        return Map.of("assetId", assetId, "depreciationXaf", monthlyCharge, "glJournalId", String.valueOf(glId));
    }

    @GetMapping("/budgets")
    public List<Map<String, Object>> listBudgetAllocations(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.budget.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        return jdbc.sql("""
            SELECT fiscal_year, branch_code, cost_center_code, syscohada_account,
                   allocated_xaf, committed_xaf, actual_xaf,
                   (allocated_xaf - actual_xaf) AS remaining_xaf
            FROM auto_treasury.budget_allocation
            ORDER BY fiscal_year DESC, branch_code, cost_center_code
            """)
            .query()
            .listOfRows();
    }

    public record BankReconcileRequest(
            String bankAccountCode,
            LocalDate statementDate,
            long statementClosingXaf,
            long ledgerClosingXaf
    ) {}

    @PostMapping("/treasury/reconcile")
    @Transactional
    public Map<String, Object> recordBankReconciliation(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody BankReconcileRequest req
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.treasury.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        UUID reconId = UUID.randomUUID();
        long variance = req.statementClosingXaf() - req.ledgerClosingXaf();
        String status = variance == 0L ? "RECONCILED_LOCKED" : "DRAFT";

        jdbc.sql("""
            INSERT INTO auto_treasury.bank_reconciliation (
                id, bank_account_code, statement_date, statement_closing_xaf, ledger_closing_xaf, reconciled_by, status
            ) VALUES (
                :id, :acct, :stmtDate, :stmtClose, :glClose, :actorId, :status
            )
            """)
            .param("id", reconId)
            .param("acct", req.bankAccountCode())
            .param("stmtDate", req.statementDate())
            .param("stmtClose", req.statementClosingXaf())
            .param("glClose", req.ledgerClosingXaf())
            .param("actorId", actor.principalId())
            .param("status", status)
            .update();

        audit.recordDecision(actor, "auto.treasury.manage", reconId.toString(), "ALLOW", "BANK_RECONCILIATION_RECORDED", corrId, "variance=" + variance);
        return Map.of("reconciliationId", reconId, "varianceXaf", variance, "status", status);
    }

    @PostMapping("/fixed-assets")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> createFixedAsset(@AuthenticationPrincipal Jwt jwt, @RequestBody Map<String, Object> body) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.assets.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        UUID id = UUID.randomUUID();
        String code = String.valueOf(body.getOrDefault("assetCode", "AST-" + id.toString().substring(0, 6).toUpperCase()));
        jdbc.sql("""
            INSERT INTO auto_treasury.fixed_asset
                (id, asset_code, label, syscohada_account, branch_code, acquisition_date, acquisition_cost_xaf, useful_life_years, status)
            VALUES (:id, :code, :label, :acct, :br, :dt, :cost, :years, 'IN_SERVICE')
            """)
            .param("id", id).param("code", code).param("label", String.valueOf(body.get("label")))
            .param("acct", String.valueOf(body.getOrDefault("syscohadaAccount", "245100")))
            .param("br", String.valueOf(body.getOrDefault("branchCode", "BR-DLA")))
            .param("dt", LocalDate.parse(String.valueOf(body.getOrDefault("acquisitionDate", LocalDate.now().toString()))))
            .param("cost", Long.parseLong(String.valueOf(body.get("acquisitionCostXaf"))))
            .param("years", Integer.parseInt(String.valueOf(body.getOrDefault("usefulLifeYears", 5))))
            .update();
        audit.recordDecision(actor, "auto.assets.manage", id.toString(), "ALLOW", "ASSET_CREATED", corrId, code);
        return Map.of("assetId", id, "assetCode", code);
    }

    @PostMapping("/budgets")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> upsertBudgetAllocation(@AuthenticationPrincipal Jwt jwt, @RequestBody Map<String, Object> body) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.budget.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        int fy = Integer.parseInt(String.valueOf(body.getOrDefault("fiscalYear", 2026)));
        String br = String.valueOf(body.getOrDefault("branchCode", "BR-DLA"));
        String cc = String.valueOf(body.getOrDefault("costCenterCode", "CC-STK-10"));
        String acct = String.valueOf(body.getOrDefault("syscohadaAccount", "601100"));
        long alloc = Long.parseLong(String.valueOf(body.get("allocatedXaf")));
        UUID id = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO auto_treasury.budget_allocation (id, fiscal_year, branch_code, cost_center_code, syscohada_account, allocated_xaf)
            VALUES (:id, :fy, :br, :cc, :acct, :alloc)
            ON CONFLICT (fiscal_year, branch_code, cost_center_code, syscohada_account) DO UPDATE
            SET allocated_xaf = EXCLUDED.allocated_xaf
            """).param("id", id).param("fy", fy).param("br", br).param("cc", cc).param("acct", acct).param("alloc", alloc).update();
        audit.recordDecision(actor, "auto.budget.manage", cc, "ALLOW", "BUDGET_UPSERTED", corrId, acct);
        return Map.of("fiscalYear", fy, "branchCode", br, "costCenterCode", cc, "allocatedXaf", alloc);
    }

    @GetMapping("/treasury/reconciliations")
    public List<Map<String, Object>> listBankReconciliations(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.treasury.manage", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return jdbc.sql("""
            SELECT id, bank_account_code, statement_date, statement_closing_xaf::bigint AS statement_closing_xaf,
                   ledger_closing_xaf::bigint AS ledger_closing_xaf, variance_xaf::bigint AS variance_xaf,
                   reconciled_by, approved_by, status, created_at
            FROM auto_treasury.bank_reconciliation
            ORDER BY statement_date DESC
            """).query().listOfRows();
    }

    @PostMapping("/treasury/reconciliations/{reconId}/approve")
    @Transactional
    public Map<String, Object> approveBankReconciliation(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID reconId) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.treasury.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        var row = jdbc.sql("SELECT reconciled_by, variance_xaf::bigint AS variance, status FROM auto_treasury.bank_reconciliation WHERE id = :id FOR UPDATE")
            .param("id", reconId).query().singleRow();
        if (actor.principalId().equals(row.get("reconciled_by"))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "SOD_MAKER_CANNOT_APPROVE_RECONCILIATION");
        }
        if (((Number) row.get("variance")).longValue() != 0L) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cannot lock bank reconciliation with non-zero variance.");
        }
        jdbc.sql("UPDATE auto_treasury.bank_reconciliation SET status = 'RECONCILED_LOCKED', approved_by = :app WHERE id = :id")
            .param("app", actor.principalId()).param("id", reconId).update();
        audit.recordDecision(actor, "auto.treasury.manage", reconId.toString(), "ALLOW", "BANK_RECON_APPROVED", corrId, "{}");
        return Map.of("reconciliationId", reconId, "status", "RECONCILED_LOCKED");
    }
}

package com.operator.transport.finance;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ActorContextResolver;
import com.operator.transport.authorization.PolicyDecisionEngine;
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
 * SYSCOHADA Double-Entry Ledger & Blind Shift Cash Reconciliation REST API (M32, M33).
 * Persists counts, variances, and reconciliation approvals in PostgreSQL with RLS & maker!=checker SoD.
 */
@RestController
@RequestMapping("/api/v1")
public class FinanceController {

    private final ActorContextResolver actorResolver;
    private final AccountingPostingService accounting;
    private final PolicyDecisionEngine policy;
    private final AuditChainService audit;
    private final IdempotencyService idempotency;
    private final JdbcClient jdbc;

    public FinanceController(
            ActorContextResolver actorResolver,
            AccountingPostingService accounting,
            PolicyDecisionEngine policy,
            AuditChainService audit,
            IdempotencyService idempotency,
            JdbcClient jdbc
    ) {
        this.actorResolver = actorResolver;
        this.accounting = accounting;
        this.policy = policy;
        this.audit = audit;
        this.idempotency = idempotency;
        this.jdbc = jdbc;
    }

    @GetMapping("/accounting/accounts")
    public List<Map<String, Object>> listAccounts(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "accounting.m32-p01.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return accounting.listGlAccounts();
    }

    @PostMapping("/accounting/accounts/{accountCode}/activate")
    public Map<String, Object> activateAccount(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String accountCode
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        return accounting.activateGlAccount(actor, accountCode);
    }

    @GetMapping("/accounting/journals")
    public List<Map<String, Object>> listJournals(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "accounting.m32-p02.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return accounting.listRecentJournals();
    }

    @PostMapping("/accounting/journals/post")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> postJournal(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        String entryRef = String.valueOf(body.getOrDefault("entryRef", "JRN-" + System.currentTimeMillis()));
        String description = String.valueOf(body.getOrDefault("description", "SYSCOHADA Posting"));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> rawLines = (List<Map<String, Object>>) body.get("lines");
        if (rawLines == null) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Journal lines missing.");
        }
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            var existing = idempotency.checkExistingOrReserve(actor, idempotencyKey, entryRef + ":" + rawLines.size());
            if (existing.isPresent()) {
                return Map.of("journalId", existing.get().replace("\"", ""), "status", "POSTED", "currency", "XAF", "idempotentReplay", true);
            }
        }
        List<AccountingPostingService.JournalLine> lines = rawLines.stream()
            .map(l -> new AccountingPostingService.JournalLine(
                String.valueOf(l.get("accountCode")),
                Long.parseLong(String.valueOf(l.getOrDefault("debitXaf", 0))),
                Long.parseLong(String.valueOf(l.getOrDefault("creditXaf", 0))),
                String.valueOf(l.getOrDefault("branchCode", actor.scopeId()))
            ))
            .toList();

        UUID journalId = accounting.postBalancedJournal(actor, entryRef, description, lines);
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            idempotency.recordResponse(actor, idempotencyKey, entryRef + ":" + rawLines.size(), 201, "\"" + journalId + "\"");
        }
        return Map.of("journalId", journalId, "status", "POSTED", "currency", "XAF");
    }

    @PostMapping("/accounting/accounts")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> createAccount(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        return accounting.createGlAccount(
            actor,
            String.valueOf(body.getOrDefault("code", "")),
            String.valueOf(body.getOrDefault("name", "")),
            String.valueOf(body.getOrDefault("accountType", "EXPENSE")),
            Boolean.parseBoolean(String.valueOf(body.getOrDefault("controlAccount", "false")))
        );
    }

    @PostMapping("/accounting/journals/{journalId}/reverse")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> reverseJournal(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID journalId,
            @RequestBody(required = false) Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        String reason = body == null ? "Correction SYSCOHADA" : String.valueOf(body.getOrDefault("reason", "Correction SYSCOHADA"));
        return accounting.reversePostedJournal(actor, journalId, reason);
    }

    @GetMapping("/accounting/statements/summary")
    public Map<String, Object> getSyscohadaStatements(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "accounting.m32-p05.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return accounting.computeTrialBalanceAndStatements();
    }

    @GetMapping(value = "/accounting/statements/fec", produces = "text/tab-separated-values")
    public String exportFecAuditFile(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "accounting.m32-p05.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return accounting.generateFecAuditExtract();
    }

    @PostMapping("/accounting/periods/{periodId}/close")
    public Map<String, Object> closePeriod(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID periodId,
            @RequestBody(required = false) Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        String target = body == null ? "SOFT_CLOSED" : String.valueOf(body.getOrDefault("status", "SOFT_CLOSED"));
        return accounting.closeFiscalPeriod(actor, periodId, target);
    }

    @PostMapping("/cash/shifts/{shiftId}/blind-count")
    @Transactional
    public Map<String, Object> submitBlindCashCount(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID shiftId,
            @RequestHeader(value = "X-Offline-Lease", defaultValue = "false") boolean isOffline,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "cash.m33-p03.submit-count", actor.scopeId(), null, isOffline, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        long physicalCountXaf = Long.parseLong(String.valueOf(body.get("countedCashXaf")));
        if (physicalCountXaf < 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Physical cash count cannot be negative.");
        }

        // Bind PostgreSQL session variables for cash.cash_shift RLS isolation
        jdbc.sql("SELECT set_config('app.acting_role', :r, true), set_config('app.branch_id', :b, true)")
            .param("r", actor.actingRole())
            .param("b", actor.scopeId())
            .query().listOfRows();

        var shiftOpt = jdbc.sql("""
            SELECT id, opening_minor, status
            FROM cash.cash_shift
            WHERE id = :shiftId
            """)
            .param("shiftId", shiftId)
            .query((rs, rn) -> Map.entry(rs.getLong("opening_minor"), rs.getString("status")))
            .optional();

        if (shiftOpt.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Cash shift not found within branch RLS scope.");
        }

        long expectedMinor = jdbc.sql("""
            SELECT COALESCE(:opening, 0) + COALESCE(SUM(CASE WHEN movement_type = 'IN' THEN amount_minor ELSE -amount_minor END), 0)
            FROM cash.cash_movement
            WHERE shift_id = :shiftId
            """)
            .param("opening", shiftOpt.get().getKey())
            .param("shiftId", shiftId)
            .query(Long.class)
            .single();

        long varianceMinor = physicalCountXaf - expectedMinor;
        UUID countId = UUID.randomUUID();

        jdbc.sql("""
            INSERT INTO cash.cash_count (id, shift_id, counted_minor, expected_minor, variance_minor, status)
            VALUES (:id, :shiftId, :counted, :expected, :variance, 'PENDING_RECONCILIATION')
            """)
            .param("id", countId)
            .param("shiftId", shiftId)
            .param("counted", physicalCountXaf)
            .param("expected", expectedMinor)
            .param("variance", varianceMinor)
            .update();

        jdbc.sql("UPDATE cash.cash_shift SET status = 'AWAITING_RECONCILIATION', version = version + 1, updated_at = now() WHERE id = :shiftId")
            .param("shiftId", shiftId)
            .update();

        audit.recordDecision(actor, "cash.m33-p03.submit-count", shiftId.toString(), "ALLOW", "BLIND_COUNT_SUBMITTED", corrId, String.valueOf(physicalCountXaf));
        return Map.of(
            "countId", countId,
            "shiftId", shiftId,
            "countedCashXaf", physicalCountXaf,
            "status", "AWAITING_BRANCH_MANAGER_RECONCILIATION"
        );
    }

    @PostMapping("/cash/shifts/{shiftId}/reconcile")
    @Transactional
    public Map<String, Object> reconcileBlindShift(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID shiftId,
            @RequestHeader(value = "X-Offline-Lease", defaultValue = "false") boolean isOffline
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "cash.m33-p03.approve", actor.scopeId(), null, isOffline, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        jdbc.sql("SELECT set_config('app.acting_role', :r, true), set_config('app.branch_id', :b, true)")
            .param("r", actor.actingRole())
            .param("b", actor.scopeId())
            .query().listOfRows();

        UUID cashierId = jdbc.sql("SELECT cashier_id FROM cash.cash_shift WHERE id = :shiftId")
            .param("shiftId", shiftId)
            .query(UUID.class)
            .optional()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cash shift not found within branch RLS scope."));

        if (actor.principalId().equals(cashierId)) {
            audit.recordDecision(actor, "cash.m33-p03.approve", shiftId.toString(), "DENY", "SOD_SELF_RECONCILE_BLOCKED", corrId, "{}");
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Maker-checker SoD violation: cashier cannot reconcile own shift.");
        }

        jdbc.sql("""
            UPDATE cash.cash_count
            SET approved_by = :approver, status = 'RECONCILED', version = version + 1, updated_at = now()
            WHERE shift_id = :shiftId AND status = 'PENDING_RECONCILIATION'
            """)
            .param("approver", actor.principalId())
            .param("shiftId", shiftId)
            .update();

        jdbc.sql("UPDATE cash.cash_shift SET status = 'CLOSED', closed_at = now(), version = version + 1, updated_at = now() WHERE id = :shiftId")
            .param("shiftId", shiftId)
            .update();

        audit.recordDecision(actor, "cash.m33-p03.approve", shiftId.toString(), "ALLOW", "SHIFT_RECONCILED_AND_CLOSED", corrId, "{}");
        return Map.of("shiftId", shiftId, "status", "CLOSED", "reconciledBy", actor.username());
    }
}

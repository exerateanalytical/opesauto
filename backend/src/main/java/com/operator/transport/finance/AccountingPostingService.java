package com.operator.transport.finance;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.PolicyDecisionEngine;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Deterministic SYSCOHADA Double-Entry Ledger Posting Service (M32).
 * Rejects unbalanced XAF entries, blocks posting to unapproved DRAFT accounts,
 * and persists journal headers, balanced lines, and transactional outbox events in PostgreSQL.
 */
@Service
public class AccountingPostingService {

    public record JournalLine(String accountCode, long debitXaf, long creditXaf, String branchCode) {}

    private final JdbcClient jdbc;
    private final PolicyDecisionEngine policy;
    private final AuditChainService audit;

    public AccountingPostingService(JdbcClient jdbc, PolicyDecisionEngine policy, AuditChainService audit) {
        this.jdbc = jdbc;
        this.policy = policy;
        this.audit = audit;
    }

    public List<Map<String, Object>> listGlAccounts() {
        return jdbc.sql("""
            SELECT id, code, name, account_type, control_account, status
            FROM accounting.gl_account
            ORDER BY code ASC
            """).query().listOfRows();
    }

    public List<Map<String, Object>> listRecentJournals() {
        return jdbc.sql("""
            SELECT je.id, je.journal_no, je.posting_date, je.currency, je.status,
                   COALESCE(SUM(jl.debit_minor), 0) AS total_debit_xaf,
                   COALESCE(SUM(jl.credit_minor), 0) AS total_credit_xaf
            FROM accounting.journal_entry je
            LEFT JOIN accounting.journal_line jl ON jl.journal_id = je.id
            GROUP BY je.id, je.journal_no, je.posting_date, je.currency, je.status
            ORDER BY je.created_at DESC
            LIMIT 50
            """).query().listOfRows();
    }

    @Transactional
    public Map<String, Object> activateGlAccount(ActorContext actor, String accountCode) {
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "accounting.m32-p01.approve", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        int updated = jdbc.sql("""
            UPDATE accounting.gl_account
            SET status = 'ACTIVE', version = version + 1, updated_at = now()
            WHERE code = :code
            """)
            .param("code", accountCode)
            .update();
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown SYSCOHADA account: " + accountCode);
        }
        audit.recordDecision(actor, "accounting.m32-p01.approve", accountCode, "ALLOW", "GL_ACCOUNT_ACTIVATED", corrId, accountCode);
        return Map.of("accountCode", accountCode, "status", "ACTIVE");
    }

    @Transactional
    public UUID postBalancedJournal(ActorContext actor, String entryRef, String description, List<JournalLine> lines) {
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "accounting.m32-p02.post", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            var autoDecision = policy.decide(actor, "auto.accounting.post", actor.scopeId(), null, false, corrId);
            if (!autoDecision.allowed()) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, autoDecision.safeReason());
            }
        }
        return insertBalancedJournal(actor, entryRef, description, lines, corrId, "auto.accounting.post");
    }

    /**
     * Posts a balanced SYSCOHADA journal triggered by an already-authorized domain operation
     * (e.g., GRN receipt, POS sale release, transfer discrepancy write-off, asset depreciation).
     */
    @Transactional
    public UUID postDomainBalancedJournal(ActorContext actor, String entryRef, String description, List<JournalLine> lines) {
        return insertBalancedJournal(actor, entryRef, description, lines, UUID.randomUUID(), "auto.domain.posting");
    }

    private UUID insertBalancedJournal(
            ActorContext actor,
            String entryRef,
            String description,
            List<JournalLine> lines,
            UUID corrId,
            String auditAction
    ) {
        if (lines == null || lines.size() < 2) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "SYSCOHADA journal requires at least two balanced lines.");
        }

        UUID openPeriodId = jdbc.sql("""
            SELECT id FROM accounting.fiscal_period
            WHERE status = 'OPEN'
            ORDER BY starts_on DESC
            LIMIT 1
            """)
            .query(UUID.class)
            .optional()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.PRECONDITION_FAILED, "No OPEN fiscal period configured for ledger posting."));

        long totalDebit = 0;
        long totalCredit = 0;
        UUID journalId = UUID.randomUUID();

        record ResolvedLine(UUID accountId, UUID branchId, long debitXaf, long creditXaf) {}
        java.util.ArrayList<ResolvedLine> resolved = new java.util.ArrayList<>();

        for (JournalLine line : lines) {
            if (line.debitXaf() < 0 || line.creditXaf() < 0 || (line.debitXaf() > 0 && line.creditXaf() > 0)) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Invalid negative or dual-sided line on account " + line.accountCode());
            }
            if (line.debitXaf() == 0 && line.creditXaf() == 0) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Zero-amount journal line rejected on account " + line.accountCode());
            }
            totalDebit += line.debitXaf();
            totalCredit += line.creditXaf();

            var acctOpt = jdbc.sql("SELECT id, status FROM accounting.gl_account WHERE code = :code")
                .param("code", line.accountCode())
                .query((rs, rn) -> Map.entry(UUID.fromString(rs.getString("id")), rs.getString("status")))
                .optional();

            var acct = acctOpt.orElseThrow(() -> new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Unknown SYSCOHADA account: " + line.accountCode()));
            if (!"ACTIVE".equals(acct.getValue())) {
                throw new ResponseStatusException(HttpStatus.PRECONDITION_FAILED, "Account " + line.accountCode() + " is not accountant-activated (" + acct.getValue() + ").");
            }

            UUID lineBranchId = actor.branchId();
            if (line.branchCode() != null && !line.branchCode().isBlank()) {
                var branchOpt = jdbc.sql("SELECT id FROM branches.branch WHERE code = :bcode OR id::text = :bcode LIMIT 1")
                    .param("bcode", line.branchCode())
                    .query(UUID.class)
                    .optional();
                if (branchOpt.isEmpty()) {
                    throw new ResponseStatusException(
                        HttpStatus.UNPROCESSABLE_ENTITY,
                        "Invalid branch code on journal line: " + line.branchCode()
                    );
                }
                lineBranchId = branchOpt.get();
                if (actor.scopeType() != null
                        && actor.scopeType().startsWith("ASSIGNED_BRANCH")
                        && !lineBranchId.equals(actor.branchId())) {
                    throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Unauthorized cross-branch journal line override rejected for branch " + line.branchCode()
                    );
                }
            }
            resolved.add(new ResolvedLine(acct.getKey(), lineBranchId, line.debitXaf(), line.creditXaf()));
        }

        if (totalDebit == 0 || totalDebit != totalCredit) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Unbalanced journal rejected: debit=" + totalDebit + " XAF, credit=" + totalCredit + " XAF.");
        }

        UUID headerBranchId = actor.branchId() != null
            ? actor.branchId()
            : (!resolved.isEmpty() ? resolved.get(0).branchId() : null);

        jdbc.sql("""
            INSERT INTO accounting.journal_entry (id, journal_no, source_event_id, period_id, posting_date, branch_id, currency, status)
            VALUES (:id, :journalNo, :sourceEventId, :periodId, :postingDate, :branchId, 'XAF', 'POSTED')
            """)
            .param("id", journalId)
            .param("journalNo", entryRef)
            .param("sourceEventId", corrId)
            .param("periodId", openPeriodId)
            .param("postingDate", LocalDate.now())
            .param("branchId", headerBranchId)
            .update();

        for (ResolvedLine rl : resolved) {
            jdbc.sql("""
                INSERT INTO accounting.journal_line (id, journal_id, account_id, branch_id, debit_minor, credit_minor)
                VALUES (:id, :journalId, :accountId, :branchId, :debitMinor, :creditMinor)
                """)
                .param("id", UUID.randomUUID())
                .param("journalId", journalId)
                .param("accountId", rl.accountId())
                .param("branchId", rl.branchId())
                .param("debitMinor", rl.debitXaf())
                .param("creditMinor", rl.creditXaf())
                .update();
        }

        String outboxPayload = String.format(
            "{\"eventId\":\"%s\",\"journalId\":\"%s\",\"entryRef\":\"%s\",\"amountXaf\":%d,\"currency\":\"XAF\"}",
            corrId, journalId, entryRef.replace("\"", ""), totalDebit
        );
        jdbc.sql("""
            INSERT INTO outbox.event_outbox (aggregate_type, aggregate_id, event_type, payload, idempotency_key)
            VALUES ('ACCOUNTING_JOURNAL', :aggId, 'transport.accounting.journal-posted.v1', CAST(:payload AS jsonb), :idemKey)
            ON CONFLICT (idempotency_key) DO NOTHING
            """)
            .param("aggId", journalId)
            .param("payload", outboxPayload)
            .param("idemKey", "OUTBOX-JRN-" + journalId)
            .update();

        audit.recordDecision(actor, auditAction, journalId.toString(), "ALLOW", "BALANCED_POSTING_" + totalDebit + "_XAF", corrId, description);
        return journalId;
    }

    @Transactional
    public Map<String, Object> createGlAccount(ActorContext actor, String code, String name, String accountType, boolean controlAccount) {
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "accounting.m32-p01.create", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        if (code == null || !code.matches("^[1-8]\\d{5}$")) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "SYSCOHADA code must be 6 digits starting with class 1-8.");
        }
        UUID id = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO accounting.gl_account (id, code, name, account_type, control_account, status)
            VALUES (:id, :code, :name, :acctType, :ctrl, 'DRAFT_PENDING_APPROVAL')
            """)
            .param("id", id)
            .param("code", code)
            .param("name", name)
            .param("acctType", accountType == null ? "EXPENSE" : accountType)
            .param("ctrl", controlAccount)
            .update();
        audit.recordDecision(actor, "accounting.m32-p01.create", code, "ALLOW", "GL_ACCOUNT_CREATED_DRAFT", corrId, name);
        return Map.of("id", id, "code", code, "name", name, "status", "DRAFT_PENDING_APPROVAL");
    }

    @Transactional
    public Map<String, Object> reversePostedJournal(ActorContext actor, UUID originalJournalId, String reason) {
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "accounting.m32-p02.post", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        var originalLines = jdbc.sql("""
            SELECT ga.code AS account_code, jl.debit_minor, jl.credit_minor, b.code AS branch_code
            FROM accounting.journal_line jl
            JOIN accounting.gl_account ga ON ga.id = jl.account_id
            LEFT JOIN branches.branch b ON b.id = jl.branch_id
            WHERE jl.journal_id = :jid
            """)
            .param("jid", originalJournalId)
            .query((rs, rn) -> new JournalLine(
                rs.getString("account_code"),
                rs.getLong("credit_minor"), // Contre-passation swaps debit and credit
                rs.getLong("debit_minor"),
                rs.getString("branch_code")
            ))
            .list();

        if (originalLines.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Original journal not found for Contre-Passation.");
        }
        String revRef = "REV-" + originalJournalId.toString().substring(0, 8).toUpperCase();
        Integer existingReversals = jdbc.sql("SELECT COUNT(*) FROM accounting.journal_entry WHERE journal_no = :revRef")
            .param("revRef", revRef)
            .query(Integer.class)
            .single();
        if (existingReversals != null && existingReversals > 0) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Journal " + originalJournalId + " has already been reversed (one-time linked reversal enforced)."
            );
        }
        UUID reversalId = postBalancedJournal(actor, revRef, "Contre-passation SYSCOHADA: " + (reason == null ? "" : reason), originalLines);
        audit.recordDecision(actor, "accounting.m32-p02.reverse", originalJournalId.toString(), "ALLOW", "CONTRE_PASSATION_" + reversalId, corrId, reason == null ? "" : reason);
        return Map.of("originalJournalId", originalJournalId, "reversalJournalId", reversalId, "journalNo", revRef, "status", "POSTED");
    }

    public Map<String, Object> computeTrialBalanceAndStatements() {
        var rows = jdbc.sql("""
            SELECT ga.code, ga.name, ga.account_type,
                   COALESCE(SUM(jl.debit_minor), 0) AS period_debit,
                   COALESCE(SUM(jl.credit_minor), 0) AS period_credit
            FROM accounting.gl_account ga
            LEFT JOIN accounting.journal_line jl ON jl.account_id = ga.id
            LEFT JOIN accounting.journal_entry je ON je.id = jl.journal_id AND je.status = 'POSTED'
            GROUP BY ga.code, ga.name, ga.account_type
            ORDER BY ga.code ASC
            """).query().listOfRows();

        long totalDebit = 0;
        long totalCredit = 0;
        long revenue = 0;
        long expenses = 0;
        for (var r : rows) {
            long d = ((Number) r.get("period_debit")).longValue();
            long c = ((Number) r.get("period_credit")).longValue();
            totalDebit += d;
            totalCredit += c;
            String code = String.valueOf(r.get("code"));
            if (code.startsWith("7")) revenue += (c - d);
            if (code.startsWith("6") || code.startsWith("89")) expenses += (d - c);
        }
        return Map.of(
            "standard", "SYSCOHADA_REVISE",
            "currency", "XAF",
            "accountCount", rows.size(),
            "totalDebitXaf", totalDebit,
            "totalCreditXaf", totalCredit,
            "balanced", totalDebit == totalCredit,
            "chiffreAffairesXaf", revenue,
            "totalChargesXaf", expenses,
            "resultatNetXaf", revenue - expenses,
            "trialBalance", rows
        );
    }

    public String generateFecAuditExtract() {
        var lines = jdbc.sql("""
            SELECT je.journal_no, je.posting_date, ga.code, ga.name, jl.debit_minor, jl.credit_minor
            FROM accounting.journal_entry je
            JOIN accounting.journal_line jl ON jl.journal_id = je.id
            JOIN accounting.gl_account ga ON ga.id = jl.account_id
            WHERE je.status = 'POSTED'
            ORDER BY je.posting_date ASC, je.journal_no ASC
            """).query().listOfRows();

        StringBuilder sb = new StringBuilder();
        sb.append("JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise\n");
        for (var row : lines) {
            String jno = String.valueOf(row.get("journal_no"));
            String dt = String.valueOf(row.get("posting_date")).replace("-", "");
            String code = String.valueOf(row.get("code"));
            String name = String.valueOf(row.get("name"));
            long d = ((Number) row.get("debit_minor")).longValue();
            long c = ((Number) row.get("credit_minor")).longValue();
            sb.append(String.format("OD\tJournal General\t%s\t%s\t%s\t%s\t\t\t%s\t%s\t%s\t%d\t%d\t\t\t%s\t%d\tXAF\n",
                jno, dt, code, name, jno, dt, name, d, c, dt, Math.max(d, c)));
        }
        return sb.toString();
    }

    @Transactional
    public Map<String, Object> closeFiscalPeriod(ActorContext actor, UUID periodId, String targetStatus) {
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "accounting.m32-p04.close", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        String normalized = "HARD_CLOSED".equalsIgnoreCase(targetStatus) ? "HARD_CLOSED" : "SOFT_CLOSED";
        int updated = jdbc.sql("UPDATE accounting.fiscal_period SET status = :st, updated_at = now() WHERE id = :pid")
            .param("st", normalized)
            .param("pid", periodId)
            .update();
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Fiscal period not found: " + periodId);
        }
        audit.recordDecision(actor, "accounting.m32-p04.close", periodId.toString(), "ALLOW", "PERIOD_" + normalized, corrId, normalized);
        return Map.of("periodId", periodId, "status", normalized);
    }
}


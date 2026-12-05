package com.operator.transport.auto.hr;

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

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * OPES AUTO Human Resources, Attendance/Leave, Employee Self-Service (ESS) & Fail-Closed Cameroon Payroll Controller (M25–M28).
 */
@RestController
@RequestMapping("/api/v1/auto/hr")
public class AutoHrPayrollAndEssController {

    private final ActorContextResolver actorResolver;
    private final PolicyDecisionEngine policy;
    private final AuditChainService audit;
    private final JdbcClient jdbc;

    public AutoHrPayrollAndEssController(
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

    @GetMapping("/employees")
    public List<Map<String, Object>> listEmployees(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.hr.read", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        boolean canViewSalary = policy.decide(actor, "auto.hr.salary.read", actor.scopeId(), null, false, corrId).allowed();

        if (canViewSalary) {
            return jdbc.sql("""
                SELECT e.id, e.employee_code, e.full_name, e.role_title, d.code AS department_code,
                       e.branch_code, e.assigned_location_code, e.contract_type, e.cnps_number,
                       e.base_salary_xaf, e.hire_date, e.status
                FROM auto_hr.employee e
                JOIN auto_hr.department d ON d.id = e.department_id
                ORDER BY e.employee_code
                """)
                .query()
                .listOfRows();
        }

        // Strict field-level redaction when caller lacks restricted salary authorization
        return jdbc.sql("""
            SELECT e.id, e.employee_code, e.full_name, e.role_title, d.code AS department_code,
                   e.branch_code, e.assigned_location_code, e.contract_type, e.hire_date, e.status
            FROM auto_hr.employee e
            JOIN auto_hr.department d ON d.id = e.department_id
            ORDER BY e.employee_code
            """)
            .query()
            .listOfRows();
    }

    @GetMapping("/self/profile")
    public Map<String, Object> getSelfServiceProfile(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.ess.self", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        var rows = jdbc.sql("""
            SELECT id, employee_code, full_name, role_title, branch_code, assigned_location_code, contract_type, status
            FROM auto_hr.employee
            WHERE principal_id = :principalId
            """)
            .param("principalId", actor.principalId())
            .query()
            .listOfRows();

        if (rows.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No employee record linked to authenticated principal.");
        }
        return rows.get(0);
    }

    public record LeaveSubmission(String leaveType, LocalDate startDate, LocalDate endDate, String reason) {}

    @PostMapping("/leave-requests")
    @Transactional
    public Map<String, Object> submitLeaveRequest(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody LeaveSubmission req
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.ess.self", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        if (req.startDate() == null || req.endDate() == null || req.endDate().isBefore(req.startDate())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Valid leave start and end dates are required.");
        }

        var empRows = jdbc.sql("SELECT id FROM auto_hr.employee WHERE principal_id = :pid")
            .param("pid", actor.principalId())
            .query(UUID.class)
            .list();
        if (empRows.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Authenticated subject has no linked employee profile.");
        }

        UUID leaveId = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO auto_hr.leave_request (id, employee_id, leave_type, start_date, end_date, reason, status)
            VALUES (:id, :empId, :type, :startDate, :endDate, :reason, 'PENDING')
            """)
            .param("id", leaveId)
            .param("empId", empRows.get(0))
            .param("type", req.leaveType())
            .param("startDate", req.startDate())
            .param("endDate", req.endDate())
            .param("reason", req.reason() == null ? "" : req.reason().trim())
            .update();

        audit.recordDecision(actor, "auto.ess.self", leaveId.toString(), "ALLOW", "LEAVE_REQUEST_SUBMITTED", corrId, req.leaveType());
        return Map.of("leaveRequestId", leaveId, "status", "PENDING");
    }

    /**
     * Fail-Closed Cameroon Statutory Payroll Finalization Gate (M27).
     * Requires Maker != Checker AND an active VERIFIED_ACTIVE statutory rule pack.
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

        var run = jdbc.sql("""
            SELECT prepared_by, status
            FROM auto_hr.payroll_run
            WHERE id = :id
            FOR UPDATE
            """)
            .param("id", runId)
            .query().singleRow();

        try {
            StockRules.distinct((UUID) run.get("prepared_by"), actor.principalId(), "SOD_PAYROLL_PREPARER_CANNOT_SELF_FINALIZE");
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, v.code());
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
            audit.recordDecision(actor, "auto.payroll.finalize", runId.toString(), "DENY", "UNVERIFIED_CAMEROON_PAYROLL_PACK", corrId, "{}");
            throw new ResponseStatusException(
                HttpStatus.PRECONDITION_REQUIRED,
                "Live Cameroon payroll finalization blocked (HTTP 428): no VERIFIED_ACTIVE CNPS/IRPP/CAC/FNE rule pack installed."
            );
        }

        jdbc.sql("""
            UPDATE auto_hr.payroll_run
            SET status = 'APPROVED_VERIFIED', approved_by = :approver, version = version + 1
            WHERE id = :id
            """)
            .param("approver", actor.principalId())
            .param("id", runId)
            .update();

        audit.recordDecision(actor, "auto.payroll.finalize", runId.toString(), "ALLOW", "PAYROLL_FINALIZED_VERIFIED", corrId, "{}");
        return Map.of("runId", runId, "status", "APPROVED_VERIFIED");
    }
}

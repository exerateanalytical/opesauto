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

    @PostMapping("/employees")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> createEmployee(@AuthenticationPrincipal Jwt jwt, @RequestBody Map<String, Object> body) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.hr.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        String code = String.valueOf(body.getOrDefault("employeeCode", "EMP-" + System.currentTimeMillis())).trim().toUpperCase();
        String fullName = String.valueOf(body.getOrDefault("fullName", "")).trim();
        String roleTitle = String.valueOf(body.getOrDefault("roleTitle", "")).trim();
        if (fullName.isBlank() || roleTitle.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Employee fullName and roleTitle are required.");
        }
        String deptCode = String.valueOf(body.getOrDefault("departmentCode", "DEP-COM"));
        UUID deptId = jdbc.sql("SELECT id FROM auto_hr.department WHERE code = :c LIMIT 1")
            .param("c", deptCode).query(UUID.class).single();
        UUID id = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO auto_hr.employee
                (id, employee_code, full_name, role_title, department_id, branch_code, assigned_location_code, contract_type, cnps_number, base_salary_xaf, hire_date, status)
            VALUES
                (:id, :code, :name, :role, :dept, :br, :loc, :ct, :cnps, :sal, :hire, 'ACTIVE')
            """)
            .param("id", id).param("code", code).param("name", fullName).param("role", roleTitle)
            .param("dept", deptId).param("br", String.valueOf(body.getOrDefault("branchCode", "BR-DLA")))
            .param("loc", String.valueOf(body.getOrDefault("assignedLocationCode", "SH1")))
            .param("ct", String.valueOf(body.getOrDefault("contractType", "CDI")))
            .param("cnps", String.valueOf(body.getOrDefault("cnpsNumber", "PENDING-CNPS")))
            .param("sal", Long.parseLong(String.valueOf(body.getOrDefault("baseSalaryXaf", 220000))))
            .param("hire", LocalDate.parse(String.valueOf(body.getOrDefault("hireDate", LocalDate.now().toString()))))
            .update();
        audit.recordDecision(actor, "auto.hr.manage", id.toString(), "ALLOW", "EMPLOYEE_CREATED", corrId, code);
        return Map.of("employeeId", id, "employeeCode", code, "status", "ACTIVE");
    }

    @GetMapping("/leave-requests")
    public List<Map<String, Object>> listLeaveRequests(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.hr.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return jdbc.sql("""
            SELECT lr.id, e.employee_code, e.full_name, lr.leave_type, lr.start_date, lr.end_date,
                   lr.reason, lr.status, lr.created_at
            FROM auto_hr.leave_request lr
            JOIN auto_hr.employee e ON e.id = lr.employee_id
            ORDER BY lr.created_at DESC
            LIMIT 100
            """).query().listOfRows();
    }

    @PostMapping("/leave-requests/{leaveId}/decide")
    @Transactional
    public Map<String, Object> decideLeaveRequest(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID leaveId,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.hr.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        boolean approved = Boolean.parseBoolean(String.valueOf(body.getOrDefault("approved", true)));
        var row = jdbc.sql("""
            SELECT lr.employee_id, e.principal_id, lr.status
            FROM auto_hr.leave_request lr
            JOIN auto_hr.employee e ON e.id = lr.employee_id
            WHERE lr.id = :id FOR UPDATE OF lr
            """).param("id", leaveId).query().singleRow();
        if (row.get("principal_id") != null && actor.principalId().equals(row.get("principal_id"))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "SOD_SELF_LEAVE_APPROVAL_BLOCKED");
        }
        if (!"PENDING".equals(String.valueOf(row.get("status")))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Leave request is not PENDING.");
        }
        String nextStatus = approved ? "APPROVED" : "REJECTED";
        jdbc.sql("UPDATE auto_hr.leave_request SET status = :st, approved_by = :app WHERE id = :id")
            .param("st", nextStatus).param("app", actor.principalId()).param("id", leaveId).update();
        audit.recordDecision(actor, "auto.hr.manage", leaveId.toString(), "ALLOW", "LEAVE_" + nextStatus, corrId, "{}");
        return Map.of("leaveRequestId", leaveId, "status", nextStatus);
    }

    @GetMapping("/attendance")
    public List<Map<String, Object>> listAttendance(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.hr.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return jdbc.sql("""
            SELECT a.id, e.employee_code, e.full_name, a.work_date, a.clock_in_utc, a.clock_out_utc, a.status, a.device_source
            FROM auto_hr.attendance_record a
            JOIN auto_hr.employee e ON e.id = a.employee_id
            ORDER BY a.work_date DESC
            LIMIT 100
            """).query().listOfRows();
    }

    @PostMapping("/attendance/clock")
    @Transactional
    public Map<String, Object> clockAttendance(@AuthenticationPrincipal Jwt jwt, @RequestBody Map<String, Object> body) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.ess.self", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        UUID empId = jdbc.sql("SELECT id FROM auto_hr.employee WHERE principal_id = :pid")
            .param("pid", actor.principalId()).query(UUID.class).optional()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "No employee record linked to principal."));
        String action = String.valueOf(body.getOrDefault("action", "CLOCK_IN")).toUpperCase();
        String source = String.valueOf(body.getOrDefault("deviceSource", "WEB_PORTAL"));
        LocalDate today = LocalDate.now();
        if ("CLOCK_OUT".equals(action)) {
            jdbc.sql("UPDATE auto_hr.attendance_record SET clock_out_utc = now() WHERE employee_id = :eid AND work_date = :d")
                .param("eid", empId).param("d", today).update();
        } else {
            jdbc.sql("""
                INSERT INTO auto_hr.attendance_record (id, employee_id, work_date, clock_in_utc, status, device_source)
                VALUES (:id, :eid, :d, now(), 'PRESENT', :src)
                ON CONFLICT (employee_id, work_date) DO UPDATE SET clock_in_utc = COALESCE(auto_hr.attendance_record.clock_in_utc, now())
                """).param("id", UUID.randomUUID()).param("eid", empId).param("d", today).param("src", source).update();
        }
        audit.recordDecision(actor, "auto.ess.self", empId.toString(), "ALLOW", "ATTENDANCE_" + action, corrId, source);
        return Map.of("employeeId", empId, "workDate", today.toString(), "action", action);
    }

    @GetMapping("/recruitment")
    public Map<String, Object> listRecruitmentAndTraining(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.hr.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        var vacancies = jdbc.sql("SELECT id, code, title, branch_code, headcount, status, created_at FROM auto_hr.job_vacancy ORDER BY created_at DESC").query().listOfRows();
        var candidates = jdbc.sql("SELECT id, vacancy_id, candidate_name, contact, stage, notes, created_at FROM auto_hr.candidate_application ORDER BY created_at DESC").query().listOfRows();
        var reviews = jdbc.sql("SELECT id, employee_id, period_label, score_out_of_5, summary, status, created_at FROM auto_hr.performance_review ORDER BY created_at DESC").query().listOfRows();
        var trainings = jdbc.sql("SELECT id, employee_id, course_name, provider, completed_on, expires_on, cost_xaf::bigint AS cost_xaf, status FROM auto_hr.training_record ORDER BY completed_on DESC").query().listOfRows();
        return Map.of("vacancies", vacancies, "candidates", candidates, "reviews", reviews, "trainings", trainings);
    }

    @PostMapping("/recruitment/vacancies")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> createVacancy(@AuthenticationPrincipal Jwt jwt, @RequestBody Map<String, Object> body) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.recruitment.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        UUID deptId = jdbc.sql("SELECT id FROM auto_hr.department WHERE code = :c LIMIT 1")
            .param("c", String.valueOf(body.getOrDefault("departmentCode", "DEP-COM"))).query(UUID.class).single();
        UUID id = UUID.randomUUID();
        String code = "VAC-" + id.toString().substring(0, 6).toUpperCase();
        jdbc.sql("""
            INSERT INTO auto_hr.job_vacancy (id, code, title, department_id, branch_code, headcount, status, created_by)
            VALUES (:id, :code, :title, :dept, :br, :hc, 'OPEN', :actor)
            """).param("id", id).param("code", code).param("title", String.valueOf(body.get("title")))
            .param("dept", deptId).param("br", String.valueOf(body.getOrDefault("branchCode", "BR-DLA")))
            .param("hc", Integer.parseInt(String.valueOf(body.getOrDefault("headcount", 1)))).param("actor", actor.principalId()).update();
        audit.recordDecision(actor, "auto.recruitment.manage", id.toString(), "ALLOW", "VACANCY_CREATED", corrId, code);
        return Map.of("vacancyId", id, "code", code, "status", "OPEN");
    }

    @PostMapping("/recruitment/training")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> recordTraining(@AuthenticationPrincipal Jwt jwt, @RequestBody Map<String, Object> body) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.recruitment.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        UUID id = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO auto_hr.training_record (id, employee_id, course_name, provider, completed_on, expires_on, cost_xaf, status)
            VALUES (:id, :eid, :course, :prov, :comp, :exp, :cost, 'COMPLETED')
            """)
            .param("id", id)
            .param("eid", UUID.fromString(String.valueOf(body.get("employeeId"))))
            .param("course", String.valueOf(body.get("courseName")))
            .param("prov", String.valueOf(body.getOrDefault("provider", "Interne")))
            .param("comp", LocalDate.parse(String.valueOf(body.getOrDefault("completedOn", LocalDate.now().toString()))))
            .param("exp", body.get("expiresOn") != null ? LocalDate.parse(String.valueOf(body.get("expiresOn"))) : null)
            .param("cost", Long.parseLong(String.valueOf(body.getOrDefault("costXaf", 0))))
            .update();
        audit.recordDecision(actor, "auto.recruitment.manage", id.toString(), "ALLOW", "TRAINING_RECORDED", corrId, "{}");
        return Map.of("trainingId", id, "status", "COMPLETED");
    }
}

package com.operator.transport.authorization;

import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.Set;

/**
 * Purpose-bound server DTO field masking and CSV formula-injection neutralization
 * (TRANSPORT-ERP-UX-SEC-002 Section 7 Field projection).
 */
@Service
public class FieldProjectionService {

    private static final Set<String> SALARY_AUTHORIZED_ROLES = Set.of("HR_MANAGER", "PAYROLL_OFFICER");

    public String maskPhoneForRole(String rawPhone, String actingRole, boolean verifiedCase) {
        if (rawPhone == null || rawPhone.length() < 6) return "***";
        if ("CUSTOMER".equals(actingRole) || "CASHIER".equals(actingRole) || verifiedCase) {
            return rawPhone;
        }
        // Public parcel tracking / unverified support list sees redacted contact
        return rawPhone.substring(0, 4) + "****" + rawPhone.substring(rawPhone.length() - 2);
    }

    public Map<String, Object> projectEmployeeSummary(
            String actingRole,
            String employeeCode,
            String fullName,
            String branchName,
            Long salaryXaf
    ) {
        if (SALARY_AUTHORIZED_ROLES.contains(actingRole)) {
            return Map.of(
                "employeeCode", employeeCode,
                "fullName", fullName,
                "branchName", branchName,
                "salaryXaf", salaryXaf != null ? salaryXaf : 0L,
                "fieldClassification", "RESTRICTED_PAYROLL"
            );
        }
        // HQ_EXEC, AUDITOR, BRANCH_MANAGER do not see individual employee salaries
        return Map.of(
            "employeeCode", employeeCode,
            "fullName", fullName,
            "branchName", branchName,
            "salaryXaf", "REDACTED",
            "fieldClassification", "CONFIDENTIAL_MASKED"
        );
    }

    public String sanitizeCsvCell(String cell) {
        if (cell == null) return "";
        if (cell.startsWith("=") || cell.startsWith("+") || cell.startsWith("-") || cell.startsWith("@")) {
            return "'" + cell;
        }
        return cell;
    }
}

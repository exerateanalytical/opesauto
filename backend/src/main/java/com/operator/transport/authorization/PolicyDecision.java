package com.operator.transport.authorization;

import java.util.List;

public record PolicyDecision(
    boolean allowed,
    String decisionCode, // ALLOW, DENY_UNAUTHENTICATED, DENY_WITHHELD, DENY_NOT_GRANTED, DENY_SCOPE_MISMATCH, DENY_SOD_VIOLATION, DENY_MFA_REQUIRED
    String safeReason,
    List<String> obligations,
    int policyRevision
) {
    public static PolicyDecision allow(int policyRevision, List<String> obligations) {
        return new PolicyDecision(true, "ALLOW", "Authorized under active scoped assignment", obligations, policyRevision);
    }

    public static PolicyDecision deny(String code, String safeReason, int policyRevision) {
        return new PolicyDecision(false, code, safeReason, List.of(), policyRevision);
    }
}

package com.operator.transport.authorization;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.UUID;

/**
 * Independent Separation-of-Duties (SoD) Approval REST API (T3_INDEPENDENT_APPROVAL).
 */
@RestController
@RequestMapping("/api/v1/approvals")
public class ApprovalController {

    private final ActorContextResolver actorResolver;
    private final PolicyDecisionEngine policy;
    private final ApprovalService approvals;

    public ApprovalController(
            ActorContextResolver actorResolver,
            PolicyDecisionEngine policy,
            ApprovalService approvals
    ) {
        this.actorResolver = actorResolver;
        this.policy = policy;
        this.approvals = approvals;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> submit(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext maker = actorResolver.resolve(jwt, null, null);
        String ownerService = String.valueOf(body.getOrDefault("ownerService", "general"));
        String subjectRef = String.valueOf(body.get("subjectRef"));
        String actionCode = String.valueOf(body.get("actionCode"));
        String canonicalPayload = String.valueOf(body.getOrDefault("canonicalPayload", "{}"));
        long sourceVersion = Long.parseLong(String.valueOf(body.getOrDefault("sourceVersion", 1)));
        Long amountMinor = body.containsKey("amountXaf") ? Long.parseLong(String.valueOf(body.get("amountXaf"))) : null;
        String reason = String.valueOf(body.getOrDefault("reason", ""));

        if (reason.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Justification reason required.");
        }

        UUID approvalId = approvals.submitApprovalRequest(
            maker, ownerService, subjectRef, actionCode, canonicalPayload, sourceVersion, amountMinor, reason, idempotencyKey
        );
        return Map.of("approvalId", approvalId, "status", "PENDING", "makerId", maker.principalId());
    }

    @PostMapping("/{id}/decide")
    public Map<String, Object> decide(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @RequestHeader(value = "X-Offline-Lease", defaultValue = "false") boolean isOffline,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext checker = actorResolver.resolve(jwt, null, null);
        String perm = String.valueOf(body.getOrDefault("permissionCode", "approvals.m43-p01.decide"));
        var decision = policy.decide(checker, perm, checker.scopeId(), null, isOffline, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        boolean approved = Boolean.parseBoolean(String.valueOf(body.getOrDefault("approved", false)));
        String reason = String.valueOf(body.getOrDefault("reason", ""));
        if (reason.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Decision reason is mandatory.");
        }

        approvals.decideApproval(id, checker, approved, reason);
        return Map.of("approvalId", id, "status", approved ? "APPROVED" : "REJECTED", "checkerId", checker.principalId());
    }
}

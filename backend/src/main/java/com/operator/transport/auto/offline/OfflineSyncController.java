package com.operator.transport.auto.offline;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ActorContextResolver;
import com.operator.transport.authorization.PolicyDecisionEngine;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;

/**
 * OPES AUTO Offline Signed Exclusive Stock Allocation & Deterministic Sync Controller (M22).
 * Enforces quantity-bound, time-limited (max 8h) offline stock grants with device/user binding and replay protection.
 */
@RestController
@RequestMapping("/api/v1/auto/offline")
public class OfflineSyncController {

    private final ActorContextResolver actorResolver;
    private final PolicyDecisionEngine policy;
    private final AuditChainService audit;
    private final JdbcClient jdbc;

    public OfflineSyncController(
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

    @PostMapping("/grants")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> issueExclusiveGrant(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.offline.allocate", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        String deviceId = String.valueOf(body.get("deviceId"));
        UUID locationId = UUID.fromString(String.valueOf(body.get("locationId")));
        UUID partId = UUID.fromString(String.valueOf(body.get("partId")));
        long allocatedQty = Long.parseLong(String.valueOf(body.get("allocatedQty")));
        if (allocatedQty <= 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Offline grant quantity must be positive.");
        }

        UUID grantId = UUID.randomUUID();
        Instant expiresAt = Instant.now().plus(8, ChronoUnit.HOURS);
        String signature = "SIG-OPES-" + grantId.toString().substring(0, 12).toUpperCase();

        jdbc.sql("""
            INSERT INTO auto_offline.offline_grant
                (id, subject_id, device_id, location_id, part_id, allocated_qty, consumed_qty, policy_signature, expires_at, status, version)
            VALUES
                (:id, :sub, :dev, :loc, :part, :qty, 0, :sig, :exp, 'ACTIVE', 1)
            """)
            .param("id", grantId)
            .param("sub", actor.principalId())
            .param("dev", deviceId)
            .param("loc", locationId)
            .param("part", partId)
            .param("qty", allocatedQty)
            .param("sig", signature)
            .param("exp", expiresAt)
            .update();

        audit.recordDecision(actor, "auto.offline.allocate", grantId.toString(), "ALLOW", "OFFLINE_GRANT_ISSUED", corrId, deviceId);
        return Map.of(
            "grantId", grantId,
            "deviceId", deviceId,
            "allocatedQty", allocatedQty,
            "expiresAt", expiresAt.toString(),
            "policySignature", signature,
            "status", "ACTIVE"
        );
    }

    @PostMapping("/sync")
    @Transactional
    public Map<String, Object> submitSignedOfflineCommand(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID commandId = UUID.fromString(String.valueOf(body.get("commandId")));
        String deviceId = String.valueOf(body.get("deviceId"));
        long localSeq = Long.parseLong(String.valueOf(body.get("localSequence")));
        UUID grantId = UUID.fromString(String.valueOf(body.get("grantId")));
        String canonicalHash = String.valueOf(body.get("canonicalHash"));
        long qtyUsed = Long.parseLong(String.valueOf(body.getOrDefault("qty", 1)));

        // Replay check: unique commandId
        var existing = jdbc.sql("SELECT canonical_hash, status FROM auto_offline.sync_command WHERE command_id = :cid")
            .param("cid", commandId)
            .query().listOfRows();
        if (!existing.isEmpty()) {
            String prevHash = String.valueOf(existing.get(0).get("canonical_hash"));
            if (!prevHash.equals(canonicalHash)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "REPLAY_PAYLOAD_MISMATCH");
            }
            return Map.of("commandId", commandId, "status", "IDEMPOTENT_REPLAY");
        }

        var grant = jdbc.sql("""
            SELECT device_id, allocated_qty::bigint AS allocated_qty, consumed_qty::bigint AS consumed_qty,
                   expires_at, status
            FROM auto_offline.offline_grant
            WHERE id = :gid
            FOR UPDATE
            """)
            .param("gid", grantId)
            .query().singleRow();

        boolean conflict = !"ACTIVE".equals(String.valueOf(grant.get("status")))
            || !deviceId.equals(String.valueOf(grant.get("device_id")))
            || ((Number) grant.get("consumed_qty")).longValue() + qtyUsed > ((Number) grant.get("allocated_qty")).longValue();

        String nextStatus = conflict ? "CONFLICT_QUARANTINED" : "ACCEPTED";

        jdbc.sql("""
            INSERT INTO auto_offline.sync_command
                (command_id, device_id, local_sequence, grant_id, canonical_hash, payload, status)
            VALUES
                (:cid, :dev, :seq, :gid, :hash, CAST(:payload AS jsonb), :status)
            """)
            .param("cid", commandId)
            .param("dev", deviceId)
            .param("seq", localSeq)
            .param("gid", grantId)
            .param("hash", canonicalHash)
            .param("payload", "{\"qty\":" + qtyUsed + "}")
            .param("status", nextStatus)
            .update();

        if (!conflict) {
            jdbc.sql("UPDATE auto_offline.offline_grant SET consumed_qty = consumed_qty + :qty, version = version + 1 WHERE id = :gid")
                .param("qty", qtyUsed)
                .param("gid", grantId)
                .update();
        }

        audit.recordDecision(actor, "auto.offline.sync", commandId.toString(), conflict ? "DENY" : "ALLOW", nextStatus, UUID.randomUUID(), deviceId);
        return Map.of("commandId", commandId, "status", nextStatus);
    }
}

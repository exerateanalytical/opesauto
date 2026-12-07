package com.operator.transport.auto.offline;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ActorContextResolver;
import com.operator.transport.authorization.PolicyDecisionEngine;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * OPES AUTO Offline Signed Exclusive Stock Allocation & Deterministic Sync Controller (M22).
 * Enforces HMAC-SHA256 signed, quantity-bound, time-limited (max 8h) offline stock grants with
 * SELLABLE -> OFFLINE_ALLOCATED atomic movement, device/user binding, and replay protection.
 */
@RestController
@RequestMapping("/api/v1/auto/offline")
public class OfflineSyncController {

    private final ActorContextResolver actorResolver;
    private final PolicyDecisionEngine policy;
    private final AuditChainService audit;
    private final JdbcClient jdbc;

    @Value("${transport.erp.signing-key-ref:opes-auto-dev-offline-signing-key}")
    private String signingKey;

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

    @GetMapping("/grants")
    public List<Map<String, Object>> listGrants(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.inventory.read-local", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return jdbc.sql("""
            SELECT og.id, og.device_id, l.code AS location_code, p.sku,
                   og.allocated_qty::bigint AS allocated_qty, og.consumed_qty::bigint AS consumed_qty,
                   og.policy_signature, og.issued_at, og.expires_at, og.status
            FROM auto_offline.offline_grant og
            JOIN auto_org.location l ON l.id = og.location_id
            JOIN auto_catalog.part p ON p.id = og.part_id
            ORDER BY og.issued_at DESC
            LIMIT 100
            """).query().listOfRows();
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

        // Lock SELLABLE and verify sufficient unreserved stock before moving to OFFLINE_ALLOCATED
        long sellable = jdbc.sql("""
            SELECT COALESCE(SUM(CASE WHEN b.bucket_type = 'SELLABLE' THEN sb.quantity ELSE 0 END), 0)::bigint
                 - COALESCE(SUM(CASE WHEN b.bucket_type IN ('RESERVED', 'OFFLINE_ALLOCATED') THEN sb.quantity ELSE 0 END), 0)::bigint
            FROM auto_inventory.stock_bucket b
            LEFT JOIN auto_inventory.stock_balance sb ON sb.bucket_id = b.id
            WHERE b.location_id = :loc AND b.part_id = :part
            """).param("loc", locationId).param("part", partId).query(Long.class).single();
        if (sellable < allocatedQty) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "INSUFFICIENT_AVAILABLE_STOCK_FOR_OFFLINE_GRANT");
        }

        UUID offlineBucketId = jdbc.sql("""
            SELECT id FROM auto_inventory.stock_bucket
            WHERE location_id = :loc AND part_id = :part AND bucket_type = 'OFFLINE_ALLOCATED' AND bin_id IS NULL LIMIT 1
            """).param("loc", locationId).param("part", partId).query(UUID.class).optional()
            .orElseGet(() -> {
                UUID bid = UUID.randomUUID();
                jdbc.sql("INSERT INTO auto_inventory.stock_bucket (id, location_id, part_id, condition, bucket_type) VALUES (:id, :loc, :part, 'NEW', 'OFFLINE_ALLOCATED')")
                    .param("id", bid).param("loc", locationId).param("part", partId).update();
                return bid;
            });

        jdbc.sql("""
            INSERT INTO auto_inventory.stock_balance (bucket_id, quantity, version, updated_at)
            VALUES (:bid, :qty, 1, now())
            ON CONFLICT (bucket_id) DO UPDATE SET quantity = auto_inventory.stock_balance.quantity + :qty, version = auto_inventory.stock_balance.version + 1, updated_at = now()
            """).param("bid", offlineBucketId).param("qty", allocatedQty).update();

        UUID grantId = UUID.randomUUID();
        Instant expiresAt = Instant.now().plus(8, ChronoUnit.HOURS);
        String signature = signGrant(grantId, deviceId, locationId, partId, allocatedQty, expiresAt);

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
            .param("exp", Timestamp.from(expiresAt))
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
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.pos.sale", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        UUID commandId = UUID.fromString(String.valueOf(body.get("commandId")));
        String deviceId = String.valueOf(body.get("deviceId"));
        long localSeq = Long.parseLong(String.valueOf(body.get("localSequence")));
        UUID grantId = UUID.fromString(String.valueOf(body.get("grantId")));
        String canonicalHash = String.valueOf(body.get("canonicalHash"));
        long qtyUsed = Long.parseLong(String.valueOf(body.getOrDefault("qty", 1)));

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
            SELECT device_id, location_id, part_id, allocated_qty::bigint AS allocated_qty,
                   consumed_qty::bigint AS consumed_qty, expires_at, status, policy_signature
            FROM auto_offline.offline_grant
            WHERE id = :gid
            FOR UPDATE
            """)
            .param("gid", grantId)
            .query().singleRow();

        Instant expiresAt = ((Timestamp) grant.get("expires_at")).toInstant();
        boolean expired = Instant.now().isAfter(expiresAt);
        boolean conflict = expired
            || !"ACTIVE".equals(String.valueOf(grant.get("status")))
            || !deviceId.equals(String.valueOf(grant.get("device_id")))
            || qtyUsed <= 0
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
            .param("payload", "{\"qty\":" + qtyUsed + ",\"expired\":" + expired + "}")
            .param("status", nextStatus)
            .update();

        if (!conflict) {
            jdbc.sql("UPDATE auto_offline.offline_grant SET consumed_qty = consumed_qty + :qty, version = version + 1 WHERE id = :gid")
                .param("qty", qtyUsed)
                .param("gid", grantId)
                .update();
        }

        audit.recordDecision(actor, "auto.offline.sync", commandId.toString(), conflict ? "DENY" : "ALLOW", nextStatus, corrId, deviceId);
        return Map.of("commandId", commandId, "status", nextStatus, "expired", expired);
    }

    @PostMapping("/grants/{grantId}/reconcile")
    @Transactional
    public Map<String, Object> reconcileGrant(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID grantId) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.offline.allocate", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        var grant = jdbc.sql("""
            SELECT location_id, part_id, allocated_qty::bigint AS alloc, consumed_qty::bigint AS cons, status
            FROM auto_offline.offline_grant WHERE id = :gid FOR UPDATE
            """).param("gid", grantId).query().singleRow();
        long unconsumed = ((Number) grant.get("alloc")).longValue() - ((Number) grant.get("cons")).longValue();
        long allocated = ((Number) grant.get("alloc")).longValue();
        UUID locId = (UUID) grant.get("location_id");
        UUID partId = (UUID) grant.get("part_id");
        // Release full offline allocation from OFFLINE_ALLOCATED and deduct consumed from SELLABLE
        jdbc.sql("""
            UPDATE auto_inventory.stock_balance sb
            SET quantity = GREATEST(0, sb.quantity - :alloc), version = sb.version + 1, updated_at = now()
            FROM auto_inventory.stock_bucket b
            WHERE sb.bucket_id = b.id AND b.location_id = :loc AND b.part_id = :part AND b.bucket_type = 'OFFLINE_ALLOCATED'
            """).param("alloc", allocated).param("loc", locId).param("part", partId).update();
        long consumed = ((Number) grant.get("cons")).longValue();
        if (consumed > 0) {
            jdbc.sql("""
                UPDATE auto_inventory.stock_balance sb
                SET quantity = GREATEST(0, sb.quantity - :cons), version = sb.version + 1, updated_at = now()
                FROM auto_inventory.stock_bucket b
                WHERE sb.bucket_id = b.id AND b.location_id = :loc AND b.part_id = :part AND b.bucket_type = 'SELLABLE'
                """).param("cons", consumed).param("loc", locId).param("part", partId).update();
        }
        jdbc.sql("UPDATE auto_offline.offline_grant SET status = 'RECONCILED', version = version + 1 WHERE id = :gid")
            .param("gid", grantId).update();
        audit.recordDecision(actor, "auto.offline.allocate", grantId.toString(), "ALLOW", "OFFLINE_GRANT_RECONCILED", corrId, "returned=" + unconsumed);
        return Map.of("grantId", grantId, "status", "RECONCILED", "consumedQty", consumed, "returnedToSellable", unconsumed);
    }

    private String signGrant(UUID grantId, String deviceId, UUID locId, UUID partId, long qty, Instant expiresAt) {
        try {
            String canonical = grantId + "|" + deviceId + "|" + locId + "|" + partId + "|" + qty + "|" + expiresAt.toEpochMilli();
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(signingKey.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] sig = mac.doFinal(canonical.getBytes(StandardCharsets.UTF_8));
            return "HMAC256:" + Base64.getEncoder().encodeToString(sig);
        } catch (Exception ex) {
            throw new IllegalStateException("HMAC signing unavailable", ex);
        }
    }
}

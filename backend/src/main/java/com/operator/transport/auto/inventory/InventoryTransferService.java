package com.operator.transport.auto.inventory;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.PolicyDecisionEngine;
import com.operator.transport.finance.AccountingPostingService;
import com.operator.transport.platform.IdempotencyService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

/**
 * OPES AUTO Authoritative Stock Transfer, Dispatch, Independent Receipt, Discrepancy & Stocktake Service (M05–M08).
 * Enforces atomic PostgreSQL locking, StockRules invariants, maker != checker SoD, dispatcher != receiver SoD,
 * idempotency keys with payload fingerprints, immutable stock_transaction/stock_entry ledger, and zero inter-branch revenue.
 */
@Service
public class InventoryTransferService {

    private final JdbcClient jdbc;
    private final PolicyDecisionEngine policy;
    private final AuditChainService audit;
    private final IdempotencyService idempotency;
    private final AccountingPostingService accounting;

    public InventoryTransferService(
            JdbcClient jdbc,
            PolicyDecisionEngine policy,
            AuditChainService audit,
            IdempotencyService idempotency,
            AccountingPostingService accounting
    ) {
        this.jdbc = jdbc;
        this.policy = policy;
        this.audit = audit;
        this.idempotency = idempotency;
        this.accounting = accounting;
    }

    @Transactional
    public Map<String, Object> requestTransfer(
            ActorContext actor,
            UUID sourceLocationId,
            UUID destinationLocationId,
            UUID partId,
            long requestedQty,
            String reason,
            String idempotencyKey
    ) {
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.transfer.request", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        if (sourceLocationId.equals(destinationLocationId)) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Source and destination locations must differ.");
        }
        try {
            StockRules.line(requestedQty);
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, v.code());
        }

        String fingerprint = sha256(sourceLocationId + ":" + destinationLocationId + ":" + partId + ":" + requestedQty);
        var replay = idempotency.checkExistingOrReserve(actor, idempotencyKey, fingerprint);
        if (replay.isPresent()) {
            return Map.of("transferId", replay.get().replace("\"", ""), "status", "IDEMPOTENT_REPLAY");
        }

        UUID transferId = UUID.randomUUID();
        String ref = "TRF-" + System.currentTimeMillis();

        jdbc.sql("""
            INSERT INTO auto_inventory.stock_transfer
                (id, reference, source_location_id, destination_location_id, requester_id, status, reason, version)
            VALUES
                (:id, :ref, :src, :dst, :req, 'SUBMITTED', :reason, 1)
            """)
            .param("id", transferId)
            .param("ref", ref)
            .param("src", sourceLocationId)
            .param("dst", destinationLocationId)
            .param("req", actor.principalId())
            .param("reason", reason == null || reason.isBlank() ? "Replenishment request" : reason)
            .update();

        jdbc.sql("""
            INSERT INTO auto_inventory.stock_transfer_line
                (id, transfer_id, part_id, requested_qty, approved_qty, dispatched_qty, version)
            VALUES
                (:lineId, :transferId, :partId, :qty, 0, 0, 1)
            """)
            .param("lineId", UUID.randomUUID())
            .param("transferId", transferId)
            .param("partId", partId)
            .param("qty", requestedQty)
            .update();

        idempotency.recordResponse(actor, idempotencyKey, fingerprint, 201, "\"" + transferId + "\"");
        audit.recordDecision(actor, "auto.transfer.request", transferId.toString(), "ALLOW", "TRANSFER_SUBMITTED", corrId, ref);
        return Map.of("transferId", transferId, "reference", ref, "status", "SUBMITTED", "version", 1);
    }

    @Transactional
    public Map<String, Object> approveAndReserve(
            ActorContext actor,
            UUID transferId,
            long approvedQty,
            long expectedVersion,
            String idempotencyKey
    ) {
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.transfer.approve", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        String fingerprint = sha256("APPROVE:" + transferId + ":" + approvedQty + ":" + expectedVersion);
        var replay = idempotency.checkExistingOrReserve(actor, idempotencyKey, fingerprint);
        if (replay.isPresent()) {
            return Map.of("transferId", transferId, "status", "IDEMPOTENT_REPLAY");
        }

        var row = jdbc.sql("""
            SELECT t.requester_id, t.source_location_id, t.status, t.version,
                   l.id AS line_id, l.part_id, l.requested_qty::bigint AS requested_qty
            FROM auto_inventory.stock_transfer t
            JOIN auto_inventory.stock_transfer_line l ON l.transfer_id = t.id
            WHERE t.id = :id
            FOR UPDATE
            """)
            .param("id", transferId)
            .query().singleRow();

        UUID requesterId = (UUID) row.get("requester_id");
        UUID sourceLocId = (UUID) row.get("source_location_id");
        UUID partId = (UUID) row.get("part_id");
        long requestedQty = ((Number) row.get("requested_qty")).longValue();
        long currentVersion = ((Number) row.get("version")).longValue();
        String status = String.valueOf(row.get("status"));

        try {
            StockRules.distinct(requesterId, actor.principalId(), "SOD_SELF_APPROVAL_BLOCKED");
            StockRules.version(currentVersion, expectedVersion);
            StockRules.state(status, "SUBMITTED");

            StockRules.Balance currentBal = lockLocationBalance(sourceLocId, partId);
            StockRules.Balance nextBal = StockRules.reserve(currentBal, requestedQty, approvedQty);

            persistBucketQty(sourceLocId, partId, "RESERVED", nextBal.reserved());
        } catch (StockRules.Violation v) {
            audit.recordDecision(actor, "auto.transfer.approve", transferId.toString(), "DENY", v.code(), corrId, "{}");
            HttpStatus code = v.code().startsWith("SOD") ? HttpStatus.FORBIDDEN : HttpStatus.CONFLICT;
            throw new ResponseStatusException(code, v.code());
        }

        jdbc.sql("""
            UPDATE auto_inventory.stock_transfer
            SET approver_id = :approver, status = 'APPROVED_RESERVED', version = version + 1, updated_at = now()
            WHERE id = :id
            """)
            .param("approver", actor.principalId())
            .param("id", transferId)
            .update();

        jdbc.sql("""
            UPDATE auto_inventory.stock_transfer_line
            SET approved_qty = :approvedQty, version = version + 1
            WHERE transfer_id = :id
            """)
            .param("approvedQty", approvedQty)
            .param("id", transferId)
            .update();

        idempotency.recordResponse(actor, idempotencyKey, fingerprint, 200, "\"" + transferId + "\"");
        audit.recordDecision(actor, "auto.transfer.approve", transferId.toString(), "ALLOW", "APPROVED_AND_RESERVED_" + approvedQty, corrId, "{}");
        return Map.of("transferId", transferId, "status", "APPROVED_RESERVED", "approvedQty", approvedQty, "version", expectedVersion + 1);
    }

    @Transactional
    public Map<String, Object> dispatchTransfer(
            ActorContext actor,
            UUID transferId,
            long expectedVersion,
            String idempotencyKey
    ) {
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.dispatch.execute", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        String fingerprint = sha256("DISPATCH:" + transferId + ":" + expectedVersion);
        var replay = idempotency.checkExistingOrReserve(actor, idempotencyKey, fingerprint);
        if (replay.isPresent()) {
            return Map.of("transferId", transferId, "status", "IDEMPOTENT_REPLAY");
        }

        var row = jdbc.sql("""
            SELECT t.source_location_id, t.status, t.version, l.part_id, l.approved_qty::bigint AS approved_qty
            FROM auto_inventory.stock_transfer t
            JOIN auto_inventory.stock_transfer_line l ON l.transfer_id = t.id
            WHERE t.id = :id
            FOR UPDATE
            """)
            .param("id", transferId)
            .query().singleRow();

        UUID sourceLocId = (UUID) row.get("source_location_id");
        UUID partId = (UUID) row.get("part_id");
        long approvedQty = ((Number) row.get("approved_qty")).longValue();
        long currentVersion = ((Number) row.get("version")).longValue();

        try {
            StockRules.version(currentVersion, expectedVersion);
            StockRules.state(String.valueOf(row.get("status")), "APPROVED_RESERVED");
            StockRules.Balance bal = lockLocationBalance(sourceLocId, partId);
            StockRules.Balance next = StockRules.dispatchFromReserved(bal, approvedQty);

            persistBucketQty(sourceLocId, partId, "SELLABLE", next.sellable());
            persistBucketQty(sourceLocId, partId, "RESERVED", next.reserved());
            persistBucketQty(sourceLocId, partId, "IN_TRANSIT", next.inTransit());
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, v.code());
        }

        // Record immutable paired stock transaction (no artificial inter-branch revenue!)
        UUID txId = recordStockTransaction(actor, "TRANSFER_DISPATCH", transferId, expectedVersion, "Dispatch to transit", idempotencyKey, fingerprint, corrId);

        jdbc.sql("""
            UPDATE auto_inventory.stock_transfer
            SET dispatcher_id = :dispatcher, status = 'DISPATCHED_IN_TRANSIT', version = version + 1, updated_at = now()
            WHERE id = :id
            """)
            .param("dispatcher", actor.principalId())
            .param("id", transferId)
            .update();

        jdbc.sql("""
            UPDATE auto_inventory.stock_transfer_line
            SET dispatched_qty = approved_qty, version = version + 1
            WHERE transfer_id = :id
            """)
            .param("id", transferId)
            .update();

        idempotency.recordResponse(actor, idempotencyKey, fingerprint, 200, "\"" + txId + "\"");
        audit.recordDecision(actor, "auto.dispatch.execute", transferId.toString(), "ALLOW", "DISPATCHED_IN_TRANSIT", corrId, txId.toString());
        return Map.of("transferId", transferId, "transactionId", txId, "status", "DISPATCHED_IN_TRANSIT", "version", expectedVersion + 1);
    }

    @Transactional
    public Map<String, Object> confirmReceipt(
            ActorContext actor,
            UUID transferId,
            long goodQty,
            long damagedQty,
            long missingQty,
            long expectedVersion,
            String evidenceNote,
            String idempotencyKey
    ) {
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.receipt.confirm", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        String fingerprint = sha256("RECEIPT:" + transferId + ":" + goodQty + ":" + damagedQty + ":" + missingQty + ":" + expectedVersion);
        var replay = idempotency.checkExistingOrReserve(actor, idempotencyKey, fingerprint);
        if (replay.isPresent()) {
            return Map.of("transferId", transferId, "status", "IDEMPOTENT_REPLAY");
        }

        var row = jdbc.sql("""
            SELECT t.source_location_id, t.destination_location_id, t.dispatcher_id, t.status, t.version,
                   l.part_id, l.dispatched_qty::bigint AS dispatched_qty
            FROM auto_inventory.stock_transfer t
            JOIN auto_inventory.stock_transfer_line l ON l.transfer_id = t.id
            WHERE t.id = :id
            FOR UPDATE
            """)
            .param("id", transferId)
            .query().singleRow();

        UUID sourceLocId = (UUID) row.get("source_location_id");
        UUID destLocId = (UUID) row.get("destination_location_id");
        UUID dispatcherId = (UUID) row.get("dispatcher_id");
        UUID partId = (UUID) row.get("part_id");
        long dispatchedQty = ((Number) row.get("dispatched_qty")).longValue();
        long currentVersion = ((Number) row.get("version")).longValue();

        try {
            StockRules.distinct(dispatcherId, actor.principalId(), "SOD_SELF_RECEIPT_BLOCKED");
            StockRules.version(currentVersion, expectedVersion);
            StockRules.state(String.valueOf(row.get("status")), "DISPATCHED_IN_TRANSIT");

            // Lock locations in deterministic UUID order to prevent deadlocks
            UUID firstLoc = sourceLocId.compareTo(destLocId) <= 0 ? sourceLocId : destLocId;
            UUID secondLoc = firstLoc.equals(sourceLocId) ? destLocId : sourceLocId;
            StockRules.Balance firstBal = lockLocationBalance(firstLoc, partId);
            StockRules.Balance secondBal = lockLocationBalance(secondLoc, partId);
            StockRules.Balance srcBal = firstLoc.equals(sourceLocId) ? firstBal : secondBal;
            StockRules.Balance dstBal = firstLoc.equals(destLocId) ? firstBal : secondBal;

            StockRules.Balance nextDst = StockRules.receiveAtDestination(dstBal, dispatchedQty, new StockRules.Receipt(goodQty, damagedQty, missingQty));

            persistBucketQty(sourceLocId, partId, "IN_TRANSIT", Math.max(0L, srcBal.inTransit() - dispatchedQty));
            persistBucketQty(destLocId, partId, "SELLABLE", nextDst.sellable());
            persistBucketQty(destLocId, partId, "QUARANTINE", nextDst.quarantine());
        } catch (StockRules.Violation v) {
            audit.recordDecision(actor, "auto.receipt.confirm", transferId.toString(), "DENY", v.code(), corrId, "{}");
            HttpStatus code = v.code().startsWith("SOD") ? HttpStatus.FORBIDDEN : HttpStatus.UNPROCESSABLE_ENTITY;
            throw new ResponseStatusException(code, v.code());
        }

        boolean hasDiscrepancy = damagedQty > 0 || missingQty > 0;
        String nextStatus = hasDiscrepancy ? "DISCREPANCY_OPEN" : "RECEIVED_OK";

        UUID txId = recordStockTransaction(actor, "TRANSFER_RECEIPT", transferId, expectedVersion, "Independent receipt confirmation", idempotencyKey, fingerprint, corrId);

        jdbc.sql("""
            UPDATE auto_inventory.stock_transfer
            SET receiver_id = :receiver, status = :status, version = version + 1, updated_at = now()
            WHERE id = :id
            """)
            .param("receiver", actor.principalId())
            .param("status", nextStatus)
            .param("id", transferId)
            .update();

        jdbc.sql("""
            UPDATE auto_inventory.stock_transfer_line
            SET received_good_qty = :good, received_damaged_qty = :damaged, received_missing_qty = :missing, version = version + 1
            WHERE transfer_id = :id
            """)
            .param("good", goodQty)
            .param("damaged", damagedQty)
            .param("missing", missingQty)
            .param("id", transferId)
            .update();

        UUID discrepancyId = null;
        if (hasDiscrepancy) {
            discrepancyId = UUID.randomUUID();
            jdbc.sql("""
                INSERT INTO auto_inventory.stock_discrepancy
                    (id, transfer_id, part_id, dispatched_qty, good_qty, damaged_qty, missing_qty, reported_by, evidence_note, status, version)
                VALUES
                    (:id, :transferId, :partId, :sent, :good, :damaged, :missing, :reportedBy, :note, 'OPEN', 1)
                """)
                .param("id", discrepancyId)
                .param("transferId", transferId)
                .param("partId", partId)
                .param("sent", dispatchedQty)
                .param("good", goodQty)
                .param("damaged", damagedQty)
                .param("missing", missingQty)
                .param("reportedBy", actor.principalId())
                .param("note", evidenceNote == null || evidenceNote.isBlank() ? "Variance noted on independent receipt" : evidenceNote)
                .update();
        }

        idempotency.recordResponse(actor, idempotencyKey, fingerprint, 200, "\"" + txId + "\"");
        audit.recordDecision(actor, "auto.receipt.confirm", transferId.toString(), "ALLOW", nextStatus, corrId, txId.toString());
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("transferId", transferId);
        result.put("transactionId", txId);
        result.put("status", nextStatus);
        result.put("discrepancyId", discrepancyId);
        result.put("version", expectedVersion + 1);
        return result;
    }

    @Transactional
    public Map<String, Object> resolveDiscrepancy(
            ActorContext actor,
            UUID discrepancyId,
            String resolutionAction,
            String branchCode,
            String idempotencyKey
    ) {
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.discrepancy.resolve", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        var row = jdbc.sql("""
            SELECT d.transfer_id, d.part_id, d.reported_by, d.damaged_qty::bigint AS damaged_qty,
                   d.missing_qty::bigint AS missing_qty, d.status, COALESCE(c.moving_avg_cost, 0)::bigint AS avg_cost
            FROM auto_inventory.stock_discrepancy d
            LEFT JOIN auto_inventory.sku_cost c ON c.part_id = d.part_id
            WHERE d.id = :id
            FOR UPDATE
            """)
            .param("id", discrepancyId)
            .query().singleRow();

        UUID reportedBy = (UUID) row.get("reported_by");
        UUID transferId = (UUID) row.get("transfer_id");
        long lossQty = ((Number) row.get("damaged_qty")).longValue() + ((Number) row.get("missing_qty")).longValue();
        long avgCost = Math.max(0L, ((Number) row.get("avg_cost")).longValue());

        try {
            StockRules.distinct(reportedBy, actor.principalId(), "SOD_DISCREPANCY_SELF_RESOLVE_BLOCKED");
            StockRules.state(String.valueOf(row.get("status")), "OPEN");
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, v.code());
        }

        UUID glJournalId = null;
        if ("WRITE_OFF_LOSS".equals(resolutionAction) && lossQty > 0 && avgCost > 0) {
            long lossXaf = Math.multiplyExact(lossQty, avgCost);
            glJournalId = accounting.postBalancedJournal(
                actor,
                "LOSS-" + discrepancyId.toString().substring(0, 8).toUpperCase(),
                "Approved transfer discrepancy write-off (" + lossQty + " units)",
                List.of(
                    new AccountingPostingService.JournalLine("658200", lossXaf, 0L, branchCode),
                    new AccountingPostingService.JournalLine("311100", 0L, lossXaf, branchCode)
                )
            );
        }

        jdbc.sql("""
            UPDATE auto_inventory.stock_discrepancy
            SET resolution_action = :action, resolved_by = :resolver, status = 'RESOLVED', version = version + 1, updated_at = now()
            WHERE id = :id
            """)
            .param("action", resolutionAction)
            .param("resolver", actor.principalId())
            .param("id", discrepancyId)
            .update();

        jdbc.sql("UPDATE auto_inventory.stock_transfer SET status = 'RESOLVED_CLOSED', version = version + 1, updated_at = now() WHERE id = :tid")
            .param("tid", transferId)
            .update();

        audit.recordDecision(actor, "auto.discrepancy.resolve", discrepancyId.toString(), "ALLOW", resolutionAction, corrId, String.valueOf(glJournalId));
        return Map.of("discrepancyId", discrepancyId, "status", "RESOLVED", "resolutionAction", resolutionAction, "glJournalId", String.valueOf(glJournalId));
    }

    private StockRules.Balance lockLocationBalance(UUID locationId, UUID partId) {
        var rows = jdbc.sql("""
            SELECT b.bucket_type, COALESCE(sb.quantity, 0)::bigint AS qty
            FROM auto_inventory.stock_bucket b
            LEFT JOIN auto_inventory.stock_balance sb ON sb.bucket_id = b.id
            WHERE b.location_id = :loc AND b.part_id = :part
            FOR UPDATE
            """)
            .param("loc", locationId)
            .param("part", partId)
            .query().listOfRows();

        long sellable = 0, reserved = 0, inTransit = 0, quarantine = 0, damaged = 0, offline = 0;
        for (Map<String, Object> r : rows) {
            long q = ((Number) r.get("qty")).longValue();
            switch (String.valueOf(r.get("bucket_type"))) {
                case "SELLABLE" -> sellable += q;
                case "RESERVED" -> reserved += q;
                case "IN_TRANSIT" -> inTransit += q;
                case "QUARANTINE" -> quarantine += q;
                case "DAMAGED" -> damaged += q;
                case "OFFLINE_ALLOCATED" -> offline += q;
                default -> {}
            }
        }
        return new StockRules.Balance(sellable, reserved, inTransit, quarantine, damaged, offline);
    }

    private void persistBucketQty(UUID locationId, UUID partId, String bucketType, long newQty) {
        UUID bucketId = jdbc.sql("""
            SELECT id FROM auto_inventory.stock_bucket
            WHERE location_id = :loc AND part_id = :part AND bucket_type = :bt AND bin_id IS NULL
            LIMIT 1
            """)
            .param("loc", locationId)
            .param("part", partId)
            .param("bt", bucketType)
            .query(UUID.class)
            .optional()
            .orElseGet(() -> {
                UUID id = UUID.randomUUID();
                jdbc.sql("""
                    INSERT INTO auto_inventory.stock_bucket (id, location_id, part_id, condition, bucket_type)
                    VALUES (:id, :loc, :part, 'NEW', :bt)
                    """)
                    .param("id", id)
                    .param("loc", locationId)
                    .param("part", partId)
                    .param("bt", bucketType)
                    .update();
                return id;
            });

        jdbc.sql("""
            INSERT INTO auto_inventory.stock_balance (bucket_id, quantity, version, updated_at)
            VALUES (:bid, :qty, 1, now())
            ON CONFLICT (bucket_id) DO UPDATE SET quantity = :qty, version = auto_inventory.stock_balance.version + 1, updated_at = now()
            """)
            .param("bid", bucketId)
            .param("qty", newQty)
            .update();
    }

    private UUID recordStockTransaction(
            ActorContext actor,
            String docType,
            UUID docId,
            long docVersion,
            String reason,
            String idempotencyKey,
            String fingerprint,
            UUID corrId
    ) {
        UUID txId = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO auto_inventory.stock_transaction
                (id, document_type, document_id, document_version, reason, actor_id, idempotency_key, request_fingerprint, correlation_id)
            VALUES
                (:id, :dt, :did, :ver, :reason, :actor, :idem, :fp, :corr)
            """)
            .param("id", txId)
            .param("dt", docType)
            .param("did", docId)
            .param("ver", docVersion)
            .param("reason", reason)
            .param("actor", actor.principalId())
            .param("idem", idempotencyKey)
            .param("fp", fingerprint)
            .param("corr", corrId)
            .update();
        return txId;
    }

    private static String sha256(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : hash) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}

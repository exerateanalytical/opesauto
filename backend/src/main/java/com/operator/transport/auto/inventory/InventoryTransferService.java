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

        // Record immutable paired stock transaction + entries (no artificial inter-branch revenue!)
        UUID txId = recordStockTransaction(actor, "TRANSFER_DISPATCH", transferId, expectedVersion, "Dispatch to transit", idempotencyKey, fingerprint, corrId);
        UUID resBucket = persistBucketQty(sourceLocId, partId, "RESERVED", Math.max(0L, lockLocationBalance(sourceLocId, partId).reserved()));
        UUID trBucket = persistBucketQty(sourceLocId, partId, "IN_TRANSIT", lockLocationBalance(sourceLocId, partId).inTransit());
        recordStockEntry(txId, partId, resBucket, -approvedQty, 0L);
        recordStockEntry(txId, partId, trBucket, approvedQty, 0L);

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
        if (goodQty > 0) {
            UUID dstSell = persistBucketQty(destLocId, partId, "SELLABLE", lockLocationBalance(destLocId, partId).sellable());
            recordStockEntry(txId, partId, dstSell, goodQty, 0L);
        }
        if (damagedQty > 0) {
            UUID dstQuar = persistBucketQty(destLocId, partId, "QUARANTINE", lockLocationBalance(destLocId, partId).quarantine());
            recordStockEntry(txId, partId, dstQuar, damagedQty, 0L);
        }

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

        String fingerprint = sha256("RESOLVE:" + discrepancyId + ":" + resolutionAction);
        var replay = idempotency.checkExistingOrReserve(actor, idempotencyKey, fingerprint);
        if (replay.isPresent()) {
            return Map.of("discrepancyId", discrepancyId, "status", "IDEMPOTENT_REPLAY");
        }

        var row = jdbc.sql("""
            SELECT d.transfer_id, d.part_id, d.reported_by, d.damaged_qty::bigint AS damaged_qty,
                   d.missing_qty::bigint AS missing_qty, d.status,
                   t.source_location_id, t.destination_location_id,
                   COALESCE(c.moving_avg_cost, 0)::bigint AS avg_cost,
                   b.code AS dest_branch_code
            FROM auto_inventory.stock_discrepancy d
            JOIN auto_inventory.stock_transfer t ON t.id = d.transfer_id
            JOIN auto_org.location l ON l.id = t.destination_location_id
            JOIN branches.branch b ON b.id = l.branch_id
            LEFT JOIN auto_inventory.sku_cost c ON c.part_id = d.part_id
            WHERE d.id = :id
            FOR UPDATE OF d
            """)
            .param("id", discrepancyId)
            .query().singleRow();

        UUID reportedBy = (UUID) row.get("reported_by");
        UUID transferId = (UUID) row.get("transfer_id");
        UUID partId = (UUID) row.get("part_id");
        UUID srcLocId = (UUID) row.get("source_location_id");
        UUID dstLocId = (UUID) row.get("destination_location_id");
        long damagedQty = ((Number) row.get("damaged_qty")).longValue();
        long missingQty = ((Number) row.get("missing_qty")).longValue();
        long lossQty = damagedQty + missingQty;
        long avgCost = Math.max(0L, ((Number) row.get("avg_cost")).longValue());
        String effectiveBranch = String.valueOf(row.get("dest_branch_code"));

        try {
            StockRules.distinct(reportedBy, actor.principalId(), "SOD_DISCREPANCY_SELF_RESOLVE_BLOCKED");
            StockRules.state(String.valueOf(row.get("status")), "OPEN");
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, v.code());
        }

        StockRules.Balance dstBal = lockLocationBalance(dstLocId, partId);
        StockRules.Balance srcBal = lockLocationBalance(srcLocId, partId);
        UUID txId = recordStockTransaction(actor, "DISCREPANCY_RESOLUTION", discrepancyId, 1L, "Discrepancy " + resolutionAction, idempotencyKey, fingerprint, corrId);

        UUID glJournalId = null;
        if ("WRITE_OFF_LOSS".equals(resolutionAction)) {
            if (damagedQty > 0) {
                long nextQuar = Math.max(0L, dstBal.quarantine() - damagedQty);
                UUID qBucket = persistBucketQty(dstLocId, partId, "QUARANTINE", nextQuar);
                recordStockEntry(txId, partId, qBucket, -damagedQty, avgCost);
            }
            if (lossQty > 0 && avgCost > 0) {
                long lossXaf = Math.multiplyExact(lossQty, avgCost);
                glJournalId = accounting.postDomainBalancedJournal(
                    actor,
                    "LOSS-" + discrepancyId.toString().substring(0, 8).toUpperCase(),
                    "Approved transfer discrepancy write-off (" + lossQty + " units)",
                    List.of(
                        new AccountingPostingService.JournalLine("658200", lossXaf, 0L, effectiveBranch),
                        new AccountingPostingService.JournalLine("311100", 0L, lossXaf, effectiveBranch)
                    )
                );
            }
        } else if ("RETURN_TO_SOURCE".equals(resolutionAction) && damagedQty > 0) {
            long nextQuar = Math.max(0L, dstBal.quarantine() - damagedQty);
            UUID dstQ = persistBucketQty(dstLocId, partId, "QUARANTINE", nextQuar);
            UUID srcQ = persistBucketQty(srcLocId, partId, "QUARANTINE", srcBal.quarantine() + damagedQty);
            recordStockEntry(txId, partId, dstQ, -damagedQty, avgCost);
            recordStockEntry(txId, partId, srcQ, damagedQty, avgCost);
        } else if ("RECOVERED_LATE".equals(resolutionAction) && lossQty > 0) {
            long nextQuar = Math.max(0L, dstBal.quarantine() - damagedQty);
            UUID dstQ = persistBucketQty(dstLocId, partId, "QUARANTINE", nextQuar);
            UUID dstSell = persistBucketQty(dstLocId, partId, "SELLABLE", dstBal.sellable() + lossQty);
            if (damagedQty > 0) recordStockEntry(txId, partId, dstQ, -damagedQty, avgCost);
            recordStockEntry(txId, partId, dstSell, lossQty, avgCost);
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

        idempotency.recordResponse(actor, idempotencyKey, fingerprint, 200, "\"" + discrepancyId + "\"");
        audit.recordDecision(actor, "auto.discrepancy.resolve", discrepancyId.toString(), "ALLOW", resolutionAction, corrId, String.valueOf(glJournalId));
        return Map.of("discrepancyId", discrepancyId, "status", "RESOLVED", "resolutionAction", resolutionAction, "glJournalId", String.valueOf(glJournalId));
    }

    private boolean requireInventoryReadScope(ActorContext actor) {
        UUID corrId = UUID.randomUUID();
        var networkDecision = policy.decide(actor, "auto.inventory.read-network", actor.scopeId(), null, false, corrId);
        if (networkDecision.allowed()) {
            return true;
        }
        var localDecision = policy.decide(actor, "auto.inventory.read-local", actor.scopeId(), null, false, corrId);
        if (!localDecision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, localDecision.safeReason());
        }
        return false;
    }

    public List<Map<String, Object>> listBalances(ActorContext actor, String locationCode, String search) {
        boolean hasNetworkAccess = requireInventoryReadScope(actor);
        String loc = hasNetworkAccess
                ? (locationCode == null ? "" : locationCode.trim())
                : (actor.scopeId() == null ? "" : actor.scopeId().trim());
        String q = search == null ? "" : search.trim().toLowerCase();
        return jdbc.sql("""
            SELECT p.id AS part_id, p.sku, p.name_fr, p.brand, p.category,
                   l.id AS location_id, l.code AS location_code, l.location_type,
                   COALESCE(c.moving_avg_cost, 0)::bigint AS moving_avg_cost_xaf,
                   COALESCE(SUM(CASE WHEN b.bucket_type = 'SELLABLE' THEN sb.quantity ELSE 0 END), 0)::bigint AS sellable,
                   COALESCE(SUM(CASE WHEN b.bucket_type = 'RESERVED' THEN sb.quantity ELSE 0 END), 0)::bigint AS reserved,
                   COALESCE(SUM(CASE WHEN b.bucket_type = 'IN_TRANSIT' THEN sb.quantity ELSE 0 END), 0)::bigint AS in_transit,
                   COALESCE(SUM(CASE WHEN b.bucket_type = 'QUARANTINE' THEN sb.quantity ELSE 0 END), 0)::bigint AS quarantine,
                   COALESCE(SUM(CASE WHEN b.bucket_type = 'DAMAGED' THEN sb.quantity ELSE 0 END), 0)::bigint AS damaged,
                   COALESCE(SUM(CASE WHEN b.bucket_type = 'OFFLINE_ALLOCATED' THEN sb.quantity ELSE 0 END), 0)::bigint AS offline_allocated
            FROM auto_inventory.stock_bucket b
            JOIN auto_catalog.part p ON p.id = b.part_id
            JOIN auto_org.location l ON l.id = b.location_id
            LEFT JOIN auto_inventory.stock_balance sb ON sb.bucket_id = b.id
            LEFT JOIN auto_inventory.sku_cost c ON c.part_id = p.id
            WHERE (:loc = '' OR l.code = :loc)
              AND (:q = '' OR LOWER(p.sku) LIKE '%' || :q || '%' OR LOWER(p.name_fr) LIKE '%' || :q || '%' OR LOWER(p.brand) LIKE '%' || :q || '%')
            GROUP BY p.id, p.sku, p.name_fr, p.brand, p.category, l.id, l.code, l.location_type, c.moving_avg_cost
            ORDER BY l.code, p.sku
            LIMIT 250
            """)
            .param("loc", loc)
            .param("q", q)
            .query().listOfRows();
    }

    public List<Map<String, Object>> listTransfers(ActorContext actor) {
        boolean hasNetworkAccess = requireInventoryReadScope(actor);
        String scopedLoc = actor.scopeId() == null ? "" : actor.scopeId().trim();
        return jdbc.sql("""
            SELECT t.id, t.reference, sl.code AS source_location_code, dl.code AS destination_location_code,
                   p.sku, p.name_fr, l.requested_qty::bigint AS requested_qty, l.approved_qty::bigint AS approved_qty,
                   l.dispatched_qty::bigint AS dispatched_qty, l.received_good_qty::bigint AS received_good_qty,
                   l.received_damaged_qty::bigint AS received_damaged_qty, l.received_missing_qty::bigint AS received_missing_qty,
                   t.status, t.reason, t.version, t.created_at
            FROM auto_inventory.stock_transfer t
            JOIN auto_org.location sl ON sl.id = t.source_location_id
            JOIN auto_org.location dl ON dl.id = t.destination_location_id
            JOIN auto_inventory.stock_transfer_line l ON l.transfer_id = t.id
            JOIN auto_catalog.part p ON p.id = l.part_id
            WHERE (:hasNetworkAccess = TRUE OR sl.code = :scopedLoc OR dl.code = :scopedLoc)
            ORDER BY t.created_at DESC
            LIMIT 100
            """)
            .param("hasNetworkAccess", hasNetworkAccess)
            .param("scopedLoc", scopedLoc)
            .query().listOfRows();
    }

    public List<Map<String, Object>> listDiscrepancies(ActorContext actor) {
        boolean hasNetworkAccess = requireInventoryReadScope(actor);
        String scopedLoc = actor.scopeId() == null ? "" : actor.scopeId().trim();
        return jdbc.sql("""
            SELECT d.id, d.transfer_id, t.reference AS transfer_reference, p.sku, p.name_fr,
                   d.dispatched_qty::bigint AS dispatched_qty, d.good_qty::bigint AS good_qty,
                   d.damaged_qty::bigint AS damaged_qty, d.missing_qty::bigint AS missing_qty,
                   d.evidence_note, d.resolution_action, d.status, d.created_at
            FROM auto_inventory.stock_discrepancy d
            JOIN auto_inventory.stock_transfer t ON t.id = d.transfer_id
            JOIN auto_org.location sl ON sl.id = t.source_location_id
            JOIN auto_org.location dl ON dl.id = t.destination_location_id
            JOIN auto_catalog.part p ON p.id = d.part_id
            WHERE (:hasNetworkAccess = TRUE OR sl.code = :scopedLoc OR dl.code = :scopedLoc)
            ORDER BY d.created_at DESC
            LIMIT 100
            """)
            .param("hasNetworkAccess", hasNetworkAccess)
            .param("scopedLoc", scopedLoc)
            .query().listOfRows();
    }

    public List<Map<String, Object>> listMovements(ActorContext actor) {
        boolean hasNetworkAccess = requireInventoryReadScope(actor);
        String scopedLoc = actor.scopeId() == null ? "" : actor.scopeId().trim();
        return jdbc.sql("""
            SELECT st.id, st.document_type, st.document_id, st.reason, st.actor_id, st.occurred_at,
                   p.sku, l.code AS location_code, b.bucket_type,
                   se.signed_qty_base::bigint AS signed_qty, se.unit_cost_snapshot::bigint AS unit_cost_xaf
            FROM auto_inventory.stock_transaction st
            JOIN auto_inventory.stock_entry se ON se.transaction_id = st.id
            JOIN auto_catalog.part p ON p.id = se.part_id
            JOIN auto_inventory.stock_bucket b ON b.id = se.bucket_id
            JOIN auto_org.location l ON l.id = b.location_id
            WHERE (:hasNetworkAccess = TRUE OR l.code = :scopedLoc)
            ORDER BY st.occurred_at DESC
            LIMIT 150
            """)
            .param("hasNetworkAccess", hasNetworkAccess)
            .param("scopedLoc", scopedLoc)
            .query().listOfRows();
    }

    public List<Map<String, Object>> listStocktakes(ActorContext actor) {
        boolean hasNetworkAccess = requireInventoryReadScope(actor);
        String scopedLoc = actor.scopeId() == null ? "" : actor.scopeId().trim();
        return jdbc.sql("""
            SELECT sc.id, sc.reference, l.code AS location_code, sc.status, sc.blind_mode, sc.version, sc.created_at,
                   p.sku, scl.physical_counted_qty::bigint AS physical_counted_qty,
                   CASE WHEN sc.blind_mode = TRUE AND sc.status IN ('COUNTING', 'SUBMITTED') THEN NULL ELSE scl.system_snapshot_qty::bigint END AS system_snapshot_qty,
                   CASE WHEN sc.blind_mode = TRUE AND sc.status IN ('COUNTING', 'SUBMITTED') THEN NULL ELSE scl.delta_qty::bigint END AS delta_qty
            FROM auto_inventory.stock_count sc
            JOIN auto_org.location l ON l.id = sc.location_id
            JOIN auto_inventory.stock_count_line scl ON scl.count_id = sc.id
            JOIN auto_catalog.part p ON p.id = scl.part_id
            WHERE (:hasNetworkAccess = TRUE OR l.code = :scopedLoc)
            ORDER BY sc.created_at DESC
            LIMIT 100
            """)
            .param("hasNetworkAccess", hasNetworkAccess)
            .param("scopedLoc", scopedLoc)
            .query().listOfRows();
    }

    @Transactional
    public Map<String, Object> submitBlindStocktake(ActorContext actor, UUID locationId, UUID partId, long physicalQty) {
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.stocktake.count", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        if (physicalQty < 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Physical count cannot be negative.");
        }
        StockRules.Balance bal = lockLocationBalance(locationId, partId);
        UUID countId = UUID.randomUUID();
        String ref = "CNT-" + countId.toString().substring(0, 8).toUpperCase();
        jdbc.sql("""
            INSERT INTO auto_inventory.stock_count (id, reference, location_id, counted_by, status, blind_mode, version)
            VALUES (:id, :ref, :loc, :actor, 'SUBMITTED', TRUE, 1)
            """)
            .param("id", countId).param("ref", ref).param("loc", locationId).param("actor", actor.principalId())
            .update();
        jdbc.sql("""
            INSERT INTO auto_inventory.stock_count_line (id, count_id, part_id, system_snapshot_qty, physical_counted_qty)
            VALUES (:lid, :cid, :pid, :sysQty, :physQty)
            """)
            .param("lid", UUID.randomUUID()).param("cid", countId).param("pid", partId)
            .param("sysQty", bal.sellable()).param("physQty", physicalQty)
            .update();
        audit.recordDecision(actor, "auto.stocktake.count", countId.toString(), "ALLOW", "BLIND_COUNT_SUBMITTED", corrId, ref);
        return Map.of("countId", countId, "reference", ref, "status", "SUBMITTED", "blindMode", true);
    }

    @Transactional
    public Map<String, Object> approveStocktake(ActorContext actor, UUID countId) {
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.stocktake.approve", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        var row = jdbc.sql("""
            SELECT sc.counted_by, sc.location_id, sc.status, scl.part_id,
                   scl.physical_counted_qty::bigint AS physical_qty, scl.system_snapshot_qty::bigint AS system_qty,
                   b.code AS branch_code, COALESCE(c.moving_avg_cost, 0)::bigint AS avg_cost
            FROM auto_inventory.stock_count sc
            JOIN auto_inventory.stock_count_line scl ON scl.count_id = sc.id
            JOIN auto_org.location l ON l.id = sc.location_id
            JOIN branches.branch b ON b.id = l.branch_id
            LEFT JOIN auto_inventory.sku_cost c ON c.part_id = scl.part_id
            WHERE sc.id = :id
            FOR UPDATE OF sc
            """).param("id", countId).query().singleRow();

        UUID countedBy = (UUID) row.get("counted_by");
        try {
            StockRules.distinct(countedBy, actor.principalId(), "SOD_COUNTER_CANNOT_SELF_APPROVE_STOCKTAKE");
            StockRules.state(String.valueOf(row.get("status")), "SUBMITTED");
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, v.code());
        }
        UUID locId = (UUID) row.get("location_id");
        UUID partId = (UUID) row.get("part_id");
        long physicalQty = ((Number) row.get("physical_qty")).longValue();
        StockRules.Balance current = lockLocationBalance(locId, partId);
        long delta = physicalQty - current.sellable();
        if (physicalQty < current.reserved() + current.offlineAllocated()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Physical count below reserved/offline-allocated stock.");
        }
        if (delta != 0) {
            UUID bucketId = persistBucketQty(locId, partId, "SELLABLE", physicalQty);
            UUID txId = recordStockTransaction(actor, "STOCKTAKE_ADJUSTMENT", countId, 1L, "Approved blind stocktake adjustment", "STK-" + countId, sha256("STK:" + countId), corrId);
            long avgCost = Math.max(0L, ((Number) row.get("avg_cost")).longValue());
            recordStockEntry(txId, partId, bucketId, delta, avgCost);
            if (delta < 0 && avgCost > 0) {
                long lossXaf = Math.multiplyExact(Math.abs(delta), avgCost);
                String branchCode = String.valueOf(row.get("branch_code"));
                accounting.postDomainBalancedJournal(actor, "STK-" + countId.toString().substring(0, 8).toUpperCase(),
                    "Stocktake variance write-off",
                    List.of(
                        new AccountingPostingService.JournalLine("658200", lossXaf, 0L, branchCode),
                        new AccountingPostingService.JournalLine("311100", 0L, lossXaf, branchCode)
                    ));
            }
        }
        jdbc.sql("UPDATE auto_inventory.stock_count SET status = 'APPROVED_POSTED', approved_by = :approver, version = version + 1 WHERE id = :id")
            .param("approver", actor.principalId()).param("id", countId).update();
        audit.recordDecision(actor, "auto.stocktake.approve", countId.toString(), "ALLOW", "STOCKTAKE_APPROVED_DELTA_" + delta, corrId, "{}");
        return Map.of("countId", countId, "status", "APPROVED_POSTED", "delta", delta);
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

    private UUID persistBucketQty(UUID locationId, UUID partId, String bucketType, long newQty) {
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
        return bucketId;
    }

    private void recordStockEntry(UUID txId, UUID partId, UUID bucketId, long signedQty, long unitCost) {
        if (signedQty == 0) return;
        UUID entryId = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO auto_inventory.stock_entry (id, transaction_id, part_id, bucket_id, signed_qty_base, unit_cost_snapshot)
            VALUES (:id, :txId, :partId, :bucketId, :qty, :cost)
            """)
            .param("id", entryId)
            .param("txId", txId)
            .param("partId", partId)
            .param("bucketId", bucketId)
            .param("qty", signedQty)
            .param("cost", unitCost)
            .update();
        jdbc.sql("UPDATE auto_inventory.stock_balance SET last_entry_id = :eid WHERE bucket_id = :bid")
            .param("eid", entryId)
            .param("bid", bucketId)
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

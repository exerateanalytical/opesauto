package com.operator.transport.auto.procurement;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ActorContextResolver;
import com.operator.transport.authorization.PolicyDecisionEngine;
import com.operator.transport.auto.inventory.StockRules;
import com.operator.transport.finance.AccountingPostingService;
import com.operator.transport.platform.IdempotencyService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * OPES AUTO Procurement, Goods Receiving (GRN), 3-Way Supplier AP Matching & Replenishment Controller (M09, M10, M18, M19).
 */
@RestController
@RequestMapping("/api/v1/auto/procurement")
public class AutoProcurementAndPayablesController {

    private final ActorContextResolver actorResolver;
    private final PolicyDecisionEngine policy;
    private final AuditChainService audit;
    private final IdempotencyService idempotency;
    private final AccountingPostingService accounting;
    private final JdbcClient jdbc;

    public AutoProcurementAndPayablesController(
            ActorContextResolver actorResolver,
            PolicyDecisionEngine policy,
            AuditChainService audit,
            IdempotencyService idempotency,
            AccountingPostingService accounting,
            JdbcClient jdbc
    ) {
        this.actorResolver = actorResolver;
        this.policy = policy;
        this.audit = audit;
        this.idempotency = idempotency;
        this.accounting = accounting;
        this.jdbc = jdbc;
    }

    @GetMapping("/suppliers")
    public List<Map<String, Object>> listSuppliers(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.org.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return jdbc.sql("""
            SELECT id, code, name, niu, currency, payment_terms_days, active, created_at
            FROM auto_commerce.supplier
            ORDER BY code
            """).query().listOfRows();
    }

    @PostMapping("/suppliers")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> createSupplier(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.procurement.draft", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        String code = String.valueOf(body.getOrDefault("code", "")).trim().toUpperCase();
        String name = String.valueOf(body.getOrDefault("name", "")).trim();
        if (code.isBlank() || name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Supplier code and name are required.");
        }
        UUID id = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO auto_commerce.supplier (id, code, name, niu, currency, payment_terms_days, active)
            VALUES (:id, :code, :name, :niu, 'XAF', :terms, TRUE)
            """)
            .param("id", id)
            .param("code", code)
            .param("name", name)
            .param("niu", String.valueOf(body.getOrDefault("niu", "")))
            .param("terms", Integer.parseInt(String.valueOf(body.getOrDefault("paymentTermsDays", 30))))
            .update();
        audit.recordDecision(actor, "auto.procurement.draft", id.toString(), "ALLOW", "SUPPLIER_CREATED", corrId, code);
        return Map.of("supplierId", id, "code", code, "name", name);
    }

    @GetMapping("/purchase-orders")
    public List<Map<String, Object>> listPurchaseOrders(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.org.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return jdbc.sql("""
            SELECT po.id, po.po_number, s.code AS supplier_code, s.name AS supplier_name,
                   l.code AS destination_location_code, po.status, po.total_xaf::bigint AS total_xaf,
                   po.version, po.created_at
            FROM auto_commerce.purchase_order po
            JOIN auto_commerce.supplier s ON s.id = po.supplier_id
            JOIN auto_org.location l ON l.id = po.destination_location_id
            ORDER BY po.created_at DESC
            LIMIT 100
            """).query().listOfRows();
    }

    public record PoLineInput(UUID partId, long orderedQty, long unitCostXaf) {}
    public record CreatePoRequest(UUID supplierId, UUID destinationLocationId, long totalXaf, List<PoLineInput> lines) {}

    @PostMapping("/purchase-orders")
    @Transactional
    public Map<String, Object> createDraftPo(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody CreatePoRequest req
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.procurement.draft", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        long computedTotal = req.totalXaf();
        if (req.lines() != null && !req.lines().isEmpty()) {
            computedTotal = 0;
            for (PoLineInput line : req.lines()) {
                if (line.orderedQty() <= 0 || line.unitCostXaf() < 0) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "PO line quantity must be positive.");
                }
                computedTotal += Math.multiplyExact(line.orderedQty(), line.unitCostXaf());
            }
        }
        if (computedTotal <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "PO total amount must be strictly positive.");
        }

        UUID poId = UUID.randomUUID();
        String poNumber = "PO-" + poId.toString().substring(0, 8).toUpperCase();
        jdbc.sql("""
            INSERT INTO auto_commerce.purchase_order (
                id, po_number, supplier_id, destination_location_id, buyer_id, status, total_xaf
            ) VALUES (
                :id, :poNumber, :supplierId, :destLoc, :buyerId, 'SUBMITTED', :totalXaf
            )
            """)
            .param("id", poId)
            .param("poNumber", poNumber)
            .param("supplierId", req.supplierId())
            .param("destLoc", req.destinationLocationId())
            .param("buyerId", actor.principalId())
            .param("totalXaf", computedTotal)
            .update();

        if (req.lines() != null) {
            for (PoLineInput line : req.lines()) {
                jdbc.sql("""
                    INSERT INTO auto_commerce.purchase_order_line
                        (id, purchase_order_id, part_id, ordered_qty, unit_cost_xaf, line_total_xaf)
                    VALUES (:id, :poId, :partId, :qty, :cost, :total)
                    """)
                    .param("id", UUID.randomUUID())
                    .param("poId", poId)
                    .param("partId", line.partId())
                    .param("qty", line.orderedQty())
                    .param("cost", line.unitCostXaf())
                    .param("total", Math.multiplyExact(line.orderedQty(), line.unitCostXaf()))
                    .update();
            }
        }

        audit.recordDecision(actor, "auto.procurement.draft", poId.toString(), "ALLOW", "PO_DRAFT_SUBMITTED", corrId, poNumber);
        return Map.of("poId", poId, "poNumber", poNumber, "status", "SUBMITTED", "totalXaf", computedTotal);
    }

    @PostMapping("/purchase-orders/{poId}/approve")
    @Transactional
    public Map<String, Object> approvePo(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID poId,
            @RequestHeader("If-Match") long expectedVersion
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.procurement.approve", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        var row = jdbc.sql("""
            SELECT buyer_id, status, version
            FROM auto_commerce.purchase_order
            WHERE id = :id
            FOR UPDATE
            """)
            .param("id", poId)
            .query().singleRow();

        UUID buyerId = (UUID) row.get("buyer_id");
        String status = String.valueOf(row.get("status"));
        long version = ((Number) row.get("version")).longValue();

        try {
            StockRules.distinct(buyerId, actor.principalId(), "SOD_BUYER_CANNOT_SELF_APPROVE_PO");
            StockRules.version(version, expectedVersion);
            StockRules.state(status, "SUBMITTED");
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, v.code());
        }

        jdbc.sql("""
            UPDATE auto_commerce.purchase_order
            SET status = 'APPROVED', approver_id = :approver, version = version + 1
            WHERE id = :id
            """)
            .param("approver", actor.principalId())
            .param("id", poId)
            .update();

        audit.recordDecision(actor, "auto.procurement.approve", poId.toString(), "ALLOW", "PO_APPROVED", corrId, "{}");
        return Map.of("poId", poId, "status", "APPROVED", "version", expectedVersion + 1);
    }

    @PostMapping("/purchase-orders/{poId}/receive-grn")
    @Transactional
    public Map<String, Object> receiveGoods(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID poId,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @RequestBody(required = false) Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.procurement.receive", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        var replay = idempotency.checkExistingOrReserve(actor, idempotencyKey, "GRN:" + poId);
        if (replay.isPresent()) {
            return Map.of("poId", poId, "status", "IDEMPOTENT_REPLAY");
        }

        var po = jdbc.sql("""
            SELECT po.po_number, po.supplier_id, po.destination_location_id, po.status, po.total_xaf::bigint AS total_xaf,
                   b.code AS branch_code
            FROM auto_commerce.purchase_order po
            JOIN auto_org.location l ON l.id = po.destination_location_id
            JOIN branches.branch b ON b.id = l.branch_id
            WHERE po.id = :id
            FOR UPDATE OF po
            """)
            .param("id", poId)
            .query().singleRow();

        if (!"APPROVED".equals(String.valueOf(po.get("status"))) && !"PARTIALLY_RECEIVED".equals(String.valueOf(po.get("status")))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only APPROVED or PARTIALLY_RECEIVED purchase orders may be received.");
        }

        UUID destLocId = (UUID) po.get("destination_location_id");
        String branchCode = String.valueOf(po.get("branch_code"));
        long totalReceivedXaf = 0L;
        UUID grnId = UUID.randomUUID();
        String grnNo = "GRN-" + grnId.toString().substring(0, 8).toUpperCase();

        var poLines = jdbc.sql("""
            SELECT id, part_id, ordered_qty::bigint AS ordered_qty, received_qty::bigint AS received_qty,
                   unit_cost_xaf::bigint AS unit_cost_xaf
            FROM auto_commerce.purchase_order_line
            WHERE purchase_order_id = :poId
            FOR UPDATE
            """).param("poId", poId).query().listOfRows();

        long overrideAccepted = body != null && body.get("acceptedQty") != null
            ? Long.parseLong(String.valueOf(body.get("acceptedQty"))) : -1L;
        long overrideRejected = body != null && body.get("rejectedQty") != null
            ? Long.parseLong(String.valueOf(body.get("rejectedQty"))) : 0L;

        UUID txId = UUID.randomUUID();
        boolean txCreated = false;

        if (!poLines.isEmpty()) {
            for (Map<String, Object> line : poLines) {
                UUID lineId = (UUID) line.get("id");
                UUID partId = (UUID) line.get("part_id");
                long remaining = ((Number) line.get("ordered_qty")).longValue() - ((Number) line.get("received_qty")).longValue();
                if (remaining <= 0) continue;
                long acceptQty = overrideAccepted >= 0 ? Math.min(remaining, overrideAccepted) : remaining;
                long rejectQty = Math.min(Math.max(0L, remaining - acceptQty), Math.max(0L, overrideRejected));
                long unitCost = ((Number) line.get("unit_cost_xaf")).longValue();

                if (!txCreated && (acceptQty > 0 || rejectQty > 0)) {
                    jdbc.sql("""
                        INSERT INTO auto_inventory.stock_transaction
                            (id, document_type, document_id, document_version, reason, actor_id, idempotency_key, request_fingerprint, correlation_id)
                        VALUES (:id, 'SUPPLIER_GRN', :did, 1, :reason, :actor, :idem, :fp, :corr)
                        """)
                        .param("id", txId).param("did", grnId).param("reason", "Supplier GRN " + grnNo)
                        .param("actor", actor.principalId()).param("idem", idempotencyKey)
                        .param("fp", sha256("GRN:" + poId + ":" + grnId)).param("corr", corrId).update();
                    txCreated = true;
                }

                if (acceptQty > 0) {
                    incrementBucketAndCost(txId, destLocId, partId, "SELLABLE", acceptQty, unitCost);
                    totalReceivedXaf += Math.multiplyExact(acceptQty, unitCost);
                }
                if (rejectQty > 0) {
                    incrementBucketAndCost(txId, destLocId, partId, "QUARANTINE", rejectQty, unitCost);
                }
                jdbc.sql("UPDATE auto_commerce.purchase_order_line SET received_qty = received_qty + :acc, rejected_qty = rejected_qty + :rej WHERE id = :id")
                    .param("acc", acceptQty).param("rej", rejectQty).param("id", lineId).update();
            }
        } else {
            totalReceivedXaf = ((Number) po.get("total_xaf")).longValue();
        }

        UUID glJournalId = null;
        if (totalReceivedXaf > 0) {
            glJournalId = accounting.postDomainBalancedJournal(
                actor,
                grnNo,
                "OPES AUTO Supplier GRN Inventory Receipt " + po.get("po_number"),
                List.of(
                    new AccountingPostingService.JournalLine("311100", totalReceivedXaf, 0L, branchCode),
                    new AccountingPostingService.JournalLine("401100", 0L, totalReceivedXaf, branchCode)
                )
            );
        }

        jdbc.sql("""
            INSERT INTO auto_commerce.goods_receipt_note (
                id, grn_no, purchase_order_id, location_id, received_by, total_received_xaf, gl_journal_id
            ) VALUES (
                :id, :grnNo, :poId, :locId, :actorId, :totalXaf, :glId
            )
            """)
            .param("id", grnId)
            .param("grnNo", grnNo)
            .param("poId", poId)
            .param("locId", destLocId)
            .param("actorId", actor.principalId())
            .param("totalXaf", totalReceivedXaf)
            .param("glId", glJournalId)
            .update();

        boolean partial = !poLines.isEmpty() && jdbc.sql("""
            SELECT COUNT(*) FROM auto_commerce.purchase_order_line
            WHERE purchase_order_id = :poId AND received_qty < ordered_qty
            """).param("poId", poId).query(Integer.class).single() > 0;
        String nextPoStatus = partial ? "PARTIALLY_RECEIVED" : "RECEIVED";

        jdbc.sql("UPDATE auto_commerce.purchase_order SET status = :st, version = version + 1 WHERE id = :id")
            .param("st", nextPoStatus)
            .param("id", poId)
            .update();

        idempotency.recordResponse(actor, idempotencyKey, "GRN:" + poId, 200, "\"" + grnId + "\"");
        audit.recordDecision(actor, "auto.procurement.receive", grnId.toString(), "ALLOW", "GRN_POSTED_GL", corrId, String.valueOf(glJournalId));
        return Map.of("grnId", grnId, "grnNo", grnNo, "poStatus", nextPoStatus, "totalReceivedXaf", totalReceivedXaf, "glJournalId", String.valueOf(glJournalId));
    }

    @GetMapping("/supplier-invoices")
    public List<Map<String, Object>> listSupplierInvoices(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.org.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return jdbc.sql("""
            SELECT si.id, si.invoice_no, s.name AS supplier_name, po.po_number, grn.grn_no,
                   si.invoice_amount_xaf::bigint AS invoice_amount_xaf, si.status, si.version, si.created_at
            FROM auto_commerce.supplier_invoice si
            JOIN auto_commerce.supplier s ON s.id = si.supplier_id
            JOIN auto_commerce.purchase_order po ON po.id = si.purchase_order_id
            JOIN auto_commerce.goods_receipt_note grn ON grn.id = si.grn_id
            ORDER BY si.created_at DESC
            LIMIT 100
            """).query().listOfRows();
    }

    @PostMapping("/supplier-invoices")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> registerSupplierInvoice(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.procurement.draft", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        UUID poId = UUID.fromString(String.valueOf(body.get("purchaseOrderId")));
        UUID grnId = UUID.fromString(String.valueOf(body.get("grnId")));
        long amountXaf = Long.parseLong(String.valueOf(body.get("invoiceAmountXaf")));
        String invNo = String.valueOf(body.getOrDefault("invoiceNo", "FINV-" + System.currentTimeMillis())).trim();
        UUID supplierId = jdbc.sql("SELECT supplier_id FROM auto_commerce.purchase_order WHERE id = :id")
            .param("id", poId).query(UUID.class).single();
        UUID invId = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO auto_commerce.supplier_invoice
                (id, invoice_no, supplier_id, purchase_order_id, grn_id, invoice_amount_xaf, entered_by, status)
            VALUES (:id, :no, :sup, :po, :grn, :amt, :enteredBy, 'PENDING_MATCH')
            """)
            .param("id", invId).param("no", invNo).param("sup", supplierId).param("po", poId)
            .param("grn", grnId).param("amt", amountXaf).param("enteredBy", actor.principalId()).update();
        audit.recordDecision(actor, "auto.procurement.draft", invId.toString(), "ALLOW", "SUPPLIER_INVOICE_ENTERED", corrId, invNo);
        return Map.of("invoiceId", invId, "invoiceNo", invNo, "status", "PENDING_MATCH");
    }

    @PostMapping("/supplier-invoices/{invoiceId}/match-and-pay")
    @Transactional
    public Map<String, Object> matchAndPaySupplierInvoice(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID invoiceId,
            @RequestHeader("Idempotency-Key") String idempotencyKey
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.ap.match-pay", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        String fp = sha256("AP_MATCH:" + invoiceId);
        var replay = idempotency.checkExistingOrReserve(actor, idempotencyKey, fp);
        if (replay.isPresent()) {
            return Map.of("invoiceId", invoiceId, "status", "IDEMPOTENT_REPLAY");
        }

        var inv = jdbc.sql("""
            SELECT si.invoice_no, si.invoice_amount_xaf::bigint AS invoice_amount_xaf,
                   si.entered_by, si.status, grn.total_received_xaf::bigint AS grn_amount_xaf,
                   b.code AS branch_code
            FROM auto_commerce.supplier_invoice si
            JOIN auto_commerce.goods_receipt_note grn ON grn.id = si.grn_id
            JOIN auto_org.location l ON l.id = grn.location_id
            JOIN branches.branch b ON b.id = l.branch_id
            WHERE si.id = :id
            FOR UPDATE OF si
            """)
            .param("id", invoiceId)
            .query().singleRow();

        UUID enteredBy = (UUID) inv.get("entered_by");
        long invoiceAmount = ((Number) inv.get("invoice_amount_xaf")).longValue();
        long grnAmount = ((Number) inv.get("grn_amount_xaf")).longValue();
        String branchCode = String.valueOf(inv.get("branch_code"));

        try {
            StockRules.distinct(enteredBy, actor.principalId(), "SOD_INVOICE_CREATOR_CANNOT_SELF_APPROVE_PAYMENT");
            StockRules.state(String.valueOf(inv.get("status")), "PENDING_MATCH");
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, v.code());
        }

        if (invoiceAmount != grnAmount) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "3-Way match failed: invoice amount differs from GRN received value.");
        }

        UUID payJournalId = accounting.postDomainBalancedJournal(
            actor,
            "AP-PAY-" + inv.get("invoice_no"),
            "OPES AUTO Supplier AP 3-Way Settlement " + inv.get("invoice_no"),
            List.of(
                new AccountingPostingService.JournalLine("401100", invoiceAmount, 0L, branchCode),
                new AccountingPostingService.JournalLine("521100", 0L, invoiceAmount, branchCode)
            )
        );

        jdbc.sql("""
            UPDATE auto_commerce.supplier_invoice
            SET status = 'PAID', approved_by = :approver, payment_journal_id = :glId, version = version + 1
            WHERE id = :id
            """)
            .param("approver", actor.principalId())
            .param("glId", payJournalId)
            .param("id", invoiceId)
            .update();

        idempotency.recordResponse(actor, idempotencyKey, fp, 200, "\"" + payJournalId + "\"");
        audit.recordDecision(actor, "auto.ap.match-pay", invoiceId.toString(), "ALLOW", "AP_3WAY_MATCH_PAID", corrId, String.valueOf(payJournalId));
        return Map.of("invoiceId", invoiceId, "status", "PAID", "paymentJournalId", String.valueOf(payJournalId));
    }

    @GetMapping("/replenishment/alerts")
    public List<Map<String, Object>> getReplenishmentAlerts(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.replenishment.execute", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        return jdbc.sql("""
            SELECT r.location_id, l.code AS location_code, l.location_type, p.id AS part_id, p.sku, p.name_fr,
                   r.min_qty::bigint AS min_qty, r.max_qty::bigint AS max_qty, r.source_type,
                   COALESCE(SUM(CASE WHEN b.bucket_type IN ('SELLABLE', 'IN_TRANSIT') THEN sb.quantity ELSE 0 END), 0)::bigint AS projected_qty
            FROM auto_inventory.replenishment_rule r
            JOIN auto_org.location l ON l.id = r.location_id
            JOIN auto_catalog.part p ON p.id = r.part_id
            LEFT JOIN auto_inventory.stock_bucket b ON b.location_id = r.location_id AND b.part_id = r.part_id
            LEFT JOIN auto_inventory.stock_balance sb ON sb.bucket_id = b.id
            WHERE r.active = TRUE
            GROUP BY r.location_id, l.code, l.location_type, p.id, p.sku, p.name_fr, r.min_qty, r.max_qty, r.source_type
            HAVING COALESCE(SUM(CASE WHEN b.bucket_type IN ('SELLABLE', 'IN_TRANSIT') THEN sb.quantity ELSE 0 END), 0) < r.min_qty
            ORDER BY l.code, p.sku
            """)
            .query()
            .listOfRows();
    }

    @PostMapping("/replenishment/execute")
    @Transactional
    public Map<String, Object> executeReplenishmentSuggestion(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.replenishment.execute", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        UUID locId = UUID.fromString(String.valueOf(body.get("locationId")));
        UUID partId = UUID.fromString(String.valueOf(body.get("partId")));
        long qty = Long.parseLong(String.valueOf(body.get("suggestedQty")));
        if (qty <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Suggested qty must be positive.");

        String locType = jdbc.sql("SELECT location_type FROM auto_org.location WHERE id = :id").param("id", locId).query(String.class).single();
        if ("SHOP".equals(locType)) {
            UUID wh1Id = jdbc.sql("SELECT id FROM auto_org.location WHERE code = 'WH1' LIMIT 1").query(UUID.class).single();
            UUID trfId = UUID.randomUUID();
            String ref = "TRF-REP-" + trfId.toString().substring(0, 6).toUpperCase();
            jdbc.sql("""
                INSERT INTO auto_inventory.stock_transfer
                    (id, reference, source_location_id, destination_location_id, requester_id, status, reason, version)
                VALUES (:id, :ref, :src, :dst, :req, 'SUBMITTED', 'Replenishment forecast trigger', 1)
                """).param("id", trfId).param("ref", ref).param("src", wh1Id).param("dst", locId).param("req", actor.principalId()).update();
            jdbc.sql("""
                INSERT INTO auto_inventory.stock_transfer_line
                    (id, transfer_id, part_id, requested_qty, approved_qty, dispatched_qty, version)
                VALUES (:lid, :tid, :pid, :qty, 0, 0, 1)
                """).param("lid", UUID.randomUUID()).param("tid", trfId).param("pid", partId).param("qty", qty).update();
            audit.recordDecision(actor, "auto.replenishment.execute", trfId.toString(), "ALLOW", "REPLENISHMENT_TRANSFER_CREATED", corrId, ref);
            return Map.of("action", "TRANSFER_REQUESTED", "id", trfId, "reference", ref);
        }

        UUID supplierId = jdbc.sql("SELECT id FROM auto_commerce.supplier WHERE active = TRUE ORDER BY code LIMIT 1").query(UUID.class).single();
        long unitCost = jdbc.sql("SELECT COALESCE(moving_avg_cost, 10000)::bigint FROM auto_inventory.sku_cost WHERE part_id = :pid")
            .param("pid", partId).query(Long.class).optional().orElse(10000L);
        long total = Math.multiplyExact(qty, Math.max(1L, unitCost));
        UUID poId = UUID.randomUUID();
        String poNo = "PO-REP-" + poId.toString().substring(0, 6).toUpperCase();
        jdbc.sql("""
            INSERT INTO auto_commerce.purchase_order (id, po_number, supplier_id, destination_location_id, buyer_id, status, total_xaf)
            VALUES (:id, :no, :sup, :loc, :buyer, 'SUBMITTED', :total)
            """).param("id", poId).param("no", poNo).param("sup", supplierId).param("loc", locId).param("buyer", actor.principalId()).param("total", total).update();
        jdbc.sql("""
            INSERT INTO auto_commerce.purchase_order_line (id, purchase_order_id, part_id, ordered_qty, unit_cost_xaf, line_total_xaf)
            VALUES (:lid, :poId, :pid, :qty, :cost, :total)
            """).param("lid", UUID.randomUUID()).param("poId", poId).param("pid", partId).param("qty", qty).param("cost", unitCost).param("total", total).update();
        audit.recordDecision(actor, "auto.replenishment.execute", poId.toString(), "ALLOW", "REPLENISHMENT_PO_CREATED", corrId, poNo);
        return Map.of("action", "PO_CREATED", "id", poId, "reference", poNo);
    }

    private void incrementBucketAndCost(UUID txId, UUID locId, UUID partId, String bucketType, long qty, long unitCostXaf) {
        UUID bucketId = jdbc.sql("""
            SELECT id FROM auto_inventory.stock_bucket
            WHERE location_id = :loc AND part_id = :part AND bucket_type = :bt AND bin_id IS NULL
            LIMIT 1
            """).param("loc", locId).param("part", partId).param("bt", bucketType).query(UUID.class).optional()
            .orElseGet(() -> {
                UUID id = UUID.randomUUID();
                jdbc.sql("INSERT INTO auto_inventory.stock_bucket (id, location_id, part_id, condition, bucket_type) VALUES (:id, :loc, :part, 'NEW', :bt)")
                    .param("id", id).param("loc", locId).param("part", partId).param("bt", bucketType).update();
                return id;
            });

        jdbc.sql("""
            INSERT INTO auto_inventory.stock_balance (bucket_id, quantity, version, updated_at)
            VALUES (:bid, :qty, 1, now())
            ON CONFLICT (bucket_id) DO UPDATE SET quantity = auto_inventory.stock_balance.quantity + :qty, version = auto_inventory.stock_balance.version + 1, updated_at = now()
            """).param("bid", bucketId).param("qty", qty).update();

        UUID entryId = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO auto_inventory.stock_entry (id, transaction_id, part_id, bucket_id, signed_qty_base, unit_cost_snapshot)
            VALUES (:id, :txId, :partId, :bucketId, :qty, :cost)
            """).param("id", entryId).param("txId", txId).param("partId", partId).param("bucketId", bucketId).param("qty", qty).param("cost", unitCostXaf).update();
        jdbc.sql("UPDATE auto_inventory.stock_balance SET last_entry_id = :eid WHERE bucket_id = :bid")
            .param("eid", entryId).param("bid", bucketId).update();

        if ("SELLABLE".equals(bucketType) && unitCostXaf >= 0) {
            var costRows = jdbc.sql("SELECT owned_qty::bigint AS owned_qty, total_value_xaf::bigint AS total_value FROM auto_inventory.sku_cost WHERE part_id = :pid FOR UPDATE")
                .param("pid", partId).query().listOfRows();
            if (costRows.isEmpty()) {
                long val = Math.multiplyExact(qty, unitCostXaf);
                jdbc.sql("INSERT INTO auto_inventory.sku_cost (part_id, owned_qty, total_value_xaf, moving_avg_cost, version) VALUES (:pid, :qty, :val, :wac, 1)")
                    .param("pid", partId).param("qty", qty).param("val", val).param("wac", unitCostXaf).update();
            } else {
                long prevQty = ((Number) costRows.get(0).get("owned_qty")).longValue();
                long prevVal = ((Number) costRows.get(0).get("total_value")).longValue();
                long nextQty = prevQty + qty;
                long nextVal = prevVal + Math.multiplyExact(qty, unitCostXaf);
                long nextWac = nextQty > 0 ? Math.round((double) nextVal / nextQty) : unitCostXaf;
                jdbc.sql("UPDATE auto_inventory.sku_cost SET owned_qty = :qty, total_value_xaf = :val, moving_avg_cost = :wac, version = version + 1, updated_at = now() WHERE part_id = :pid")
                    .param("qty", nextQty).param("val", nextVal).param("wac", nextWac).param("pid", partId).update();
            }
        }
    }

    private static String sha256(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : hash) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}

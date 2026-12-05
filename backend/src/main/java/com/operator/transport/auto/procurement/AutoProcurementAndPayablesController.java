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

    public record CreatePoRequest(UUID supplierId, UUID destinationLocationId, long totalXaf) {}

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
        if (req.totalXaf() <= 0) {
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
            .param("totalXaf", req.totalXaf())
            .update();

        audit.recordDecision(actor, "auto.procurement.draft", poId.toString(), "ALLOW", "PO_DRAFT_SUBMITTED", corrId, poNumber);
        return Map.of("poId", poId, "poNumber", poNumber, "status", "SUBMITTED");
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
            @RequestHeader("Idempotency-Key") String idempotencyKey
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
            SELECT po_number, destination_location_id, status, total_xaf::bigint AS total_xaf
            FROM auto_commerce.purchase_order
            WHERE id = :id
            FOR UPDATE
            """)
            .param("id", poId)
            .query().singleRow();

        if (!"APPROVED".equals(String.valueOf(po.get("status")))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only APPROVED purchase orders may be received.");
        }

        long totalXaf = ((Number) po.get("total_xaf")).longValue();
        UUID grnId = UUID.randomUUID();
        String grnNo = "GRN-" + grnId.toString().substring(0, 8).toUpperCase();

        UUID glJournalId = accounting.postBalancedJournal(
            actor,
            grnNo,
            "OPES AUTO Supplier GRN Inventory Receipt " + po.get("po_number"),
            List.of(
                new AccountingPostingService.JournalLine("311100", totalXaf, 0L, actor.scopeId()),
                new AccountingPostingService.JournalLine("401100", 0L, totalXaf, actor.scopeId())
            )
        );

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
            .param("locId", po.get("destination_location_id"))
            .param("actorId", actor.principalId())
            .param("totalXaf", totalXaf)
            .param("glId", glJournalId)
            .update();

        jdbc.sql("UPDATE auto_commerce.purchase_order SET status = 'RECEIVED', version = version + 1 WHERE id = :id")
            .param("id", poId)
            .update();

        idempotency.recordResponse(actor, idempotencyKey, "GRN:" + poId, 200, "\"" + grnId + "\"");
        audit.recordDecision(actor, "auto.procurement.receive", grnId.toString(), "ALLOW", "GRN_POSTED_GL", corrId, String.valueOf(glJournalId));
        return Map.of("grnId", grnId, "grnNo", grnNo, "glJournalId", String.valueOf(glJournalId));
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

        var inv = jdbc.sql("""
            SELECT si.invoice_no, si.invoice_amount_xaf::bigint AS invoice_amount_xaf,
                   si.entered_by, si.status, grn.total_received_xaf::bigint AS grn_amount_xaf
            FROM auto_commerce.supplier_invoice si
            JOIN auto_commerce.goods_receipt_note grn ON grn.id = si.grn_id
            WHERE si.id = :id
            FOR UPDATE
            """)
            .param("id", invoiceId)
            .query().singleRow();

        UUID enteredBy = (UUID) inv.get("entered_by");
        long invoiceAmount = ((Number) inv.get("invoice_amount_xaf")).longValue();
        long grnAmount = ((Number) inv.get("grn_amount_xaf")).longValue();

        try {
            StockRules.distinct(enteredBy, actor.principalId(), "SOD_INVOICE_CREATOR_CANNOT_SELF_APPROVE_PAYMENT");
            StockRules.state(String.valueOf(inv.get("status")), "PENDING_MATCH");
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, v.code());
        }

        if (invoiceAmount != grnAmount) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "3-Way match failed: invoice amount differs from GRN received value.");
        }

        UUID payJournalId = accounting.postBalancedJournal(
            actor,
            "AP-PAY-" + inv.get("invoice_no"),
            "OPES AUTO Supplier AP 3-Way Settlement " + inv.get("invoice_no"),
            List.of(
                new AccountingPostingService.JournalLine("401100", invoiceAmount, 0L, actor.scopeId()),
                new AccountingPostingService.JournalLine("521100", 0L, invoiceAmount, actor.scopeId())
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
            SELECT r.location_id, l.code AS location_code, p.sku, r.min_qty, r.max_qty, r.source_type,
                   COALESCE(SUM(CASE WHEN b.bucket_type IN ('SELLABLE', 'IN_TRANSIT') THEN sb.quantity ELSE 0 END), 0) AS projected_qty
            FROM auto_inventory.replenishment_rule r
            JOIN auto_org.location l ON l.id = r.location_id
            JOIN auto_catalog.part p ON p.id = r.part_id
            LEFT JOIN auto_inventory.stock_bucket b ON b.location_id = r.location_id AND b.part_id = r.part_id
            LEFT JOIN auto_inventory.stock_balance sb ON sb.bucket_id = b.id
            WHERE r.active = TRUE
            GROUP BY r.location_id, l.code, p.sku, r.min_qty, r.max_qty, r.source_type
            HAVING COALESCE(SUM(CASE WHEN b.bucket_type IN ('SELLABLE', 'IN_TRANSIT') THEN sb.quantity ELSE 0 END), 0) < r.min_qty
            ORDER BY l.code, p.sku
            """)
            .query()
            .listOfRows();
    }
}

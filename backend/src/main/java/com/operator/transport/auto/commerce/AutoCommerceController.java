package com.operator.transport.auto.commerce;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ActorContextResolver;
import com.operator.transport.authorization.PolicyDecisionEngine;
import com.operator.transport.auto.inventory.StockRules;
import com.operator.transport.finance.AccountingPostingService;
import com.operator.transport.platform.IdempotencyService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * OPES AUTO Commerce, Quotations, Retail POS, Customers/AR, Returns, Cash Shifts, Strict Release & Payroll Gate Controller (M11–M16, M27).
 */
@RestController
@RequestMapping("/api/v1/auto/commerce")
public class AutoCommerceController {

    private final ActorContextResolver actorResolver;
    private final PolicyDecisionEngine policy;
    private final AuditChainService audit;
    private final IdempotencyService idempotency;
    private final AccountingPostingService accounting;
    private final JdbcClient jdbc;

    @Value("${transport.erp.payment-provider.enabled:false}")
    private boolean paymentProviderEnabled;

    public AutoCommerceController(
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

    // ===================== M13: CUSTOMERS & AR SETTLEMENTS =====================

    @GetMapping("/customers")
    public List<Map<String, Object>> listCustomers(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.catalog.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return jdbc.sql("""
            SELECT id, code, name, customer_type, credit_limit_xaf::bigint AS credit_limit_xaf,
                   current_exposure_xaf::bigint AS current_exposure_xaf, overdue_hold, active, created_at
            FROM auto_commerce.customer
            ORDER BY code
            """).query().listOfRows();
    }

    @PostMapping("/customers")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> createCustomer(@AuthenticationPrincipal Jwt jwt, @RequestBody Map<String, Object> body) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.customer.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        String code = String.valueOf(body.getOrDefault("code", "")).trim().toUpperCase();
        String name = String.valueOf(body.getOrDefault("name", "")).trim();
        if (code.isBlank() || name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Customer code and name are required.");
        }
        UUID id = UUID.randomUUID();
        long limit = Long.parseLong(String.valueOf(body.getOrDefault("creditLimitXaf", 0)));
        String type = String.valueOf(body.getOrDefault("customerType", "GARAGE"));
        jdbc.sql("""
            INSERT INTO auto_commerce.customer (id, code, name, customer_type, credit_limit_xaf, current_exposure_xaf, overdue_hold, active)
            VALUES (:id, :code, :name, :type, :lim, 0, FALSE, TRUE)
            """).param("id", id).param("code", code).param("name", name).param("type", type).param("lim", limit).update();
        audit.recordDecision(actor, "auto.customer.manage", id.toString(), "ALLOW", "CUSTOMER_CREATED", corrId, code);
        return Map.of("customerId", id, "code", code, "name", name);
    }

    @PostMapping("/customers/{customerId}/payments")
    @Transactional
    public Map<String, Object> recordCustomerPayment(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID customerId,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.customer.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        long amount = Long.parseLong(String.valueOf(body.get("amountXaf")));
        String method = String.valueOf(body.getOrDefault("paymentMethod", "BANK_TRANSFER"));
        if ("MOBILE_MONEY".equals(method) && !paymentProviderEnabled) {
            throw new ResponseStatusException(HttpStatus.PRECONDITION_REQUIRED, "DENY_PSP_UNCONFIGURED: Live Mobile Money PSP credentials are not configured.");
        }
        var cust = jdbc.sql("SELECT name, current_exposure_xaf::bigint AS exposure FROM auto_commerce.customer WHERE id = :id FOR UPDATE")
            .param("id", customerId).query().singleRow();
        long exposure = ((Number) cust.get("exposure")).longValue();
        if (amount <= 0 || amount > exposure) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Payment amount must be > 0 and <= current exposure (" + exposure + " XAF).");
        }
        String debitAcct = "BANK_TRANSFER".equals(method) ? "521100" : "571100";
        String payNo = "PAY-AR-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        UUID glId = accounting.postDomainBalancedJournal(
            actor,
            payNo,
            "OPES AUTO Customer AR Settlement " + cust.get("name"),
            List.of(
                new AccountingPostingService.JournalLine(debitAcct, amount, 0L, "BR-DLA"),
                new AccountingPostingService.JournalLine("411100", 0L, amount, "BR-DLA")
            )
        );
        UUID payId = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO auto_commerce.customer_payment (id, payment_no, customer_id, amount_xaf, payment_method, external_ref, recorded_by, gl_journal_id)
            VALUES (:id, :no, :cid, :amt, :method, :ref, :actor, :gl)
            """).param("id", payId).param("no", payNo).param("cid", customerId).param("amt", amount)
            .param("method", method).param("ref", String.valueOf(body.getOrDefault("externalRef", ""))).param("actor", actor.principalId()).param("gl", glId).update();
        long nextExp = exposure - amount;
        jdbc.sql("UPDATE auto_commerce.customer SET current_exposure_xaf = :exp, overdue_hold = CASE WHEN :exp = 0 THEN FALSE ELSE overdue_hold END WHERE id = :id")
            .param("exp", nextExp).param("id", customerId).update();
        audit.recordDecision(actor, "auto.customer.manage", payId.toString(), "ALLOW", "AR_PAYMENT_POSTED", corrId, payNo);
        return Map.of("paymentId", payId, "paymentNo", payNo, "remainingExposureXaf", nextExp, "glJournalId", String.valueOf(glId));
    }

    // ===================== M11: QUOTATIONS =====================

    @GetMapping("/quotations")
    public List<Map<String, Object>> listQuotations(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.catalog.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return jdbc.sql("""
            SELECT q.id, q.quote_no, l.code AS shop_location_code, c.name AS customer_name,
                   p.sku, p.name_fr, q.quantity::bigint AS quantity, q.unit_price_xaf::bigint AS unit_price_xaf,
                   q.discount_pct, q.total_xaf::bigint AS total_xaf, q.valid_until, q.status, q.created_at
            FROM auto_commerce.sales_quotation q
            JOIN auto_org.location l ON l.id = q.shop_location_id
            LEFT JOIN auto_commerce.customer c ON c.id = q.customer_id
            JOIN auto_catalog.part p ON p.id = q.part_id
            ORDER BY q.created_at DESC
            LIMIT 100
            """).query().listOfRows();
    }

    @PostMapping("/quotations")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> createQuotation(@AuthenticationPrincipal Jwt jwt, @RequestBody Map<String, Object> body) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.quote.manage", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        UUID shopLocId = UUID.fromString(String.valueOf(body.get("shopLocationId")));
        UUID partId = UUID.fromString(String.valueOf(body.get("partId")));
        UUID customerId = body.get("customerId") != null ? UUID.fromString(String.valueOf(body.get("customerId"))) : null;
        long qty = Long.parseLong(String.valueOf(body.get("quantity")));
        long unitPrice = Long.parseLong(String.valueOf(body.get("unitPriceXaf")));
        double discountPct = Double.parseDouble(String.valueOf(body.getOrDefault("discountPct", 0)));
        int maxDiscount = "OWNER".equals(actor.actingRole()) ? 20 : "SHOP_MANAGER".equals(actor.actingRole()) ? 12 : 6;
        if (discountPct < 0 || discountPct > maxDiscount) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Discount cap exceeded (" + maxDiscount + "% max for role).");
        }
        long avgCost = jdbc.sql("SELECT COALESCE(moving_avg_cost, 0)::bigint FROM auto_inventory.sku_cost WHERE part_id = :pid")
            .param("pid", partId).query(Long.class).optional().orElse(0L);
        long netUnit = Math.round(unitPrice * (1.0 - discountPct / 100.0));
        if (netUnit < avgCost) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "BELOW_COST_GUARD: Net unit price below weighted average cost.");
        }
        UUID branchId = jdbc.sql("SELECT branch_id FROM auto_org.location WHERE id = :id").param("id", shopLocId).query(UUID.class).single();
        UUID quoteId = UUID.randomUUID();
        String quoteNo = "DEV-" + quoteId.toString().substring(0, 8).toUpperCase();
        long total = Math.multiplyExact(netUnit, qty);
        jdbc.sql("""
            INSERT INTO auto_commerce.sales_quotation
                (id, quote_no, branch_id, shop_location_id, customer_id, salesperson_id, part_id, quantity, unit_price_xaf, discount_pct, total_xaf, valid_until, status)
            VALUES (:id, :no, :br, :loc, :cid, :sp, :pid, :qty, :price, :disc, :total, :validUntil, 'OPEN')
            """).param("id", quoteId).param("no", quoteNo).param("br", branchId).param("loc", shopLocId)
            .param("cid", customerId).param("sp", actor.principalId()).param("pid", partId)
            .param("qty", qty).param("price", unitPrice).param("disc", discountPct).param("total", total)
            .param("validUntil", LocalDate.now().plusDays(14)).update();
        audit.recordDecision(actor, "auto.quote.manage", quoteId.toString(), "ALLOW", "QUOTATION_CREATED", corrId, quoteNo);
        return Map.of("quoteId", quoteId, "quoteNo", quoteNo, "totalXaf", total, "status", "OPEN");
    }

    // ===================== M12 & M16: POS SALES & STRICT STOCK RELEASE =====================

    @GetMapping("/sales")
    public List<Map<String, Object>> listSales(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.inventory.read-local", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return jdbc.sql("""
            SELECT so.id, so.order_no, l.code AS shop_location_code, COALESCE(c.name, 'Comptoir') AS customer_name,
                   so.payment_method, so.payment_status, so.release_status,
                   so.subtotal_xaf::bigint AS subtotal_xaf, so.total_xaf::bigint AS total_xaf,
                   so.cogs_xaf::bigint AS cogs_xaf, so.version, so.created_at
            FROM auto_commerce.sale_order so
            JOIN auto_org.location l ON l.id = so.shop_location_id
            LEFT JOIN auto_commerce.customer c ON c.id = so.customer_id
            ORDER BY so.created_at DESC
            LIMIT 100
            """).query().listOfRows();
    }

    public record SaleLineInput(UUID partId, long quantity, long unitPriceXaf, double discountPct) {}
    public record CreateSaleRequest(UUID shopLocationId, UUID customerId, String paymentMethod, List<SaleLineInput> lines) {}

    @PostMapping("/sales")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> createPosSale(@AuthenticationPrincipal Jwt jwt, @RequestBody CreateSaleRequest req) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.pos.sale", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        if ("MOBILE_MONEY".equals(req.paymentMethod()) && !paymentProviderEnabled) {
            throw new ResponseStatusException(HttpStatus.PRECONDITION_REQUIRED, "DENY_PSP_UNCONFIGURED: Live Mobile Money PSP is unconfigured.");
        }
        if (req.lines() == null || req.lines().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "At least one sale line is required.");
        }

        UUID branchId = jdbc.sql("SELECT branch_id FROM auto_org.location WHERE id = :id").param("id", req.shopLocationId()).query(UUID.class).single();
        long subtotal = 0L;
        long totalCogs = 0L;
        for (SaleLineInput line : req.lines()) {
            if (line.quantity() <= 0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Line quantity must be positive.");
            long available = jdbc.sql("""
                SELECT COALESCE(SUM(CASE WHEN b.bucket_type = 'SELLABLE' THEN sb.quantity ELSE 0 END), 0)::bigint
                     - COALESCE(SUM(CASE WHEN b.bucket_type IN ('RESERVED', 'OFFLINE_ALLOCATED') THEN sb.quantity ELSE 0 END), 0)::bigint
                FROM auto_inventory.stock_bucket b
                LEFT JOIN auto_inventory.stock_balance sb ON sb.bucket_id = b.id
                WHERE b.location_id = :loc AND b.part_id = :part
                """).param("loc", req.shopLocationId()).param("part", line.partId()).query(Long.class).single();
            if (available < line.quantity()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "INSUFFICIENT_AVAILABLE_STOCK at shop location.");
            }
            long unitCost = jdbc.sql("SELECT COALESCE(moving_avg_cost, 0)::bigint FROM auto_inventory.sku_cost WHERE part_id = :pid")
                .param("pid", line.partId()).query(Long.class).optional().orElse(0L);
            long netUnit = Math.round(line.unitPriceXaf() * (1.0 - line.discountPct() / 100.0));
            if (netUnit < unitCost) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "BELOW_COST_GUARD: Sale price below weighted average cost.");
            }
            subtotal += Math.multiplyExact(netUnit, line.quantity());
            totalCogs += Math.multiplyExact(unitCost, line.quantity());
        }

        String payStatus = "PAID";
        if ("CREDIT_ACCOUNT".equals(req.paymentMethod())) {
            if (req.customerId() == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Customer required for CREDIT_ACCOUNT.");
            }
            var cust = jdbc.sql("SELECT credit_limit_xaf::bigint AS lim, current_exposure_xaf::bigint AS exp, overdue_hold FROM auto_commerce.customer WHERE id = :id FOR UPDATE")
                .param("id", req.customerId()).query().singleRow();
            boolean hold = Boolean.TRUE.equals(cust.get("overdue_hold"));
            long lim = ((Number) cust.get("lim")).longValue();
            long exp = ((Number) cust.get("exp")).longValue();
            if (hold || exp + subtotal > lim) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "CREDIT_LIMIT_OR_HOLD_EXCEEDED");
            }
            jdbc.sql("UPDATE auto_commerce.customer SET current_exposure_xaf = current_exposure_xaf + :amt WHERE id = :id")
                .param("amt", subtotal).param("id", req.customerId()).update();
            payStatus = "CREDIT_APPROVED";
        }

        UUID saleId = UUID.randomUUID();
        String orderNo = "VTE-" + saleId.toString().substring(0, 8).toUpperCase();
        jdbc.sql("""
            INSERT INTO auto_commerce.sale_order
                (id, order_no, branch_id, shop_location_id, customer_id, cashier_id, payment_method, payment_status, release_status, subtotal_xaf, vat_xaf, total_xaf, cogs_xaf, version)
            VALUES
                (:id, :no, :br, :loc, :cid, :cashier, :pm, :ps, 'AWAITING_MANAGER_APPROVAL', :sub, 0, :tot, :cogs, 1)
            """)
            .param("id", saleId).param("no", orderNo).param("br", branchId).param("loc", req.shopLocationId())
            .param("cid", req.customerId()).param("cashier", actor.principalId())
            .param("pm", req.paymentMethod()).param("ps", payStatus).param("sub", subtotal).param("tot", subtotal).param("cogs", totalCogs).update();

        for (SaleLineInput line : req.lines()) {
            long unitCost = jdbc.sql("SELECT COALESCE(moving_avg_cost, 0)::bigint FROM auto_inventory.sku_cost WHERE part_id = :pid")
                .param("pid", line.partId()).query(Long.class).optional().orElse(0L);
            long netUnit = Math.round(line.unitPriceXaf() * (1.0 - line.discountPct() / 100.0));
            jdbc.sql("""
                INSERT INTO auto_commerce.sale_order_line
                    (id, sale_order_id, part_id, quantity, unit_price_xaf, discount_pct, unit_cost_snapshot_xaf, line_total_xaf)
                VALUES (:id, :so, :pid, :qty, :price, :disc, :cost, :tot)
                """).param("id", UUID.randomUUID()).param("so", saleId).param("pid", line.partId())
                .param("qty", line.quantity()).param("price", line.unitPriceXaf()).param("disc", line.discountPct())
                .param("cost", unitCost).param("tot", Math.multiplyExact(netUnit, line.quantity())).update();
        }

        audit.recordDecision(actor, "auto.pos.sale", saleId.toString(), "ALLOW", "SALE_AWAITING_STRICT_RELEASE", corrId, orderNo);
        return Map.of("saleId", saleId, "orderNo", orderNo, "releaseStatus", "AWAITING_MANAGER_APPROVAL", "totalXaf", subtotal, "version", 1);
    }

    @PostMapping("/sales/{saleId}/approve-release")
    @Transactional
    public Map<String, Object> approveStrictSaleRelease(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID saleId,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @RequestHeader("If-Match") long expectedVersion
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.release.approve", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        var replay = idempotency.checkExistingOrReserve(actor, idempotencyKey, "RELEASE:" + saleId + ":" + expectedVersion);
        if (replay.isPresent()) {
            return Map.of("saleId", saleId, "status", "IDEMPOTENT_REPLAY");
        }

        var row = jdbc.sql("""
            SELECT so.cashier_id, so.shop_location_id, so.release_status, so.payment_status,
                   so.subtotal_xaf::bigint AS subtotal_xaf, so.cogs_xaf::bigint AS cogs_xaf,
                   so.total_xaf::bigint AS total_xaf, so.version, b.code AS branch_code
            FROM auto_commerce.sale_order so
            JOIN branches.branch b ON b.id = so.branch_id
            WHERE so.id = :id
            FOR UPDATE OF so
            """)
            .param("id", saleId)
            .query().singleRow();

        UUID cashierId = (UUID) row.get("cashier_id");
        UUID shopLocId = (UUID) row.get("shop_location_id");
        long version = ((Number) row.get("version")).longValue();
        String releaseStatus = String.valueOf(row.get("release_status"));
        String paymentStatus = String.valueOf(row.get("payment_status"));
        long totalXaf = ((Number) row.get("total_xaf")).longValue();
        long cogsXaf = ((Number) row.get("cogs_xaf")).longValue();
        String branchCode = String.valueOf(row.get("branch_code"));

        try {
            StockRules.distinct(cashierId, actor.principalId(), "SOD_CASHIER_CANNOT_SELF_APPROVE_RELEASE");
            StockRules.version(version, expectedVersion);
            StockRules.state(releaseStatus, "AWAITING_MANAGER_APPROVAL");
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, v.code());
        }

        if (!"PAID".equals(paymentStatus) && !"CREDIT_APPROVED".equals(paymentStatus)) {
            throw new ResponseStatusException(HttpStatus.PRECONDITION_FAILED, "Sale must be PAID or CREDIT_APPROVED before stock release.");
        }

        // Deduct SELLABLE inventory and emit immutable stock_transaction + stock_entry per sale line
        var lines = jdbc.sql("SELECT part_id, quantity::bigint AS qty, unit_cost_snapshot_xaf::bigint AS cost FROM auto_commerce.sale_order_line WHERE sale_order_id = :so")
            .param("so", saleId).query().listOfRows();
        if (!lines.isEmpty()) {
            UUID txId = UUID.randomUUID();
            jdbc.sql("""
                INSERT INTO auto_inventory.stock_transaction
                    (id, document_type, document_id, document_version, reason, actor_id, idempotency_key, request_fingerprint, correlation_id)
                VALUES (:id, 'SALE_RELEASE', :did, :ver, 'Strict manager-approved sale release', :actor, :idem, :fp, :corr)
                """).param("id", txId).param("did", saleId).param("ver", expectedVersion)
                .param("actor", actor.principalId()).param("idem", idempotencyKey)
                .param("fp", sha256("SALE_REL:" + saleId)).param("corr", corrId).update();
            for (Map<String, Object> line : lines) {
                UUID partId = (UUID) line.get("part_id");
                long qty = ((Number) line.get("qty")).longValue();
                long cost = ((Number) line.get("cost")).longValue();
                UUID bucketId = jdbc.sql("""
                    SELECT b.id FROM auto_inventory.stock_bucket b
                    JOIN auto_inventory.stock_balance sb ON sb.bucket_id = b.id
                    WHERE b.location_id = :loc AND b.part_id = :part AND b.bucket_type = 'SELLABLE'
                    ORDER BY sb.quantity DESC LIMIT 1 FOR UPDATE
                    """).param("loc", shopLocId).param("part", partId).query(UUID.class).single();
                long curQty = jdbc.sql("SELECT quantity::bigint FROM auto_inventory.stock_balance WHERE bucket_id = :bid")
                    .param("bid", bucketId).query(Long.class).single();
                if (curQty < qty) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "INSUFFICIENT_SELLABLE_STOCK_AT_RELEASE");
                }
                jdbc.sql("UPDATE auto_inventory.stock_balance SET quantity = quantity - :q, version = version + 1, updated_at = now() WHERE bucket_id = :bid")
                    .param("q", qty).param("bid", bucketId).update();
                UUID entryId = UUID.randomUUID();
                jdbc.sql("""
                    INSERT INTO auto_inventory.stock_entry (id, transaction_id, part_id, bucket_id, signed_qty_base, unit_cost_snapshot)
                    VALUES (:eid, :txId, :pid, :bid, :q, :cost)
                    """).param("eid", entryId).param("txId", txId).param("pid", partId).param("bid", bucketId).param("q", -qty).param("cost", cost).update();
                jdbc.sql("UPDATE auto_inventory.stock_balance SET last_entry_id = :eid WHERE bucket_id = :bid")
                    .param("eid", entryId).param("bid", bucketId).update();
                jdbc.sql("UPDATE auto_inventory.sku_cost SET owned_qty = GREATEST(0, owned_qty - :q), total_value_xaf = GREATEST(0, total_value_xaf - :val), version = version + 1 WHERE part_id = :pid")
                    .param("q", qty).param("val", Math.multiplyExact(qty, cost)).param("pid", partId).update();
            }
        }

        UUID glJournalId = null;
        if (totalXaf > 0) {
            String debitAcct = "CREDIT_APPROVED".equals(paymentStatus) ? "411100" : "571100";
            glJournalId = accounting.postDomainBalancedJournal(
                actor,
                "SALE-" + saleId.toString().substring(0, 8).toUpperCase(),
                "OPES AUTO Retail Sale & Stock Release",
                List.of(
                    new AccountingPostingService.JournalLine(debitAcct, totalXaf, 0L, branchCode),
                    new AccountingPostingService.JournalLine("701100", 0L, totalXaf, branchCode)
                )
            );
        }
        if (cogsXaf > 0) {
            accounting.postDomainBalancedJournal(
                actor,
                "COGS-" + saleId.toString().substring(0, 8).toUpperCase(),
                "OPES AUTO COGS Inventory Valuation Posting",
                List.of(
                    new AccountingPostingService.JournalLine("603100", cogsXaf, 0L, branchCode),
                    new AccountingPostingService.JournalLine("311100", 0L, cogsXaf, branchCode)
                )
            );
        }

        jdbc.sql("""
            UPDATE auto_commerce.sale_order
            SET release_approver_id = :approver, release_status = 'RELEASED',
                gl_journal_id = :glId, version = version + 1
            WHERE id = :id
            """)
            .param("approver", actor.principalId())
            .param("glId", glJournalId)
            .param("id", saleId)
            .update();

        idempotency.recordResponse(actor, idempotencyKey, "RELEASE:" + saleId + ":" + expectedVersion, 200, "\"" + saleId + "\"");
        audit.recordDecision(actor, "auto.release.approve", saleId.toString(), "ALLOW", "STRICT_SALE_RELEASE_APPROVED", corrId, String.valueOf(glJournalId));
        return Map.of("saleId", saleId, "releaseStatus", "RELEASED", "glJournalId", String.valueOf(glJournalId), "version", expectedVersion + 1);
    }

    // ===================== M14: SALES RETURNS =====================

    @GetMapping("/returns")
    public List<Map<String, Object>> listReturns(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.inventory.read-local", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return jdbc.sql("""
            SELECT sr.id, sr.return_no, so.order_no, p.sku, l.code AS shop_location_code,
                   sr.quantity::bigint AS quantity, sr.condition, sr.refund_amount_xaf::bigint AS refund_amount_xaf,
                   sr.reason, sr.status, sr.version, sr.created_at
            FROM auto_commerce.sales_return sr
            JOIN auto_commerce.sale_order so ON so.id = sr.sale_order_id
            JOIN auto_catalog.part p ON p.id = sr.part_id
            JOIN auto_org.location l ON l.id = sr.location_id
            ORDER BY sr.created_at DESC
            LIMIT 100
            """).query().listOfRows();
    }

    @PostMapping("/returns")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> createReturn(@AuthenticationPrincipal Jwt jwt, @RequestBody Map<String, Object> body) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.return.create", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        UUID saleId = UUID.fromString(String.valueOf(body.get("saleOrderId")));
        UUID partId = UUID.fromString(String.valueOf(body.get("partId")));
        long qty = Long.parseLong(String.valueOf(body.get("quantity")));
        String cond = String.valueOf(body.getOrDefault("condition", "RESELLABLE"));
        String reason = String.valueOf(body.getOrDefault("reason", "Customer return"));
        var sale = jdbc.sql("SELECT shop_location_id, release_status FROM auto_commerce.sale_order WHERE id = :id").param("id", saleId).query().singleRow();
        if (!"RELEASED".equals(String.valueOf(sale.get("release_status")))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only RELEASED sales can be returned.");
        }
        long refundAmt = Long.parseLong(String.valueOf(body.getOrDefault("refundAmountXaf", 0)));
        UUID retId = UUID.randomUUID();
        String retNo = "RTR-" + retId.toString().substring(0, 8).toUpperCase();
        jdbc.sql("""
            INSERT INTO auto_commerce.sales_return
                (id, return_no, sale_order_id, part_id, location_id, quantity, condition, refund_amount_xaf, reason, requested_by, status, version)
            VALUES (:id, :no, :so, :pid, :loc, :qty, :cond, :amt, :reason, :req, 'PENDING_MANAGER_APPROVAL', 1)
            """).param("id", retId).param("no", retNo).param("so", saleId).param("pid", partId)
            .param("loc", sale.get("shop_location_id")).param("qty", qty).param("cond", cond)
            .param("amt", refundAmt).param("reason", reason).param("req", actor.principalId()).update();
        audit.recordDecision(actor, "auto.return.create", retId.toString(), "ALLOW", "RETURN_CREATED", corrId, retNo);
        return Map.of("returnId", retId, "returnNo", retNo, "status", "PENDING_MANAGER_APPROVAL");
    }

    @PostMapping("/returns/{returnId}/approve")
    @Transactional
    public Map<String, Object> approveReturn(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID returnId) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.return.approve", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        var ret = jdbc.sql("""
            SELECT sr.return_no, sr.requested_by, sr.status, sr.location_id, sr.part_id,
                   sr.quantity::bigint AS qty, sr.condition, sr.refund_amount_xaf::bigint AS refund_xaf,
                   b.code AS branch_code
            FROM auto_commerce.sales_return sr
            JOIN auto_org.location l ON l.id = sr.location_id
            JOIN branches.branch b ON b.id = l.branch_id
            WHERE sr.id = :id FOR UPDATE OF sr
            """).param("id", returnId).query().singleRow();
        try {
            StockRules.distinct((UUID) ret.get("requested_by"), actor.principalId(), "SOD_RETURN_SELF_APPROVAL_BLOCKED");
            StockRules.state(String.valueOf(ret.get("status")), "PENDING_MANAGER_APPROVAL");
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, v.code());
        }
        long refundXaf = ((Number) ret.get("refund_xaf")).longValue();
        String branchCode = String.valueOf(ret.get("branch_code"));
        UUID glId = null;
        if (refundXaf > 0) {
            glId = accounting.postDomainBalancedJournal(
                actor,
                "AV-" + ret.get("return_no"),
                "OPES AUTO Return Credit Note " + ret.get("return_no"),
                List.of(
                    new AccountingPostingService.JournalLine("701100", refundXaf, 0L, branchCode),
                    new AccountingPostingService.JournalLine("571100", 0L, refundXaf, branchCode)
                )
            );
        }
        jdbc.sql("UPDATE auto_commerce.sales_return SET status = 'APPROVED_CREDITED', approved_by = :app, credit_note_journal_id = :gl, version = version + 1 WHERE id = :id")
            .param("app", actor.principalId()).param("gl", glId).param("id", returnId).update();
        audit.recordDecision(actor, "auto.return.approve", returnId.toString(), "ALLOW", "RETURN_APPROVED", corrId, String.valueOf(glId));
        return Map.of("returnId", returnId, "status", "APPROVED_CREDITED", "creditNoteJournalId", String.valueOf(glId));
    }

    // ===================== M15: CASH SHIFTS =====================

    @GetMapping("/cash-shifts")
    public List<Map<String, Object>> listCashShifts(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.cash.shift", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return jdbc.sql("""
            SELECT cs.id, cs.shift_no, l.code AS location_code, cs.opening_float_xaf::bigint AS opening_float_xaf,
                   cs.expected_close_xaf::bigint AS expected_close_xaf, cs.counted_close_xaf::bigint AS counted_close_xaf,
                   cs.variance_xaf::bigint AS variance_xaf, cs.status, cs.opened_at, cs.closed_at
            FROM auto_commerce.cash_shift cs
            JOIN auto_org.location l ON l.id = cs.location_id
            ORDER BY cs.opened_at DESC
            LIMIT 50
            """).query().listOfRows();
    }

    @PostMapping("/cash-shifts/open")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> openCashShift(@AuthenticationPrincipal Jwt jwt, @RequestBody Map<String, Object> body) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.cash.shift", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        UUID locId = UUID.fromString(String.valueOf(body.get("locationId")));
        long openingFloat = Long.parseLong(String.valueOf(body.getOrDefault("openingFloatXaf", 50000)));
        UUID shiftId = UUID.randomUUID();
        String shiftNo = "CSH-" + shiftId.toString().substring(0, 8).toUpperCase();
        jdbc.sql("""
            INSERT INTO auto_commerce.cash_shift
                (id, shift_no, location_id, cashier_id, opening_float_xaf, expected_close_xaf, status)
            VALUES (:id, :no, :loc, :cashier, :flt, :flt, 'OPEN')
            """).param("id", shiftId).param("no", shiftNo).param("loc", locId).param("cashier", actor.principalId()).param("flt", openingFloat).update();
        audit.recordDecision(actor, "auto.cash.shift", shiftId.toString(), "ALLOW", "CASH_SHIFT_OPENED", corrId, shiftNo);
        return Map.of("shiftId", shiftId, "shiftNo", shiftNo, "status", "OPEN");
    }

    @PostMapping("/cash-shifts/{shiftId}/blind-close")
    @Transactional
    public Map<String, Object> blindCloseCashShift(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID shiftId,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.cash.shift", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        long counted = Long.parseLong(String.valueOf(body.get("countedCloseXaf")));
        if (counted < 0) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Counted cash cannot be negative.");
        var row = jdbc.sql("SELECT expected_close_xaf::bigint AS exp, status FROM auto_commerce.cash_shift WHERE id = :id FOR UPDATE")
            .param("id", shiftId).query().singleRow();
        if (!"OPEN".equals(String.valueOf(row.get("status")))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Shift is not OPEN.");
        }
        long expected = ((Number) row.get("exp")).longValue();
        long variance = counted - expected;
        jdbc.sql("UPDATE auto_commerce.cash_shift SET counted_close_xaf = :cnt, variance_xaf = :var, status = 'BLIND_CLOSED', closed_at = now(), version = version + 1 WHERE id = :id")
            .param("cnt", counted).param("var", variance).param("id", shiftId).update();
        audit.recordDecision(actor, "auto.cash.shift", shiftId.toString(), "ALLOW", "CASH_SHIFT_BLIND_CLOSED", corrId, "var=" + variance);
        return Map.of("shiftId", shiftId, "status", "BLIND_CLOSED", "varianceXaf", variance);
    }

    @PostMapping("/cash-shifts/{shiftId}/reconcile")
    @Transactional
    public Map<String, Object> reconcileCashShift(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID shiftId) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.cash.shift", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        var row = jdbc.sql("SELECT cashier_id, status FROM auto_commerce.cash_shift WHERE id = :id FOR UPDATE")
            .param("id", shiftId).query().singleRow();
        try {
            StockRules.distinct((UUID) row.get("cashier_id"), actor.principalId(), "SOD_CASHIER_CANNOT_SELF_RECONCILE_SHIFT");
            StockRules.state(String.valueOf(row.get("status")), "BLIND_CLOSED");
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, v.code());
        }
        jdbc.sql("UPDATE auto_commerce.cash_shift SET status = 'RECONCILED', reconciled_by = :rec, version = version + 1 WHERE id = :id")
            .param("rec", actor.principalId()).param("id", shiftId).update();
        audit.recordDecision(actor, "auto.cash.shift", shiftId.toString(), "ALLOW", "CASH_SHIFT_RECONCILED", corrId, "{}");
        return Map.of("shiftId", shiftId, "status", "RECONCILED");
    }

    /**
     * Fail-closed Statutory Payroll Finalization Gate (M27).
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
            audit.recordDecision(actor, "auto.payroll.finalize", runId.toString(), "DENY", "UNVERIFIED_STATUTORY_RULE_PACK", corrId, "{}");
            throw new ResponseStatusException(
                HttpStatus.PRECONDITION_REQUIRED,
                "Live Cameroon payroll finalization is blocked: no VERIFIED_ACTIVE statutory CNPS/IRPP rule pack is configured."
            );
        }

        return Map.of("runId", runId, "status", "FINALIZED_WITH_VERIFIED_PACK");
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

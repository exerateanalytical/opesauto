package com.operator.transport.auto.inventory.model;

import com.operator.transport.auto.inventory.StockRules;
import jakarta.persistence.*;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * OPES AUTO M05 Authoritative Stock Balance Projection (auto_inventory.stock_balance).
 * Enforces the strict no-negative-stock invariant in Java domain logic, Bean Validation,
 * optimistic @Version locking, and PostgreSQL CHECK + trigger constraints (V7/V10/V11).
 */
@Entity
@Table(name = "stock_balance", schema = "auto_inventory")
public class StockBalanceEntity {

    private static final BigDecimal MAX_BALANCE_CAP = BigDecimal.valueOf(StockRules.MAX_BALANCE);

    @Id
    @Column(name = "bucket_id", nullable = false, updatable = false)
    private UUID bucketId;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "bucket_id", nullable = false, insertable = false, updatable = false)
    private StockBucketEntity bucket;

    @NotNull
    @DecimalMin("0.000000")
    @DecimalMax("1000000000000.000000")
    @Column(name = "quantity", nullable = false, precision = 18, scale = 6)
    private BigDecimal quantity = BigDecimal.ZERO;

    @Version
    @Column(name = "version", nullable = false)
    private long version = 1L;

    @Column(name = "last_entry_id")
    private UUID lastEntryId;

    @NotNull
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected StockBalanceEntity() {
        // Required by JPA
    }

    public static StockBalanceEntity initialize(UUID bucketId, BigDecimal initialQuantity) {
        StockRules.require(bucketId != null, "BUCKET_ID_REQUIRED");
        BigDecimal qty = initialQuantity == null ? BigDecimal.ZERO : initialQuantity;
        assertNonNegativeWithinCap(qty);

        StockBalanceEntity balance = new StockBalanceEntity();
        balance.bucketId = bucketId;
        balance.quantity = qty;
        balance.updatedAt = Instant.now();
        return balance;
    }

    /**
     * Debits stock strictly if quantity >= amount, throwing StockRules.Violation("NEGATIVE_STOCK_FORBIDDEN") otherwise.
     */
    public void debit(BigDecimal amount, UUID entryId) {
        StockRules.require(amount != null && amount.compareTo(BigDecimal.ZERO) > 0, "INVALID_DEBIT_QUANTITY");
        BigDecimal next = this.quantity.subtract(amount);
        assertNonNegativeWithinCap(next);
        this.quantity = next;
        this.lastEntryId = entryId;
        this.updatedAt = Instant.now();
    }

    /**
     * Credits stock with positive quantity and validates upper overflow cap.
     */
    public void credit(BigDecimal amount, UUID entryId) {
        StockRules.require(amount != null && amount.compareTo(BigDecimal.ZERO) > 0, "INVALID_CREDIT_QUANTITY");
        BigDecimal next = this.quantity.add(amount);
        assertNonNegativeWithinCap(next);
        this.quantity = next;
        this.lastEntryId = entryId;
        this.updatedAt = Instant.now();
    }

    /**
     * Applies a signed stock movement delta atomically while forbidding negative stock.
     */
    public void applySignedDelta(BigDecimal signedDelta, UUID entryId) {
        StockRules.require(signedDelta != null && signedDelta.compareTo(BigDecimal.ZERO) != 0, "ZERO_DELTA_FORBIDDEN");
        BigDecimal next = this.quantity.add(signedDelta);
        assertNonNegativeWithinCap(next);
        this.quantity = next;
        this.lastEntryId = entryId;
        this.updatedAt = Instant.now();
    }

    private static void assertNonNegativeWithinCap(BigDecimal candidate) {
        StockRules.require(candidate != null && candidate.compareTo(BigDecimal.ZERO) >= 0, "NEGATIVE_STOCK_FORBIDDEN");
        StockRules.require(candidate.compareTo(MAX_BALANCE_CAP) <= 0, "STOCK_BALANCE_CAP_EXCEEDED");
    }

    public UUID getBucketId() { return bucketId; }
    public StockBucketEntity getBucket() { return bucket; }
    public BigDecimal getQuantity() { return quantity; }
    public long getVersion() { return version; }
    public UUID getLastEntryId() { return lastEntryId; }
    public Instant getUpdatedAt() { return updatedAt; }
}

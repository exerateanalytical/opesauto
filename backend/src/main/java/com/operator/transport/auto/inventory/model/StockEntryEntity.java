package com.operator.transport.auto.inventory.model;

import com.operator.transport.auto.catalog.model.PartEntity;
import com.operator.transport.auto.inventory.StockRules;
import jakarta.persistence.*;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * OPES AUTO M05 Immutable Append-Only Stock Movement Line (auto_inventory.stock_entry).
 * Maintains lazy @ManyToOne relationships to StockTransactionEntity, PartEntity, and StockBucketEntity.
 */
@Entity
@Table(
    name = "stock_entry",
    schema = "auto_inventory",
    indexes = {
        @Index(name = "idx_auto_stock_entry_bucket_created", columnList = "bucket_id, created_at"),
        @Index(name = "idx_auto_stock_entry_part_created", columnList = "part_id, created_at")
    }
)
public class StockEntryEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @NotNull
    @Column(name = "transaction_id", nullable = false, updatable = false)
    private UUID transactionId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "transaction_id", nullable = false, insertable = false, updatable = false)
    private StockTransactionEntity transaction;

    @NotNull
    @Column(name = "part_id", nullable = false, updatable = false)
    private UUID partId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "part_id", nullable = false, insertable = false, updatable = false)
    private PartEntity part;

    @NotNull
    @Column(name = "bucket_id", nullable = false, updatable = false)
    private UUID bucketId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "bucket_id", nullable = false, insertable = false, updatable = false)
    private StockBucketEntity bucket;

    @NotNull
    @Column(name = "signed_qty_base", nullable = false, updatable = false, precision = 18, scale = 6)
    private BigDecimal signedQtyBase;

    @NotNull
    @DecimalMin("0.00000000")
    @Column(name = "unit_cost_snapshot", nullable = false, updatable = false, precision = 24, scale = 8)
    private BigDecimal unitCostSnapshot;

    @NotBlank
    @Size(min = 3, max = 3)
    @Column(name = "currency", nullable = false, updatable = false, length = 3)
    private String currency = "XAF";

    @NotNull
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected StockEntryEntity() {
        // Required by JPA
    }

    public static StockEntryEntity create(
            UUID transactionId,
            UUID partId,
            UUID bucketId,
            BigDecimal signedQtyBase,
            BigDecimal unitCostSnapshot
    ) {
        StockRules.require(transactionId != null, "TRANSACTION_ID_REQUIRED");
        StockRules.require(partId != null, "PART_ID_REQUIRED");
        StockRules.require(bucketId != null, "BUCKET_ID_REQUIRED");
        StockRules.require(signedQtyBase != null && signedQtyBase.compareTo(BigDecimal.ZERO) != 0, "ZERO_LEDGER_ENTRY_FORBIDDEN");
        StockRules.require(unitCostSnapshot != null && unitCostSnapshot.compareTo(BigDecimal.ZERO) >= 0, "NEGATIVE_UNIT_COST_FORBIDDEN");

        StockEntryEntity entry = new StockEntryEntity();
        entry.id = UUID.randomUUID();
        entry.transactionId = transactionId;
        entry.partId = partId;
        entry.bucketId = bucketId;
        entry.signedQtyBase = signedQtyBase;
        entry.unitCostSnapshot = unitCostSnapshot;
        entry.currency = "XAF";
        entry.createdAt = Instant.now();
        return entry;
    }

    public UUID getId() { return id; }
    public UUID getTransactionId() { return transactionId; }
    public StockTransactionEntity getTransaction() { return transaction; }
    public UUID getPartId() { return partId; }
    public PartEntity getPart() { return part; }
    public UUID getBucketId() { return bucketId; }
    public StockBucketEntity getBucket() { return bucket; }
    public BigDecimal getSignedQtyBase() { return signedQtyBase; }
    public BigDecimal getUnitCostSnapshot() { return unitCostSnapshot; }
    public String getCurrency() { return currency; }
    public Instant getCreatedAt() { return createdAt; }
}

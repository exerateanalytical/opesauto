package com.operator.transport.auto.inventory.model;

import com.operator.transport.auto.catalog.model.PartEntity;
import com.operator.transport.auto.inventory.StockRules;
import jakarta.persistence.*;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.UUID;

/**
 * OPES AUTO M05 Perpetual Weighted-Average Inventory Valuation Layer (auto_inventory.sku_cost).
 * Maintains @OneToOne relationship to PartEntity; company-wide across branches with zero inter-branch profit.
 */
@Entity
@Table(name = "sku_cost", schema = "auto_inventory")
public class SkuCostEntity {

    @Id
    @Column(name = "part_id", nullable = false, updatable = false)
    private UUID partId;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "part_id", nullable = false, insertable = false, updatable = false)
    private PartEntity part;

    @NotNull
    @DecimalMin("0.000000")
    @Column(name = "owned_qty", nullable = false, precision = 18, scale = 6)
    private BigDecimal ownedQty = BigDecimal.ZERO;

    @NotNull
    @DecimalMin("0")
    @Column(name = "total_value_xaf", nullable = false, precision = 20, scale = 0)
    private BigDecimal totalValueXaf = BigDecimal.ZERO;

    @NotNull
    @DecimalMin("0.00000000")
    @Column(name = "moving_avg_cost", nullable = false, precision = 24, scale = 8)
    private BigDecimal movingAvgCost = BigDecimal.ZERO;

    @Version
    @Column(name = "version", nullable = false)
    private long version = 1L;

    @NotNull
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected SkuCostEntity() {
        // Required by JPA
    }

    public static SkuCostEntity initialize(UUID partId) {
        StockRules.require(partId != null, "PART_ID_REQUIRED");
        SkuCostEntity layer = new SkuCostEntity();
        layer.partId = partId;
        layer.ownedQty = BigDecimal.ZERO;
        layer.totalValueXaf = BigDecimal.ZERO;
        layer.movingAvgCost = BigDecimal.ZERO;
        layer.updatedAt = Instant.now();
        return layer;
    }

    public void applySupplierReceipt(BigDecimal receivedQty, BigDecimal unitCostXaf) {
        StockRules.require(receivedQty != null && receivedQty.compareTo(BigDecimal.ZERO) > 0, "INVALID_RECEIPT_QTY");
        StockRules.require(unitCostXaf != null && unitCostXaf.compareTo(BigDecimal.ZERO) >= 0, "INVALID_UNIT_COST");

        BigDecimal nextQty = this.ownedQty.add(receivedQty);
        BigDecimal addedValue = receivedQty.multiply(unitCostXaf).setScale(0, RoundingMode.HALF_UP);
        BigDecimal nextValue = this.totalValueXaf.add(addedValue);
        BigDecimal nextAvg = nextQty.compareTo(BigDecimal.ZERO) == 0
                ? BigDecimal.ZERO
                : nextValue.divide(nextQty, 8, RoundingMode.HALF_UP);

        this.ownedQty = nextQty;
        this.totalValueXaf = nextValue;
        this.movingAvgCost = nextAvg;
        this.updatedAt = Instant.now();
    }

    public BigDecimal relieveAtMovingAverage(BigDecimal issueQty) {
        StockRules.require(issueQty != null && issueQty.compareTo(BigDecimal.ZERO) > 0, "INVALID_ISSUE_QTY");
        BigDecimal nextQty = this.ownedQty.subtract(issueQty);
        StockRules.require(nextQty.compareTo(BigDecimal.ZERO) >= 0, "NEGATIVE_OWNED_QTY_FORBIDDEN");

        BigDecimal cogsXaf = issueQty.multiply(this.movingAvgCost).setScale(0, RoundingMode.HALF_UP);
        if (cogsXaf.compareTo(this.totalValueXaf) > 0) {
            cogsXaf = this.totalValueXaf;
        }
        this.ownedQty = nextQty;
        this.totalValueXaf = nextQty.compareTo(BigDecimal.ZERO) == 0
                ? BigDecimal.ZERO
                : this.totalValueXaf.subtract(cogsXaf);
        this.updatedAt = Instant.now();
        return cogsXaf;
    }

    public UUID getPartId() { return partId; }
    public PartEntity getPart() { return part; }
    public BigDecimal getOwnedQty() { return ownedQty; }
    public BigDecimal getTotalValueXaf() { return totalValueXaf; }
    public BigDecimal getMovingAvgCost() { return movingAvgCost; }
    public long getVersion() { return version; }
    public Instant getUpdatedAt() { return updatedAt; }
}

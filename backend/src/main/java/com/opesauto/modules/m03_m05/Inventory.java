package com.opesauto.modules.m03_m05;

import com.operator.transport.auto.inventory.StockRules;
import jakarta.persistence.*;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * OPES AUTO M05 Relational JPA Entity: Inventory (table: inventory).
 * Maps each unique (part_id, location_id) stock position via @ManyToOne to SparePart and Warehouse,
 * uses @Version for optimistic locking, and strictly enforces the non-negative quantity_on_hand
 * and non-negative available-stock invariants across Java validation and PostgreSQL triggers.
 */
@Entity
@Table(
        name = "inventory",
        uniqueConstraints = {
                @UniqueConstraint(name = "uq_inventory_part_location", columnNames = {"part_id", "location_id"})
        },
        indexes = {
                @Index(name = "idx_inventory_location_part", columnList = "location_id, part_id"),
                @Index(name = "idx_inventory_part", columnList = "part_id")
        }
)
public class Inventory {

    private static final BigDecimal MAX_BALANCE_CAP = BigDecimal.valueOf(StockRules.MAX_BALANCE);

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "part_id", nullable = false, updatable = false)
    private SparePart sparePart;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "location_id", nullable = false, updatable = false)
    private Warehouse warehouse;

    @NotNull
    @DecimalMin("0.000000")
    @DecimalMax("1000000000000.000000")
    @Column(name = "quantity_on_hand", nullable = false, precision = 18, scale = 6)
    private BigDecimal quantityOnHand = BigDecimal.ZERO;

    @NotNull
    @DecimalMin("0.000000")
    @Column(name = "quantity_reserved", nullable = false, precision = 18, scale = 6)
    private BigDecimal quantityReserved = BigDecimal.ZERO;

    @NotNull
    @DecimalMin("0.000000")
    @Column(name = "quantity_in_transit", nullable = false, precision = 18, scale = 6)
    private BigDecimal quantityInTransit = BigDecimal.ZERO;

    @NotNull
    @DecimalMin("0.000000")
    @Column(name = "quantity_quarantine", nullable = false, precision = 18, scale = 6)
    private BigDecimal quantityQuarantine = BigDecimal.ZERO;

    @NotNull
    @DecimalMin("0.000000")
    @Column(name = "quantity_damaged", nullable = false, precision = 18, scale = 6)
    private BigDecimal quantityDamaged = BigDecimal.ZERO;

    @NotNull
    @DecimalMin("0.000000")
    @Column(name = "quantity_offline_allocated", nullable = false, precision = 18, scale = 6)
    private BigDecimal quantityOfflineAllocated = BigDecimal.ZERO;

    @NotNull
    @DecimalMin("0.000000")
    @Column(name = "reorder_point", nullable = false, precision = 18, scale = 6)
    private BigDecimal reorderPoint = BigDecimal.ZERO;

    @Version
    @Column(name = "version", nullable = false)
    private Long version = 0L;

    @NotNull
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @OneToMany(mappedBy = "inventory", fetch = FetchType.LAZY)
    private Set<StockMovement> movements = new LinkedHashSet<>();

    protected Inventory() {
        // Required by JPA
    }

    public static Inventory initialize(
            SparePart sparePart,
            Warehouse warehouse,
            BigDecimal initialQuantityOnHand,
            BigDecimal reorderPoint
    ) {
        StockRules.require(sparePart != null && sparePart.getId() != null, "SPARE_PART_REQUIRED");
        StockRules.require(warehouse != null && warehouse.getId() != null, "WAREHOUSE_REQUIRED");
        BigDecimal qty = initialQuantityOnHand == null ? BigDecimal.ZERO : initialQuantityOnHand;
        BigDecimal reorder = reorderPoint == null ? BigDecimal.ZERO : reorderPoint;
        assertNonNegativeWithinCap(qty);
        StockRules.require(reorder.compareTo(BigDecimal.ZERO) >= 0, "INVALID_REORDER_POINT");

        Inventory inv = new Inventory();
        inv.id = UUID.randomUUID();
        inv.sparePart = sparePart;
        inv.warehouse = warehouse;
        inv.quantityOnHand = qty;
        inv.reorderPoint = reorder;
        inv.updatedAt = Instant.now();
        return inv;
    }

    public BigDecimal getAvailableQuantity() {
        return this.quantityOnHand
                .subtract(this.quantityReserved)
                .subtract(this.quantityOfflineAllocated);
    }

    public boolean canDispatch(BigDecimal dispatchQty, boolean fromReserved) {
        if (dispatchQty == null || dispatchQty.compareTo(BigDecimal.ZERO) <= 0) {
            return false;
        }
        if (this.quantityOnHand.compareTo(dispatchQty) < 0) {
            return false;
        }
        if (fromReserved) {
            return this.quantityReserved.compareTo(dispatchQty) >= 0
                    && this.quantityOnHand.subtract(dispatchQty)
                    .compareTo(this.quantityReserved.subtract(dispatchQty).add(this.quantityOfflineAllocated)) >= 0;
        }
        return getAvailableQuantity().compareTo(dispatchQty) >= 0;
    }

    public void reserve(BigDecimal qty) {
        StockRules.require(qty != null && qty.compareTo(BigDecimal.ZERO) > 0, "INVALID_RESERVE_QUANTITY");
        StockRules.require(getAvailableQuantity().compareTo(qty) >= 0, "INSUFFICIENT_AVAILABLE_STOCK");
        this.quantityReserved = this.quantityReserved.add(qty);
        assertInvariants();
        this.updatedAt = Instant.now();
    }

    public void releaseReservation(BigDecimal qty) {
        StockRules.require(qty != null && qty.compareTo(BigDecimal.ZERO) > 0, "INVALID_RELEASE_QUANTITY");
        StockRules.require(this.quantityReserved.compareTo(qty) >= 0, "INSUFFICIENT_RESERVED_STOCK");
        this.quantityReserved = this.quantityReserved.subtract(qty);
        assertInvariants();
        this.updatedAt = Instant.now();
    }

    public void dispatch(BigDecimal dispatchQty, boolean fromReserved, boolean trackInTransit) {
        StockRules.require(dispatchQty != null && dispatchQty.compareTo(BigDecimal.ZERO) > 0, "INVALID_DISPATCH_QUANTITY");
        StockRules.require(this.quantityOnHand.compareTo(dispatchQty) >= 0, "NEGATIVE_STOCK_FORBIDDEN");
        if (fromReserved) {
            StockRules.require(this.quantityReserved.compareTo(dispatchQty) >= 0, "INSUFFICIENT_RESERVED_STOCK");
            this.quantityReserved = this.quantityReserved.subtract(dispatchQty);
        } else {
            StockRules.require(getAvailableQuantity().compareTo(dispatchQty) >= 0, "INSUFFICIENT_AVAILABLE_STOCK");
        }
        this.quantityOnHand = this.quantityOnHand.subtract(dispatchQty);
        if (trackInTransit) {
            this.quantityInTransit = this.quantityInTransit.add(dispatchQty);
        }
        assertInvariants();
        this.updatedAt = Instant.now();
    }

    public void receive(BigDecimal receiptQty) {
        StockRules.require(receiptQty != null && receiptQty.compareTo(BigDecimal.ZERO) > 0, "INVALID_RECEIPT_QUANTITY");
        BigDecimal next = this.quantityOnHand.add(receiptQty);
        assertNonNegativeWithinCap(next);
        this.quantityOnHand = next;
        assertInvariants();
        this.updatedAt = Instant.now();
    }

    private void assertInvariants() {
        assertNonNegativeWithinCap(this.quantityOnHand);
        StockRules.require(this.quantityReserved.compareTo(BigDecimal.ZERO) >= 0, "NEGATIVE_RESERVED_FORBIDDEN");
        StockRules.require(this.quantityInTransit.compareTo(BigDecimal.ZERO) >= 0, "NEGATIVE_IN_TRANSIT_FORBIDDEN");
        StockRules.require(this.quantityQuarantine.compareTo(BigDecimal.ZERO) >= 0, "NEGATIVE_QUARANTINE_FORBIDDEN");
        StockRules.require(this.quantityDamaged.compareTo(BigDecimal.ZERO) >= 0, "NEGATIVE_DAMAGED_FORBIDDEN");
        StockRules.require(this.quantityOfflineAllocated.compareTo(BigDecimal.ZERO) >= 0, "NEGATIVE_OFFLINE_ALLOC_FORBIDDEN");
        StockRules.require(getAvailableQuantity().compareTo(BigDecimal.ZERO) >= 0, "NEGATIVE_AVAILABLE_STOCK_FORBIDDEN");
    }

    private static void assertNonNegativeWithinCap(BigDecimal candidate) {
        StockRules.require(candidate != null && candidate.compareTo(BigDecimal.ZERO) >= 0, "NEGATIVE_STOCK_FORBIDDEN");
        StockRules.require(candidate.compareTo(MAX_BALANCE_CAP) <= 0, "STOCK_BALANCE_CAP_EXCEEDED");
    }

    @PrePersist
    @PreUpdate
    void onSave() {
        assertInvariants();
        this.updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public SparePart getSparePart() { return sparePart; }
    public Warehouse getWarehouse() { return warehouse; }
    public BigDecimal getQuantityOnHand() { return quantityOnHand; }
    public BigDecimal getQuantityReserved() { return quantityReserved; }
    public BigDecimal getQuantityInTransit() { return quantityInTransit; }
    public BigDecimal getQuantityQuarantine() { return quantityQuarantine; }
    public BigDecimal getQuantityDamaged() { return quantityDamaged; }
    public BigDecimal getQuantityOfflineAllocated() { return quantityOfflineAllocated; }
    public BigDecimal getReorderPoint() { return reorderPoint; }
    public Long getVersion() { return version; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Set<StockMovement> getMovements() { return Collections.unmodifiableSet(movements); }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Inventory other)) return false;
        return Objects.equals(id, other.id);
    }

    @Override
    public int hashCode() {
        return Objects.hashCode(id);
    }
}

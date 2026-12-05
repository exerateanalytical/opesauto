package com.opesauto.modules.m03_m05;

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
 * OPES AUTO M05 Append-Only JPA Entity: StockMovement (table: stock_movements).
 * Records every authorized stock mutation with @ManyToOne links to Inventory, SparePart,
 * and source/destination Warehouses, actor/approval IDs, and idempotency key.
 */
@Entity
@Table(
        name = "stock_movements",
        indexes = {
                @Index(name = "idx_stock_movements_part_loc_time", columnList = "part_id, location_id, occurred_at"),
                @Index(name = "idx_stock_movements_reference", columnList = "reference_code")
        }
)
public class StockMovement {

    public enum MovementType {
        RECEIPT,
        RESERVE,
        RELEASE_RESERVATION,
        DISPATCH,
        TRANSFER_IN,
        SALE_ISSUE,
        RETURN_IN,
        QUARANTINE_MOVE,
        ADJUSTMENT_REVERSAL
    }

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "inventory_id", nullable = false, updatable = false)
    private Inventory inventory;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "part_id", nullable = false, updatable = false)
    private SparePart sparePart;

    @NotNull
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "location_id", nullable = false, updatable = false)
    private Warehouse warehouse;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "destination_location_id", updatable = false)
    private Warehouse destinationWarehouse;

    @NotNull
    @Enumerated(EnumType.STRING)
    @Column(name = "movement_type", nullable = false, updatable = false, length = 32)
    private MovementType movementType;

    @NotNull
    @Column(name = "quantity_delta", nullable = false, updatable = false, precision = 18, scale = 6)
    private BigDecimal quantityDelta;

    @NotNull
    @DecimalMin("0.000000")
    @Column(name = "balance_before", nullable = false, updatable = false, precision = 18, scale = 6)
    private BigDecimal balanceBefore;

    @NotNull
    @DecimalMin("0.000000")
    @Column(name = "balance_after", nullable = false, updatable = false, precision = 18, scale = 6)
    private BigDecimal balanceAfter;

    @NotNull
    @DecimalMin("0.00")
    @Column(name = "unit_cost_xaf", nullable = false, updatable = false, precision = 18, scale = 2)
    private BigDecimal unitCostXaf = BigDecimal.ZERO;

    @NotBlank
    @Size(max = 64)
    @Column(name = "reference_code", nullable = false, updatable = false, length = 64)
    private String referenceCode;

    @NotBlank
    @Size(max = 240)
    @Column(name = "reason", nullable = false, updatable = false, length = 240)
    private String reason;

    @NotNull
    @Column(name = "actor_id", nullable = false, updatable = false)
    private UUID actorId;

    @Column(name = "approval_id", updatable = false)
    private UUID approvalId;

    @NotBlank
    @Size(max = 120)
    @Column(name = "idempotency_key", nullable = false, unique = true, updatable = false, length = 120)
    private String idempotencyKey;

    @NotNull
    @Column(name = "occurred_at", nullable = false, updatable = false)
    private Instant occurredAt;

    protected StockMovement() {
        // Required by JPA
    }

    public static StockMovement record(
            Inventory inventory,
            Warehouse destinationWarehouse,
            MovementType movementType,
            BigDecimal quantityDelta,
            BigDecimal balanceBefore,
            BigDecimal balanceAfter,
            BigDecimal unitCostXaf,
            String referenceCode,
            String reason,
            UUID actorId,
            UUID approvalId,
            String idempotencyKey
    ) {
        StockRules.require(inventory != null && inventory.getId() != null, "INVENTORY_REQUIRED");
        StockRules.require(movementType != null, "MOVEMENT_TYPE_REQUIRED");
        StockRules.require(quantityDelta != null && quantityDelta.compareTo(BigDecimal.ZERO) != 0, "ZERO_DELTA_FORBIDDEN");
        StockRules.require(balanceBefore != null && balanceBefore.compareTo(BigDecimal.ZERO) >= 0, "INVALID_BALANCE_BEFORE");
        StockRules.require(balanceAfter != null && balanceAfter.compareTo(BigDecimal.ZERO) >= 0, "NEGATIVE_STOCK_FORBIDDEN");
        StockRules.require(referenceCode != null && !referenceCode.isBlank(), "REFERENCE_CODE_REQUIRED");
        StockRules.require(reason != null && !reason.isBlank(), "REASON_REQUIRED");
        StockRules.require(actorId != null, "ACTOR_REQUIRED");
        StockRules.require(idempotencyKey != null && !idempotencyKey.isBlank(), "IDEMPOTENCY_KEY_REQUIRED");
        if (destinationWarehouse != null) {
            StockRules.distinct(inventory.getWarehouse().getId(), destinationWarehouse.getId(), "SAME_SOURCE_DESTINATION_FORBIDDEN");
        }

        StockMovement m = new StockMovement();
        m.id = UUID.randomUUID();
        m.inventory = inventory;
        m.sparePart = inventory.getSparePart();
        m.warehouse = inventory.getWarehouse();
        m.destinationWarehouse = destinationWarehouse;
        m.movementType = movementType;
        m.quantityDelta = quantityDelta;
        m.balanceBefore = balanceBefore;
        m.balanceAfter = balanceAfter;
        m.unitCostXaf = unitCostXaf == null ? BigDecimal.ZERO : unitCostXaf;
        m.referenceCode = referenceCode.trim();
        m.reason = reason.trim();
        m.actorId = actorId;
        m.approvalId = approvalId;
        m.idempotencyKey = idempotencyKey.trim();
        m.occurredAt = Instant.now();
        return m;
    }

    public UUID getId() { return id; }
    public Inventory getInventory() { return inventory; }
    public SparePart getSparePart() { return sparePart; }
    public Warehouse getWarehouse() { return warehouse; }
    public Warehouse getDestinationWarehouse() { return destinationWarehouse; }
    public MovementType getMovementType() { return movementType; }
    public BigDecimal getQuantityDelta() { return quantityDelta; }
    public BigDecimal getBalanceBefore() { return balanceBefore; }
    public BigDecimal getBalanceAfter() { return balanceAfter; }
    public BigDecimal getUnitCostXaf() { return unitCostXaf; }
    public String getReferenceCode() { return referenceCode; }
    public String getReason() { return reason; }
    public UUID getActorId() { return actorId; }
    public UUID getApprovalId() { return approvalId; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public Instant getOccurredAt() { return occurredAt; }
}

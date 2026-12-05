package com.opesauto.modules.m03_m05.service;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.PolicyDecisionEngine;
import com.operator.transport.auto.inventory.StockRules;
import com.opesauto.modules.m03_m05.Inventory;
import com.opesauto.modules.m03_m05.SparePart;
import com.opesauto.modules.m03_m05.StockMovement;
import com.opesauto.modules.m03_m05.StockMovement.MovementType;
import com.opesauto.modules.m03_m05.Warehouse;
import com.opesauto.modules.m03_m05.repository.InventoryRepository;
import com.opesauto.modules.m03_m05.repository.SparePartRepository;
import com.opesauto.modules.m03_m05.repository.StockMovementRepository;
import com.opesauto.modules.m03_m05.repository.WarehouseRepository;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

/**
 * OPES AUTO M03/M05 Authoritative Transactional Inventory Dispatch & Availability Service.
 * Enforces resource-level branch authorization, idempotency deduplication, serialized locking,
 * @Version optimistic concurrency validation, and pre-dispatch stock availability checks so
 * quantity_on_hand can never drop below zero.
 */
@Service
public class InventoryDispatchService {

    private final InventoryRepository inventoryRepository;
    private final SparePartRepository sparePartRepository;
    private final WarehouseRepository warehouseRepository;
    private final StockMovementRepository stockMovementRepository;
    private final PolicyDecisionEngine policy;
    private final AuditChainService audit;

    public InventoryDispatchService(
            InventoryRepository inventoryRepository,
            SparePartRepository sparePartRepository,
            WarehouseRepository warehouseRepository,
            StockMovementRepository stockMovementRepository,
            PolicyDecisionEngine policy,
            AuditChainService audit
    ) {
        this.inventoryRepository = inventoryRepository;
        this.sparePartRepository = sparePartRepository;
        this.warehouseRepository = warehouseRepository;
        this.stockMovementRepository = stockMovementRepository;
        this.policy = policy;
        this.audit = audit;
    }

    public record DispatchCommand(
            UUID partId,
            UUID sourceLocationId,
            UUID destinationLocationId,
            BigDecimal quantity,
            boolean fromReserved,
            Long expectedVersion,
            String referenceCode,
            String reason,
            UUID approvalId,
            String idempotencyKey
    ) {}

    public record ReserveCommand(
            UUID partId,
            UUID locationId,
            BigDecimal quantity,
            Long expectedVersion,
            String referenceCode,
            String reason,
            UUID approvalId,
            String idempotencyKey
    ) {}

    public record StockAvailability(
            UUID partId,
            UUID locationId,
            boolean sufficient,
            BigDecimal quantityOnHand,
            BigDecimal quantityReserved,
            BigDecimal quantityOfflineAllocated,
            BigDecimal availableQuantity,
            Long version
    ) {}

    public record DispatchResult(
            UUID movementId,
            UUID inventoryId,
            UUID partId,
            UUID sourceLocationId,
            UUID destinationLocationId,
            BigDecimal dispatchedQty,
            BigDecimal remainingOnHand,
            BigDecimal remainingAvailable,
            Long newVersion,
            boolean idempotentReplay
    ) {}

    @Transactional(readOnly = true)
    public StockAvailability verifyStockAvailability(
            UUID partId,
            UUID locationId,
            BigDecimal requiredQuantity,
            boolean fromReserved
    ) {
        Objects.requireNonNull(partId, "partId is required");
        Objects.requireNonNull(locationId, "locationId is required");
        if (requiredQuantity == null || requiredQuantity.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_REQUIRED_QUANTITY");
        }

        Inventory inv = inventoryRepository.findByPartAndLocation(partId, locationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "INVENTORY_POSITION_NOT_FOUND"));

        return new StockAvailability(
                partId,
                locationId,
                inv.canDispatch(requiredQuantity, fromReserved),
                inv.getQuantityOnHand(),
                inv.getQuantityReserved(),
                inv.getQuantityOfflineAllocated(),
                inv.getAvailableQuantity(),
                inv.getVersion()
        );
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public StockMovement reserveStock(ActorContext actor, ReserveCommand cmd) {
        Objects.requireNonNull(actor, "actor is required");
        Objects.requireNonNull(cmd, "cmd is required");

        UUID corrId = UUID.randomUUID();
        Optional<StockMovement> existing = stockMovementRepository.findByIdempotencyKey(cmd.idempotencyKey());
        if (existing.isPresent()) {
            return existing.get();
        }

        Inventory inv = inventoryRepository.findByPartAndLocationForUpdate(cmd.partId(), cmd.locationId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "INVENTORY_POSITION_NOT_FOUND"));

        var decision = policy.decide(actor, "auto.transfer.approve", inv.getWarehouse().getBranchCode(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        if (!inv.getWarehouse().isActive()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "WAREHOUSE_INACTIVE");
        }

        verifyExpectedVersion(inv, cmd.expectedVersion());

        BigDecimal onHandBefore = inv.getQuantityOnHand();
        try {
            inv.reserve(cmd.quantity());
            inventoryRepository.saveAndFlush(inv);
        } catch (StockRules.Violation v) {
            audit.recordDecision(actor, "auto.transfer.approve", inv.getId().toString(), "DENY", v.code(), corrId, cmd.referenceCode());
            throw new ResponseStatusException(HttpStatus.CONFLICT, v.code());
        } catch (OptimisticLockingFailureException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "CONCURRENT_INVENTORY_MODIFICATION", ex);
        }

        StockMovement movement = StockMovement.record(
                inv,
                null,
                MovementType.RESERVE,
                cmd.quantity(),
                onHandBefore,
                inv.getQuantityOnHand(),
                inv.getSparePart().getUnitCostXaf(),
                cmd.referenceCode(),
                cmd.reason(),
                actor.principalId(),
                cmd.approvalId(),
                cmd.idempotencyKey()
        );
        StockMovement saved = stockMovementRepository.save(movement);
        audit.recordDecision(actor, "auto.transfer.approve", inv.getId().toString(), "ALLOW", "STOCK_RESERVED", corrId, cmd.referenceCode());
        return saved;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public DispatchResult verifyAndDispatchStock(ActorContext actor, DispatchCommand cmd) {
        Objects.requireNonNull(actor, "actor is required");
        Objects.requireNonNull(cmd, "cmd is required");

        UUID corrId = UUID.randomUUID();
        if (cmd.quantity() == null || cmd.quantity().compareTo(BigDecimal.ZERO) <= 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_DISPATCH_QUANTITY");
        }
        if (cmd.idempotencyKey() == null || cmd.idempotencyKey().isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "IDEMPOTENCY_KEY_REQUIRED");
        }
        if (cmd.destinationLocationId() != null && cmd.destinationLocationId().equals(cmd.sourceLocationId())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "SAME_SOURCE_DESTINATION_FORBIDDEN");
        }

        Optional<StockMovement> replay = stockMovementRepository.findByIdempotencyKey(cmd.idempotencyKey());
        if (replay.isPresent()) {
            StockMovement prev = replay.get();
            Inventory inv = prev.getInventory();
            var replayDecision = policy.decide(actor, "auto.dispatch.execute", inv.getWarehouse().getBranchCode(), null, false, corrId);
            if (!replayDecision.allowed()) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, replayDecision.safeReason());
            }
            return new DispatchResult(
                    prev.getId(),
                    inv.getId(),
                    prev.getSparePart().getId(),
                    prev.getWarehouse().getId(),
                    prev.getDestinationWarehouse() == null ? null : prev.getDestinationWarehouse().getId(),
                    prev.getQuantityDelta().abs(),
                    inv.getQuantityOnHand(),
                    inv.getAvailableQuantity(),
                    inv.getVersion(),
                    true
            );
        }

        Inventory inv = inventoryRepository.findByPartAndLocationForUpdate(cmd.partId(), cmd.sourceLocationId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "INVENTORY_POSITION_NOT_FOUND"));

        var decision = policy.decide(actor, "auto.dispatch.execute", inv.getWarehouse().getBranchCode(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        if (!inv.getWarehouse().isActive()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "SOURCE_WAREHOUSE_INACTIVE");
        }

        Warehouse destinationWarehouse = null;
        if (cmd.destinationLocationId() != null) {
            destinationWarehouse = warehouseRepository.findById(cmd.destinationLocationId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "DESTINATION_WAREHOUSE_NOT_FOUND"));
            if (!destinationWarehouse.isActive()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "DESTINATION_WAREHOUSE_INACTIVE");
            }
        }

        verifyExpectedVersion(inv, cmd.expectedVersion());

        if (!inv.canDispatch(cmd.quantity(), cmd.fromReserved())) {
            audit.recordDecision(
                    actor,
                    "auto.dispatch.execute",
                    inv.getId().toString(),
                    "DENY",
                    "INSUFFICIENT_STOCK_BEFORE_DISPATCH",
                    corrId,
                    cmd.referenceCode()
            );
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "INSUFFICIENT_STOCK_FOR_DISPATCH: requested=" + cmd.quantity()
                            + ", onHand=" + inv.getQuantityOnHand()
                            + ", available=" + inv.getAvailableQuantity()
            );
        }

        BigDecimal balanceBefore = inv.getQuantityOnHand();
        boolean trackInTransit = destinationWarehouse != null;

        try {
            inv.dispatch(cmd.quantity(), cmd.fromReserved(), trackInTransit);
            inv = inventoryRepository.saveAndFlush(inv);
        } catch (StockRules.Violation v) {
            audit.recordDecision(actor, "auto.dispatch.execute", inv.getId().toString(), "DENY", v.code(), corrId, cmd.referenceCode());
            throw new ResponseStatusException(HttpStatus.CONFLICT, v.code());
        } catch (OptimisticLockingFailureException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "CONCURRENT_INVENTORY_MODIFICATION", ex);
        }

        StockMovement movement = StockMovement.record(
                inv,
                destinationWarehouse,
                MovementType.DISPATCH,
                cmd.quantity().negate(),
                balanceBefore,
                inv.getQuantityOnHand(),
                inv.getSparePart().getUnitCostXaf(),
                cmd.referenceCode(),
                cmd.reason(),
                actor.principalId(),
                cmd.approvalId(),
                cmd.idempotencyKey()
        );
        StockMovement savedMovement = stockMovementRepository.save(movement);

        audit.recordDecision(
                actor,
                "auto.dispatch.execute",
                inv.getId().toString(),
                "ALLOW",
                "DISPATCHED_" + cmd.quantity(),
                corrId,
                savedMovement.getId().toString()
        );

        return new DispatchResult(
                savedMovement.getId(),
                inv.getId(),
                inv.getSparePart().getId(),
                inv.getWarehouse().getId(),
                destinationWarehouse == null ? null : destinationWarehouse.getId(),
                cmd.quantity(),
                inv.getQuantityOnHand(),
                inv.getAvailableQuantity(),
                inv.getVersion(),
                false
        );
    }

    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public StockMovement receiveStock(
            ActorContext actor,
            UUID partId,
            UUID locationId,
            BigDecimal quantity,
            String referenceCode,
            String reason,
            String idempotencyKey
    ) {
        Objects.requireNonNull(actor, "actor is required");
        UUID corrId = UUID.randomUUID();

        Optional<StockMovement> existing = stockMovementRepository.findByIdempotencyKey(idempotencyKey);
        if (existing.isPresent()) {
            return existing.get();
        }

        Inventory inv = inventoryRepository.findByPartAndLocationForUpdate(partId, locationId)
                .orElseGet(() -> {
                    SparePart part = sparePartRepository.findById(partId)
                            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "SPARE_PART_NOT_FOUND"));
                    Warehouse warehouse = warehouseRepository.findById(locationId)
                            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "WAREHOUSE_NOT_FOUND"));
                    if (!warehouse.isActive()) {
                        throw new ResponseStatusException(HttpStatus.CONFLICT, "WAREHOUSE_INACTIVE");
                    }
                    return Inventory.initialize(part, warehouse, BigDecimal.ZERO, part.getMinStockLevel());
                });

        var decision = policy.decide(actor, "auto.receipt.confirm", inv.getWarehouse().getBranchCode(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        BigDecimal before = inv.getQuantityOnHand();
        try {
            inv.receive(quantity);
            inv = inventoryRepository.saveAndFlush(inv);
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, v.code());
        }

        StockMovement movement = StockMovement.record(
                inv,
                null,
                MovementType.RECEIPT,
                quantity,
                before,
                inv.getQuantityOnHand(),
                inv.getSparePart().getUnitCostXaf(),
                referenceCode,
                reason,
                actor.principalId(),
                null,
                idempotencyKey
        );
        StockMovement saved = stockMovementRepository.save(movement);
        audit.recordDecision(actor, "auto.receipt.confirm", inv.getId().toString(), "ALLOW", "STOCK_RECEIVED", corrId, referenceCode);
        return saved;
    }

    private static void verifyExpectedVersion(Inventory inv, Long expectedVersion) {
        if (expectedVersion != null && !Objects.equals(inv.getVersion(), expectedVersion)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "OPTIMISTIC_LOCK_VERSION_MISMATCH: expected=" + expectedVersion + ", actual=" + inv.getVersion()
            );
        }
    }
}

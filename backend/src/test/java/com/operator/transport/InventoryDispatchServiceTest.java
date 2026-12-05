package com.operator.transport;

import com.operator.transport.auto.catalog.model.CatalogEnums.PartCondition;
import com.operator.transport.auto.catalog.model.CatalogEnums.PartLifecycleStatus;
import com.operator.transport.auto.inventory.StockRules;
import com.opesauto.modules.m03_m05.Inventory;
import com.opesauto.modules.m03_m05.SparePart;
import com.opesauto.modules.m03_m05.StockMovement;
import com.opesauto.modules.m03_m05.Warehouse;
import com.opesauto.modules.m03_m05.service.InventoryDispatchService;
import jakarta.persistence.Version;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Unit tests verifying M03/M05 SparePart, Warehouse, Inventory, StockMovement JPA entities,
 * @Version optimistic locking fields, Maker != Checker SoD, strict no-negative-stock invariants,
 * and @Transactional dispatch service boundaries.
 */
class InventoryDispatchServiceTest {

    @Test
    void entitiesDeclareOptimisticLockingVersionFields() throws NoSuchFieldException {
        for (Class<?> entityClass : new Class<?>[]{SparePart.class, Warehouse.class, Inventory.class}) {
            Field versionField = entityClass.getDeclaredField("version");
            assertNotNull(versionField.getAnnotation(Version.class),
                    entityClass.getSimpleName() + " must declare @Version for optimistic locking");
        }
    }

    @Test
    void dispatchServiceDeclaresTransactionalBoundary() throws NoSuchMethodException {
        Method dispatchMethod = InventoryDispatchService.class.getDeclaredMethod(
                "verifyAndDispatchStock",
                com.operator.transport.authorization.ActorContext.class,
                InventoryDispatchService.DispatchCommand.class
        );
        Transactional tx = dispatchMethod.getAnnotation(Transactional.class);
        assertNotNull(tx, "verifyAndDispatchStock must declare @Transactional");
    }

    @Test
    void inventoryStrictlyPreventsNegativeQuantityOnHandAndOverReservation() {
        UUID clerkId = UUID.randomUUID();
        UUID reviewerId = UUID.randomUUID();

        SparePart part = SparePart.createDraft(
                null, "OA-BRK-401", "Wabco", "4324101020", "A0004295695",
                "Cartouche dessiccateur d'air", "Air Dryer Cartridge", "BRAKING",
                "UNIT", PartCondition.NEW, BigDecimal.valueOf(5),
                BigDecimal.valueOf(18_500), BigDecimal.valueOf(27_500), clerkId
        );
        assertThrows(StockRules.Violation.class, () -> part.publish(clerkId));
        part.publish(reviewerId);
        assertEquals(PartLifecycleStatus.PUBLISHED, part.getLifecycleStatus());

        Warehouse dlaWh = Warehouse.create(
                null, "BR-DLA", "WH-DLA-01", "Entrepôt Central Douala",
                Warehouse.LocationType.WAREHOUSE, "Douala", "Zone Industrielle Bonabéri"
        );
        Warehouse ydeShop = Warehouse.create(
                null, "BR-YDE", "SH-YDE-01", "Boutique Yaoundé Mvan",
                Warehouse.LocationType.SHOP, "Yaoundé", "Carrefour Mvan"
        );

        assertThrows(StockRules.Violation.class, () ->
                Inventory.initialize(part, dlaWh, BigDecimal.valueOf(-1), BigDecimal.ZERO));

        Inventory inv = Inventory.initialize(part, dlaWh, BigDecimal.valueOf(10), BigDecimal.valueOf(3));
        assertEquals(0, inv.getAvailableQuantity().compareTo(BigDecimal.valueOf(10)));

        inv.reserve(BigDecimal.valueOf(4));
        assertEquals(0, inv.getAvailableQuantity().compareTo(BigDecimal.valueOf(6)));
        assertFalse(inv.canDispatch(BigDecimal.valueOf(7), false));
        assertTrue(inv.canDispatch(BigDecimal.valueOf(4), true));

        // Attempting to dispatch more than available or on-hand must fail without mutating balance
        StockRules.Violation overDispatch = assertThrows(
                StockRules.Violation.class,
                () -> inv.dispatch(BigDecimal.valueOf(7), false, true)
        );
        assertEquals("INSUFFICIENT_AVAILABLE_STOCK", overDispatch.code());
        assertEquals(0, inv.getQuantityOnHand().compareTo(BigDecimal.valueOf(10)));

        // Dispatch reserved 4 units into transit
        inv.dispatch(BigDecimal.valueOf(4), true, true);
        assertEquals(0, inv.getQuantityOnHand().compareTo(BigDecimal.valueOf(6)));
        assertEquals(0, inv.getQuantityReserved().compareTo(BigDecimal.ZERO));
        assertEquals(0, inv.getQuantityInTransit().compareTo(BigDecimal.valueOf(4)));

        // Dispatching beyond remaining quantityOnHand must trigger NEGATIVE_STOCK_FORBIDDEN
        StockRules.Violation negativeAttempt = assertThrows(
                StockRules.Violation.class,
                () -> inv.dispatch(BigDecimal.valueOf(7), false, false)
        );
        assertEquals("NEGATIVE_STOCK_FORBIDDEN", negativeAttempt.code());
        assertEquals(0, inv.getQuantityOnHand().compareTo(BigDecimal.valueOf(6)));

        // StockMovement rejects same-location transfer and records valid movement cleanly
        assertThrows(StockRules.Violation.class, () ->
                StockMovement.record(inv, dlaWh, StockMovement.MovementType.DISPATCH,
                        BigDecimal.valueOf(-4), BigDecimal.valueOf(10), BigDecimal.valueOf(6),
                        part.getUnitCostXaf(), "TRF-001", "Transfer", clerkId, reviewerId, "idem-bad"));

        StockMovement validMove = StockMovement.record(
                inv, ydeShop, StockMovement.MovementType.DISPATCH,
                BigDecimal.valueOf(-4), BigDecimal.valueOf(10), BigDecimal.valueOf(6),
                part.getUnitCostXaf(), "TRF-001", "Approved branch replenishment",
                clerkId, reviewerId, "idem-ok-001"
        );
        assertEquals(ydeShop.getId(), validMove.getDestinationWarehouse().getId());
        assertEquals(0, validMove.getBalanceAfter().compareTo(BigDecimal.valueOf(6)));
    }
}

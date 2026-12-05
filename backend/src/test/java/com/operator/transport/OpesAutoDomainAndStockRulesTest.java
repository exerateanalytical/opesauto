package com.operator.transport;

import com.operator.transport.auto.inventory.StockRules;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Random;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * OPES AUTO Domain Invariants & 10,000-Case Deterministic Stock Conservation Test Suite.
 */
class OpesAutoDomainAndStockRulesTest {

    @Test
    void enforcesMakerCheckerAndDistinctDispatcherReceiver() {
        UUID actor = UUID.randomUUID();
        assertThrows(StockRules.Violation.class, () -> StockRules.distinct(actor, actor));
        assertDoesNotThrow(() -> StockRules.distinct(actor, UUID.randomUUID()));
    }

    @Test
    void enforcesEndToEndTransferConservationAcross10000DeterministicCases() {
        Random rng = new Random(20261205L);
        for (int i = 0; i < 10_000; i++) {
            long startSrcSellable = 10 + rng.nextInt(500);
            long startDstSellable = rng.nextInt(200);
            StockRules.Balance src = new StockRules.Balance(startSrcSellable, 0, 0, 0, 0, 0);
            StockRules.Balance dst = new StockRules.Balance(startDstSellable, 0, 0, 0, 0, 0);

            long requested = 1 + rng.nextInt((int) startSrcSellable);
            long approved = 1 + rng.nextInt((int) requested);

            StockRules.Balance reservedSrc = StockRules.reserve(src, requested, approved);
            assertEquals(startSrcSellable - approved, reservedSrc.available());

            StockRules.Balance dispatchedSrc = StockRules.dispatchFromReserved(reservedSrc, approved);
            assertEquals(startSrcSellable - approved, dispatchedSrc.sellable());
            assertEquals(0, dispatchedSrc.reserved());
            assertEquals(approved, dispatchedSrc.inTransit());

            long damaged = rng.nextInt((int) Math.min(approved + 1, 4));
            long missing = rng.nextInt((int) Math.min(approved - damaged + 1, 3));
            long good = approved - damaged - missing;

            StockRules.Balance receivedDst = StockRules.receiveAtDestination(dst, approved, new StockRules.Receipt(good, damaged, missing));

            long totalBefore = startSrcSellable + startDstSellable;
            long totalAfter = dispatchedSrc.sellable() + receivedDst.sellable() + receivedDst.quarantine() + missing;
            assertEquals(totalBefore, totalAfter, "Stock conservation broken at iteration " + i);
        }
    }

    @Test
    void blocksNegativeStockOverReservationAndUnreconciledReceipt() {
        StockRules.Balance bal = new StockRules.Balance(10, 4, 0, 0, 0, 2);
        assertEquals(4, bal.available());
        assertThrows(StockRules.Violation.class, () -> StockRules.reserve(bal, 5, 5));
        assertThrows(StockRules.Violation.class, () -> StockRules.receiveAtDestination(bal, 5, new StockRules.Receipt(3, 1, 0)));
    }

    @Test
    void computesPerpetualWeightedAverageCostWithoutTransferProfit() {
        StockRules.CostLayer initial = new StockRules.CostLayer(10, 150_000L, BigDecimal.valueOf(15_000));
        StockRules.CostLayer afterReceipt = StockRules.applySupplierReceiptCost(initial, 10, 25_000L);
        assertEquals(20, afterReceipt.ownedQty());
        assertEquals(400_000L, afterReceipt.totalValueXaf());
        assertEquals(0, afterReceipt.movingAverageCost().compareTo(BigDecimal.valueOf(20_000)));
    }
}

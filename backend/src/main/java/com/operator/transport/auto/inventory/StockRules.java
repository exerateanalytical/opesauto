package com.operator.transport.auto.inventory;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.UUID;

/**
 * Pure OPES AUTO Inventory Domain Invariants (adapted from Phase 1 StockRules reference).
 * Guarantees zero negative stock, zero over-reservation, maker != checker separation of duties,
 * strict receipt reconciliation (good + damaged + missing == dispatched), and perpetual weighted
 * average valuation without inter-branch transfer profit.
 */
public final class StockRules {

    private StockRules() {}

    public static final long MAX_LINE = 1_000_000_000L;
    public static final long MAX_BALANCE = 1_000_000_000_000L;

    public record Balance(
        long sellable,
        long reserved,
        long inTransit,
        long quarantine,
        long damaged,
        long offlineAllocated
    ) {
        public Balance {
            require(sellable >= 0 && sellable <= MAX_BALANCE, "INVALID_SELLABLE_BALANCE");
            require(reserved >= 0 && reserved <= sellable, "INVALID_RESERVED_BALANCE");
            require(inTransit >= 0 && inTransit <= MAX_BALANCE, "INVALID_TRANSIT_BALANCE");
            require(quarantine >= 0 && quarantine <= MAX_BALANCE, "INVALID_QUARANTINE_BALANCE");
            require(damaged >= 0 && damaged <= MAX_BALANCE, "INVALID_DAMAGED_BALANCE");
            require(offlineAllocated >= 0 && offlineAllocated <= (sellable - reserved), "OVER_OFFLINE_ALLOCATION");
        }

        public Balance(long sellable, long reserved, long quarantine) {
            this(sellable, reserved, 0L, quarantine, 0L, 0L);
        }

        public long available() {
            return sellable - reserved - offlineAllocated;
        }

        public long physicalOnHand() {
            return Math.addExact(Math.addExact(sellable, quarantine), damaged);
        }
    }

    public record Receipt(long good, long damaged, long missing) {}

    public record CostLayer(long ownedQty, long totalValueXaf, BigDecimal movingAverageCost) {
        public CostLayer {
            require(ownedQty >= 0, "NEGATIVE_OWNED_QTY");
            require(totalValueXaf >= 0, "NEGATIVE_TOTAL_VALUE");
        }
    }

    public static class Violation extends RuntimeException {
        private final String code;

        public Violation(String code) {
            super(code);
            this.code = code;
        }

        public String code() {
            return code;
        }
    }

    public static void require(boolean pass, String code) {
        if (!pass) {
            throw new Violation(code);
        }
    }

    public static void line(long qty) {
        require(qty > 0 && qty <= MAX_LINE, "INVALID_QUANTITY");
    }

    public static void distinct(UUID actorA, UUID actorB, String code) {
        require(actorA != null && actorB != null && !actorA.equals(actorB), code);
    }

    public static void distinct(UUID actorA, UUID actorB) {
        distinct(actorA, actorB, "MAKER_CHECKER_REQUIRED");
    }

    public static void version(long actual, long expected) {
        require(actual == expected, "STALE_VERSION");
    }

    public static void state(String actual, String expected) {
        require(actual != null && actual.equals(expected), "INVALID_STATE");
    }

    public static Balance reserve(Balance b, long requested, long approved) {
        line(requested);
        require(approved >= 0 && approved <= requested, "OVER_APPROVAL");
        require(approved <= b.available(), "INSUFFICIENT_AVAILABLE");
        return new Balance(
            b.sellable(),
            Math.addExact(b.reserved(), approved),
            b.inTransit(),
            b.quarantine(),
            b.damaged(),
            b.offlineAllocated()
        );
    }

    public static Balance releaseReservation(Balance b, long qty) {
        require(qty >= 0 && qty <= b.reserved(), "RESERVATION_MISMATCH");
        return new Balance(
            b.sellable(),
            b.reserved() - qty,
            b.inTransit(),
            b.quarantine(),
            b.damaged(),
            b.offlineAllocated()
        );
    }

    public static Balance dispatchFromReserved(Balance b, long approvedQty) {
        line(approvedQty);
        require(approvedQty <= b.reserved(), "RESERVATION_MISMATCH");
        return new Balance(
            b.sellable() - approvedQty,
            b.reserved() - approvedQty,
            Math.addExact(b.inTransit(), approvedQty),
            b.quarantine(),
            b.damaged(),
            b.offlineAllocated()
        );
    }

    public static Balance receiveAtDestination(Balance b, long dispatchedQty, Receipt r) {
        line(dispatchedQty);
        require(
            r.good() >= 0 && r.good() <= dispatchedQty
                && r.damaged() >= 0 && r.damaged() <= dispatchedQty
                && r.missing() >= 0 && r.missing() <= dispatchedQty,
            "INVALID_RECEIPT"
        );
        require(
            Math.addExact(Math.addExact(r.good(), r.damaged()), r.missing()) == dispatchedQty,
            "RECEIPT_MUST_RECONCILE"
        );
        return new Balance(
            Math.addExact(b.sellable(), r.good()),
            b.reserved(),
            b.inTransit(),
            Math.addExact(b.quarantine(), r.damaged()),
            b.damaged(),
            b.offlineAllocated()
        );
    }

    public static Balance allocateOfflineGrant(Balance b, long grantQty) {
        line(grantQty);
        require(grantQty <= b.available(), "INSUFFICIENT_AVAILABLE_FOR_OFFLINE_GRANT");
        return new Balance(
            b.sellable(),
            b.reserved(),
            b.inTransit(),
            b.quarantine(),
            b.damaged(),
            Math.addExact(b.offlineAllocated(), grantQty)
        );
    }

    public static Balance releaseSaleFromSellable(Balance b, long qty) {
        line(qty);
        require(qty <= b.available(), "INSUFFICIENT_SELLABLE_FOR_RELEASE");
        return new Balance(
            b.sellable() - qty,
            b.reserved(),
            b.inTransit(),
            b.quarantine(),
            b.damaged(),
            b.offlineAllocated()
        );
    }

    /**
     * Perpetual company-wide weighted average cost update on supplier goods receipt.
     * Internal transfers NEVER call this and preserve carried unit cost with zero profit.
     */
    public static CostLayer applySupplierReceiptCost(CostLayer current, long receivedQty, long unitCostXaf) {
        line(receivedQty);
        require(unitCostXaf >= 0, "INVALID_UNIT_COST");
        long nextQty = Math.addExact(current.ownedQty(), receivedQty);
        long addedValue = Math.multiplyExact(receivedQty, unitCostXaf);
        long nextValue = Math.addExact(current.totalValueXaf(), addedValue);
        BigDecimal nextAvg = nextQty == 0
            ? BigDecimal.ZERO
            : BigDecimal.valueOf(nextValue).divide(BigDecimal.valueOf(nextQty), 8, RoundingMode.HALF_UP);
        return new CostLayer(nextQty, nextValue, nextAvg);
    }
}

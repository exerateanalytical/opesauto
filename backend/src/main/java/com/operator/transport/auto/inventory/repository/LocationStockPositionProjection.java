package com.operator.transport.auto.inventory.repository;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Spring Data JPA projection summarizing the 6 authoritative stock buckets per
 * branch, location, and spare part without double-counting encumbrances.
 *
 * Invariants:
 * - physicalOnHandQty = SELLABLE + QUARANTINE + DAMAGED
 * - availableQty      = SELLABLE - RESERVED - OFFLINE_ALLOCATED (>= 0 enforced in DB)
 * - inTransitQty      = IN_TRANSIT (tracked separately until receiver confirmation)
 */
public interface LocationStockPositionProjection {

    UUID getBranchId();

    UUID getLocationId();

    String getLocationCode();

    String getLocationName();

    String getLocationType();

    UUID getPartId();

    String getSku();

    String getPartNameFr();

    String getPartNameEn();

    BigDecimal getMinStockDefault();

    BigDecimal getSellableQty();

    BigDecimal getReservedQty();

    BigDecimal getInTransitQty();

    BigDecimal getQuarantineQty();

    BigDecimal getDamagedQty();

    BigDecimal getOfflineAllocatedQty();

    BigDecimal getAvailableQty();

    BigDecimal getPhysicalOnHandQty();
}

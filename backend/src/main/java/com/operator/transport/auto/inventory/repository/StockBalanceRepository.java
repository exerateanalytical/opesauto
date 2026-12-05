package com.operator.transport.auto.inventory.repository;

import com.operator.transport.auto.inventory.model.StockBalanceEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * OPES AUTO M05 Authoritative Stock Balance Repository (auto_inventory.stock_balance).
 * Combines pessimistic row locks, optimistic version guards, JPA Criteria Specifications,
 * and atomic conditional debits (WHERE quantity >= :debitQty) backed by PostgreSQL
 * V7/V10/V11 CHECK and trigger constraints so negative stock is impossible across all branches.
 */
@Repository
public interface StockBalanceRepository
        extends JpaRepository<StockBalanceEntity, UUID>, JpaSpecificationExecutor<StockBalanceEntity> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT sb FROM StockBalanceEntity sb WHERE sb.bucketId = :bucketId")
    Optional<StockBalanceEntity> findByBucketIdForUpdate(@Param("bucketId") UUID bucketId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT sb FROM StockBalanceEntity sb WHERE sb.bucketId IN :bucketIds ORDER BY sb.bucketId ASC")
    List<StockBalanceEntity> findAllByBucketIdsForUpdate(@Param("bucketIds") Collection<UUID> bucketIds);

    /**
     * Atomically debits stock ONLY when the expected optimistic version matches AND sufficient
     * non-negative balance exists (sb.quantity >= :debitQty). Returns 1 on success, 0 on conflict
     * or insufficient stock.
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
        UPDATE StockBalanceEntity sb
        SET sb.quantity = sb.quantity - :debitQty,
            sb.version = sb.version + 1,
            sb.lastEntryId = :entryId,
            sb.updatedAt = :updatedAt
        WHERE sb.bucketId = :bucketId
          AND sb.version = :expectedVersion
          AND :debitQty > 0
          AND sb.quantity >= :debitQty
        """)
    int atomicDebitIfSufficient(
            @Param("bucketId") UUID bucketId,
            @Param("debitQty") BigDecimal debitQty,
            @Param("expectedVersion") long expectedVersion,
            @Param("entryId") UUID entryId,
            @Param("updatedAt") Instant updatedAt
    );

    /**
     * Atomically credits positive stock quantity under optimistic version check.
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
        UPDATE StockBalanceEntity sb
        SET sb.quantity = sb.quantity + :creditQty,
            sb.version = sb.version + 1,
            sb.lastEntryId = :entryId,
            sb.updatedAt = :updatedAt
        WHERE sb.bucketId = :bucketId
          AND sb.version = :expectedVersion
          AND :creditQty > 0
        """)
    int atomicCredit(
            @Param("bucketId") UUID bucketId,
            @Param("creditQty") BigDecimal creditQty,
            @Param("expectedVersion") long expectedVersion,
            @Param("entryId") UUID entryId,
            @Param("updatedAt") Instant updatedAt
    );

    /**
     * Computes aggregate available stock (SELLABLE - RESERVED - OFFLINE_ALLOCATED) across a location and part.
     */
    @Query("""
        SELECT COALESCE(SUM(
            CASE
                WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.SELLABLE THEN sb.quantity
                WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.RESERVED THEN -sb.quantity
                WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.OFFLINE_ALLOCATED THEN -sb.quantity
                ELSE 0
            END
        ), 0)
        FROM StockBalanceEntity sb
        JOIN sb.bucket b
        WHERE b.locationId = :locationId
          AND b.partId = :partId
        """)
    BigDecimal sumAvailableQty(@Param("locationId") UUID locationId, @Param("partId") UUID partId);

    /**
     * Computes physical on-hand stock (SELLABLE + QUARANTINE + DAMAGED) without double-counting
     * RESERVED or OFFLINE_ALLOCATED encumbrances or IN_TRANSIT stock.
     */
    @Query("""
        SELECT COALESCE(SUM(
            CASE
                WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.SELLABLE THEN sb.quantity
                WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.QUARANTINE THEN sb.quantity
                WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.DAMAGED THEN sb.quantity
                ELSE 0
            END
        ), 0)
        FROM StockBalanceEntity sb
        JOIN sb.bucket b
        WHERE b.locationId = :locationId
          AND b.partId = :partId
        """)
    BigDecimal sumPhysicalOnHandQty(@Param("locationId") UUID locationId, @Param("partId") UUID partId);

    /**
     * Returns aggregated multi-bucket stock positions across branches, locations, and parts.
     * Both branchId and partId filters are optional (pass null for enterprise-wide consolidated view).
     */
    @Query("""
        SELECT
            loc.branchId AS branchId,
            loc.id AS locationId,
            loc.code AS locationCode,
            loc.name AS locationName,
            loc.locationType AS locationType,
            p.id AS partId,
            p.sku AS sku,
            p.nameFr AS partNameFr,
            p.nameEn AS partNameEn,
            p.minStockDefault AS minStockDefault,
            COALESCE(SUM(CASE WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.SELLABLE THEN sb.quantity ELSE 0 END), 0) AS sellableQty,
            COALESCE(SUM(CASE WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.RESERVED THEN sb.quantity ELSE 0 END), 0) AS reservedQty,
            COALESCE(SUM(CASE WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.IN_TRANSIT THEN sb.quantity ELSE 0 END), 0) AS inTransitQty,
            COALESCE(SUM(CASE WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.QUARANTINE THEN sb.quantity ELSE 0 END), 0) AS quarantineQty,
            COALESCE(SUM(CASE WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.DAMAGED THEN sb.quantity ELSE 0 END), 0) AS damagedQty,
            COALESCE(SUM(CASE WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.OFFLINE_ALLOCATED THEN sb.quantity ELSE 0 END), 0) AS offlineAllocatedQty,
            COALESCE(SUM(
                CASE
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.SELLABLE THEN sb.quantity
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.RESERVED THEN -sb.quantity
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.OFFLINE_ALLOCATED THEN -sb.quantity
                    ELSE 0
                END
            ), 0) AS availableQty,
            COALESCE(SUM(
                CASE
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.SELLABLE THEN sb.quantity
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.QUARANTINE THEN sb.quantity
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.DAMAGED THEN sb.quantity
                    ELSE 0
                END
            ), 0) AS physicalOnHandQty
        FROM StockBalanceEntity sb
        JOIN sb.bucket b
        JOIN b.location loc
        JOIN b.part p
        WHERE (:branchId IS NULL OR loc.branchId = :branchId)
          AND (:partId IS NULL OR p.id = :partId)
        GROUP BY loc.branchId, loc.id, loc.code, loc.name, loc.locationType, p.id, p.sku, p.nameFr, p.nameEn, p.minStockDefault
        ORDER BY loc.code ASC, p.sku ASC
        """)
    List<LocationStockPositionProjection> findBranchStockPositions(
            @Param("branchId") UUID branchId,
            @Param("partId") UUID partId
    );

    /**
     * Returns branch/location stock positions where available stock has reached or fallen below minStockDefault.
     */
    @Query("""
        SELECT
            loc.branchId AS branchId,
            loc.id AS locationId,
            loc.code AS locationCode,
            loc.name AS locationName,
            loc.locationType AS locationType,
            p.id AS partId,
            p.sku AS sku,
            p.nameFr AS partNameFr,
            p.nameEn AS partNameEn,
            p.minStockDefault AS minStockDefault,
            COALESCE(SUM(CASE WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.SELLABLE THEN sb.quantity ELSE 0 END), 0) AS sellableQty,
            COALESCE(SUM(CASE WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.RESERVED THEN sb.quantity ELSE 0 END), 0) AS reservedQty,
            COALESCE(SUM(CASE WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.IN_TRANSIT THEN sb.quantity ELSE 0 END), 0) AS inTransitQty,
            COALESCE(SUM(CASE WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.QUARANTINE THEN sb.quantity ELSE 0 END), 0) AS quarantineQty,
            COALESCE(SUM(CASE WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.DAMAGED THEN sb.quantity ELSE 0 END), 0) AS damagedQty,
            COALESCE(SUM(CASE WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.OFFLINE_ALLOCATED THEN sb.quantity ELSE 0 END), 0) AS offlineAllocatedQty,
            COALESCE(SUM(
                CASE
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.SELLABLE THEN sb.quantity
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.RESERVED THEN -sb.quantity
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.OFFLINE_ALLOCATED THEN -sb.quantity
                    ELSE 0
                END
            ), 0) AS availableQty,
            COALESCE(SUM(
                CASE
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.SELLABLE THEN sb.quantity
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.QUARANTINE THEN sb.quantity
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.DAMAGED THEN sb.quantity
                    ELSE 0
                END
            ), 0) AS physicalOnHandQty
        FROM StockBalanceEntity sb
        JOIN sb.bucket b
        JOIN b.location loc
        JOIN b.part p
        WHERE (:branchId IS NULL OR loc.branchId = :branchId)
          AND loc.active = true
        GROUP BY loc.branchId, loc.id, loc.code, loc.name, loc.locationType, p.id, p.sku, p.nameFr, p.nameEn, p.minStockDefault
        HAVING COALESCE(SUM(
                CASE
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.SELLABLE THEN sb.quantity
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.RESERVED THEN -sb.quantity
                    WHEN b.bucketType = com.operator.transport.auto.inventory.model.StockBucketType.OFFLINE_ALLOCATED THEN -sb.quantity
                    ELSE 0
                END
            ), 0) <= p.minStockDefault
        ORDER BY loc.code ASC, p.sku ASC
        """)
    List<LocationStockPositionProjection> findLowStockPositions(@Param("branchId") UUID branchId);
}

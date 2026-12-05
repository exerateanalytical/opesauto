package com.operator.transport.auto.inventory.repository;

import com.operator.transport.auto.inventory.model.StockBucketEntity;
import com.operator.transport.auto.inventory.model.StockBucketType;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * OPES AUTO M05 Spring Data JPA Repository for Stock Buckets (auto_inventory.stock_bucket).
 * Supports deterministic UUID-ordered pessimistic locking and branch-scoped stock lookups.
 */
@Repository
public interface StockBucketRepository
        extends JpaRepository<StockBucketEntity, UUID>, JpaSpecificationExecutor<StockBucketEntity> {

    @Query("""
        SELECT b FROM StockBucketEntity b
        WHERE b.locationId = :locationId
          AND ((:binId IS NULL AND b.binId IS NULL) OR b.binId = :binId)
          AND b.partId = :partId
          AND b.condition = :condition
          AND b.bucketType = :bucketType
        """)
    Optional<StockBucketEntity> findNaturalBucket(
            @Param("locationId") UUID locationId,
            @Param("binId") UUID binId,
            @Param("partId") UUID partId,
            @Param("condition") String condition,
            @Param("bucketType") StockBucketType bucketType
    );

    List<StockBucketEntity> findByLocationIdAndPartIdOrderByBucketTypeAsc(UUID locationId, UUID partId);

    List<StockBucketEntity> findByPartIdOrderByLocationIdAscBucketTypeAsc(UUID partId);

    @Query("""
        SELECT b FROM StockBucketEntity b
        JOIN b.location loc
        WHERE loc.branchId = :branchId
          AND b.partId = :partId
        ORDER BY loc.code ASC, b.bucketType ASC
        """)
    List<StockBucketEntity> findByBranchIdAndPartId(
            @Param("branchId") UUID branchId,
            @Param("partId") UUID partId
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT b FROM StockBucketEntity b
        WHERE b.locationId = :locationId
          AND b.partId = :partId
        ORDER BY b.id ASC
        """)
    List<StockBucketEntity> lockAllBucketsForLocationAndPart(
            @Param("locationId") UUID locationId,
            @Param("partId") UUID partId
    );
}

package com.operator.transport.auto.inventory.repository;

import com.operator.transport.auto.inventory.model.StockEntryEntity;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * OPES AUTO M05 Spring Data JPA Repository for Immutable Stock Ledger Entries (auto_inventory.stock_entry).
 * Provides bucket-level ledger sum verification against StockBalanceEntity.quantity.
 */
@Repository
public interface StockEntryRepository extends JpaRepository<StockEntryEntity, UUID> {

    List<StockEntryEntity> findByTransactionIdOrderByCreatedAtAsc(UUID transactionId);

    List<StockEntryEntity> findByPartIdOrderByCreatedAtDesc(UUID partId, Pageable pageable);

    List<StockEntryEntity> findByBucketIdOrderByCreatedAtDesc(UUID bucketId, Pageable pageable);

    @Query("SELECT COALESCE(SUM(e.signedQtyBase), 0) FROM StockEntryEntity e WHERE e.bucketId = :bucketId")
    BigDecimal sumSignedLedgerQtyByBucketId(@Param("bucketId") UUID bucketId);
}

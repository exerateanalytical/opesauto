package com.operator.transport.auto.inventory.repository;

import com.operator.transport.auto.inventory.model.StockTransactionEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * OPES AUTO M05 Spring Data JPA Repository for Append-Only Stock Transactions (auto_inventory.stock_transaction).
 * Supports idempotency deduplication and one-time linked reversal checks.
 */
@Repository
public interface StockTransactionRepository extends JpaRepository<StockTransactionEntity, UUID> {

    Optional<StockTransactionEntity> findByIdempotencyKey(String idempotencyKey);

    boolean existsByReversalOf(UUID originalTransactionId);

    List<StockTransactionEntity> findByDocumentTypeAndDocumentIdOrderByPostedAtDesc(
            String documentType,
            UUID documentId
    );
}

package com.operator.transport.auto.inventory.repository;

import com.operator.transport.auto.inventory.model.SkuCostEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

/**
 * OPES AUTO M05 Spring Data JPA Repository for Perpetual Weighted-Average Cost Layers (auto_inventory.sku_cost).
 */
@Repository
public interface SkuCostRepository extends JpaRepository<SkuCostEntity, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM SkuCostEntity c WHERE c.partId = :partId")
    Optional<SkuCostEntity> findByPartIdForUpdate(@Param("partId") UUID partId);

    @Query("SELECT COALESCE(SUM(c.totalValueXaf), 0) FROM SkuCostEntity c")
    BigDecimal sumTotalCompanyInventoryValuationXaf();
}

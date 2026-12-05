package com.opesauto.modules.m03_m05.repository;

import com.opesauto.modules.m03_m05.StockMovement;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface StockMovementRepository extends JpaRepository<StockMovement, UUID> {

    Optional<StockMovement> findByIdempotencyKey(String idempotencyKey);

    Page<StockMovement> findBySparePartIdAndWarehouseIdOrderByOccurredAtDesc(
            UUID partId,
            UUID locationId,
            Pageable pageable
    );
}

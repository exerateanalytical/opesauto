package com.opesauto.modules.m03_m05.repository;

import com.opesauto.modules.m03_m05.Inventory;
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

@Repository
public interface InventoryRepository
        extends JpaRepository<Inventory, UUID>, JpaSpecificationExecutor<Inventory> {

    @Query("""
        SELECT inv FROM Inventory inv
        JOIN FETCH inv.sparePart sp
        JOIN FETCH inv.warehouse wh
        WHERE sp.id = :partId
          AND wh.id = :locationId
        """)
    Optional<Inventory> findByPartAndLocation(
            @Param("partId") UUID partId,
            @Param("locationId") UUID locationId
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT inv FROM Inventory inv
        JOIN FETCH inv.sparePart sp
        JOIN FETCH inv.warehouse wh
        WHERE sp.id = :partId
          AND wh.id = :locationId
        """)
    Optional<Inventory> findByPartAndLocationForUpdate(
            @Param("partId") UUID partId,
            @Param("locationId") UUID locationId
    );

    @Lock(LockModeType.OPTIMISTIC_FORCE_INCREMENT)
    @Query("""
        SELECT inv FROM Inventory inv
        WHERE inv.sparePart.id = :partId
          AND inv.warehouse.id = :locationId
        """)
    Optional<Inventory> findByPartAndLocationWithOptimisticLock(
            @Param("partId") UUID partId,
            @Param("locationId") UUID locationId
    );

    @Query("""
        SELECT inv FROM Inventory inv
        JOIN FETCH inv.sparePart sp
        JOIN FETCH inv.warehouse wh
        WHERE UPPER(wh.branchCode) = UPPER(:branchCode)
          AND sp.id = :partId
        ORDER BY wh.code ASC
        """)
    List<Inventory> findByBranchCodeAndPartId(
            @Param("branchCode") String branchCode,
            @Param("partId") UUID partId
    );

    @Query("""
        SELECT inv FROM Inventory inv
        JOIN FETCH inv.sparePart sp
        JOIN FETCH inv.warehouse wh
        WHERE wh.active = true
          AND (inv.quantityOnHand - inv.quantityReserved - inv.quantityOfflineAllocated) <= inv.reorderPoint
        ORDER BY wh.branchCode ASC, wh.code ASC, sp.sku ASC
        """)
    List<Inventory> findLowStockAcrossActiveWarehouses();
}

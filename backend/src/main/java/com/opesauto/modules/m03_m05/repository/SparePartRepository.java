package com.opesauto.modules.m03_m05.repository;

import com.operator.transport.auto.catalog.model.CatalogEnums.PartLifecycleStatus;
import com.opesauto.modules.m03_m05.SparePart;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface SparePartRepository
        extends JpaRepository<SparePart, UUID>, JpaSpecificationExecutor<SparePart> {

    Optional<SparePart> findBySkuIgnoreCase(String sku);

    boolean existsBySkuIgnoreCase(String sku);

    @Query("""
        SELECT sp FROM SparePart sp
        WHERE sp.lifecycleStatus = :status
          AND (
              UPPER(sp.sku) LIKE UPPER(CONCAT('%', :term, '%'))
              OR UPPER(sp.manufacturerPartNo) LIKE UPPER(CONCAT('%', :term, '%'))
              OR UPPER(COALESCE(sp.oemReference, '')) LIKE UPPER(CONCAT('%', :term, '%'))
              OR UPPER(sp.nameFr) LIKE UPPER(CONCAT('%', :term, '%'))
              OR UPPER(sp.nameEn) LIKE UPPER(CONCAT('%', :term, '%'))
          )
        ORDER BY sp.sku ASC
        """)
    Page<SparePart> searchByLifecycleAndKeyword(
            @Param("status") PartLifecycleStatus status,
            @Param("term") String term,
            Pageable pageable
    );
}

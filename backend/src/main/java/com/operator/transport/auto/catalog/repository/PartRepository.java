package com.operator.transport.auto.catalog.repository;

import com.operator.transport.auto.catalog.model.CatalogEnums.PartLifecycleStatus;
import com.operator.transport.auto.catalog.model.PartEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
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
 * OPES AUTO M03 Spring Data JPA Repository for Spare Parts (auto_catalog.part).
 * Extends JpaSpecificationExecutor for dynamic Criteria queries (PartCatalogSpecifications)
 * and provides strictly parameterized JPQL lookups with pessimistic write locking.
 */
@Repository
public interface PartRepository extends JpaRepository<PartEntity, UUID>, JpaSpecificationExecutor<PartEntity> {

    Optional<PartEntity> findBySkuIgnoreCase(String sku);

    boolean existsBySkuIgnoreCase(String sku);

    List<PartEntity> findByLifecycleStatusOrderBySkuAsc(PartLifecycleStatus lifecycleStatus);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM PartEntity p WHERE p.id = :id")
    Optional<PartEntity> findByIdForUpdate(@Param("id") UUID id);

    @Query("""
        SELECT DISTINCT p FROM PartEntity p
        LEFT JOIN p.identifiers pi
        WHERE UPPER(p.sku) = UPPER(:code)
           OR UPPER(p.manufacturerPartNo) = UPPER(:code)
           OR UPPER(pi.normalizedValue) = UPPER(:normalizedCode)
        ORDER BY p.sku ASC
        """)
    List<PartEntity> findByExactSkuMpnOrIdentifier(
            @Param("code") String code,
            @Param("normalizedCode") String normalizedCode
    );

    @Query("""
        SELECT DISTINCT p FROM PartEntity p
        JOIN p.fitments vf
        WHERE p.lifecycleStatus = com.operator.transport.auto.catalog.model.CatalogEnums.PartLifecycleStatus.PUBLISHED
          AND UPPER(vf.vehicleMake) = UPPER(:make)
          AND UPPER(vf.vehicleModel) LIKE UPPER(CONCAT('%', :model, '%'))
          AND vf.yearFrom <= :targetYear
          AND vf.yearTo >= :targetYear
        ORDER BY p.sku ASC
        """)
    List<PartEntity> findPublishedByVehicleFitment(
            @Param("make") String make,
            @Param("model") String model,
            @Param("targetYear") int targetYear,
            Pageable pageable
    );

    @Query("""
        SELECT p FROM PartEntity p
        WHERE UPPER(p.sku) LIKE :pattern
           OR UPPER(p.manufacturerPartNo) LIKE :pattern
           OR p.normalizedSearchKey LIKE :pattern
           OR UPPER(p.nameFr) LIKE :pattern
           OR UPPER(p.nameEn) LIKE :pattern
           OR EXISTS (
               SELECT 1 FROM PartIdentifierEntity pi
               WHERE pi.partId = p.id
                 AND UPPER(pi.normalizedValue) LIKE :pattern
           )
           OR EXISTS (
               SELECT 1 FROM VehicleFitmentEntity vf
               WHERE vf.partId = p.id
                 AND (
                     UPPER(vf.vehicleMake) LIKE :pattern
                     OR UPPER(vf.vehicleModel) LIKE :pattern
                     OR UPPER(COALESCE(vf.engineCode, '')) LIKE :pattern
                 )
           )
        ORDER BY p.sku ASC
        """)
    List<PartEntity> searchCatalog(@Param("pattern") String uppercaseLikePattern, Pageable pageable);
}

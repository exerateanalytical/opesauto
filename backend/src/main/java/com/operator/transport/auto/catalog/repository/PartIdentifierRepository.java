package com.operator.transport.auto.catalog.repository;

import com.operator.transport.auto.catalog.model.CatalogEnums.PartIdentifierKind;
import com.operator.transport.auto.catalog.model.PartIdentifierEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/**
 * OPES AUTO M03 Spring Data JPA Repository for OEM/MPN/Barcode/Alternative identifiers.
 */
@Repository
public interface PartIdentifierRepository extends JpaRepository<PartIdentifierEntity, UUID> {

    List<PartIdentifierEntity> findByPartIdOrderByKindAsc(UUID partId);

    List<PartIdentifierEntity> findByNormalizedValueIgnoreCase(String normalizedValue);

    boolean existsByPartIdAndKindAndNormalizedValueIgnoreCase(
            UUID partId,
            PartIdentifierKind kind,
            String normalizedValue
    );
}

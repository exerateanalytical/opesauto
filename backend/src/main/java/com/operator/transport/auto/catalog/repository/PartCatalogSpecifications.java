package com.operator.transport.auto.catalog.repository;

import com.operator.transport.auto.catalog.model.CatalogEnums.PartCondition;
import com.operator.transport.auto.catalog.model.CatalogEnums.PartLifecycleStatus;
import com.operator.transport.auto.catalog.model.PartEntity;
import com.operator.transport.auto.catalog.model.PartIdentifierEntity;
import com.operator.transport.auto.catalog.model.VehicleFitmentEntity;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.data.jpa.domain.Specification;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * OPES AUTO M03 Type-Safe JPA Criteria Specifications for Multi-Facet Spare-Parts Catalog Search.
 * Supports rapid search by SKU, MPN, OEM/alternative/barcode identifier, brand, category, condition,
 * lifecycle status, and heavy-truck/vehicle fitment (make, model, year, engine) with zero SQL concatenation.
 */
public final class PartCatalogSpecifications {

    private PartCatalogSpecifications() {}

    public record PartSearchCriteria(
            String keyword,
            String brand,
            String category,
            PartCondition condition,
            PartLifecycleStatus lifecycleStatus,
            String vehicleMake,
            String vehicleModel,
            Integer vehicleYear,
            String engineCode
    ) {}

    public static Specification<PartEntity> matching(PartSearchCriteria criteria) {
        return (root, query, cb) -> {
            if (query != null) {
                query.distinct(true);
            }
            List<Predicate> predicates = new ArrayList<>();

            if (criteria == null) {
                return cb.conjunction();
            }

            if (criteria.keyword() != null && !criteria.keyword().isBlank()) {
                String clean = criteria.keyword().trim().toUpperCase(Locale.ROOT);
                String likePattern = "%" + escapeLike(clean) + "%";
                String normalizedIdPattern = "%" + escapeLike(PartIdentifierEntity.normalizeIdentifier(clean)) + "%";

                List<Predicate> keywordOr = new ArrayList<>();
                keywordOr.add(cb.like(cb.upper(root.get("sku")), likePattern, '\\'));
                keywordOr.add(cb.like(cb.upper(root.get("manufacturerPartNo")), likePattern, '\\'));
                keywordOr.add(cb.like(root.get("normalizedSearchKey"), likePattern, '\\'));
                keywordOr.add(cb.like(cb.upper(root.get("nameFr")), likePattern, '\\'));
                keywordOr.add(cb.like(cb.upper(root.get("nameEn")), likePattern, '\\'));

                if (query != null) {
                    Subquery<Integer> identifierMatch = query.subquery(Integer.class);
                    Root<PartIdentifierEntity> idRoot = identifierMatch.from(PartIdentifierEntity.class);
                    identifierMatch.select(cb.literal(1)).where(
                            cb.equal(idRoot.get("partId"), root.get("id")),
                            cb.or(
                                    cb.like(cb.upper(idRoot.get("normalizedValue")), normalizedIdPattern, '\\'),
                                    cb.like(cb.upper(idRoot.get("originalValue")), likePattern, '\\')
                            )
                    );
                    keywordOr.add(cb.exists(identifierMatch));
                }

                predicates.add(cb.or(keywordOr.toArray(Predicate[]::new)));
            }

            if (criteria.brand() != null && !criteria.brand().isBlank()) {
                predicates.add(cb.equal(cb.upper(root.get("brand")), criteria.brand().trim().toUpperCase(Locale.ROOT)));
            }

            if (criteria.category() != null && !criteria.category().isBlank()) {
                predicates.add(cb.equal(cb.upper(root.get("category")), criteria.category().trim().toUpperCase(Locale.ROOT)));
            }

            if (criteria.condition() != null) {
                predicates.add(cb.equal(root.get("partCondition"), criteria.condition()));
            }

            if (criteria.lifecycleStatus() != null) {
                predicates.add(cb.equal(root.get("lifecycleStatus"), criteria.lifecycleStatus()));
            }

            boolean hasFitmentFilter =
                    (criteria.vehicleMake() != null && !criteria.vehicleMake().isBlank())
                    || (criteria.vehicleModel() != null && !criteria.vehicleModel().isBlank())
                    || criteria.vehicleYear() != null
                    || (criteria.engineCode() != null && !criteria.engineCode().isBlank());

            if (hasFitmentFilter && query != null) {
                Subquery<Integer> fitmentSubquery = query.subquery(Integer.class);
                Root<VehicleFitmentEntity> vfRoot = fitmentSubquery.from(VehicleFitmentEntity.class);
                List<Predicate> vfPredicates = new ArrayList<>();
                vfPredicates.add(cb.equal(vfRoot.get("partId"), root.get("id")));

                if (criteria.vehicleMake() != null && !criteria.vehicleMake().isBlank()) {
                    vfPredicates.add(cb.like(cb.upper(vfRoot.get("vehicleMake")), "%" + escapeLike(criteria.vehicleMake().trim().toUpperCase(Locale.ROOT)) + "%", '\\'));
                }
                if (criteria.vehicleModel() != null && !criteria.vehicleModel().isBlank()) {
                    vfPredicates.add(cb.like(cb.upper(vfRoot.get("vehicleModel")), "%" + escapeLike(criteria.vehicleModel().trim().toUpperCase(Locale.ROOT)) + "%", '\\'));
                }
                if (criteria.vehicleYear() != null) {
                    vfPredicates.add(cb.lessThanOrEqualTo(vfRoot.get("yearFrom"), criteria.vehicleYear()));
                    vfPredicates.add(cb.greaterThanOrEqualTo(vfRoot.get("yearTo"), criteria.vehicleYear()));
                }
                if (criteria.engineCode() != null && !criteria.engineCode().isBlank()) {
                    vfPredicates.add(cb.like(cb.upper(vfRoot.get("engineCode")), "%" + escapeLike(criteria.engineCode().trim().toUpperCase(Locale.ROOT)) + "%", '\\'));
                }

                fitmentSubquery.select(cb.literal(1)).where(vfPredicates.toArray(Predicate[]::new));
                predicates.add(cb.exists(fitmentSubquery));
            }

            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static String escapeLike(String raw) {
        return raw.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}

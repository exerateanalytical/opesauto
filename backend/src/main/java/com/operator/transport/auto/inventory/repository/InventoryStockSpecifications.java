package com.operator.transport.auto.inventory.repository;

import com.operator.transport.auto.catalog.model.PartEntity;
import com.operator.transport.auto.inventory.model.LocationRefEntity;
import com.operator.transport.auto.inventory.model.StockBalanceEntity;
import com.operator.transport.auto.inventory.model.StockBucketEntity;
import com.operator.transport.auto.inventory.model.StockBucketType;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * OPES AUTO M05 Type-Safe JPA Criteria Specifications for dynamic stock balance lookups
 * across branches, locations (warehouses & retail shops), parts, and stock bucket types.
 * All predicates are strictly parameterized via JPA CriteriaBuilder.
 */
public final class InventoryStockSpecifications {

    private InventoryStockSpecifications() {
    }

    public record StockLookupCriteria(
            UUID branchId,
            UUID locationId,
            String locationCode,
            String locationType,
            UUID partId,
            String sku,
            StockBucketType bucketType,
            Boolean nonZeroOnly
    ) {
        public static StockLookupCriteria empty() {
            return new StockLookupCriteria(null, null, null, null, null, null, null, null);
        }
    }

    public static Specification<StockBalanceEntity> matching(StockLookupCriteria criteria) {
        return (root, query, cb) -> {
            if (criteria == null) {
                return cb.conjunction();
            }

            List<Predicate> predicates = new ArrayList<>();
            Join<StockBalanceEntity, StockBucketEntity> bucketJoin = root.join("bucket", JoinType.INNER);

            boolean needsLocationJoin = criteria.branchId() != null
                    || hasText(criteria.locationCode())
                    || hasText(criteria.locationType());

            if (needsLocationJoin) {
                Join<StockBucketEntity, LocationRefEntity> locationJoin = bucketJoin.join("location", JoinType.INNER);
                if (criteria.branchId() != null) {
                    predicates.add(cb.equal(locationJoin.get("branchId"), criteria.branchId()));
                }
                if (hasText(criteria.locationCode())) {
                    predicates.add(cb.equal(
                            cb.upper(locationJoin.get("code")),
                            criteria.locationCode().trim().toUpperCase(Locale.ROOT)
                    ));
                }
                if (hasText(criteria.locationType())) {
                    predicates.add(cb.equal(
                            cb.upper(locationJoin.get("locationType")),
                            criteria.locationType().trim().toUpperCase(Locale.ROOT)
                    ));
                }
            }

            if (criteria.locationId() != null) {
                predicates.add(cb.equal(bucketJoin.get("locationId"), criteria.locationId()));
            }

            if (criteria.partId() != null) {
                predicates.add(cb.equal(bucketJoin.get("partId"), criteria.partId()));
            }

            if (hasText(criteria.sku())) {
                Join<StockBucketEntity, PartEntity> partJoin = bucketJoin.join("part", JoinType.INNER);
                String normalizedSku = criteria.sku().trim().toUpperCase(Locale.ROOT);
                predicates.add(cb.like(cb.upper(partJoin.get("sku")), "%" + escapeLike(normalizedSku) + "%", '\\'));
            }

            if (criteria.bucketType() != null) {
                predicates.add(cb.equal(bucketJoin.get("bucketType"), criteria.bucketType()));
            }

            if (Boolean.TRUE.equals(criteria.nonZeroOnly())) {
                predicates.add(cb.greaterThan(root.get("quantity"), BigDecimal.ZERO));
            }

            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private static String escapeLike(String raw) {
        return raw.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}

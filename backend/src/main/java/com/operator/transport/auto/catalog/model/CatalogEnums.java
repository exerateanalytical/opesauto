package com.operator.transport.auto.catalog.model;

/**
 * OPES AUTO M03 Catalog domain enumerations aligned with auto_catalog CHECK constraints.
 */
public final class CatalogEnums {

    private CatalogEnums() {}

    public enum PartTrackingMode {
        NONE,
        LOT,
        SERIAL
    }

    public enum PartCondition {
        NEW,
        REMANUFACTURED,
        USED_OEM
    }

    public enum PartLifecycleStatus {
        DRAFT,
        PUBLISHED,
        ARCHIVED
    }

    public enum PartIdentifierKind {
        OEM,
        MANUFACTURER,
        ALTERNATIVE,
        GTIN,
        SUPPLIER_SKU
    }

    public enum IdentifierConfidence {
        VERIFIED,
        CANDIDATE,
        UNVERIFIED
    }

    public enum FitmentReviewStatus {
        UNVERIFIED,
        REVIEWED_VERIFIED,
        REJECTED
    }
}

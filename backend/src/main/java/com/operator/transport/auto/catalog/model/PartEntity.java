package com.operator.transport.auto.catalog.model;

import com.operator.transport.auto.catalog.model.CatalogEnums.PartCondition;
import com.operator.transport.auto.catalog.model.CatalogEnums.PartLifecycleStatus;
import com.operator.transport.auto.catalog.model.CatalogEnums.PartTrackingMode;
import com.operator.transport.auto.inventory.StockRules;
import com.operator.transport.auto.inventory.model.SkuCostEntity;
import jakarta.persistence.*;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * OPES AUTO M03 Core Domain Entity: Automotive & Truck Spare Part (auto_catalog.part).
 * Matches V7/V11 schema strictly for Hibernate ddl-auto=validate, enforces Bean Validation field
 * constraints, maintains JPA relationships to OEM identifiers, vehicle fitment, and WAC cost layer,
 * and enforces Maker != Checker publication SoD.
 */
@Entity
@Table(
    name = "part",
    schema = "auto_catalog",
    indexes = {
        @Index(name = "idx_auto_part_search", columnList = "normalized_search_key")
    }
)
public class PartEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @NotBlank
    @Size(max = 64)
    @Column(name = "sku", nullable = false, unique = true, length = 64)
    private String sku;

    @NotBlank
    @Size(max = 100)
    @Column(name = "brand", nullable = false, length = 100)
    private String brand;

    @NotBlank
    @Size(max = 100)
    @Column(name = "manufacturer_part_no", nullable = false, length = 100)
    private String manufacturerPartNo;

    @NotBlank
    @Size(max = 200)
    @Column(name = "normalized_search_key", nullable = false, length = 200)
    private String normalizedSearchKey;

    @NotBlank
    @Size(max = 240)
    @Column(name = "name_fr", nullable = false, length = 240)
    private String nameFr;

    @NotBlank
    @Size(max = 240)
    @Column(name = "name_en", nullable = false, length = 240)
    private String nameEn;

    @NotBlank
    @Size(max = 80)
    @Column(name = "category", nullable = false, length = 80)
    private String category;

    @NotBlank
    @Size(max = 24)
    @Column(name = "base_uom", nullable = false, length = 24)
    private String baseUom = "UNIT";

    @NotNull
    @Enumerated(EnumType.STRING)
    @Column(name = "tracking_mode", nullable = false, length = 24)
    private PartTrackingMode trackingMode = PartTrackingMode.NONE;

    @NotNull
    @Enumerated(EnumType.STRING)
    @Column(name = "part_condition", nullable = false, length = 24)
    private PartCondition partCondition = PartCondition.NEW;

    @NotBlank
    @Size(max = 32)
    @Column(name = "tax_class", nullable = false, length = 32)
    private String taxClass = "STANDARD_VAT";

    @NotNull
    @Enumerated(EnumType.STRING)
    @Column(name = "lifecycle_status", nullable = false, length = 24)
    private PartLifecycleStatus lifecycleStatus = PartLifecycleStatus.DRAFT;

    @Min(0)
    @Column(name = "warranty_months", nullable = false)
    private int warrantyMonths = 6;

    @NotNull
    @DecimalMin("0.000000")
    @Column(name = "min_stock_default", nullable = false, precision = 18, scale = 6)
    private BigDecimal minStockDefault = BigDecimal.valueOf(5);

    @NotNull
    @Column(name = "created_by", nullable = false, updatable = false)
    private UUID createdBy;

    @Column(name = "reviewed_by")
    private UUID reviewedBy;

    @Version
    @Column(name = "version", nullable = false)
    private long version = 1L;

    @NotNull
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @NotNull
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @OneToMany(mappedBy = "part", fetch = FetchType.LAZY)
    private Set<PartIdentifierEntity> identifiers = new LinkedHashSet<>();

    @OneToMany(mappedBy = "part", fetch = FetchType.LAZY)
    private Set<VehicleFitmentEntity> fitments = new LinkedHashSet<>();

    @OneToOne(mappedBy = "part", fetch = FetchType.LAZY)
    private SkuCostEntity costLayer;

    protected PartEntity() {
        // Required by JPA
    }

    public static PartEntity createDraft(
            UUID id,
            String sku,
            String brand,
            String manufacturerPartNo,
            String nameFr,
            String nameEn,
            String category,
            String baseUom,
            PartTrackingMode trackingMode,
            PartCondition partCondition,
            int warrantyMonths,
            BigDecimal minStockDefault,
            UUID createdBy
    ) {
        StockRules.require(sku != null && !sku.isBlank(), "SKU_REQUIRED");
        StockRules.require(brand != null && !brand.isBlank(), "BRAND_REQUIRED");
        StockRules.require(manufacturerPartNo != null && !manufacturerPartNo.isBlank(), "MPN_REQUIRED");
        StockRules.require(warrantyMonths >= 0, "INVALID_WARRANTY_MONTHS");
        StockRules.require(minStockDefault != null && minStockDefault.compareTo(BigDecimal.ZERO) >= 0, "INVALID_MIN_STOCK");
        StockRules.require(createdBy != null, "CREATOR_REQUIRED");

        PartEntity part = new PartEntity();
        part.id = Objects.requireNonNullElseGet(id, UUID::randomUUID);
        part.sku = sku.trim().toUpperCase(Locale.ROOT);
        part.brand = brand.trim();
        part.manufacturerPartNo = manufacturerPartNo.trim();
        part.normalizedSearchKey = buildSearchKey(part.sku, part.brand, part.manufacturerPartNo);
        part.nameFr = (nameFr == null || nameFr.isBlank()) ? part.sku : nameFr.trim();
        part.nameEn = (nameEn == null || nameEn.isBlank()) ? part.nameFr : nameEn.trim();
        part.category = (category == null || category.isBlank()) ? "GENERAL" : category.trim();
        part.baseUom = (baseUom == null || baseUom.isBlank()) ? "UNIT" : baseUom.trim().toUpperCase(Locale.ROOT);
        part.trackingMode = trackingMode == null ? PartTrackingMode.NONE : trackingMode;
        part.partCondition = partCondition == null ? PartCondition.NEW : partCondition;
        part.taxClass = "STANDARD_VAT";
        part.lifecycleStatus = PartLifecycleStatus.DRAFT;
        part.warrantyMonths = warrantyMonths;
        part.minStockDefault = minStockDefault;
        part.createdBy = createdBy;
        Instant now = Instant.now();
        part.createdAt = now;
        part.updatedAt = now;
        return part;
    }

    /**
     * Publishes a DRAFT part after independent review (Maker != Checker).
     */
    public void publish(UUID reviewerId) {
        StockRules.state(this.lifecycleStatus.name(), PartLifecycleStatus.DRAFT.name());
        StockRules.distinct(this.createdBy, reviewerId, "SOD_CATALOG_AUTHOR_CANNOT_SELF_PUBLISH");
        this.reviewedBy = reviewerId;
        this.lifecycleStatus = PartLifecycleStatus.PUBLISHED;
        this.updatedAt = Instant.now();
    }

    public void archive() {
        StockRules.require(this.lifecycleStatus != PartLifecycleStatus.ARCHIVED, "ALREADY_ARCHIVED");
        this.lifecycleStatus = PartLifecycleStatus.ARCHIVED;
        this.updatedAt = Instant.now();
    }

    public static String buildSearchKey(String sku, String brand, String manufacturerPartNo) {
        String raw = (sku + " " + brand + " " + manufacturerPartNo).toUpperCase(Locale.ROOT);
        String cleaned = raw.replaceAll("[^A-Z0-9 ]", "").replaceAll("\\s+", " ").trim();
        return cleaned.length() > 200 ? cleaned.substring(0, 200) : cleaned;
    }

    public UUID getId() { return id; }
    public String getSku() { return sku; }
    public String getBrand() { return brand; }
    public String getManufacturerPartNo() { return manufacturerPartNo; }
    public String getNormalizedSearchKey() { return normalizedSearchKey; }
    public String getNameFr() { return nameFr; }
    public String getNameEn() { return nameEn; }
    public String getCategory() { return category; }
    public String getBaseUom() { return baseUom; }
    public PartTrackingMode getTrackingMode() { return trackingMode; }
    public PartCondition getPartCondition() { return partCondition; }
    public String getTaxClass() { return taxClass; }
    public PartLifecycleStatus getLifecycleStatus() { return lifecycleStatus; }
    public int getWarrantyMonths() { return warrantyMonths; }
    public BigDecimal getMinStockDefault() { return minStockDefault; }
    public UUID getCreatedBy() { return createdBy; }
    public UUID getReviewedBy() { return reviewedBy; }
    public long getVersion() { return version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Set<PartIdentifierEntity> getIdentifiers() { return Collections.unmodifiableSet(identifiers); }
    public Set<VehicleFitmentEntity> getFitments() { return Collections.unmodifiableSet(fitments); }
    public SkuCostEntity getCostLayer() { return costLayer; }
}

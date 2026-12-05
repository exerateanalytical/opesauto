package com.opesauto.modules.m03_m05;

import com.operator.transport.auto.catalog.model.CatalogEnums.PartCondition;
import com.operator.transport.auto.catalog.model.CatalogEnums.PartLifecycleStatus;
import com.operator.transport.auto.inventory.StockRules;
import jakarta.persistence.*;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * OPES AUTO M03 Relational JPA Entity: SparePart (table: spare_parts).
 * Uses @Version optimistic locking, Jakarta Bean Validation, Maker != Checker publication SoD,
 * and a bidirectional @OneToMany relationship to multi-warehouse Inventory records.
 */
@Entity
@Table(
        name = "spare_parts",
        indexes = {
                @Index(name = "idx_spare_parts_mpn", columnList = "manufacturer_part_no"),
                @Index(name = "idx_spare_parts_brand_category_status", columnList = "lifecycle_status, brand, category")
        }
)
public class SparePart {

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

    @Size(max = 100)
    @Column(name = "oem_reference", length = 100)
    private String oemReference;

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
    @Column(name = "unit_of_measure", nullable = false, length = 24)
    private String unitOfMeasure = "UNIT";

    @NotNull
    @Enumerated(EnumType.STRING)
    @Column(name = "part_condition", nullable = false, length = 24)
    private PartCondition partCondition = PartCondition.NEW;

    @NotNull
    @Enumerated(EnumType.STRING)
    @Column(name = "lifecycle_status", nullable = false, length = 24)
    private PartLifecycleStatus lifecycleStatus = PartLifecycleStatus.DRAFT;

    @NotNull
    @DecimalMin("0.000000")
    @Column(name = "min_stock_level", nullable = false, precision = 18, scale = 6)
    private BigDecimal minStockLevel = BigDecimal.ZERO;

    @NotNull
    @DecimalMin("0.00")
    @Column(name = "unit_cost_xaf", nullable = false, precision = 18, scale = 2)
    private BigDecimal unitCostXaf = BigDecimal.ZERO;

    @NotNull
    @DecimalMin("0.00")
    @Column(name = "unit_price_xaf", nullable = false, precision = 18, scale = 2)
    private BigDecimal unitPriceXaf = BigDecimal.ZERO;

    @NotNull
    @Column(name = "created_by", nullable = false, updatable = false)
    private UUID createdBy;

    @Column(name = "reviewed_by")
    private UUID reviewedBy;

    @Version
    @Column(name = "version", nullable = false)
    private Long version = 0L;

    @NotNull
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @NotNull
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @OneToMany(mappedBy = "sparePart", fetch = FetchType.LAZY)
    private Set<Inventory> inventoryRecords = new LinkedHashSet<>();

    protected SparePart() {
        // Required by JPA
    }

    public static SparePart createDraft(
            UUID id,
            String sku,
            String brand,
            String manufacturerPartNo,
            String oemReference,
            String nameFr,
            String nameEn,
            String category,
            String unitOfMeasure,
            PartCondition partCondition,
            BigDecimal minStockLevel,
            BigDecimal unitCostXaf,
            BigDecimal unitPriceXaf,
            UUID createdBy
    ) {
        StockRules.require(sku != null && !sku.isBlank(), "SKU_REQUIRED");
        StockRules.require(brand != null && !brand.isBlank(), "BRAND_REQUIRED");
        StockRules.require(manufacturerPartNo != null && !manufacturerPartNo.isBlank(), "MPN_REQUIRED");
        StockRules.require(nameFr != null && !nameFr.isBlank(), "NAME_FR_REQUIRED");
        StockRules.require(nameEn != null && !nameEn.isBlank(), "NAME_EN_REQUIRED");
        StockRules.require(category != null && !category.isBlank(), "CATEGORY_REQUIRED");
        StockRules.require(createdBy != null, "CREATOR_REQUIRED");

        BigDecimal minStock = minStockLevel == null ? BigDecimal.ZERO : minStockLevel;
        BigDecimal cost = unitCostXaf == null ? BigDecimal.ZERO : unitCostXaf;
        BigDecimal price = unitPriceXaf == null ? BigDecimal.ZERO : unitPriceXaf;
        StockRules.require(minStock.compareTo(BigDecimal.ZERO) >= 0, "INVALID_MIN_STOCK");
        StockRules.require(cost.compareTo(BigDecimal.ZERO) >= 0, "INVALID_UNIT_COST");
        StockRules.require(price.compareTo(BigDecimal.ZERO) >= 0, "INVALID_UNIT_PRICE");

        SparePart part = new SparePart();
        part.id = Objects.requireNonNullElseGet(id, UUID::randomUUID);
        part.sku = sku.trim().toUpperCase(Locale.ROOT);
        part.brand = brand.trim();
        part.manufacturerPartNo = manufacturerPartNo.trim();
        part.oemReference = (oemReference == null || oemReference.isBlank()) ? null : oemReference.trim().toUpperCase(Locale.ROOT);
        part.nameFr = nameFr.trim();
        part.nameEn = nameEn.trim();
        part.category = category.trim().toUpperCase(Locale.ROOT);
        part.unitOfMeasure = (unitOfMeasure == null || unitOfMeasure.isBlank()) ? "UNIT" : unitOfMeasure.trim().toUpperCase(Locale.ROOT);
        part.partCondition = partCondition == null ? PartCondition.NEW : partCondition;
        part.lifecycleStatus = PartLifecycleStatus.DRAFT;
        part.minStockLevel = minStock;
        part.unitCostXaf = cost;
        part.unitPriceXaf = price;
        part.createdBy = createdBy;
        Instant now = Instant.now();
        part.createdAt = now;
        part.updatedAt = now;
        return part;
    }

    /**
     * Publishes a DRAFT spare part after independent review (Maker != Checker SoD).
     */
    public void publish(UUID reviewerId) {
        StockRules.state(this.lifecycleStatus.name(), PartLifecycleStatus.DRAFT.name());
        StockRules.distinct(this.createdBy, reviewerId, "SOD_CATALOG_AUTHOR_CANNOT_SELF_PUBLISH");
        this.reviewedBy = reviewerId;
        this.lifecycleStatus = PartLifecycleStatus.PUBLISHED;
        this.updatedAt = Instant.now();
    }

    public void updatePricing(BigDecimal newUnitCostXaf, BigDecimal newUnitPriceXaf) {
        StockRules.require(newUnitCostXaf != null && newUnitCostXaf.compareTo(BigDecimal.ZERO) >= 0, "INVALID_UNIT_COST");
        StockRules.require(newUnitPriceXaf != null && newUnitPriceXaf.compareTo(BigDecimal.ZERO) >= 0, "INVALID_UNIT_PRICE");
        this.unitCostXaf = newUnitCostXaf;
        this.unitPriceXaf = newUnitPriceXaf;
        this.updatedAt = Instant.now();
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public String getSku() { return sku; }
    public String getBrand() { return brand; }
    public String getManufacturerPartNo() { return manufacturerPartNo; }
    public String getOemReference() { return oemReference; }
    public String getNameFr() { return nameFr; }
    public String getNameEn() { return nameEn; }
    public String getCategory() { return category; }
    public String getUnitOfMeasure() { return unitOfMeasure; }
    public PartCondition getPartCondition() { return partCondition; }
    public PartLifecycleStatus getLifecycleStatus() { return lifecycleStatus; }
    public BigDecimal getMinStockLevel() { return minStockLevel; }
    public BigDecimal getUnitCostXaf() { return unitCostXaf; }
    public BigDecimal getUnitPriceXaf() { return unitPriceXaf; }
    public UUID getCreatedBy() { return createdBy; }
    public UUID getReviewedBy() { return reviewedBy; }
    public Long getVersion() { return version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Set<Inventory> getInventoryRecords() { return Collections.unmodifiableSet(inventoryRecords); }
}

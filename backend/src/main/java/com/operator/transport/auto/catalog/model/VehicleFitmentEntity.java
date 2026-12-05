package com.operator.transport.auto.catalog.model;

import com.operator.transport.auto.catalog.model.CatalogEnums.FitmentReviewStatus;
import com.operator.transport.auto.inventory.StockRules;
import jakarta.persistence.*;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

/**
 * OPES AUTO M03/M04 Domain Entity: Evidence-Backed Vehicle & Truck Fitment (auto_catalog.vehicle_fitment).
 * Maintains @ManyToOne relationship to PartEntity, defaults to UNVERIFIED, and enforces year bounds.
 */
@Entity
@Table(
    name = "vehicle_fitment",
    schema = "auto_catalog",
    indexes = {
        @Index(name = "idx_auto_fitment_make_model_years", columnList = "vehicle_make, vehicle_model, year_from, year_to")
    }
)
public class VehicleFitmentEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @NotNull
    @Column(name = "part_id", nullable = false, updatable = false)
    private UUID partId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "part_id", nullable = false, insertable = false, updatable = false)
    private PartEntity part;

    @NotBlank
    @Size(max = 80)
    @Column(name = "vehicle_make", nullable = false, length = 80)
    private String vehicleMake;

    @NotBlank
    @Size(max = 100)
    @Column(name = "vehicle_model", nullable = false, length = 100)
    private String vehicleModel;

    @Size(max = 80)
    @Column(name = "series", length = 80)
    private String series;

    @Min(1970)
    @Column(name = "year_from", nullable = false)
    private int yearFrom;

    @Min(1970)
    @Column(name = "year_to", nullable = false)
    private int yearTo;

    @Size(max = 80)
    @Column(name = "engine_code", length = 80)
    private String engineCode;

    @Size(max = 40)
    @Column(name = "axle_config", length = 40)
    private String axleConfig;

    @Column(name = "qualifier", columnDefinition = "TEXT")
    private String qualifier;

    @NotBlank
    @Size(max = 160)
    @Column(name = "evidence_source", nullable = false, length = 160)
    private String evidenceSource;

    @NotNull
    @Enumerated(EnumType.STRING)
    @Column(name = "review_status", nullable = false, length = 24)
    private FitmentReviewStatus reviewStatus = FitmentReviewStatus.UNVERIFIED;

    @Column(name = "reviewed_by")
    private UUID reviewedBy;

    @NotNull
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected VehicleFitmentEntity() {
        // Required by JPA
    }

    public static VehicleFitmentEntity createUnverified(
            UUID partId,
            String vehicleMake,
            String vehicleModel,
            String series,
            int yearFrom,
            int yearTo,
            String engineCode,
            String axleConfig,
            String qualifier,
            String evidenceSource
    ) {
        StockRules.require(partId != null, "PART_ID_REQUIRED");
        StockRules.require(vehicleMake != null && !vehicleMake.isBlank(), "VEHICLE_MAKE_REQUIRED");
        StockRules.require(vehicleModel != null && !vehicleModel.isBlank(), "VEHICLE_MODEL_REQUIRED");
        StockRules.require(yearFrom >= 1970 && yearTo >= yearFrom, "INVALID_FITMENT_YEAR_RANGE");
        StockRules.require(evidenceSource != null && !evidenceSource.isBlank(), "FITMENT_EVIDENCE_REQUIRED");

        VehicleFitmentEntity fitment = new VehicleFitmentEntity();
        fitment.id = UUID.randomUUID();
        fitment.partId = partId;
        fitment.vehicleMake = vehicleMake.trim();
        fitment.vehicleModel = vehicleModel.trim();
        fitment.series = series == null ? null : series.trim();
        fitment.yearFrom = yearFrom;
        fitment.yearTo = yearTo;
        fitment.engineCode = engineCode == null ? null : engineCode.trim();
        fitment.axleConfig = axleConfig == null ? null : axleConfig.trim();
        fitment.qualifier = qualifier == null ? null : qualifier.trim();
        fitment.evidenceSource = evidenceSource.trim();
        fitment.reviewStatus = FitmentReviewStatus.UNVERIFIED;
        fitment.createdAt = Instant.now();
        return fitment;
    }

    public void markVerified(UUID reviewerId) {
        StockRules.require(reviewerId != null, "REVIEWER_REQUIRED");
        this.reviewedBy = reviewerId;
        this.reviewStatus = FitmentReviewStatus.REVIEWED_VERIFIED;
    }

    public void reject(UUID reviewerId) {
        StockRules.require(reviewerId != null, "REVIEWER_REQUIRED");
        this.reviewedBy = reviewerId;
        this.reviewStatus = FitmentReviewStatus.REJECTED;
    }

    public UUID getId() { return id; }
    public UUID getPartId() { return partId; }
    public PartEntity getPart() { return part; }
    public String getVehicleMake() { return vehicleMake; }
    public String getVehicleModel() { return vehicleModel; }
    public String getSeries() { return series; }
    public int getYearFrom() { return yearFrom; }
    public int getYearTo() { return yearTo; }
    public String getEngineCode() { return engineCode; }
    public String getAxleConfig() { return axleConfig; }
    public String getQualifier() { return qualifier; }
    public String getEvidenceSource() { return evidenceSource; }
    public FitmentReviewStatus getReviewStatus() { return reviewStatus; }
    public UUID getReviewedBy() { return reviewedBy; }
    public Instant getCreatedAt() { return createdAt; }
}

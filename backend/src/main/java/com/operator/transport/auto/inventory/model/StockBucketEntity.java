package com.operator.transport.auto.inventory.model;

import com.operator.transport.auto.catalog.model.PartEntity;
import com.operator.transport.auto.inventory.StockRules;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

/**
 * OPES AUTO M05 Domain Entity: Stock Bucket Dimension (auto_inventory.stock_bucket).
 * Maintains lazy JPA relationships to LocationRefEntity, PartEntity, and StockBalanceEntity.
 */
@Entity
@Table(name = "stock_bucket", schema = "auto_inventory")
public class StockBucketEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @NotNull
    @Column(name = "location_id", nullable = false, updatable = false)
    private UUID locationId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "location_id", nullable = false, insertable = false, updatable = false)
    private LocationRefEntity location;

    @Column(name = "bin_id", updatable = false)
    private UUID binId;

    @NotNull
    @Column(name = "part_id", nullable = false, updatable = false)
    private UUID partId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "part_id", nullable = false, insertable = false, updatable = false)
    private PartEntity part;

    @NotBlank
    @Size(max = 24)
    @Column(name = "condition", nullable = false, updatable = false, length = 24)
    private String condition = "NEW";

    @NotNull
    @Enumerated(EnumType.STRING)
    @Column(name = "bucket_type", nullable = false, updatable = false, length = 24)
    private StockBucketType bucketType;

    @NotNull
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @OneToOne(mappedBy = "bucket", fetch = FetchType.LAZY)
    private StockBalanceEntity balance;

    protected StockBucketEntity() {
        // Required by JPA
    }

    public static StockBucketEntity create(
            UUID locationId,
            UUID binId,
            UUID partId,
            String condition,
            StockBucketType bucketType
    ) {
        StockRules.require(locationId != null, "LOCATION_ID_REQUIRED");
        StockRules.require(partId != null, "PART_ID_REQUIRED");
        StockRules.require(bucketType != null, "BUCKET_TYPE_REQUIRED");

        StockBucketEntity bucket = new StockBucketEntity();
        bucket.id = UUID.randomUUID();
        bucket.locationId = locationId;
        bucket.binId = binId;
        bucket.partId = partId;
        bucket.condition = (condition == null || condition.isBlank()) ? "NEW" : condition.trim().toUpperCase(Locale.ROOT);
        bucket.bucketType = bucketType;
        bucket.createdAt = Instant.now();
        return bucket;
    }

    public UUID getId() { return id; }
    public UUID getLocationId() { return locationId; }
    public LocationRefEntity getLocation() { return location; }
    public UUID getBinId() { return binId; }
    public UUID getPartId() { return partId; }
    public PartEntity getPart() { return part; }
    public String getCondition() { return condition; }
    public StockBucketType getBucketType() { return bucketType; }
    public Instant getCreatedAt() { return createdAt; }
    public StockBalanceEntity getBalance() { return balance; }
}

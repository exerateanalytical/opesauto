package com.operator.transport.auto.catalog.model;

import com.operator.transport.auto.catalog.model.CatalogEnums.IdentifierConfidence;
import com.operator.transport.auto.catalog.model.CatalogEnums.PartIdentifierKind;
import com.operator.transport.auto.inventory.StockRules;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

/**
 * OPES AUTO M03 Domain Entity: OEM, Manufacturer, Alternative Cross-Ref, GTIN/Barcode & Supplier SKU
 * (auto_catalog.part_identifier). Maintains @ManyToOne relationship to PartEntity and requires explicit evidenceSource.
 */
@Entity
@Table(
    name = "part_identifier",
    schema = "auto_catalog",
    indexes = {
        @Index(name = "idx_auto_part_identifier_norm", columnList = "normalized_value")
    }
)
public class PartIdentifierEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @NotNull
    @Column(name = "part_id", nullable = false, updatable = false)
    private UUID partId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "part_id", nullable = false, insertable = false, updatable = false)
    private PartEntity part;

    @NotNull
    @Enumerated(EnumType.STRING)
    @Column(name = "kind", nullable = false, length = 24)
    private PartIdentifierKind kind;

    @NotBlank
    @Size(max = 80)
    @Column(name = "issuer", nullable = false, length = 80)
    private String issuer;

    @NotBlank
    @Size(max = 100)
    @Column(name = "original_value", nullable = false, length = 100)
    private String originalValue;

    @NotBlank
    @Size(max = 100)
    @Column(name = "normalized_value", nullable = false, length = 100)
    private String normalizedValue;

    @NotBlank
    @Size(max = 120)
    @Column(name = "evidence_source", nullable = false, length = 120)
    private String evidenceSource;

    @NotNull
    @Enumerated(EnumType.STRING)
    @Column(name = "confidence", nullable = false, length = 24)
    private IdentifierConfidence confidence = IdentifierConfidence.UNVERIFIED;

    @NotNull
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected PartIdentifierEntity() {
        // Required by JPA
    }

    public static PartIdentifierEntity create(
            UUID partId,
            PartIdentifierKind kind,
            String issuer,
            String originalValue,
            String evidenceSource,
            IdentifierConfidence confidence
    ) {
        StockRules.require(partId != null, "PART_ID_REQUIRED");
        StockRules.require(kind != null, "IDENTIFIER_KIND_REQUIRED");
        StockRules.require(issuer != null && !issuer.isBlank(), "ISSUER_REQUIRED");
        StockRules.require(originalValue != null && !originalValue.isBlank(), "IDENTIFIER_VALUE_REQUIRED");
        StockRules.require(evidenceSource != null && !evidenceSource.isBlank(), "EVIDENCE_SOURCE_REQUIRED");

        PartIdentifierEntity entity = new PartIdentifierEntity();
        entity.id = UUID.randomUUID();
        entity.partId = partId;
        entity.kind = kind;
        entity.issuer = issuer.trim();
        entity.originalValue = originalValue.trim();
        entity.normalizedValue = normalizeIdentifier(originalValue);
        entity.evidenceSource = evidenceSource.trim();
        entity.confidence = Objects.requireNonNullElse(confidence, IdentifierConfidence.UNVERIFIED);
        entity.createdAt = Instant.now();
        return entity;
    }

    public static String normalizeIdentifier(String raw) {
        String cleaned = raw.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
        return cleaned.length() > 100 ? cleaned.substring(0, 100) : cleaned;
    }

    public UUID getId() { return id; }
    public UUID getPartId() { return partId; }
    public PartEntity getPart() { return part; }
    public PartIdentifierKind getKind() { return kind; }
    public String getIssuer() { return issuer; }
    public String getOriginalValue() { return originalValue; }
    public String getNormalizedValue() { return normalizedValue; }
    public String getEvidenceSource() { return evidenceSource; }
    public IdentifierConfidence getConfidence() { return confidence; }
    public Instant getCreatedAt() { return createdAt; }
}

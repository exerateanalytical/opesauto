package com.operator.transport.auto.inventory.model;

import com.operator.transport.auto.inventory.StockRules;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

/**
 * OPES AUTO M05 Immutable Append-Only Stock Transaction Header (auto_inventory.stock_transaction).
 * Maintains @OneToMany to StockEntryEntity and self-referencing @ManyToOne to reversedTransaction.
 */
@Entity
@Table(name = "stock_transaction", schema = "auto_inventory")
public class StockTransactionEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @NotBlank
    @Size(max = 40)
    @Column(name = "document_type", nullable = false, updatable = false, length = 40)
    private String documentType;

    @NotNull
    @Column(name = "document_id", nullable = false, updatable = false)
    private UUID documentId;

    @Column(name = "document_version", nullable = false, updatable = false)
    private long documentVersion = 1L;

    @NotBlank
    @Size(max = 200)
    @Column(name = "reason", nullable = false, updatable = false, length = 200)
    private String reason;

    @NotNull
    @Column(name = "actor_id", nullable = false, updatable = false)
    private UUID actorId;

    @Column(name = "approval_id", updatable = false)
    private UUID approvalId;

    @Size(max = 120)
    @Column(name = "device_id", updatable = false, length = 120)
    private String deviceId;

    @NotBlank
    @Size(max = 120)
    @Column(name = "idempotency_key", nullable = false, unique = true, updatable = false, length = 120)
    private String idempotencyKey;

    @NotBlank
    @Size(max = 128)
    @Column(name = "request_fingerprint", nullable = false, updatable = false, length = 128)
    private String requestFingerprint;

    @NotNull
    @Column(name = "occurred_at", nullable = false, updatable = false)
    private Instant occurredAt;

    @NotNull
    @Column(name = "posted_at", nullable = false, updatable = false)
    private Instant postedAt;

    @NotNull
    @Column(name = "correlation_id", nullable = false, updatable = false)
    private UUID correlationId;

    @Column(name = "reversal_of", updatable = false)
    private UUID reversalOf;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reversal_of", insertable = false, updatable = false)
    private StockTransactionEntity reversedTransaction;

    @OneToMany(mappedBy = "transaction", fetch = FetchType.LAZY)
    private List<StockEntryEntity> entries = new ArrayList<>();

    protected StockTransactionEntity() {
        // Required by JPA
    }

    public static StockTransactionEntity create(
            String documentType,
            UUID documentId,
            long documentVersion,
            String reason,
            UUID actorId,
            UUID approvalId,
            String deviceId,
            String idempotencyKey,
            String requestFingerprint,
            UUID correlationId,
            UUID reversalOf
    ) {
        StockRules.require(documentType != null && !documentType.isBlank(), "DOCUMENT_TYPE_REQUIRED");
        StockRules.require(documentId != null, "DOCUMENT_ID_REQUIRED");
        StockRules.require(reason != null && !reason.isBlank(), "REASON_REQUIRED");
        StockRules.require(actorId != null, "ACTOR_ID_REQUIRED");
        StockRules.require(idempotencyKey != null && !idempotencyKey.isBlank(), "IDEMPOTENCY_KEY_REQUIRED");
        StockRules.require(requestFingerprint != null && !requestFingerprint.isBlank(), "FINGERPRINT_REQUIRED");

        StockTransactionEntity tx = new StockTransactionEntity();
        tx.id = UUID.randomUUID();
        tx.documentType = documentType.trim();
        tx.documentId = documentId;
        tx.documentVersion = Math.max(1L, documentVersion);
        tx.reason = reason.trim();
        tx.actorId = actorId;
        tx.approvalId = approvalId;
        tx.deviceId = deviceId;
        tx.idempotencyKey = idempotencyKey.trim();
        tx.requestFingerprint = requestFingerprint.trim();
        Instant now = Instant.now();
        tx.occurredAt = now;
        tx.postedAt = now;
        tx.correlationId = correlationId == null ? UUID.randomUUID() : correlationId;
        tx.reversalOf = reversalOf;
        return tx;
    }

    public UUID getId() { return id; }
    public String getDocumentType() { return documentType; }
    public UUID getDocumentId() { return documentId; }
    public long getDocumentVersion() { return documentVersion; }
    public String getReason() { return reason; }
    public UUID getActorId() { return actorId; }
    public UUID getApprovalId() { return approvalId; }
    public String getDeviceId() { return deviceId; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public String getRequestFingerprint() { return requestFingerprint; }
    public Instant getOccurredAt() { return occurredAt; }
    public Instant getPostedAt() { return postedAt; }
    public UUID getCorrelationId() { return correlationId; }
    public UUID getReversalOf() { return reversalOf; }
    public StockTransactionEntity getReversedTransaction() { return reversedTransaction; }
    public List<StockEntryEntity> getEntries() { return Collections.unmodifiableList(entries); }
}

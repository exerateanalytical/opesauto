package com.opesauto.modules.m03_m05;

import com.operator.transport.auto.inventory.StockRules;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * OPES AUTO M05 Relational JPA Entity: Warehouse / Physical Stock Location (table: warehouses).
 * Supports multi-branch warehouses and retail shops within the single OPES AUTO legal entity,
 * with @Version optimistic locking, Bean Validation, and @OneToMany mapping to Inventory.
 */
@Entity
@Table(
        name = "warehouses",
        indexes = {
                @Index(name = "idx_warehouses_branch_active", columnList = "branch_code, active, code")
        }
)
public class Warehouse {

    public enum LocationType {
        WAREHOUSE,
        SHOP,
        VIRTUAL
    }

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @NotBlank
    @Size(max = 32)
    @Column(name = "branch_code", nullable = false, length = 32)
    private String branchCode;

    @NotBlank
    @Size(max = 32)
    @Column(name = "code", nullable = false, unique = true, length = 32)
    private String code;

    @NotBlank
    @Size(max = 160)
    @Column(name = "name", nullable = false, length = 160)
    private String name;

    @NotNull
    @Enumerated(EnumType.STRING)
    @Column(name = "location_type", nullable = false, length = 24)
    private LocationType locationType = LocationType.WAREHOUSE;

    @NotBlank
    @Size(max = 80)
    @Column(name = "city", nullable = false, length = 80)
    private String city;

    @Column(name = "address", columnDefinition = "TEXT")
    private String address;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @Version
    @Column(name = "version", nullable = false)
    private Long version = 0L;

    @NotNull
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @NotNull
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @OneToMany(mappedBy = "warehouse", fetch = FetchType.LAZY)
    private Set<Inventory> inventoryRecords = new LinkedHashSet<>();

    protected Warehouse() {
        // Required by JPA
    }

    public static Warehouse create(
            UUID id,
            String branchCode,
            String code,
            String name,
            LocationType locationType,
            String city,
            String address
    ) {
        StockRules.require(branchCode != null && !branchCode.isBlank(), "BRANCH_CODE_REQUIRED");
        StockRules.require(code != null && !code.isBlank(), "WAREHOUSE_CODE_REQUIRED");
        StockRules.require(name != null && !name.isBlank(), "WAREHOUSE_NAME_REQUIRED");
        StockRules.require(city != null && !city.isBlank(), "WAREHOUSE_CITY_REQUIRED");

        Warehouse warehouse = new Warehouse();
        warehouse.id = Objects.requireNonNullElseGet(id, UUID::randomUUID);
        warehouse.branchCode = branchCode.trim().toUpperCase(Locale.ROOT);
        warehouse.code = code.trim().toUpperCase(Locale.ROOT);
        warehouse.name = name.trim();
        warehouse.locationType = locationType == null ? LocationType.WAREHOUSE : locationType;
        warehouse.city = city.trim();
        warehouse.address = address == null || address.isBlank() ? null : address.trim();
        warehouse.active = true;
        Instant now = Instant.now();
        warehouse.createdAt = now;
        warehouse.updatedAt = now;
        return warehouse;
    }

    public void deactivate() {
        this.active = false;
        this.updatedAt = Instant.now();
    }

    public void activate() {
        this.active = true;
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
    public String getBranchCode() { return branchCode; }
    public String getCode() { return code; }
    public String getName() { return name; }
    public LocationType getLocationType() { return locationType; }
    public String getCity() { return city; }
    public String getAddress() { return address; }
    public boolean isActive() { return active; }
    public Long getVersion() { return version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Set<Inventory> getInventoryRecords() { return Collections.unmodifiableSet(inventoryRecords); }
}

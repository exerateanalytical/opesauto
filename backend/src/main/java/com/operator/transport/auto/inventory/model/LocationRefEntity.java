package com.operator.transport.auto.inventory.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.util.UUID;

/**
 * Read-only JPA reference mapping to auto_org.location (M01) used by M05 Inventory entities
 * and Criteria Specifications to perform branch- and location-scoped stock lookups cleanly.
 */
@Entity
@Table(name = "location", schema = "auto_org")
public class LocationRefEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "branch_id", nullable = false, updatable = false)
    private UUID branchId;

    @Column(name = "code", nullable = false, unique = true, updatable = false, length = 32)
    private String code;

    @Column(name = "location_type", nullable = false, updatable = false, length = 24)
    private String locationType;

    @Column(name = "name", nullable = false, updatable = false, length = 160)
    private String name;

    @Column(name = "active", nullable = false, updatable = false)
    private boolean active;

    protected LocationRefEntity() {
        // Required by JPA
    }

    public UUID getId() { return id; }
    public UUID getBranchId() { return branchId; }
    public String getCode() { return code; }
    public String getLocationType() { return locationType; }
    public String getName() { return name; }
    public boolean isActive() { return active; }
}

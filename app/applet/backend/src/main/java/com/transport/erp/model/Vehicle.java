package com.transport.erp.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "vehicles")
public class Vehicle {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 50)
    private String plateNumber;

    @Column(nullable = false, length = 50)
    private String fleetType; // COACH, BUS, MINIBUS, CARGO

    @Column(nullable = false)
    private Integer seatingCapacity;

    @Column(nullable = false, length = 30)
    private String status; // ACTIVE, MAINTENANCE, IN_TRANSIT, DECOMMISSIONED

    @Column(length = 50)
    private String currentTerminal;

    private LocalDateTime createdAt = LocalDateTime.now();

    public Vehicle() {}

    public Vehicle(String plateNumber, String fleetType, Integer seatingCapacity, String status, String currentTerminal) {
        this.plateNumber = plateNumber;
        this.fleetType = fleetType;
        this.seatingCapacity = seatingCapacity;
        this.status = status;
        this.currentTerminal = currentTerminal;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getPlateNumber() { return plateNumber; }
    public void setPlateNumber(String plateNumber) { this.plateNumber = plateNumber; }

    public String getFleetType() { return fleetType; }
    public void setFleetType(String fleetType) { this.fleetType = fleetType; }

    public Integer getSeatingCapacity() { return seatingCapacity; }
    public void setSeatingCapacity(Integer seatingCapacity) { this.seatingCapacity = seatingCapacity; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getCurrentTerminal() { return currentTerminal; }
    public void setCurrentTerminal(String currentTerminal) { this.currentTerminal = currentTerminal; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}

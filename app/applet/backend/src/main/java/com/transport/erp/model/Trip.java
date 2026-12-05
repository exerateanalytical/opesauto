package com.transport.erp.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "trips")
public class Trip {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 50)
    private String tripCode;

    @Column(nullable = false, length = 100)
    private String origin;

    @Column(nullable = false, length = 100)
    private String destination;

    @Column(nullable = false)
    private LocalDateTime departureTime;

    @Column(nullable = false)
    private LocalDateTime arrivalTime;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal fareXaf;

    @Column(nullable = false, length = 50)
    private String status; // SCHEDULED, BOARDING, DEPARTED, ARRIVED, CANCELLED

    @Column(length = 50)
    private String assignedBus;

    @Column(length = 100)
    private String driverName;

    private LocalDateTime createdAt = LocalDateTime.now();

    public Trip() {}

    public Trip(String tripCode, String origin, String destination, LocalDateTime departureTime, LocalDateTime arrivalTime, BigDecimal fareXaf, String status, String assignedBus, String driverName) {
        this.tripCode = tripCode;
        this.origin = origin;
        this.destination = destination;
        this.departureTime = departureTime;
        this.arrivalTime = arrivalTime;
        this.fareXaf = fareXaf;
        this.status = status;
        this.assignedBus = assignedBus;
        this.driverName = driverName;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getTripCode() { return tripCode; }
    public void setTripCode(String tripCode) { this.tripCode = tripCode; }

    public String getOrigin() { return origin; }
    public void setOrigin(String origin) { this.origin = origin; }

    public String getDestination() { return destination; }
    public void setDestination(String destination) { this.destination = destination; }

    public LocalDateTime getDepartureTime() { return departureTime; }
    public void setDepartureTime(LocalDateTime departureTime) { this.departureTime = departureTime; }

    public LocalDateTime getArrivalTime() { return arrivalTime; }
    public void setArrivalTime(LocalDateTime arrivalTime) { this.arrivalTime = arrivalTime; }

    public BigDecimal getFareXaf() { return fareXaf; }
    public void setFareXaf(BigDecimal fareXaf) { this.fareXaf = fareXaf; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getAssignedBus() { return assignedBus; }
    public void setAssignedBus(String assignedBus) { this.assignedBus = assignedBus; }

    public String getDriverName() { return driverName; }
    public void setDriverName(String driverName) { this.driverName = driverName; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}

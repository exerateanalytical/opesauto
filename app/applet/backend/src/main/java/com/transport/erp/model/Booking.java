package com.transport.erp.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "bookings")
public class Booking {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 50)
    private String ticketNumber;

    @Column(nullable = false, length = 100)
    private String passengerName;

    @Column(nullable = false, length = 30)
    private String passengerPhone;

    @Column(nullable = false, length = 50)
    private String tripCode;

    @Column(nullable = false, length = 10)
    private String seatNumber;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal amountPaidXaf;

    @Column(nullable = false, length = 30)
    private String paymentMethod; // CASH, MOMO, OM, CARD

    @Column(nullable = false, length = 30)
    private String status; // CONFIRMED, CHECKED_IN, CANCELLED, REFUNDED

    private LocalDateTime createdAt = LocalDateTime.now();

    public Booking() {}

    public Booking(String ticketNumber, String passengerName, String passengerPhone, String tripCode, String seatNumber, BigDecimal amountPaidXaf, String paymentMethod, String status) {
        this.ticketNumber = ticketNumber;
        this.passengerName = passengerName;
        this.passengerPhone = passengerPhone;
        this.tripCode = tripCode;
        this.seatNumber = seatNumber;
        this.amountPaidXaf = amountPaidXaf;
        this.paymentMethod = paymentMethod;
        this.status = status;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getTicketNumber() { return ticketNumber; }
    public void setTicketNumber(String ticketNumber) { this.ticketNumber = ticketNumber; }

    public String getPassengerName() { return passengerName; }
    public void setPassengerName(String passengerName) { this.passengerName = passengerName; }

    public String getPassengerPhone() { return passengerPhone; }
    public void setPassengerPhone(String passengerPhone) { this.passengerPhone = passengerPhone; }

    public String getTripCode() { return tripCode; }
    public void setTripCode(String tripCode) { this.tripCode = tripCode; }

    public String getSeatNumber() { return seatNumber; }
    public void setSeatNumber(String seatNumber) { this.seatNumber = seatNumber; }

    public BigDecimal getAmountPaidXaf() { return amountPaidXaf; }
    public void setAmountPaidXaf(BigDecimal amountPaidXaf) { this.amountPaidXaf = amountPaidXaf; }

    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}

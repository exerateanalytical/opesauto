package com.transport.erp.controller;

import com.transport.erp.model.Booking;
import com.transport.erp.model.Trip;
import com.transport.erp.model.Vehicle;
import com.transport.erp.repository.BookingRepository;
import com.transport.erp.repository.TripRepository;
import com.transport.erp.repository.VehicleRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
@CrossOrigin(origins = "*")
public class TransportErpController {

    private final VehicleRepository vehicleRepository;
    private final TripRepository tripRepository;
    private final BookingRepository bookingRepository;

    public TransportErpController(VehicleRepository vehicleRepository, TripRepository tripRepository, BookingRepository bookingRepository) {
        this.vehicleRepository = vehicleRepository;
        this.tripRepository = tripRepository;
        this.bookingRepository = bookingRepository;
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, String>> healthCheck() {
        return ResponseEntity.ok(Map.of(
            "status", "UP",
            "system", "Cameroon Transport ERP Core (TRANSPORT-ERP-SRS-001)",
            "version", "1.0.0",
            "backend", "Java 21 / Spring Boot 3"
        ));
    }

    // Vehicles
    @GetMapping("/vehicles")
    public List<Vehicle> getAllVehicles() {
        return vehicleRepository.findAll();
    }

    @PostMapping("/vehicles")
    public Vehicle createVehicle(@RequestBody Vehicle vehicle) {
        return vehicleRepository.save(vehicle);
    }

    // Trips
    @GetMapping("/trips")
    public List<Trip> getAllTrips() {
        return tripRepository.findAll();
    }

    @PostMapping("/trips")
    public Trip createTrip(@RequestBody Trip trip) {
        return tripRepository.save(trip);
    }

    // Bookings
    @GetMapping("/bookings")
    public List<Booking> getAllBookings() {
        return bookingRepository.findAll();
    }

    @PostMapping("/bookings")
    public Booking createBooking(@RequestBody Booking booking) {
        return bookingRepository.save(booking);
    }
}

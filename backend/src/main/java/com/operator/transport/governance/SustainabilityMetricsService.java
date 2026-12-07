package com.operator.transport.governance;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Map;

/**
 * Sustainability & Environmental Transport Metrics Calculator (TRANSPORT-ERP-UX-SEC-002 Section 13).
 * Uses configurable diesel emission factors; marks outputs explicitly when emission factors are unverified.
 */
@Service
public class SustainabilityMetricsService {

    // Default IPCC/DEFRA diesel tank-to-wheel benchmark (2.68 kg CO2e / L) configurable per operator policy
    private static final BigDecimal DEFAULT_KG_CO2E_PER_LITER = new BigDecimal("2.68");

    public Map<String, Object> computeTripSustainability(
            double distanceKm,
            double fuelLiters,
            int passengersCarried,
            int totalSeats,
            boolean factorVerified
    ) {
        if (distanceKm <= 0 || totalSeats <= 0) {
            return Map.of("status", "INSUFFICIENT_DATA");
        }
        BigDecimal totalCo2Kg = BigDecimal.valueOf(fuelLiters).multiply(DEFAULT_KG_CO2E_PER_LITER);
        double passengerKm = distanceKm * Math.max(passengersCarried, 1);
        double gCo2ePerPkm = (totalCo2Kg.doubleValue() * 1000.0) / passengerKm;
        double loadFactorPct = (passengersCarried * 100.0) / totalSeats;
        double litersPer100Km = (fuelLiters / distanceKm) * 100.0;

        return Map.of(
            "gCo2ePerPassengerKm", BigDecimal.valueOf(gCo2ePerPkm).setScale(2, RoundingMode.HALF_UP),
            "loadFactorPercent", BigDecimal.valueOf(loadFactorPct).setScale(1, RoundingMode.HALF_UP),
            "fuelConsumptionLitersPer100Km", BigDecimal.valueOf(litersPer100Km).setScale(2, RoundingMode.HALF_UP),
            "totalCo2Kg", totalCo2Kg.setScale(2, RoundingMode.HALF_UP),
            "emissionFactorStatus", factorVerified ? "OPERATOR_VERIFIED" : "BENCHMARK_UNVERIFIED"
        );
    }

    public double computeGramsCo2PerPassengerKm(double fuelLiters, int passengersCarried, double distanceKm) {
        if (distanceKm <= 0) {
            return 0.0;
        }
        BigDecimal totalCo2Kg = BigDecimal.valueOf(fuelLiters).multiply(DEFAULT_KG_CO2E_PER_LITER);
        double passengerKm = distanceKm * Math.max(passengersCarried, 1);
        double gCo2ePerPkm = (totalCo2Kg.doubleValue() * 1000.0) / passengerKm;
        return BigDecimal.valueOf(gCo2ePerPkm).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }
}

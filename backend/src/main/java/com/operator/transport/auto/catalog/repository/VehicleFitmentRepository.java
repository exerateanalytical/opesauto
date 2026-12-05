package com.operator.transport.auto.catalog.repository;

import com.operator.transport.auto.catalog.model.CatalogEnums.FitmentReviewStatus;
import com.operator.transport.auto.catalog.model.VehicleFitmentEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/**
 * OPES AUTO M03/M04 Spring Data JPA Repository for evidence-backed vehicle and heavy-truck fitment.
 */
@Repository
public interface VehicleFitmentRepository extends JpaRepository<VehicleFitmentEntity, UUID> {

    List<VehicleFitmentEntity> findByPartIdOrderByVehicleMakeAscVehicleModelAsc(UUID partId);

    List<VehicleFitmentEntity> findByVehicleMakeIgnoreCaseAndVehicleModelIgnoreCaseAndYearFromLessThanEqualAndYearToGreaterThanEqual(
            String vehicleMake,
            String vehicleModel,
            int targetYearForFrom,
            int targetYearForTo
    );

    List<VehicleFitmentEntity> findByReviewStatus(FitmentReviewStatus reviewStatus);
}

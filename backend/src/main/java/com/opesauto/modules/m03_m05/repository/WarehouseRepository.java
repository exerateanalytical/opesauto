package com.opesauto.modules.m03_m05.repository;

import com.opesauto.modules.m03_m05.Warehouse;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface WarehouseRepository extends JpaRepository<Warehouse, UUID> {

    Optional<Warehouse> findByCodeIgnoreCase(String code);

    List<Warehouse> findByBranchCodeIgnoreCaseAndActiveTrueOrderByCodeAsc(String branchCode);

    List<Warehouse> findByActiveTrueOrderByBranchCodeAscCodeAsc();
}

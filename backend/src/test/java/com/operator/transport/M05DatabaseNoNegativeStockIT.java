package com.operator.transport;

import com.opesauto.modules.m03_m05.Inventory;
import com.opesauto.modules.m03_m05.SparePart;
import com.opesauto.modules.m03_m05.StockMovement;
import com.opesauto.modules.m03_m05.Warehouse;
import com.opesauto.modules.m03_m05.repository.InventoryRepository;
import com.opesauto.modules.m03_m05.repository.SparePartRepository;
import com.opesauto.modules.m03_m05.repository.StockMovementRepository;
import com.opesauto.modules.m03_m05.repository.WarehouseRepository;
import com.operator.transport.auto.catalog.model.CatalogEnums.PartCondition;
import com.operator.transport.auto.catalog.model.CatalogEnums.PartTrackingMode;
import com.operator.transport.auto.catalog.model.PartEntity;
import com.operator.transport.auto.catalog.repository.PartRepository;
import com.operator.transport.auto.inventory.model.*;
import com.operator.transport.auto.inventory.repository.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * PostgreSQL 16 + Flyway Testcontainers Integration Test for M03/M05 Repositories
 * and Database-Level "No Negative Stock", "@Version Optimistic Locking", and "Immutable Ledger" Enforcement.
 * Run on a Docker-enabled JDK 21 host (after renaming V__001__init_inventory_m03_m05.sql -> V12__init_inventory_m03_m05.sql per DEC-011) via:
 *   cd backend && ./mvnw test -Dtest=M05DatabaseNoNegativeStockIT
 */
@SpringBootTest
@Testcontainers
class M05DatabaseNoNegativeStockIT {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("opes_auto_test")
            .withUsername("opes_auto")
            .withPassword("opes_auto_test_pw");

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.security.oauth2.resourceserver.jwt.issuer-uri", () -> "https://auth.opes-auto.test/realms/opes");
    }

    @Autowired PartRepository partRepository;
    @Autowired StockBucketRepository bucketRepository;
    @Autowired StockBalanceRepository balanceRepository;
    @Autowired StockTransactionRepository transactionRepository;
    @Autowired StockEntryRepository entryRepository;
    @Autowired SparePartRepository sparePartRepository;
    @Autowired WarehouseRepository warehouseRepository;
    @Autowired InventoryRepository inventoryRepository;
    @Autowired StockMovementRepository stockMovementRepository;
    @Autowired JdbcClient jdbc;
    @Autowired TransactionTemplate txTemplate;

    @Test
    void databaseRejectsNegativeStockOverReservationAndLedgerMutation() {
        UUID locationId = jdbc.sql("SELECT id FROM auto_org.location LIMIT 1").query(UUID.class).optional()
                .orElseGet(() -> {
                    UUID branchId = jdbc.sql("SELECT id FROM branches.branch LIMIT 1").query(UUID.class).single();
                    UUID locId = UUID.randomUUID();
                    jdbc.sql("INSERT INTO auto_org.location (id, branch_id, code, location_type, name) VALUES (:id, :br, :code, 'WAREHOUSE', 'Test WH')")
                            .param("id", locId).param("br", branchId).param("code", "WH-IT-" + locId.toString().substring(0, 6)).update();
                    return locId;
                });

        UUID authorId = UUID.randomUUID();
        PartEntity part = partRepository.saveAndFlush(PartEntity.createDraft(
                null, "OA-IT-" + UUID.randomUUID().toString().substring(0, 6), "Mann-Filter", "W940/25",
                "Filtre huile IT", "Oil Filter IT", "FILTRATION", "UNIT",
                PartTrackingMode.NONE, PartCondition.NEW, 6, BigDecimal.valueOf(5), authorId
        ));

        StockBucketEntity sellableBucket = bucketRepository.saveAndFlush(
                StockBucketEntity.create(locationId, null, part.getId(), "NEW", StockBucketType.SELLABLE));
        StockBucketEntity reservedBucket = bucketRepository.saveAndFlush(
                StockBucketEntity.create(locationId, null, part.getId(), "NEW", StockBucketType.RESERVED));

        balanceRepository.saveAndFlush(StockBalanceEntity.initialize(sellableBucket.getId(), BigDecimal.valueOf(10)));
        balanceRepository.saveAndFlush(StockBalanceEntity.initialize(reservedBucket.getId(), BigDecimal.ZERO));

        // 1. Atomic repository debit must return 0 when debit exceeds balance
        int failedRows = txTemplate.execute(status ->
                balanceRepository.atomicDebitIfSufficient(
                        sellableBucket.getId(), BigDecimal.valueOf(15), 1L, UUID.randomUUID(), Instant.now()));
        assertEquals(0, failedRows, "Atomic debit must refuse over-withdrawal");

        // 2. Direct SQL negative balance update must be rejected by PostgreSQL V10 trigger + CHECK (SQLSTATE 23514)
        assertThrows(DataIntegrityViolationException.class, () ->
                jdbc.sql("UPDATE auto_inventory.stock_balance SET quantity = -1 WHERE bucket_id = :bid")
                        .param("bid", sellableBucket.getId()).update());

        // 3. Cross-bucket over-reservation (RESERVED > SELLABLE) must be rejected at COMMIT by deferred trigger
        assertThrows(Exception.class, () -> txTemplate.executeWithoutResult(status ->
                jdbc.sql("UPDATE auto_inventory.stock_balance SET quantity = 11 WHERE bucket_id = :bid")
                        .param("bid", reservedBucket.getId()).update()));

        // 4. Immutable stock_transaction / stock_entry must reject UPDATE & DELETE (SQLSTATE 42501)
        StockTransactionEntity tx = transactionRepository.saveAndFlush(StockTransactionEntity.create(
                "GRN", UUID.randomUUID(), 1L, "Initial receipt", authorId, null, null,
                "IDEM-IT-" + UUID.randomUUID(), "FP-IT", UUID.randomUUID(), null));
        StockEntryEntity entry = entryRepository.saveAndFlush(StockEntryEntity.create(
                tx.getId(), part.getId(), sellableBucket.getId(), BigDecimal.valueOf(10), BigDecimal.valueOf(15_000)));

        assertThrows(Exception.class, () ->
                jdbc.sql("DELETE FROM auto_inventory.stock_entry WHERE id = :id").param("id", entry.getId()).update());
        assertThrows(Exception.class, () ->
                jdbc.sql("UPDATE auto_inventory.stock_transaction SET reason = 'Tampered' WHERE id = :id").param("id", tx.getId()).update());
    }

    @Test
    void m03M05InventoryTriggerRejectsNegativeStockAndEnforcesOptimisticLocking() {
        UUID creatorId = UUID.randomUUID();
        UUID reviewerId = UUID.randomUUID();
        String suffix = UUID.randomUUID().toString().substring(0, 6).toUpperCase();

        SparePart sparePart = SparePart.createDraft(
                null,
                "OA-M03-" + suffix,
                "Bosch",
                "0986424795",
                "OEM-41060",
                "Plaquettes de frein IT",
                "Brake Pads IT",
                "BRAKING",
                "SET",
                PartCondition.NEW,
                BigDecimal.valueOf(4),
                BigDecimal.valueOf(18_500),
                BigDecimal.valueOf(25_000),
                creatorId
        );
        sparePart.publish(reviewerId);
        sparePart = sparePartRepository.saveAndFlush(sparePart);

        Warehouse warehouse = warehouseRepository.saveAndFlush(Warehouse.create(
                null,
                "DLA",
                "WH-IT-" + suffix,
                "Entrepot Test Douala",
                Warehouse.LocationType.WAREHOUSE,
                "Douala",
                "Zone Industrielle Bonaberi"
        ));

        Inventory saved = inventoryRepository.saveAndFlush(
                Inventory.initialize(sparePart, warehouse, BigDecimal.valueOf(12), BigDecimal.valueOf(4))
        );
        assertNotNull(saved.getVersion(), "@Version must be initialized on persist");

        // 1. Direct SQL negative quantity_on_hand must be blocked by trg_inventory_enforce_non_negative_stock (SQLSTATE 23514)
        assertThrows(DataIntegrityViolationException.class, () ->
                jdbc.sql("UPDATE inventory SET quantity_on_hand = -1 WHERE id = :id")
                        .param("id", saved.getId()).update());

        // 2. Direct SQL over-reservation (quantity_reserved > quantity_on_hand) must be blocked by trigger/CHECK
        assertThrows(DataIntegrityViolationException.class, () ->
                jdbc.sql("UPDATE inventory SET quantity_reserved = 15 WHERE id = :id")
                        .param("id", saved.getId()).update());

        // 3. Stale @Version detached update must fail with ObjectOptimisticLockingFailureException
        Inventory staleCopy = inventoryRepository.findByPartAndLocation(sparePart.getId(), warehouse.getId()).orElseThrow();
        Inventory freshCopy = inventoryRepository.findByPartAndLocation(sparePart.getId(), warehouse.getId()).orElseThrow();

        freshCopy.receive(BigDecimal.valueOf(3));
        Inventory updated = inventoryRepository.saveAndFlush(freshCopy);

        staleCopy.reserve(BigDecimal.valueOf(2));
        assertThrows(ObjectOptimisticLockingFailureException.class, () ->
                inventoryRepository.saveAndFlush(staleCopy));

        // 4. stock_movements append-only immutability trigger must reject UPDATE & DELETE
        StockMovement movement = stockMovementRepository.saveAndFlush(StockMovement.record(
                updated,
                null,
                StockMovement.MovementType.RECEIPT,
                BigDecimal.valueOf(3),
                BigDecimal.valueOf(12),
                BigDecimal.valueOf(15),
                BigDecimal.valueOf(18_500),
                "GRN-IT-" + suffix,
                "Test supplier receipt",
                creatorId,
                reviewerId,
                "IDEM-MV-" + suffix
        ));

        assertThrows(Exception.class, () ->
                jdbc.sql("DELETE FROM stock_movements WHERE id = :id").param("id", movement.getId()).update());
        assertThrows(Exception.class, () ->
                jdbc.sql("UPDATE stock_movements SET reason = 'Tampered' WHERE id = :id").param("id", movement.getId()).update());
    }
}

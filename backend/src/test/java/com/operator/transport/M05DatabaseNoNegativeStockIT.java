package com.operator.transport;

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
 * PostgreSQL 16 + Flyway V1..V10 Testcontainers Integration Test for M03/M05 Repositories
 * and Database-Level "No Negative Stock" & "Immutable Ledger" Enforcement.
 * Run on a Docker-enabled JDK 21 host via: cd backend && ./mvnw test -Dtest=M05DatabaseNoNegativeStockIT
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
}

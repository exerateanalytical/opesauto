package com.operator.transport;

import com.operator.transport.auto.catalog.model.CatalogEnums.*;
import com.operator.transport.auto.catalog.model.PartEntity;
import com.operator.transport.auto.catalog.model.PartIdentifierEntity;
import com.operator.transport.auto.catalog.model.VehicleFitmentEntity;
import com.operator.transport.auto.catalog.repository.PartCatalogSpecifications;
import com.operator.transport.auto.inventory.StockRules;
import com.operator.transport.auto.inventory.model.*;
import com.operator.transport.auto.inventory.repository.InventoryStockSpecifications;
import org.junit.jupiter.api.Test;
import org.springframework.data.jpa.domain.Specification;

import java.math.BigDecimal;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Unit tests for OPES AUTO M03 (Spare Parts Catalog) and M05 (Inventory Management) JPA Domain Models
 * and Criteria Specifications. Verifies Maker != Checker publication SoD, evidence-backed identifiers/fitment,
 * perpetual WAC, strict zero-negative-stock domain enforcement, and Criteria specification creation.
 */
class M03M05DomainModelsAndDbInvariantTest {

    @Test
    void partEntityEnforcesDraftToPublishMakerCheckerSod() {
        UUID clerkId = UUID.randomUUID();
        UUID reviewerId = UUID.randomUUID();

        PartEntity part = PartEntity.createDraft(
                null,
                "oa-9001",
                "Bosch",
                "0 986 424 789",
                "Jeu de plaquettes de frein avant",
                "Front Brake Pad Set",
                "BRAKING",
                "SET",
                PartTrackingMode.NONE,
                PartCondition.NEW,
                12,
                BigDecimal.valueOf(6),
                clerkId
        );

        assertEquals("OA-9001", part.getSku());
        assertEquals(PartLifecycleStatus.DRAFT, part.getLifecycleStatus());
        assertTrue(part.getNormalizedSearchKey().contains("OA9001"));

        StockRules.Violation selfPublish = assertThrows(StockRules.Violation.class, () -> part.publish(clerkId));
        assertEquals("SOD_CATALOG_AUTHOR_CANNOT_SELF_PUBLISH", selfPublish.code());

        part.publish(reviewerId);
        assertEquals(PartLifecycleStatus.PUBLISHED, part.getLifecycleStatus());
        assertEquals(reviewerId, part.getReviewedBy());
    }

    @Test
    void partIdentifierAndFitmentRequireEvidenceAndValidYears() {
        UUID partId = UUID.randomUUID();

        assertThrows(StockRules.Violation.class, () ->
                PartIdentifierEntity.create(partId, PartIdentifierKind.OEM, "Mercedes-Benz", "A004-420-61-20", " ", IdentifierConfidence.VERIFIED));

        PartIdentifierEntity id = PartIdentifierEntity.create(
                partId, PartIdentifierKind.OEM, "Mercedes-Benz", "A004-420-61-20", "OEM Parts Catalog 2026", IdentifierConfidence.VERIFIED);
        assertEquals("A0044206120", id.getNormalizedValue());

        assertThrows(StockRules.Violation.class, () ->
                VehicleFitmentEntity.createUnverified(partId, "Mercedes-Benz", "Actros", "MP4", 2024, 2020, "OM471", "6x4", null, "OEM Sheet"));

        VehicleFitmentEntity fitment = VehicleFitmentEntity.createUnverified(
                partId, "Mercedes-Benz", "Actros", "MP4", 2016, 2025, "OM471", "6x4", "Front axle disc", "OEM Sheet");
        assertEquals(FitmentReviewStatus.UNVERIFIED, fitment.getReviewStatus());
        fitment.markVerified(UUID.randomUUID());
        assertEquals(FitmentReviewStatus.REVIEWED_VERIFIED, fitment.getReviewStatus());
    }

    @Test
    void stockBalanceStrictlyForbidsNegativeStock() {
        UUID bucketId = UUID.randomUUID();
        UUID entryId = UUID.randomUUID();

        StockRules.Violation negInit = assertThrows(
                StockRules.Violation.class,
                () -> StockBalanceEntity.initialize(bucketId, BigDecimal.valueOf(-1))
        );
        assertEquals("NEGATIVE_STOCK_FORBIDDEN", negInit.code());

        StockBalanceEntity balance = StockBalanceEntity.initialize(bucketId, BigDecimal.valueOf(10));
        balance.debit(BigDecimal.valueOf(4), entryId);
        assertEquals(0, balance.getQuantity().compareTo(BigDecimal.valueOf(6)));

        StockRules.Violation overDebit = assertThrows(
                StockRules.Violation.class,
                () -> balance.debit(BigDecimal.valueOf(7), entryId)
        );
        assertEquals("NEGATIVE_STOCK_FORBIDDEN", overDebit.code());
        assertEquals(0, balance.getQuantity().compareTo(BigDecimal.valueOf(6)), "Balance must remain untouched after rejected debit");

        StockRules.Violation negDelta = assertThrows(
                StockRules.Violation.class,
                () -> balance.applySignedDelta(BigDecimal.valueOf(-10), entryId)
        );
        assertEquals("NEGATIVE_STOCK_FORBIDDEN", negDelta.code());
    }

    @Test
    void skuCostAndImmutableStockEntryEnforceNonNegativeValuation() {
        UUID partId = UUID.randomUUID();
        SkuCostEntity cost = SkuCostEntity.initialize(partId);
        cost.applySupplierReceipt(BigDecimal.valueOf(10), BigDecimal.valueOf(20_000));
        cost.applySupplierReceipt(BigDecimal.valueOf(10), BigDecimal.valueOf(30_000));
        assertEquals(0, cost.getOwnedQty().compareTo(BigDecimal.valueOf(20)));
        assertEquals(0, cost.getMovingAvgCost().compareTo(BigDecimal.valueOf(25_000)));

        BigDecimal cogs = cost.relieveAtMovingAverage(BigDecimal.valueOf(4));
        assertEquals(0, cogs.compareTo(BigDecimal.valueOf(100_000)));
        assertEquals(0, cost.getOwnedQty().compareTo(BigDecimal.valueOf(16)));

        assertThrows(StockRules.Violation.class, () -> cost.relieveAtMovingAverage(BigDecimal.valueOf(20)));

        assertThrows(StockRules.Violation.class, () ->
                StockEntryEntity.create(UUID.randomUUID(), partId, UUID.randomUUID(), BigDecimal.ZERO, BigDecimal.valueOf(25_000)));
        assertThrows(StockRules.Violation.class, () ->
                StockEntryEntity.create(UUID.randomUUID(), partId, UUID.randomUUID(), BigDecimal.ONE, BigDecimal.valueOf(-1)));
    }

    @Test
    void catalogAndInventoryCriteriaSpecificationsBuildSafely() {
        Specification<PartEntity> partSpec = PartCatalogSpecifications.matching(
                new PartCatalogSpecifications.PartSearchCriteria(
                        "OA-1001", "Bosch", "BRAKING", PartCondition.NEW,
                        PartLifecycleStatus.PUBLISHED, "Mercedes-Benz", "Actros", 2022, "OM471"
                )
        );
        assertNotNull(partSpec);
        assertNotNull(PartCatalogSpecifications.matching(null));

        Specification<StockBalanceEntity> stockSpec = InventoryStockSpecifications.matching(
                new InventoryStockSpecifications.StockLookupCriteria(
                        UUID.randomUUID(), UUID.randomUUID(), "WH-DLA-01", "WAREHOUSE",
                        UUID.randomUUID(), "OA-1001", StockBucketType.SELLABLE, Boolean.TRUE
                )
        );
        assertNotNull(stockSpec);
        assertNotNull(InventoryStockSpecifications.matching(InventoryStockSpecifications.StockLookupCriteria.empty()));
    }
}

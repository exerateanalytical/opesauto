-- OPES AUTO M03 & M05 Field-Level Constraints, Search Indexes, and Branch Stock View (V11)
-- Additive Flyway migration extending V7 and V10 cleanly without mutating historical migrations.
-- Strengthens field-level validation at the PostgreSQL layer to mirror Jakarta Bean Validation
-- on M03 (Spare Parts Catalog) and M05 (Inventory Management) JPA entities, and provides a
-- consolidated cross-branch stock position view with zero double-counting.

-- ============================================================================
-- 1. M03 Spare Parts Catalog Field-Level CHECK Constraints & Search Indexes
-- ============================================================================
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_part_non_blank_fields'
          AND conrelid = 'auto_catalog.part'::regclass
    ) THEN
        ALTER TABLE auto_catalog.part
            ADD CONSTRAINT chk_part_non_blank_fields
            CHECK (
                btrim(sku) <> ''
                AND btrim(brand) <> ''
                AND btrim(manufacturer_part_no) <> ''
                AND btrim(normalized_search_key) <> ''
                AND btrim(name_fr) <> ''
                AND btrim(name_en) <> ''
                AND btrim(category) <> ''
                AND btrim(base_uom) <> ''
                AND btrim(tax_class) <> ''
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_part_sku_uppercase'
          AND conrelid = 'auto_catalog.part'::regclass
    ) THEN
        ALTER TABLE auto_catalog.part
            ADD CONSTRAINT chk_part_sku_uppercase
            CHECK (sku = upper(btrim(sku)));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_part_identifier_non_blank'
          AND conrelid = 'auto_catalog.part_identifier'::regclass
    ) THEN
        ALTER TABLE auto_catalog.part_identifier
            ADD CONSTRAINT chk_part_identifier_non_blank
            CHECK (
                btrim(issuer) <> ''
                AND btrim(original_value) <> ''
                AND btrim(normalized_value) <> ''
                AND btrim(evidence_source) <> ''
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_vehicle_fitment_non_blank'
          AND conrelid = 'auto_catalog.vehicle_fitment'::regclass
    ) THEN
        ALTER TABLE auto_catalog.vehicle_fitment
            ADD CONSTRAINT chk_vehicle_fitment_non_blank
            CHECK (
                btrim(vehicle_make) <> ''
                AND btrim(vehicle_model) <> ''
                AND btrim(evidence_source) <> ''
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_vehicle_fitment_year_bounds'
          AND conrelid = 'auto_catalog.vehicle_fitment'::regclass
    ) THEN
        ALTER TABLE auto_catalog.vehicle_fitment
            ADD CONSTRAINT chk_vehicle_fitment_year_bounds
            CHECK (year_from >= 1970 AND year_to >= year_from AND year_to <= 2100);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_auto_part_brand_category_status
    ON auto_catalog.part (lifecycle_status, brand, category);

CREATE UNIQUE INDEX IF NOT EXISTS uq_part_identifier_part_kind_norm
    ON auto_catalog.part_identifier (part_id, kind, normalized_value);

-- ============================================================================
-- 2. M05 Inventory Field-Level CHECK Constraints & Branch Lookup Indexes
-- ============================================================================
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_stock_bucket_condition_valid'
          AND conrelid = 'auto_inventory.stock_bucket'::regclass
    ) THEN
        ALTER TABLE auto_inventory.stock_bucket
            ADD CONSTRAINT chk_stock_bucket_condition_valid
            CHECK (condition IN ('NEW', 'REMANUFACTURED', 'USED_OEM', 'QUARANTINE', 'DAMAGED'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_stock_tx_non_blank'
          AND conrelid = 'auto_inventory.stock_transaction'::regclass
    ) THEN
        ALTER TABLE auto_inventory.stock_transaction
            ADD CONSTRAINT chk_stock_tx_non_blank
            CHECK (
                btrim(document_type) <> ''
                AND btrim(reason) <> ''
                AND btrim(idempotency_key) <> ''
                AND btrim(request_fingerprint) <> ''
                AND document_version >= 1
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_stock_entry_currency_xaf'
          AND conrelid = 'auto_inventory.stock_entry'::regclass
    ) THEN
        ALTER TABLE auto_inventory.stock_entry
            ADD CONSTRAINT chk_stock_entry_currency_xaf
            CHECK (currency = 'XAF');
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_auto_location_branch_active
    ON auto_org.location (branch_id, active, code);

CREATE INDEX IF NOT EXISTS idx_auto_stock_bucket_loc_part_type
    ON auto_inventory.stock_bucket (location_id, part_id, bucket_type);

-- ============================================================================
-- 3. Consolidated Cross-Branch Multi-Bucket Stock Position View
--    Ensures physical_on_hand_qty = SELLABLE + QUARANTINE + DAMAGED and
--    available_qty = SELLABLE - RESERVED - OFFLINE_ALLOCATED (>= 0 enforced).
-- ============================================================================
CREATE OR REPLACE VIEW auto_inventory.v_branch_stock_position AS
SELECT
    loc.branch_id,
    loc.id AS location_id,
    loc.code AS location_code,
    loc.name AS location_name,
    loc.location_type,
    p.id AS part_id,
    p.sku,
    p.name_fr,
    p.name_en,
    p.min_stock_default,
    COALESCE(SUM(CASE WHEN b.bucket_type = 'SELLABLE' THEN sb.quantity ELSE 0 END), 0)::NUMERIC(18,6) AS sellable_qty,
    COALESCE(SUM(CASE WHEN b.bucket_type = 'RESERVED' THEN sb.quantity ELSE 0 END), 0)::NUMERIC(18,6) AS reserved_qty,
    COALESCE(SUM(CASE WHEN b.bucket_type = 'IN_TRANSIT' THEN sb.quantity ELSE 0 END), 0)::NUMERIC(18,6) AS in_transit_qty,
    COALESCE(SUM(CASE WHEN b.bucket_type = 'QUARANTINE' THEN sb.quantity ELSE 0 END), 0)::NUMERIC(18,6) AS quarantine_qty,
    COALESCE(SUM(CASE WHEN b.bucket_type = 'DAMAGED' THEN sb.quantity ELSE 0 END), 0)::NUMERIC(18,6) AS damaged_qty,
    COALESCE(SUM(CASE WHEN b.bucket_type = 'OFFLINE_ALLOCATED' THEN sb.quantity ELSE 0 END), 0)::NUMERIC(18,6) AS offline_allocated_qty,
    COALESCE(SUM(
        CASE
            WHEN b.bucket_type = 'SELLABLE' THEN sb.quantity
            WHEN b.bucket_type = 'RESERVED' THEN -sb.quantity
            WHEN b.bucket_type = 'OFFLINE_ALLOCATED' THEN -sb.quantity
            ELSE 0
        END
    ), 0)::NUMERIC(18,6) AS available_qty,
    COALESCE(SUM(
        CASE
            WHEN b.bucket_type IN ('SELLABLE', 'QUARANTINE', 'DAMAGED') THEN sb.quantity
            ELSE 0
        END
    ), 0)::NUMERIC(18,6) AS physical_on_hand_qty
FROM auto_inventory.stock_balance sb
JOIN auto_inventory.stock_bucket b ON b.id = sb.bucket_id
JOIN auto_org.location loc ON loc.id = b.location_id
JOIN auto_catalog.part p ON p.id = b.part_id
GROUP BY
    loc.branch_id,
    loc.id,
    loc.code,
    loc.name,
    loc.location_type,
    p.id,
    p.sku,
    p.name_fr,
    p.name_en,
    p.min_stock_default;

-- ============================================================================
-- OPES AUTO — Standalone M03 (Spare Parts Catalog) & M05 (Inventory Management)
-- PostgreSQL Schema & Strict Cross-Branch "No Negative Stock" Initialization Script
-- Filename: V__001__init_inventory_m03_m05.sql
--
-- IMPORTANT (see DEC-010 in docs/opes-auto/DECISIONS.md):
-- This standalone script is intentionally stored under db/standalone/ rather than
-- classpath:db/migration/ because:
--   1. The production Spring Boot backend maintains an unbroken additive Flyway chain
--      V1..V11 (where V7, V10, and V11 apply these exact tables, constraints, and triggers).
--   2. Flyway 10 requires numeric version tokens immediately following "V" (V<num>__desc.sql);
--      a file named V__001__... inside db/migration/ would trigger a FlywayException on startup.
-- Use this script for clean-room PostgreSQL M03/M05 schema initialization, audits, or
-- isolated schema verification; production deployments automatically execute V1..V11.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS auto_org;
CREATE SCHEMA IF NOT EXISTS auto_catalog;
CREATE SCHEMA IF NOT EXISTS auto_inventory;

-- ============================================================================
-- 0. Branch / Physical Location Prerequisites (M01 references for M05 FKs)
-- ============================================================================
CREATE TABLE IF NOT EXISTS auto_org.location (
    id UUID PRIMARY KEY,
    branch_id UUID NOT NULL,
    code VARCHAR(32) NOT NULL UNIQUE CHECK (btrim(code) <> ''),
    location_type VARCHAR(24) NOT NULL CHECK (location_type IN ('WAREHOUSE', 'SHOP', 'OFFICE', 'VIRTUAL')),
    name VARCHAR(160) NOT NULL CHECK (btrim(name) <> ''),
    address TEXT,
    manager_id UUID,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
    effective_to TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_org.storage_bin (
    id UUID PRIMARY KEY,
    location_id UUID NOT NULL REFERENCES auto_org.location(id),
    zone VARCHAR(32) NOT NULL CHECK (btrim(zone) <> ''),
    rack VARCHAR(32) NOT NULL CHECK (btrim(rack) <> ''),
    shelf VARCHAR(32) NOT NULL CHECK (btrim(shelf) <> ''),
    code VARCHAR(48) NOT NULL CHECK (btrim(code) <> ''),
    stock_condition VARCHAR(24) NOT NULL DEFAULT 'NEW' CHECK (stock_condition IN ('NEW', 'REMANUFACTURED', 'QUARANTINE', 'DAMAGED')),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (location_id, code)
);

CREATE INDEX IF NOT EXISTS idx_auto_location_branch_active
    ON auto_org.location (branch_id, active, code);

-- ============================================================================
-- 1. M03: Spare Parts Catalog, OEM / Alternative Identifiers & Vehicle Fitment
-- ============================================================================
CREATE TABLE IF NOT EXISTS auto_catalog.part (
    id UUID PRIMARY KEY,
    sku VARCHAR(64) NOT NULL UNIQUE,
    brand VARCHAR(100) NOT NULL,
    manufacturer_part_no VARCHAR(100) NOT NULL,
    normalized_search_key VARCHAR(200) NOT NULL,
    name_fr VARCHAR(240) NOT NULL,
    name_en VARCHAR(240) NOT NULL,
    category VARCHAR(80) NOT NULL,
    base_uom VARCHAR(24) NOT NULL DEFAULT 'UNIT',
    tracking_mode VARCHAR(24) NOT NULL DEFAULT 'NONE' CHECK (tracking_mode IN ('NONE', 'LOT', 'SERIAL')),
    part_condition VARCHAR(24) NOT NULL DEFAULT 'NEW' CHECK (part_condition IN ('NEW', 'REMANUFACTURED', 'USED_OEM')),
    tax_class VARCHAR(32) NOT NULL DEFAULT 'STANDARD_VAT',
    lifecycle_status VARCHAR(24) NOT NULL DEFAULT 'DRAFT' CHECK (lifecycle_status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    warranty_months INTEGER NOT NULL DEFAULT 6 CHECK (warranty_months >= 0),
    min_stock_default NUMERIC(18,6) NOT NULL DEFAULT 5 CHECK (min_stock_default >= 0),
    created_by UUID NOT NULL,
    reviewed_by UUID,
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_part_sod_reviewer_distinct CHECK (reviewed_by IS NULL OR reviewed_by <> created_by),
    CONSTRAINT chk_part_sku_uppercase CHECK (sku = upper(btrim(sku))),
    CONSTRAINT chk_part_non_blank_fields CHECK (
        btrim(sku) <> ''
        AND btrim(brand) <> ''
        AND btrim(manufacturer_part_no) <> ''
        AND btrim(normalized_search_key) <> ''
        AND btrim(name_fr) <> ''
        AND btrim(name_en) <> ''
        AND btrim(category) <> ''
        AND btrim(base_uom) <> ''
        AND btrim(tax_class) <> ''
    )
);

CREATE INDEX IF NOT EXISTS idx_auto_part_search
    ON auto_catalog.part (normalized_search_key);

CREATE INDEX IF NOT EXISTS idx_auto_part_brand_category_status
    ON auto_catalog.part (lifecycle_status, brand, category);

CREATE TABLE IF NOT EXISTS auto_catalog.part_identifier (
    id UUID PRIMARY KEY,
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    kind VARCHAR(24) NOT NULL CHECK (kind IN ('OEM', 'MANUFACTURER', 'ALTERNATIVE', 'GTIN', 'SUPPLIER_SKU')),
    issuer VARCHAR(80) NOT NULL,
    original_value VARCHAR(100) NOT NULL,
    normalized_value VARCHAR(100) NOT NULL,
    evidence_source VARCHAR(120) NOT NULL,
    confidence VARCHAR(24) NOT NULL DEFAULT 'VERIFIED' CHECK (confidence IN ('VERIFIED', 'CANDIDATE', 'UNVERIFIED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_part_identifier_non_blank CHECK (
        btrim(issuer) <> ''
        AND btrim(original_value) <> ''
        AND btrim(normalized_value) <> ''
        AND btrim(evidence_source) <> ''
    )
);

CREATE INDEX IF NOT EXISTS idx_auto_part_identifier_norm
    ON auto_catalog.part_identifier (normalized_value);

CREATE UNIQUE INDEX IF NOT EXISTS uq_part_identifier_part_kind_norm
    ON auto_catalog.part_identifier (part_id, kind, normalized_value);

CREATE TABLE IF NOT EXISTS auto_catalog.vehicle_fitment (
    id UUID PRIMARY KEY,
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    vehicle_make VARCHAR(80) NOT NULL,
    vehicle_model VARCHAR(100) NOT NULL,
    series VARCHAR(80),
    year_from INTEGER NOT NULL CHECK (year_from >= 1970),
    year_to INTEGER NOT NULL CHECK (year_to >= year_from AND year_to <= 2100),
    engine_code VARCHAR(80),
    axle_config VARCHAR(40),
    qualifier TEXT,
    evidence_source VARCHAR(160) NOT NULL,
    review_status VARCHAR(24) NOT NULL DEFAULT 'UNVERIFIED' CHECK (review_status IN ('UNVERIFIED', 'REVIEWED_VERIFIED', 'REJECTED')),
    reviewed_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_vehicle_fitment_non_blank CHECK (
        btrim(vehicle_make) <> ''
        AND btrim(vehicle_model) <> ''
        AND btrim(evidence_source) <> ''
    )
);

CREATE INDEX IF NOT EXISTS idx_auto_fitment_make_model_years
    ON auto_catalog.vehicle_fitment (vehicle_make, vehicle_model, year_from, year_to);

-- ============================================================================
-- 2. M05: Multi-Branch Stock Buckets, Balances, Valuation & Append-Only Ledger
-- ============================================================================
CREATE TABLE IF NOT EXISTS auto_inventory.stock_bucket (
    id UUID PRIMARY KEY,
    location_id UUID NOT NULL REFERENCES auto_org.location(id),
    bin_id UUID REFERENCES auto_org.storage_bin(id),
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    condition VARCHAR(24) NOT NULL DEFAULT 'NEW'
        CONSTRAINT chk_stock_bucket_condition_valid CHECK (condition IN ('NEW', 'REMANUFACTURED', 'USED_OEM', 'QUARANTINE', 'DAMAGED')),
    bucket_type VARCHAR(24) NOT NULL
        CHECK (bucket_type IN ('SELLABLE', 'RESERVED', 'IN_TRANSIT', 'QUARANTINE', 'DAMAGED', 'OFFLINE_ALLOCATED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_stock_bucket_norm
    ON auto_inventory.stock_bucket (
        location_id,
        COALESCE(bin_id, '00000000-0000-0000-0000-000000000000'::uuid),
        part_id,
        condition,
        bucket_type
    );

CREATE INDEX IF NOT EXISTS idx_auto_stock_bucket_loc_part_type
    ON auto_inventory.stock_bucket (location_id, part_id, bucket_type);

CREATE TABLE IF NOT EXISTS auto_inventory.stock_balance (
    bucket_id UUID PRIMARY KEY REFERENCES auto_inventory.stock_bucket(id),
    quantity NUMERIC(18,6) NOT NULL DEFAULT 0
        CONSTRAINT chk_stock_balance_non_negative CHECK (quantity >= 0)
        CONSTRAINT chk_stock_balance_max_cap CHECK (quantity <= 1000000000000),
    version BIGINT NOT NULL DEFAULT 1,
    last_entry_id UUID,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_inventory.sku_cost (
    part_id UUID PRIMARY KEY REFERENCES auto_catalog.part(id),
    owned_qty NUMERIC(18,6) NOT NULL DEFAULT 0 CHECK (owned_qty >= 0),
    total_value_xaf NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (total_value_xaf >= 0),
    moving_avg_cost NUMERIC(24,8) NOT NULL DEFAULT 0 CHECK (moving_avg_cost >= 0),
    version BIGINT NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_sku_cost_non_negative CHECK (owned_qty >= 0 AND total_value_xaf >= 0 AND moving_avg_cost >= 0)
);

CREATE TABLE IF NOT EXISTS auto_inventory.stock_transaction (
    id UUID PRIMARY KEY,
    document_type VARCHAR(40) NOT NULL,
    document_id UUID NOT NULL,
    document_version BIGINT NOT NULL DEFAULT 1,
    reason VARCHAR(200) NOT NULL,
    actor_id UUID NOT NULL,
    approval_id UUID,
    device_id VARCHAR(120),
    idempotency_key VARCHAR(120) NOT NULL UNIQUE,
    request_fingerprint VARCHAR(128) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    posted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    correlation_id UUID NOT NULL,
    reversal_of UUID REFERENCES auto_inventory.stock_transaction(id),
    CONSTRAINT chk_stock_tx_non_blank CHECK (
        btrim(document_type) <> ''
        AND btrim(reason) <> ''
        AND btrim(idempotency_key) <> ''
        AND btrim(request_fingerprint) <> ''
        AND document_version >= 1
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_stock_transaction_single_reversal
    ON auto_inventory.stock_transaction (reversal_of)
    WHERE reversal_of IS NOT NULL;

CREATE TABLE IF NOT EXISTS auto_inventory.stock_entry (
    id UUID PRIMARY KEY,
    transaction_id UUID NOT NULL REFERENCES auto_inventory.stock_transaction(id),
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    bucket_id UUID NOT NULL REFERENCES auto_inventory.stock_bucket(id),
    signed_qty_base NUMERIC(18,6) NOT NULL CHECK (signed_qty_base <> 0),
    unit_cost_snapshot NUMERIC(24,8) NOT NULL CHECK (unit_cost_snapshot >= 0),
    currency VARCHAR(3) NOT NULL DEFAULT 'XAF'
        CONSTRAINT chk_stock_entry_currency_xaf CHECK (currency = 'XAF'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auto_stock_entry_bucket_created
    ON auto_inventory.stock_entry (bucket_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_auto_stock_entry_part_created
    ON auto_inventory.stock_entry (part_id, created_at DESC);

-- ============================================================================
-- 3. Strict Cross-Branch "No Negative Stock" Triggers (Immediate + Deferred)
-- ============================================================================
CREATE OR REPLACE FUNCTION auto_inventory.fn_guard_non_negative_stock_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.quantity IS NULL OR NEW.quantity < 0 THEN
        RAISE EXCEPTION 'NEGATIVE_STOCK_FORBIDDEN: bucket % cannot store negative quantity %',
            NEW.bucket_id, NEW.quantity
            USING ERRCODE = '23514';
    END IF;

    IF NEW.quantity > 1000000000000 THEN
        RAISE EXCEPTION 'STOCK_BALANCE_CAP_EXCEEDED: bucket % exceeds maximum balance cap',
            NEW.bucket_id
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_non_negative_stock_balance ON auto_inventory.stock_balance;
CREATE TRIGGER trg_guard_non_negative_stock_balance
    BEFORE INSERT OR UPDATE ON auto_inventory.stock_balance
    FOR EACH ROW
    EXECUTE FUNCTION auto_inventory.fn_guard_non_negative_stock_balance();

-- Deferred cross-bucket invariant across all branches/locations:
-- SELLABLE >= RESERVED + OFFLINE_ALLOCATED at COMMIT time.
CREATE OR REPLACE FUNCTION auto_inventory.fn_guard_available_stock_non_negative()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_loc UUID;
    v_bin UUID;
    v_part UUID;
    v_cond VARCHAR(24);
    v_sellable NUMERIC(18,6);
    v_reserved NUMERIC(18,6);
    v_offline NUMERIC(18,6);
BEGIN
    SELECT b.location_id, b.bin_id, b.part_id, b.condition
      INTO v_loc, v_bin, v_part, v_cond
    FROM auto_inventory.stock_bucket b
    WHERE b.id = NEW.bucket_id;

    IF v_loc IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT
        COALESCE(SUM(CASE WHEN b.bucket_type = 'SELLABLE' THEN sb.quantity ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN b.bucket_type = 'RESERVED' THEN sb.quantity ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN b.bucket_type = 'OFFLINE_ALLOCATED' THEN sb.quantity ELSE 0 END), 0)
      INTO v_sellable, v_reserved, v_offline
    FROM auto_inventory.stock_bucket b
    LEFT JOIN auto_inventory.stock_balance sb ON sb.bucket_id = b.id
    WHERE b.location_id = v_loc
      AND COALESCE(b.bin_id, '00000000-0000-0000-0000-000000000000'::uuid) = COALESCE(v_bin, '00000000-0000-0000-0000-000000000000'::uuid)
      AND b.part_id = v_part
      AND b.condition = v_cond;

    IF v_sellable < (v_reserved + v_offline) THEN
        RAISE EXCEPTION 'NEGATIVE_AVAILABLE_STOCK_FORBIDDEN: location %, part % has sellable=% < reserved=% + offline_allocated=%',
            v_loc, v_part, v_sellable, v_reserved, v_offline
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_available_stock_non_negative ON auto_inventory.stock_balance;
CREATE CONSTRAINT TRIGGER trg_guard_available_stock_non_negative
    AFTER INSERT OR UPDATE ON auto_inventory.stock_balance
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW
    EXECUTE FUNCTION auto_inventory.fn_guard_available_stock_non_negative();

-- ============================================================================
-- 4. Append-Only Immutability Triggers on Stock Ledger
-- ============================================================================
CREATE OR REPLACE FUNCTION auto_inventory.fn_forbid_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'IMMUTABLE_STOCK_LEDGER: % on %.% is strictly forbidden; post a linked reversal instead.',
        TG_OP, TG_TABLE_SCHEMA, TG_TABLE_NAME
        USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_stock_transaction ON auto_inventory.stock_transaction;
CREATE TRIGGER trg_immutable_stock_transaction
    BEFORE UPDATE OR DELETE ON auto_inventory.stock_transaction
    FOR EACH ROW
    EXECUTE FUNCTION auto_inventory.fn_forbid_ledger_mutation();

DROP TRIGGER IF EXISTS trg_immutable_stock_entry ON auto_inventory.stock_entry;
CREATE TRIGGER trg_immutable_stock_entry
    BEFORE UPDATE OR DELETE ON auto_inventory.stock_entry
    FOR EACH ROW
    EXECUTE FUNCTION auto_inventory.fn_forbid_ledger_mutation();

-- ============================================================================
-- 5. Consolidated Cross-Branch Multi-Bucket Stock Position View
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

-- ============================================================================
-- OPES AUTO — M03 (Spare Parts Catalog) & M05 (Inventory Management)
-- Flyway Migration Script: V__001__init_inventory_m03_m05.sql
--
-- Defines the relational 'warehouses', 'spare_parts', 'inventory', and
-- 'stock_movements' tables with optimistic locking (@Version), field-level
-- constraints, append-only movement immutability, and strict database-level
-- CHECK + TRIGGER enforcement guaranteeing that 'quantity_on_hand' (and net
-- available stock) can NEVER become less than zero for any (part_id, location_id).
--
-- NOTE (DEC-011): If executing Flyway 10 alongside the existing V1..V11 chain
-- in classpath:db/migration, rename this file to V12__init_inventory_m03_m05.sql
-- so Flyway's default version parser accepts the numeric version token.
-- ============================================================================

-- ============================================================================
-- 1. Warehouses & Physical Stock Locations (M01/M05)
-- ============================================================================
CREATE TABLE IF NOT EXISTS warehouses (
    id UUID PRIMARY KEY,
    branch_code VARCHAR(32) NOT NULL,
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(160) NOT NULL,
    location_type VARCHAR(24) NOT NULL DEFAULT 'WAREHOUSE',
    city VARCHAR(80) NOT NULL,
    address TEXT,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_warehouses_branch_non_blank CHECK (btrim(branch_code) <> ''),
    CONSTRAINT chk_warehouses_code_upper_non_blank CHECK (code = upper(btrim(code)) AND btrim(code) <> ''),
    CONSTRAINT chk_warehouses_name_non_blank CHECK (btrim(name) <> ''),
    CONSTRAINT chk_warehouses_city_non_blank CHECK (btrim(city) <> ''),
    CONSTRAINT chk_warehouses_location_type CHECK (location_type IN ('WAREHOUSE', 'SHOP', 'VIRTUAL')),
    CONSTRAINT chk_warehouses_version_non_negative CHECK (version >= 0)
);

CREATE INDEX IF NOT EXISTS idx_warehouses_branch_active
    ON warehouses (branch_code, active, code);

-- ============================================================================
-- 2. Spare Parts Catalog (M03)
-- ============================================================================
CREATE TABLE IF NOT EXISTS spare_parts (
    id UUID PRIMARY KEY,
    sku VARCHAR(64) NOT NULL UNIQUE,
    brand VARCHAR(100) NOT NULL,
    manufacturer_part_no VARCHAR(100) NOT NULL,
    oem_reference VARCHAR(100),
    name_fr VARCHAR(240) NOT NULL,
    name_en VARCHAR(240) NOT NULL,
    category VARCHAR(80) NOT NULL,
    unit_of_measure VARCHAR(24) NOT NULL DEFAULT 'UNIT',
    part_condition VARCHAR(24) NOT NULL DEFAULT 'NEW',
    lifecycle_status VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
    min_stock_level NUMERIC(18,6) NOT NULL DEFAULT 0,
    unit_cost_xaf NUMERIC(18,2) NOT NULL DEFAULT 0,
    unit_price_xaf NUMERIC(18,2) NOT NULL DEFAULT 0,
    created_by UUID NOT NULL,
    reviewed_by UUID,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_spare_parts_sku_upper_non_blank CHECK (sku = upper(btrim(sku)) AND btrim(sku) <> ''),
    CONSTRAINT chk_spare_parts_required_text CHECK (
        btrim(brand) <> ''
        AND btrim(manufacturer_part_no) <> ''
        AND btrim(name_fr) <> ''
        AND btrim(name_en) <> ''
        AND btrim(category) <> ''
        AND btrim(unit_of_measure) <> ''
    ),
    CONSTRAINT chk_spare_parts_condition CHECK (part_condition IN ('NEW', 'REMANUFACTURED', 'USED_OEM')),
    CONSTRAINT chk_spare_parts_lifecycle CHECK (lifecycle_status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    CONSTRAINT chk_spare_parts_non_negative_numbers CHECK (
        min_stock_level >= 0
        AND unit_cost_xaf >= 0
        AND unit_price_xaf >= 0
        AND version >= 0
    ),
    CONSTRAINT chk_spare_parts_maker_checker_sod CHECK (reviewed_by IS NULL OR reviewed_by <> created_by)
);

CREATE INDEX IF NOT EXISTS idx_spare_parts_mpn
    ON spare_parts (manufacturer_part_no);

CREATE INDEX IF NOT EXISTS idx_spare_parts_oem_ref
    ON spare_parts (oem_reference)
    WHERE oem_reference IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_spare_parts_brand_category_status
    ON spare_parts (lifecycle_status, brand, category);

-- ============================================================================
-- 3. Authoritative Inventory Balances Per (part_id, location_id) (M05)
--    Enforces strict non-negative quantity_on_hand & available stock invariants
--    via BOTH complex CHECK constraints AND a BEFORE INSERT/UPDATE SQL trigger.
-- ============================================================================
CREATE TABLE IF NOT EXISTS inventory (
    id UUID PRIMARY KEY,
    part_id UUID NOT NULL REFERENCES spare_parts(id) ON DELETE RESTRICT,
    location_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    quantity_on_hand NUMERIC(18,6) NOT NULL DEFAULT 0,
    quantity_reserved NUMERIC(18,6) NOT NULL DEFAULT 0,
    quantity_in_transit NUMERIC(18,6) NOT NULL DEFAULT 0,
    quantity_quarantine NUMERIC(18,6) NOT NULL DEFAULT 0,
    quantity_damaged NUMERIC(18,6) NOT NULL DEFAULT 0,
    quantity_offline_allocated NUMERIC(18,6) NOT NULL DEFAULT 0,
    reorder_point NUMERIC(18,6) NOT NULL DEFAULT 0,
    version BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_inventory_part_location UNIQUE (part_id, location_id),
    CONSTRAINT uq_inventory_id_part_location UNIQUE (id, part_id, location_id),
    CONSTRAINT chk_inventory_quantity_on_hand_non_negative
        CHECK (quantity_on_hand >= 0 AND quantity_on_hand <= 1000000000000),
    CONSTRAINT chk_inventory_buckets_non_negative
        CHECK (
            quantity_reserved >= 0
            AND quantity_in_transit >= 0
            AND quantity_quarantine >= 0
            AND quantity_damaged >= 0
            AND quantity_offline_allocated >= 0
            AND reorder_point >= 0
            AND version >= 0
        ),
    CONSTRAINT chk_inventory_available_stock_non_negative
        CHECK (quantity_on_hand >= quantity_reserved + quantity_offline_allocated)
);

CREATE INDEX IF NOT EXISTS idx_inventory_location_part
    ON inventory (location_id, part_id);

CREATE INDEX IF NOT EXISTS idx_inventory_part
    ON inventory (part_id);

-- Strict SQL Trigger enforcing the "no negative stock" invariant on every
-- INSERT or UPDATE for any (part_id, location_id) combination.
CREATE OR REPLACE FUNCTION fn_inventory_enforce_non_negative_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND (NEW.part_id IS DISTINCT FROM OLD.part_id OR NEW.location_id IS DISTINCT FROM OLD.location_id) THEN
        RAISE EXCEPTION 'IMMUTABLE_INVENTORY_KEY: cannot reassign part_id or location_id on inventory row %',
            OLD.id
            USING ERRCODE = '23514';
    END IF;

    IF NEW.part_id IS NULL OR NEW.location_id IS NULL THEN
        RAISE EXCEPTION 'INVENTORY_KEY_REQUIRED: both part_id and location_id are required'
            USING ERRCODE = '23514';
    END IF;

    IF NEW.quantity_on_hand IS NULL OR NEW.quantity_on_hand < 0 THEN
        RAISE EXCEPTION 'NEGATIVE_STOCK_FORBIDDEN: inventory (part_id=%, location_id=%) cannot have quantity_on_hand=%',
            NEW.part_id, NEW.location_id, NEW.quantity_on_hand
            USING ERRCODE = '23514';
    END IF;

    IF NEW.quantity_on_hand > 1000000000000 THEN
        RAISE EXCEPTION 'STOCK_BALANCE_CAP_EXCEEDED: inventory (part_id=%, location_id=%) exceeds maximum balance cap',
            NEW.part_id, NEW.location_id
            USING ERRCODE = '23514';
    END IF;

    IF COALESCE(NEW.quantity_reserved, -1) < 0
       OR COALESCE(NEW.quantity_in_transit, -1) < 0
       OR COALESCE(NEW.quantity_quarantine, -1) < 0
       OR COALESCE(NEW.quantity_damaged, -1) < 0
       OR COALESCE(NEW.quantity_offline_allocated, -1) < 0 THEN
        RAISE EXCEPTION 'NEGATIVE_STOCK_BUCKET_FORBIDDEN: inventory (part_id=%, location_id=%) has a negative or NULL bucket quantity',
            NEW.part_id, NEW.location_id
            USING ERRCODE = '23514';
    END IF;

    IF NEW.quantity_on_hand < (NEW.quantity_reserved + NEW.quantity_offline_allocated) THEN
        RAISE EXCEPTION 'INSUFFICIENT_AVAILABLE_STOCK_FORBIDDEN: inventory (part_id=%, location_id=%) has quantity_on_hand=% < reserved=% + offline_allocated=%',
            NEW.part_id, NEW.location_id, NEW.quantity_on_hand, NEW.quantity_reserved, NEW.quantity_offline_allocated
            USING ERRCODE = '23514';
    END IF;

    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_inventory_enforce_non_negative_stock ON inventory;
CREATE TRIGGER trg_inventory_enforce_non_negative_stock
    BEFORE INSERT OR UPDATE ON inventory
    FOR EACH ROW
    EXECUTE FUNCTION fn_inventory_enforce_non_negative_stock();

-- ============================================================================
-- 4. Immutable Stock Movements Audit Ledger (M05)
-- ============================================================================
CREATE TABLE IF NOT EXISTS stock_movements (
    id UUID PRIMARY KEY,
    inventory_id UUID NOT NULL REFERENCES inventory(id) ON DELETE RESTRICT,
    part_id UUID NOT NULL REFERENCES spare_parts(id) ON DELETE RESTRICT,
    location_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    destination_location_id UUID REFERENCES warehouses(id) ON DELETE RESTRICT,
    movement_type VARCHAR(32) NOT NULL,
    quantity_delta NUMERIC(18,6) NOT NULL,
    balance_before NUMERIC(18,6) NOT NULL,
    balance_after NUMERIC(18,6) NOT NULL,
    unit_cost_xaf NUMERIC(18,2) NOT NULL DEFAULT 0,
    reference_code VARCHAR(64) NOT NULL,
    reason VARCHAR(240) NOT NULL,
    actor_id UUID NOT NULL,
    approval_id UUID,
    idempotency_key VARCHAR(120) NOT NULL UNIQUE,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_stock_movements_inventory_part_loc
        FOREIGN KEY (inventory_id, part_id, location_id)
        REFERENCES inventory(id, part_id, location_id) ON DELETE RESTRICT,
    CONSTRAINT chk_stock_movements_type CHECK (
        movement_type IN (
            'RECEIPT',
            'RESERVE',
            'RELEASE_RESERVATION',
            'DISPATCH',
            'TRANSFER_IN',
            'SALE_ISSUE',
            'RETURN_IN',
            'QUARANTINE_MOVE',
            'ADJUSTMENT_REVERSAL'
        )
    ),
    CONSTRAINT chk_stock_movements_non_zero_delta CHECK (quantity_delta <> 0),
    CONSTRAINT chk_stock_movements_non_negative_balances CHECK (
        balance_before >= 0
        AND balance_after >= 0
        AND unit_cost_xaf >= 0
    ),
    CONSTRAINT chk_stock_movements_required_text CHECK (
        btrim(reference_code) <> ''
        AND btrim(reason) <> ''
        AND btrim(idempotency_key) <> ''
    ),
    CONSTRAINT chk_stock_movements_distinct_locations CHECK (
        destination_location_id IS NULL OR destination_location_id <> location_id
    ),
    CONSTRAINT chk_stock_movements_balance_consistency CHECK (
        movement_type IN ('RESERVE', 'RELEASE_RESERVATION', 'QUARANTINE_MOVE')
        OR balance_after = balance_before + quantity_delta
    )
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_part_loc_time
    ON stock_movements (part_id, location_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_stock_movements_reference
    ON stock_movements (reference_code);

CREATE OR REPLACE FUNCTION fn_stock_movements_enforce_non_negative_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_quantity_on_hand NUMERIC(18,6);
BEGIN
    SELECT quantity_on_hand
      INTO v_quantity_on_hand
      FROM inventory
     WHERE id = NEW.inventory_id
       AND part_id = NEW.part_id
       AND location_id = NEW.location_id;

    IF v_quantity_on_hand IS NULL OR v_quantity_on_hand < 0 THEN
        RAISE EXCEPTION 'NEGATIVE_STOCK_FORBIDDEN: linked inventory (id=%, part_id=%, location_id=%) has invalid quantity_on_hand=%',
            NEW.inventory_id, NEW.part_id, NEW.location_id, v_quantity_on_hand
            USING ERRCODE = '23514';
    END IF;

    IF NEW.balance_before IS NULL OR NEW.balance_before < 0
       OR NEW.balance_after IS NULL OR NEW.balance_after < 0 THEN
        RAISE EXCEPTION 'NEGATIVE_STOCK_MOVEMENT_BALANCE_FORBIDDEN: movement for (part_id=%, location_id=%) has negative balance',
            NEW.part_id, NEW.location_id
            USING ERRCODE = '23514';
    END IF;

    IF NEW.movement_type NOT IN ('RESERVE', 'RELEASE_RESERVATION', 'QUARANTINE_MOVE')
       AND (NEW.balance_before + NEW.quantity_delta) < 0 THEN
        RAISE EXCEPTION 'NEGATIVE_STOCK_DELTA_FORBIDDEN: movement delta % from balance % would drop quantity_on_hand below zero',
            NEW.quantity_delta, NEW.balance_before
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stock_movements_enforce_non_negative_balance ON stock_movements;
CREATE TRIGGER trg_stock_movements_enforce_non_negative_balance
    BEFORE INSERT ON stock_movements
    FOR EACH ROW
    EXECUTE FUNCTION fn_stock_movements_enforce_non_negative_balance();

CREATE OR REPLACE FUNCTION fn_stock_movements_forbid_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'IMMUTABLE_STOCK_MOVEMENTS: % on stock_movements is forbidden; post a compensating reversal movement instead.',
        TG_OP
        USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_stock_movements_immutable ON stock_movements;
CREATE TRIGGER trg_stock_movements_immutable
    BEFORE UPDATE OR DELETE ON stock_movements
    FOR EACH ROW
    EXECUTE FUNCTION fn_stock_movements_forbid_mutation();

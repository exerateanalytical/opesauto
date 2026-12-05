-- OPES AUTO M03 & M05 Database-Level Invariant Hardening (V10)
-- Enforces strict "no negative stock" and "no over-reservation / no negative available stock"
-- directly inside PostgreSQL via named CHECK constraints + immediate and deferred CONSTRAINT triggers,
-- plus append-only immutability triggers on stock_transaction and stock_entry.

-- ============================================================================
-- 1. Explicit Named Non-Negative & Cap CHECK Constraints on Stock Balance & Cost
-- ============================================================================
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_stock_balance_non_negative'
          AND conrelid = 'auto_inventory.stock_balance'::regclass
    ) THEN
        ALTER TABLE auto_inventory.stock_balance
            ADD CONSTRAINT chk_stock_balance_non_negative CHECK (quantity >= 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_stock_balance_max_cap'
          AND conrelid = 'auto_inventory.stock_balance'::regclass
    ) THEN
        ALTER TABLE auto_inventory.stock_balance
            ADD CONSTRAINT chk_stock_balance_max_cap CHECK (quantity <= 1000000000000);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_sku_cost_non_negative'
          AND conrelid = 'auto_inventory.sku_cost'::regclass
    ) THEN
        ALTER TABLE auto_inventory.sku_cost
            ADD CONSTRAINT chk_sku_cost_non_negative
            CHECK (owned_qty >= 0 AND total_value_xaf >= 0 AND moving_avg_cost >= 0);
    END IF;
END $$;

-- ============================================================================
-- 2. Immediate BEFORE Trigger: Reject Negative Stock on Every Row Mutation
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

-- ============================================================================
-- 3. Deferred CONSTRAINT Trigger: Enforce Available Stock >= 0 Across Buckets
--    Invariant: SELLABLE >= RESERVED + OFFLINE_ALLOCATED for every
--    (location_id, bin_id, part_id, condition) tuple at transaction COMMIT.
--    DEFERRABLE INITIALLY DEFERRED allows multi-bucket atomic transitions
--    (e.g. dispatch reducing SELLABLE and RESERVED in the same transaction)
--    while mathematically blocking any committed over-reservation or negative
--    available balance.
-- ============================================================================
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
-- 4. Append-Only Immutability Guards on Stock Ledger & Single-Reversal Index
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

CREATE UNIQUE INDEX IF NOT EXISTS uq_stock_transaction_single_reversal
    ON auto_inventory.stock_transaction (reversal_of)
    WHERE reversal_of IS NOT NULL;

-- ============================================================================
-- 5. M03 & M05 Lookup & Ledger Reconciliation Indexes
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_auto_part_identifier_norm
    ON auto_catalog.part_identifier (normalized_value);

CREATE INDEX IF NOT EXISTS idx_auto_fitment_make_model_years
    ON auto_catalog.vehicle_fitment (vehicle_make, vehicle_model, year_from, year_to);

CREATE INDEX IF NOT EXISTS idx_auto_stock_entry_bucket_created
    ON auto_inventory.stock_entry (bucket_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_auto_stock_entry_part_created
    ON auto_inventory.stock_entry (part_id, created_at DESC);

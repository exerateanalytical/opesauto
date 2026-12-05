-- OPES AUTO v1.2.0 Additive Core Schema (V7)
-- Extends donor PostgreSQL database in-place without modifying V1..V6 history.
-- Single legal entity, multi-branch automotive & truck spare-parts ERP.

CREATE SCHEMA IF NOT EXISTS auto_org;
CREATE SCHEMA IF NOT EXISTS auto_catalog;
CREATE SCHEMA IF NOT EXISTS auto_inventory;
CREATE SCHEMA IF NOT EXISTS auto_commerce;
CREATE SCHEMA IF NOT EXISTS auto_offline;
CREATE SCHEMA IF NOT EXISTS auto_governance;

-- ============================================================================
-- M01: Organization, Branches, Physical Locations (Warehouses/Shops), Bins
-- ============================================================================
CREATE TABLE IF NOT EXISTS auto_org.organization (
    id UUID PRIMARY KEY,
    legal_name VARCHAR(200) NOT NULL,
    trade_name VARCHAR(200) NOT NULL,
    niu VARCHAR(64) NOT NULL,
    rccm VARCHAR(64) NOT NULL,
    address TEXT NOT NULL,
    default_locale VARCHAR(10) NOT NULL DEFAULT 'fr-CM',
    currency VARCHAR(3) NOT NULL DEFAULT 'XAF',
    timezone VARCHAR(64) NOT NULL DEFAULT 'Africa/Douala',
    tax_regime VARCHAR(64) NOT NULL DEFAULT 'UNCONFIGURED_PENDING_TAX_SIGN_OFF',
    strict_sale_release_mode BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_org.location (
    id UUID PRIMARY KEY,
    branch_id UUID NOT NULL REFERENCES branches.branch(id),
    code VARCHAR(32) NOT NULL UNIQUE,
    location_type VARCHAR(24) NOT NULL CHECK (location_type IN ('WAREHOUSE', 'SHOP', 'OFFICE', 'VIRTUAL')),
    name VARCHAR(160) NOT NULL,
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
    zone VARCHAR(32) NOT NULL,
    rack VARCHAR(32) NOT NULL,
    shelf VARCHAR(32) NOT NULL,
    code VARCHAR(48) NOT NULL,
    stock_condition VARCHAR(24) NOT NULL DEFAULT 'NEW' CHECK (stock_condition IN ('NEW', 'REMANUFACTURED', 'QUARANTINE', 'DAMAGED')),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (location_id, code)
);

CREATE TABLE IF NOT EXISTS auto_org.cash_register (
    id UUID PRIMARY KEY,
    location_id UUID NOT NULL REFERENCES auto_org.location(id),
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- M03 & M04: Spare-Parts Catalog, OEM References & Evidence-Backed Fitment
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
    CHECK (reviewed_by IS NULL OR reviewed_by <> created_by)
);

CREATE INDEX IF NOT EXISTS idx_auto_part_search ON auto_catalog.part (normalized_search_key);

CREATE TABLE IF NOT EXISTS auto_catalog.part_identifier (
    id UUID PRIMARY KEY,
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    kind VARCHAR(24) NOT NULL CHECK (kind IN ('OEM', 'MANUFACTURER', 'ALTERNATIVE', 'GTIN', 'SUPPLIER_SKU')),
    issuer VARCHAR(80) NOT NULL,
    original_value VARCHAR(100) NOT NULL,
    normalized_value VARCHAR(100) NOT NULL,
    evidence_source VARCHAR(120) NOT NULL,
    confidence VARCHAR(24) NOT NULL DEFAULT 'VERIFIED' CHECK (confidence IN ('VERIFIED', 'CANDIDATE', 'UNVERIFIED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_catalog.vehicle_fitment (
    id UUID PRIMARY KEY,
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    vehicle_make VARCHAR(80) NOT NULL,
    vehicle_model VARCHAR(100) NOT NULL,
    series VARCHAR(80),
    year_from INTEGER NOT NULL CHECK (year_from >= 1970),
    year_to INTEGER NOT NULL CHECK (year_to >= year_from),
    engine_code VARCHAR(80),
    axle_config VARCHAR(40),
    qualifier TEXT,
    evidence_source VARCHAR(160) NOT NULL,
    review_status VARCHAR(24) NOT NULL DEFAULT 'UNVERIFIED' CHECK (review_status IN ('UNVERIFIED', 'REVIEWED_VERIFIED', 'REJECTED')),
    reviewed_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- M05, M06, M07, M08: Authoritative Stock Ledger, Valuation, Transfers & Counts
-- ============================================================================
CREATE TABLE IF NOT EXISTS auto_inventory.stock_bucket (
    id UUID PRIMARY KEY,
    location_id UUID NOT NULL REFERENCES auto_org.location(id),
    bin_id UUID REFERENCES auto_org.storage_bin(id),
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    condition VARCHAR(24) NOT NULL DEFAULT 'NEW',
    bucket_type VARCHAR(24) NOT NULL CHECK (bucket_type IN ('SELLABLE', 'RESERVED', 'IN_TRANSIT', 'QUARANTINE', 'DAMAGED', 'OFFLINE_ALLOCATED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_stock_bucket_norm
    ON auto_inventory.stock_bucket (location_id, COALESCE(bin_id, '00000000-0000-0000-0000-000000000000'::uuid), part_id, condition, bucket_type);

CREATE TABLE IF NOT EXISTS auto_inventory.stock_balance (
    bucket_id UUID PRIMARY KEY REFERENCES auto_inventory.stock_bucket(id),
    quantity NUMERIC(18,6) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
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
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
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
    reversal_of UUID REFERENCES auto_inventory.stock_transaction(id)
);

CREATE TABLE IF NOT EXISTS auto_inventory.stock_entry (
    id UUID PRIMARY KEY,
    transaction_id UUID NOT NULL REFERENCES auto_inventory.stock_transaction(id),
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    bucket_id UUID NOT NULL REFERENCES auto_inventory.stock_bucket(id),
    signed_qty_base NUMERIC(18,6) NOT NULL CHECK (signed_qty_base <> 0),
    unit_cost_snapshot NUMERIC(24,8) NOT NULL CHECK (unit_cost_snapshot >= 0),
    currency VARCHAR(3) NOT NULL DEFAULT 'XAF',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_inventory.stock_transfer (
    id UUID PRIMARY KEY,
    reference VARCHAR(48) NOT NULL UNIQUE,
    source_location_id UUID NOT NULL REFERENCES auto_org.location(id),
    destination_location_id UUID NOT NULL REFERENCES auto_org.location(id),
    requester_id UUID NOT NULL,
    approver_id UUID,
    dispatcher_id UUID,
    receiver_id UUID,
    status VARCHAR(32) NOT NULL CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED_RESERVED', 'DISPATCHED_IN_TRANSIT', 'RECEIVED_OK', 'DISCREPANCY_OPEN', 'RESOLVED_CLOSED', 'REJECTED', 'CANCELLED')),
    reason TEXT NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (source_location_id <> destination_location_id),
    CHECK (approver_id IS NULL OR approver_id <> requester_id),
    CHECK (receiver_id IS NULL OR dispatcher_id IS NULL OR receiver_id <> dispatcher_id)
);

CREATE TABLE IF NOT EXISTS auto_inventory.stock_transfer_line (
    id UUID PRIMARY KEY,
    transfer_id UUID NOT NULL REFERENCES auto_inventory.stock_transfer(id),
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    requested_qty NUMERIC(18,6) NOT NULL CHECK (requested_qty > 0),
    approved_qty NUMERIC(18,6) NOT NULL DEFAULT 0 CHECK (approved_qty >= 0 AND approved_qty <= requested_qty),
    dispatched_qty NUMERIC(18,6) NOT NULL DEFAULT 0 CHECK (dispatched_qty >= 0 AND dispatched_qty <= approved_qty),
    received_good_qty NUMERIC(18,6) NOT NULL DEFAULT 0 CHECK (received_good_qty >= 0),
    received_damaged_qty NUMERIC(18,6) NOT NULL DEFAULT 0 CHECK (received_damaged_qty >= 0),
    received_missing_qty NUMERIC(18,6) NOT NULL DEFAULT 0 CHECK (received_missing_qty >= 0),
    unit_cost_snapshot NUMERIC(24,8) NOT NULL DEFAULT 0,
    version BIGINT NOT NULL DEFAULT 1,
    CHECK (received_good_qty + received_damaged_qty + received_missing_qty <= dispatched_qty)
);

CREATE TABLE IF NOT EXISTS auto_inventory.stock_discrepancy (
    id UUID PRIMARY KEY,
    transfer_id UUID NOT NULL REFERENCES auto_inventory.stock_transfer(id),
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    dispatched_qty NUMERIC(18,6) NOT NULL,
    good_qty NUMERIC(18,6) NOT NULL,
    damaged_qty NUMERIC(18,6) NOT NULL,
    missing_qty NUMERIC(18,6) NOT NULL,
    reported_by UUID NOT NULL,
    evidence_note TEXT NOT NULL,
    resolution_action VARCHAR(32) CHECK (resolution_action IN ('RETURN_TO_SOURCE', 'WRITE_OFF_LOSS', 'RECOVERED_LATE', 'QUARANTINE_HOLD')),
    resolved_by UUID,
    status VARCHAR(24) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RESOLVED')),
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (resolved_by IS NULL OR resolved_by <> reported_by)
);

CREATE TABLE IF NOT EXISTS auto_inventory.stock_count (
    id UUID PRIMARY KEY,
    reference VARCHAR(48) NOT NULL UNIQUE,
    location_id UUID NOT NULL REFERENCES auto_org.location(id),
    counted_by UUID NOT NULL,
    approved_by UUID,
    status VARCHAR(24) NOT NULL DEFAULT 'COUNTING' CHECK (status IN ('COUNTING', 'SUBMITTED', 'APPROVED_POSTED', 'REJECTED')),
    blind_mode BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (approved_by IS NULL OR approved_by <> counted_by)
);

CREATE TABLE IF NOT EXISTS auto_inventory.stock_count_line (
    id UUID PRIMARY KEY,
    count_id UUID NOT NULL REFERENCES auto_inventory.stock_count(id),
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    system_snapshot_qty NUMERIC(18,6) NOT NULL CHECK (system_snapshot_qty >= 0),
    physical_counted_qty NUMERIC(18,6) NOT NULL CHECK (physical_counted_qty >= 0),
    delta_qty NUMERIC(18,6) GENERATED ALWAYS AS (physical_counted_qty - system_snapshot_qty) STORED
);

-- ============================================================================
-- M09–M16, M18: Procurement, Receiving, POS, Credit, Returns, Release
-- ============================================================================
CREATE TABLE IF NOT EXISTS auto_commerce.supplier (
    id UUID PRIMARY KEY,
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(180) NOT NULL,
    niu VARCHAR(64),
    currency VARCHAR(3) NOT NULL DEFAULT 'XAF',
    payment_terms_days INTEGER NOT NULL DEFAULT 30,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_commerce.purchase_order (
    id UUID PRIMARY KEY,
    po_number VARCHAR(48) NOT NULL UNIQUE,
    supplier_id UUID NOT NULL REFERENCES auto_commerce.supplier(id),
    destination_location_id UUID NOT NULL REFERENCES auto_org.location(id),
    buyer_id UUID NOT NULL,
    approver_id UUID,
    status VARCHAR(24) NOT NULL CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED')),
    total_xaf NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (total_xaf >= 0),
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (approver_id IS NULL OR approver_id <> buyer_id)
);

CREATE TABLE IF NOT EXISTS auto_commerce.customer (
    id UUID PRIMARY KEY,
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(180) NOT NULL,
    customer_type VARCHAR(24) NOT NULL CHECK (customer_type IN ('WALK_IN', 'GARAGE', 'FLEET_CORP', 'WHOLESALE')),
    credit_limit_xaf NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (credit_limit_xaf >= 0),
    current_exposure_xaf NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (current_exposure_xaf >= 0),
    overdue_hold BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_commerce.sale_order (
    id UUID PRIMARY KEY,
    order_no VARCHAR(48) NOT NULL UNIQUE,
    branch_id UUID NOT NULL REFERENCES branches.branch(id),
    shop_location_id UUID NOT NULL REFERENCES auto_org.location(id),
    customer_id UUID REFERENCES auto_commerce.customer(id),
    cashier_id UUID NOT NULL,
    release_approver_id UUID,
    payment_method VARCHAR(24) NOT NULL CHECK (payment_method IN ('CASH', 'MOBILE_MONEY', 'BANK_TRANSFER', 'CREDIT_ACCOUNT')),
    payment_status VARCHAR(24) NOT NULL CHECK (payment_status IN ('UNPAID', 'PAID', 'CREDIT_APPROVED', 'REFUNDED')),
    release_status VARCHAR(32) NOT NULL CHECK (release_status IN ('AWAITING_MANAGER_APPROVAL', 'APPROVED_FOR_RELEASE', 'RELEASED', 'CANCELLED')),
    subtotal_xaf NUMERIC(20,0) NOT NULL CHECK (subtotal_xaf >= 0),
    vat_xaf NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (vat_xaf >= 0),
    total_xaf NUMERIC(20,0) NOT NULL CHECK (total_xaf >= 0),
    cogs_xaf NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (cogs_xaf >= 0),
    gl_journal_id UUID,
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (release_approver_id IS NULL OR release_approver_id <> cashier_id)
);

-- ============================================================================
-- M22 & Governance: Offline Exclusive Grants & Statutory Rule-Pack Gates
-- ============================================================================
CREATE TABLE IF NOT EXISTS auto_offline.offline_grant (
    id UUID PRIMARY KEY,
    subject_id UUID NOT NULL,
    device_id VARCHAR(120) NOT NULL,
    location_id UUID NOT NULL REFERENCES auto_org.location(id),
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    allocated_qty NUMERIC(18,6) NOT NULL CHECK (allocated_qty > 0),
    consumed_qty NUMERIC(18,6) NOT NULL DEFAULT 0 CHECK (consumed_qty >= 0 AND consumed_qty <= allocated_qty),
    policy_signature VARCHAR(256) NOT NULL,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(24) NOT NULL CHECK (status IN ('ACTIVE', 'RECONCILED', 'QUARANTINED', 'REVOKED')),
    version BIGINT NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS auto_offline.sync_command (
    command_id UUID PRIMARY KEY,
    device_id VARCHAR(120) NOT NULL,
    local_sequence BIGINT NOT NULL,
    grant_id UUID NOT NULL REFERENCES auto_offline.offline_grant(id),
    canonical_hash VARCHAR(128) NOT NULL,
    payload JSONB NOT NULL,
    status VARCHAR(24) NOT NULL CHECK (status IN ('ACCEPTED', 'CONFLICT_QUARANTINED', 'REJECTED')),
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (device_id, local_sequence)
);

CREATE TABLE IF NOT EXISTS auto_governance.statutory_rule_pack (
    id UUID PRIMARY KEY,
    country_code VARCHAR(4) NOT NULL DEFAULT 'CM',
    pack_type VARCHAR(32) NOT NULL CHECK (pack_type IN ('CAMEROON_PAYROLL_CNPS', 'DGI_FISCAL_VAT', 'SYSCOHADA_STATEMENTS')),
    version_tag VARCHAR(48) NOT NULL UNIQUE,
    effective_from DATE NOT NULL,
    effective_to DATE,
    verification_status VARCHAR(32) NOT NULL DEFAULT 'UNVERIFIED_BLOCKED' CHECK (verification_status IN ('UNVERIFIED_BLOCKED', 'VERIFIED_ACTIVE', 'SUPERSEDED')),
    legal_source_ref TEXT NOT NULL,
    verified_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_governance.interbranch_clearing (
    id UUID PRIMARY KEY,
    source_branch_id UUID NOT NULL REFERENCES branches.branch(id),
    destination_branch_id UUID NOT NULL REFERENCES branches.branch(id),
    reference_no VARCHAR(64) NOT NULL UNIQUE,
    amount_xaf NUMERIC(20,0) NOT NULL CHECK (amount_xaf > 0),
    journal_id UUID,
    status VARCHAR(24) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RECONCILED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (source_branch_id <> destination_branch_id)
);

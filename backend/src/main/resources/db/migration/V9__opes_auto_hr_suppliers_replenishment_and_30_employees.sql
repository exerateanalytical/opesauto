-- OPES AUTO v1.2.0 Additive Migration (V9)
-- Adds HR (30 synthetic employees, 6 departments, attendance, leave, payroll runs),
-- Procurement GRN, 3-Way Supplier Invoices, Quotations, Sales Returns, Replenishment Rules,
-- Fixed Assets, Budgets/Cost Centres & Treasury Bank Reconciliation.
-- Preserves V1..V8 history completely. Never activates unverified Cameroon statutory payroll.

CREATE SCHEMA IF NOT EXISTS auto_hr;
CREATE SCHEMA IF NOT EXISTS auto_treasury;

-- ============================================================================
-- M09, M10, M11, M14, M18, M19: Extended Commerce & Replenishment Tables
-- ============================================================================
CREATE TABLE IF NOT EXISTS auto_commerce.sales_quotation (
    id UUID PRIMARY KEY,
    quote_no VARCHAR(48) NOT NULL UNIQUE,
    branch_id UUID NOT NULL REFERENCES branches.branch(id),
    shop_location_id UUID NOT NULL REFERENCES auto_org.location(id),
    customer_id UUID REFERENCES auto_commerce.customer(id),
    salesperson_id UUID NOT NULL,
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    quantity NUMERIC(18,6) NOT NULL CHECK (quantity > 0),
    unit_price_xaf NUMERIC(20,0) NOT NULL CHECK (unit_price_xaf >= 0),
    discount_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (discount_pct >= 0 AND discount_pct <= 100),
    total_xaf NUMERIC(20,0) NOT NULL CHECK (total_xaf >= 0),
    valid_until DATE NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CONVERTED', 'EXPIRED', 'CANCELLED')),
    converted_sale_id UUID REFERENCES auto_commerce.sale_order(id),
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_commerce.sales_return (
    id UUID PRIMARY KEY,
    return_no VARCHAR(48) NOT NULL UNIQUE,
    sale_order_id UUID NOT NULL REFERENCES auto_commerce.sale_order(id),
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    location_id UUID NOT NULL REFERENCES auto_org.location(id),
    quantity NUMERIC(18,6) NOT NULL CHECK (quantity > 0),
    condition VARCHAR(24) NOT NULL CHECK (condition IN ('RESELLABLE', 'DEFECTIVE_WARRANTY')),
    refund_amount_xaf NUMERIC(20,0) NOT NULL CHECK (refund_amount_xaf >= 0),
    reason TEXT NOT NULL,
    requested_by UUID NOT NULL,
    approved_by UUID,
    credit_note_journal_id UUID,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING_MANAGER_APPROVAL'
        CHECK (status IN ('PENDING_MANAGER_APPROVAL', 'APPROVED_CREDITED', 'REJECTED')),
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (approved_by IS NULL OR approved_by <> requested_by)
);

CREATE TABLE IF NOT EXISTS auto_commerce.goods_receipt_note (
    id UUID PRIMARY KEY,
    grn_no VARCHAR(48) NOT NULL UNIQUE,
    purchase_order_id UUID NOT NULL REFERENCES auto_commerce.purchase_order(id),
    location_id UUID NOT NULL REFERENCES auto_org.location(id),
    received_by UUID NOT NULL,
    total_received_xaf NUMERIC(20,0) NOT NULL CHECK (total_received_xaf >= 0),
    gl_journal_id UUID,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_commerce.supplier_invoice (
    id UUID PRIMARY KEY,
    invoice_no VARCHAR(64) NOT NULL UNIQUE,
    supplier_id UUID NOT NULL REFERENCES auto_commerce.supplier(id),
    purchase_order_id UUID NOT NULL REFERENCES auto_commerce.purchase_order(id),
    grn_id UUID NOT NULL REFERENCES auto_commerce.goods_receipt_note(id),
    invoice_amount_xaf NUMERIC(20,0) NOT NULL CHECK (invoice_amount_xaf > 0),
    entered_by UUID NOT NULL,
    approved_by UUID,
    payment_journal_id UUID,
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING_MATCH'
        CHECK (status IN ('PENDING_MATCH', 'MATCHED_APPROVED', 'PAID', 'DISPUTED')),
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (approved_by IS NULL OR approved_by <> entered_by)
);

CREATE TABLE IF NOT EXISTS auto_inventory.replenishment_rule (
    id UUID PRIMARY KEY,
    location_id UUID NOT NULL REFERENCES auto_org.location(id),
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    min_qty NUMERIC(18,6) NOT NULL CHECK (min_qty >= 0),
    max_qty NUMERIC(18,6) NOT NULL CHECK (max_qty >= min_qty),
    lead_time_days INTEGER NOT NULL DEFAULT 7 CHECK (lead_time_days >= 0),
    source_type VARCHAR(24) NOT NULL CHECK (source_type IN ('WAREHOUSE_TRANSFER', 'SUPPLIER_PO')),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (location_id, part_id)
);

-- ============================================================================
-- M25–M28: Human Resources, Attendance/Leave, Payroll Runs (Fail-Closed Gate)
-- ============================================================================
CREATE TABLE IF NOT EXISTS auto_hr.department (
    id UUID PRIMARY KEY,
    code VARCHAR(32) NOT NULL UNIQUE,
    name_fr VARCHAR(140) NOT NULL,
    name_en VARCHAR(140) NOT NULL,
    cost_center_code VARCHAR(32) NOT NULL,
    manager_name VARCHAR(140) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_hr.employee (
    id UUID PRIMARY KEY,
    employee_code VARCHAR(32) NOT NULL UNIQUE,
    principal_id UUID UNIQUE,
    full_name VARCHAR(160) NOT NULL,
    role_title VARCHAR(120) NOT NULL,
    department_id UUID NOT NULL REFERENCES auto_hr.department(id),
    branch_code VARCHAR(32) NOT NULL,
    assigned_location_code VARCHAR(32) NOT NULL,
    contract_type VARCHAR(24) NOT NULL CHECK (contract_type IN ('CDI', 'CDD', 'STAGE')),
    cnps_number VARCHAR(64) NOT NULL,
    base_salary_xaf NUMERIC(20,0) NOT NULL CHECK (base_salary_xaf >= 0),
    hire_date DATE NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'TERMINATED')),
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_hr.attendance_record (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL REFERENCES auto_hr.employee(id),
    work_date DATE NOT NULL,
    clock_in_utc TIMESTAMPTZ,
    clock_out_utc TIMESTAMPTZ,
    status VARCHAR(24) NOT NULL CHECK (status IN ('PRESENT', 'LATE', 'ABSENT', 'LEAVE')),
    device_source VARCHAR(64) NOT NULL DEFAULT 'WEB_PORTAL',
    UNIQUE (employee_id, work_date)
);

CREATE TABLE IF NOT EXISTS auto_hr.leave_request (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL REFERENCES auto_hr.employee(id),
    leave_type VARCHAR(24) NOT NULL CHECK (leave_type IN ('ANNUAL', 'SICK', 'MATERNITY', 'UNPAID')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL CHECK (end_date >= start_date),
    reason TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    approved_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (approved_by IS NULL OR approved_by <> employee_id)
);

CREATE TABLE IF NOT EXISTS auto_hr.payroll_run (
    id UUID PRIMARY KEY,
    period_ym VARCHAR(7) NOT NULL UNIQUE,
    prepared_by UUID NOT NULL,
    approved_by UUID,
    rule_pack_id UUID REFERENCES auto_governance.statutory_rule_pack(id),
    gross_total_xaf NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (gross_total_xaf >= 0),
    status VARCHAR(32) NOT NULL DEFAULT 'DRAFT_UNVERIFIED_BLOCKED'
        CHECK (status IN ('DRAFT_UNVERIFIED_BLOCKED', 'APPROVED_VERIFIED', 'POSTED_GL')),
    gl_journal_id UUID,
    version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (approved_by IS NULL OR approved_by <> prepared_by)
);

-- ============================================================================
-- M29–M31: Fixed Assets, Budgets & Treasury Bank Reconciliation
-- ============================================================================
CREATE TABLE IF NOT EXISTS auto_treasury.fixed_asset (
    id UUID PRIMARY KEY,
    asset_code VARCHAR(32) NOT NULL UNIQUE,
    label VARCHAR(180) NOT NULL,
    syscohada_account VARCHAR(16) NOT NULL,
    branch_code VARCHAR(32) NOT NULL,
    acquisition_date DATE NOT NULL,
    acquisition_cost_xaf NUMERIC(20,0) NOT NULL CHECK (acquisition_cost_xaf > 0),
    accumulated_depr_xaf NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (accumulated_depr_xaf >= 0),
    useful_life_years INTEGER NOT NULL CHECK (useful_life_years > 0),
    status VARCHAR(24) NOT NULL DEFAULT 'IN_SERVICE' CHECK (status IN ('IN_SERVICE', 'DISPOSED', 'IMPAIRED')),
    version BIGINT NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS auto_treasury.budget_allocation (
    id UUID PRIMARY KEY,
    fiscal_year INTEGER NOT NULL,
    branch_code VARCHAR(32) NOT NULL,
    cost_center_code VARCHAR(32) NOT NULL,
    syscohada_account VARCHAR(16) NOT NULL,
    allocated_xaf NUMERIC(20,0) NOT NULL CHECK (allocated_xaf >= 0),
    committed_xaf NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (committed_xaf >= 0),
    actual_xaf NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (actual_xaf >= 0),
    UNIQUE (fiscal_year, branch_code, cost_center_code, syscohada_account)
);

CREATE TABLE IF NOT EXISTS auto_treasury.bank_reconciliation (
    id UUID PRIMARY KEY,
    bank_account_code VARCHAR(16) NOT NULL,
    statement_date DATE NOT NULL,
    statement_closing_xaf NUMERIC(20,0) NOT NULL,
    ledger_closing_xaf NUMERIC(20,0) NOT NULL,
    variance_xaf NUMERIC(20,0) GENERATED ALWAYS AS (statement_closing_xaf - ledger_closing_xaf) STORED,
    reconciled_by UUID NOT NULL,
    approved_by UUID,
    status VARCHAR(24) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'RECONCILED_LOCKED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (approved_by IS NULL OR approved_by <> reconciled_by)
);

-- ============================================================================
-- Additional Granular OPES AUTO Permissions (M09–M19, M25–M31)
-- ============================================================================
INSERT INTO "authorization".permission (code, module_id, page_id, label, http_method, endpoint, risk_tier, maker_checker_required, status)
VALUES
    ('auto.procurement.receive', 'M10', 'M10-AUTO', 'Receive supplier delivery (GRN) into warehouse stock', 'POST', '/api/v1/auto/procurement/grn', 'T2_SENSITIVE', FALSE, 'ACTIVE'),
    ('auto.ap.match-pay', 'M18', 'M18-AUTO', '3-way match supplier invoice and post AP disbursement', 'POST', '/api/v1/auto/procurement/ap-match', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.return.create', 'M14', 'M14-AUTO', 'Register customer return or warranty claim', 'POST', '/api/v1/auto/commerce/returns', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.return.approve', 'M14', 'M14-AUTO', 'Independently approve customer return credit note', 'POST', '/api/v1/auto/commerce/returns/approve', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.replenishment.execute', 'M19', 'M19-AUTO', 'Trigger replenishment transfer or draft PO from forecast', 'POST', '/api/v1/auto/procurement/replenish', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.hr.read', 'M25', 'M25-AUTO', 'View OPES AUTO employee directory and contracts', 'GET', '/api/v1/auto/hr/employees', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.hr.manage', 'M25', 'M25-AUTO', 'Create or modify employee HR records and leave approvals', 'POST', '/api/v1/auto/hr/employees', 'T2_SENSITIVE', TRUE, 'ACTIVE'),
    ('auto.hr.salary.read', 'M27', 'M27-AUTO', 'View restricted base salaries and payroll registers', 'GET', '/api/v1/auto/hr/payroll', 'T2_SENSITIVE', FALSE, 'ACTIVE'),
    ('auto.ess.self', 'M26', 'M26-AUTO', 'Access personal employee self-service profile and leave', 'GET', '/api/v1/auto/hr/ess', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.assets.manage', 'M29', 'M29-AUTO', 'Manage fixed assets register and depreciation runs', 'POST', '/api/v1/auto/finance/assets', 'T2_SENSITIVE', FALSE, 'ACTIVE'),
    ('auto.budget.manage', 'M30', 'M30-AUTO', 'Manage branch budgets and cost centre allocations', 'POST', '/api/v1/auto/finance/budgets', 'T2_SENSITIVE', FALSE, 'ACTIVE'),
    ('auto.treasury.manage', 'M31', 'M31-AUTO', 'Manage bank accounts and post bank reconciliations', 'POST', '/api/v1/auto/finance/treasury', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE')
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- Synthetic Non-Production Reference Seed: 6 Departments, 6 Suppliers, 30 Staff
-- ============================================================================
INSERT INTO auto_hr.department (id, code, name_fr, name_en, cost_center_code, manager_name)
VALUES
    ('40000000-0000-0000-0000-000000000001', 'DEP-DIR', 'Direction Générale & Audit', 'Executive & Internal Audit', 'CC-DIR-00', 'M. Paul-Henri Ndjock'),
    ('40000000-0000-0000-0000-000000000002', 'DEP-STK', 'Entrepôts, Stocks & Logistique', 'Warehouses, Stock & Logistics', 'CC-STK-10', 'M. Alain Fotso'),
    ('40000000-0000-0000-0000-000000000003', 'DEP-COM', 'Boutiques Comptoir & Ventes B2B', 'Retail Shops & B2B Sales', 'CC-COM-20', 'M. Samuel Etonde'),
    ('40000000-0000-0000-0000-000000000004', 'DEP-ACH', 'Achats Internationaux & Catalogue', 'Procurement & OEM Catalog', 'CC-ACH-30', 'M. Henri-Joël Kamga'),
    ('40000000-0000-0000-0000-000000000005', 'DEP-FIN', 'Comptabilité SYSCOHADA & Trésorerie', 'SYSCOHADA Finance & Treasury', 'CC-FIN-40', 'Mme Mireille Abena'),
    ('40000000-0000-0000-0000-000000000006', 'DEP-RH',  'Ressources Humaines & Paie', 'Human Resources & Payroll', 'CC-RH-50', 'Mme Clarisse Mballa')
ON CONFLICT (code) DO NOTHING;

INSERT INTO auto_commerce.supplier (id, code, name, niu, currency, payment_terms_days)
VALUES
    ('50000000-0000-0000-0000-000000000001', 'SUP-EURO-01', 'EuroTruck Parts GmbH (Hamburg)', 'EU-DE-8841209', 'XAF', 45),
    ('50000000-0000-0000-0000-000000000002', 'SUP-BOSCH-02', 'Bosch Automotive Aftermarket West Africa', 'M011900284112K', 'XAF', 30),
    ('50000000-0000-0000-0000-000000000003', 'SUP-ASIA-03', 'Sinotruk & Howo OEM Export Co.', 'CN-JN-4409182', 'XAF', 60),
    ('50000000-0000-0000-0000-000000000004', 'SUP-DUBAI-04', 'Al-Futtaim Heavy Diesel Spares FZCO', 'AE-DXB-774120', 'XAF', 30),
    ('50000000-0000-0000-0000-000000000005', 'SUP-FR-05', 'Valeo & Mann-Filter Distribution Export', 'FR-92-5510293', 'XAF', 45),
    ('50000000-0000-0000-0000-000000000006', 'SUP-CM-06', 'Société Camerounaise de Lubrifiants & Batteries', 'M082100991234P', 'XAF', 15)
ON CONFLICT (code) DO NOTHING;

INSERT INTO auto_hr.employee (id, employee_code, full_name, role_title, department_id, branch_code, assigned_location_code, contract_type, cnps_number, base_salary_xaf, hire_date)
VALUES
    ('60000000-0000-0000-0000-000000000001', 'EMP-0001', 'Paul-Henri Ndjock', 'Propriétaire / Directeur Général', '40000000-0000-0000-0000-000000000001', 'BR-DLA', 'WH1', 'CDI', '321-0184721-1', 1250000, '2019-01-15'),
    ('60000000-0000-0000-0000-000000000002', 'EMP-0002', 'Alain Fotso', 'Responsable Stock Réseau', '40000000-0000-0000-0000-000000000002', 'BR-DLA', 'WH1', 'CDI', '321-0294102-8', 680000, '2020-03-01'),
    ('60000000-0000-0000-0000-000000000003', 'EMP-0003', 'Sylvie Ngo Bikoi', 'Responsable Stock Adjoint', '40000000-0000-0000-0000-000000000002', 'BR-DLA', 'WH2', 'CDI', '321-0318842-4', 520000, '2020-09-14'),
    ('60000000-0000-0000-0000-000000000004', 'EMP-0004', 'Mireille Abena', 'Chef Comptable SYSCOHADA', '40000000-0000-0000-0000-000000000005', 'BR-DLA', 'WH1', 'CDI', '321-0441920-6', 740000, '2019-06-10'),
    ('60000000-0000-0000-0000-000000000005', 'EMP-0005', 'Clarisse Mballa', 'Directrice Ressources Humaines', '40000000-0000-0000-0000-000000000006', 'BR-DLA', 'WH1', 'CDI', '321-0519283-2', 640000, '2020-02-01'),
    ('60000000-0000-0000-0000-000000000006', 'EMP-0006', 'Samuel Etonde', 'Responsable Boutique Akwa', '40000000-0000-0000-0000-000000000003', 'BR-DLA', 'SH1', 'CDI', '321-0628491-9', 460000, '2021-01-11'),
    ('60000000-0000-0000-0000-000000000007', 'EMP-0007', 'Henri-Joël Kamga', 'Acheteur Import Poids Lourds', '40000000-0000-0000-0000-000000000004', 'BR-DLA', 'WH1', 'CDI', '321-0739104-5', 560000, '2021-04-05'),
    ('60000000-0000-0000-0000-000000000008', 'EMP-0008', 'Bertrand Mvondo', 'Directeur Agence Yaoundé', '40000000-0000-0000-0000-000000000001', 'BR-YDE', 'WH3', 'CDI', '321-0842015-1', 720000, '2020-07-01'),
    ('60000000-0000-0000-0000-000000000009', 'EMP-0009', 'Jules-César Tchoupo', 'Directeur Agence Bafoussam', '40000000-0000-0000-0000-000000000001', 'BR-BFM', 'WH5', 'CDI', '321-0953126-7', 680000, '2021-02-15'),
    ('60000000-0000-0000-0000-000000000010', 'EMP-0010', 'Nadège Kouam', 'Trésorière Principale', '40000000-0000-0000-0000-000000000005', 'BR-DLA', 'WH1', 'CDI', '321-1064237-3', 540000, '2021-06-01'),
    ('60000000-0000-0000-0000-000000000011', 'EMP-0011', 'Rodrigue Biloa', 'Magasinier Principal WH1', '40000000-0000-0000-0000-000000000002', 'BR-DLA', 'WH1', 'CDI', '321-1175348-9', 285000, '2021-08-09'),
    ('60000000-0000-0000-0000-000000000012', 'EMP-0012', 'Gaston Ndi', 'Magasinier Préparateur WH2', '40000000-0000-0000-0000-000000000002', 'BR-DLA', 'WH2', 'CDI', '321-1286459-5', 265000, '2022-01-17'),
    ('60000000-0000-0000-0000-000000000013', 'EMP-0013', 'Fabrice Owona', 'Magasinier Expédition WH3', '40000000-0000-0000-0000-000000000002', 'BR-YDE', 'WH3', 'CDI', '321-1397560-1', 270000, '2022-03-01'),
    ('60000000-0000-0000-0000-000000000014', 'EMP-0014', 'Hervé Tankeu', 'Magasinier Réception WH4', '40000000-0000-0000-0000-000000000002', 'BR-YDE', 'WH4', 'CDD', '321-1408671-7', 245000, '2023-05-15'),
    ('60000000-0000-0000-0000-000000000015', 'EMP-0015', 'Célestin Wamba', 'Magasinier Hub Ouest WH5', '40000000-0000-0000-0000-000000000002', 'BR-BFM', 'WH5', 'CDI', '321-1519782-3', 260000, '2022-06-01'),
    ('60000000-0000-0000-0000-000000000016', 'EMP-0016', 'Kévin Ndoumbe', 'Employé Boutique Akwa SH1', '40000000-0000-0000-0000-000000000003', 'BR-DLA', 'SH1', 'CDI', '321-1620893-9', 225000, '2022-09-05'),
    ('60000000-0000-0000-0000-000000000017', 'EMP-0017', 'Chantal Eyenga', 'Caissière Principale SH1', '40000000-0000-0000-0000-000000000003', 'BR-DLA', 'SH1', 'CDI', '321-1731904-5', 255000, '2021-11-02'),
    ('60000000-0000-0000-0000-000000000018', 'EMP-0018', 'Stéphane Mboua', 'Commercial Comptoir B2B SH1', '40000000-0000-0000-0000-000000000003', 'BR-DLA', 'SH1', 'CDI', '321-1842015-2', 310000, '2022-02-14'),
    ('60000000-0000-0000-0000-000000000019', 'EMP-0019', 'Patrice Essomba', 'Responsable Boutique Mokolo SH2', '40000000-0000-0000-0000-000000000003', 'BR-YDE', 'SH2', 'CDI', '321-1953126-8', 430000, '2021-07-19'),
    ('60000000-0000-0000-0000-000000000020', 'EMP-0020', 'Aline Mvogo', 'Caissière Boutique Mokolo SH2', '40000000-0000-0000-0000-000000000003', 'BR-YDE', 'SH2', 'CDI', '321-2064237-4', 240000, '2022-10-03'),
    ('60000000-0000-0000-0000-000000000021', 'EMP-0021', 'Christian Ateba', 'Employé Boutique Mokolo SH2', '40000000-0000-0000-0000-000000000003', 'BR-YDE', 'SH2', 'CDD', '321-2175348-1', 215000, '2023-08-01'),
    ('60000000-0000-0000-0000-000000000022', 'EMP-0022', 'Didier Foning', 'Responsable Boutique Bafoussam SH3', '40000000-0000-0000-0000-000000000003', 'BR-BFM', 'SH3', 'CDI', '321-2286459-7', 410000, '2021-10-12'),
    ('60000000-0000-0000-0000-000000000023', 'EMP-0023', 'Sandrine Tcheutchoua', 'Caissière Bafoussam SH3', '40000000-0000-0000-0000-000000000003', 'BR-BFM', 'SH3', 'CDI', '321-2397560-3', 235000, '2023-01-09'),
    ('60000000-0000-0000-0000-000000000024', 'EMP-0024', 'Franck Njoya', 'Commercial Flottes Ouest SH3', '40000000-0000-0000-0000-000000000003', 'BR-BFM', 'SH3', 'CDI', '321-2408671-9', 295000, '2022-11-21'),
    ('60000000-0000-0000-0000-000000000025', 'EMP-0025', 'Éric Kouokam', 'Gestionnaire Catalogue OEM', '40000000-0000-0000-0000-000000000004', 'BR-DLA', 'WH1', 'CDI', '321-2519782-5', 340000, '2022-04-18'),
    ('60000000-0000-0000-0000-000000000026', 'EMP-0026', 'Yvette Nguembu', 'Contrôleuse Financière', '40000000-0000-0000-0000-000000000005', 'BR-DLA', 'WH1', 'CDI', '321-2620893-1', 590000, '2021-05-03'),
    ('60000000-0000-0000-0000-000000000027', 'EMP-0027', 'Jean-Marc Mbarga', 'Auditeur Interne (Lecture Seule)', '40000000-0000-0000-0000-000000000001', 'BR-DLA', 'WH1', 'CDI', '321-2731904-7', 610000, '2021-09-01'),
    ('60000000-0000-0000-0000-000000000028', 'EMP-0028', 'Armelle Nkeng', 'Gestionnaire Paie & CNPS', '40000000-0000-0000-0000-000000000006', 'BR-DLA', 'WH1', 'CDI', '321-2842015-4', 440000, '2022-07-04'),
    ('60000000-0000-0000-0000-000000000029', 'EMP-0029', 'Joël Bisseck', 'Chargé Administration RH', '40000000-0000-0000-0000-000000000006', 'BR-YDE', 'WH3', 'CDI', '321-2953126-1', 350000, '2023-02-20'),
    ('60000000-0000-0000-0000-000000000030', 'EMP-0030', 'Lionel Ebongue', 'Administrateur Système & Sécurité', '40000000-0000-0000-0000-000000000001', 'BR-DLA', 'WH1', 'CDI', '321-3064237-7', 580000, '2021-03-08')
ON CONFLICT (employee_code) DO NOTHING;

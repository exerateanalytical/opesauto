-- OPES AUTO v1.2.0 Complete RBAC Catalog, Organization/Catalog/Stock/Finance Seeds,
-- Keycloak OIDC Principals, and Missing Operational Tables (M01-M31) (V13)
-- Additive migration preserving V1..V12 history.

-- ============================================================================
-- 1. M01: Branches, Warehouses (WH1..WH5), Retail Shops (SH1..SH3), Bins, Registers
-- ============================================================================
INSERT INTO branches.branch (id, code, name, kind, city, address, location, status)
VALUES
    ('11000000-0000-0000-0000-000000000001', 'BR-DLA', 'Agence Douala Littoral (Siège)', 'HUB', 'Douala', 'Zone Industrielle Bonabéri & Akwa', '4.0511,9.7679', 'ACTIVE'),
    ('11000000-0000-0000-0000-000000000002', 'BR-YDE', 'Agence Yaoundé Centre', 'BRANCH', 'Yaoundé', 'Carrefour Mokolo & Mvan', '3.8480,11.5021', 'ACTIVE'),
    ('11000000-0000-0000-0000-000000000003', 'BR-BFM', 'Agence Bafoussam Ouest', 'BRANCH', 'Bafoussam', 'Avenue de la République', '5.4777,10.4176', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO auto_org.location (id, branch_id, code, location_type, name, address, active)
VALUES
    ('12000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', 'WH1', 'WAREHOUSE', 'Entrepôt Central Bonabéri WH1', 'Zone Industrielle Bonabéri, Douala', TRUE),
    ('12000000-0000-0000-0000-000000000002', '11000000-0000-0000-0000-000000000001', 'WH2', 'WAREHOUSE', 'Entrepôt Poids Lourds Akwa WH2', 'Boulevard de la Liberté, Douala', TRUE),
    ('12000000-0000-0000-0000-000000000003', '11000000-0000-0000-0000-000000000002', 'WH3', 'WAREHOUSE', 'Entrepôt Régional Mvan WH3', 'Carrefour Mvan, Yaoundé', TRUE),
    ('12000000-0000-0000-0000-000000000004', '11000000-0000-0000-0000-000000000002', 'WH4', 'WAREHOUSE', 'Dépôt Nord Yaoundé WH4', 'Route d''Obala, Yaoundé', TRUE),
    ('12000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000003', 'WH5', 'WAREHOUSE', 'Hub Ouest Bafoussam WH5', 'Quartier Commercial, Bafoussam', TRUE),
    ('12000000-0000-0000-0000-000000000006', '11000000-0000-0000-0000-000000000001', 'SH1', 'SHOP', 'Boutique Comptoir Akwa SH1', 'Rue Castelnau Akwa, Douala', TRUE),
    ('12000000-0000-0000-0000-000000000007', '11000000-0000-0000-0000-000000000002', 'SH2', 'SHOP', 'Boutique Comptoir Mokolo SH2', 'Marché Mokolo, Yaoundé', TRUE),
    ('12000000-0000-0000-0000-000000000008', '11000000-0000-0000-0000-000000000003', 'SH3', 'SHOP', 'Boutique Comptoir Bafoussam SH3', 'Avenue de la République, Bafoussam', TRUE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO auto_org.storage_bin (id, location_id, zone, rack, shelf, code, stock_condition, active)
VALUES
    ('13000000-0000-0000-0000-000000000001', '12000000-0000-0000-0000-000000000001', 'Z-A', 'R01', 'S01', 'BIN-WH1-A01', 'NEW', TRUE),
    ('13000000-0000-0000-0000-000000000002', '12000000-0000-0000-0000-000000000001', 'Z-Q', 'RQ1', 'S01', 'BIN-WH1-Q01', 'QUARANTINE', TRUE),
    ('13000000-0000-0000-0000-000000000003', '12000000-0000-0000-0000-000000000002', 'Z-A', 'R01', 'S01', 'BIN-WH2-A01', 'NEW', TRUE),
    ('13000000-0000-0000-0000-000000000004', '12000000-0000-0000-0000-000000000003', 'Z-A', 'R01', 'S01', 'BIN-WH3-A01', 'NEW', TRUE),
    ('13000000-0000-0000-0000-000000000005', '12000000-0000-0000-0000-000000000004', 'Z-A', 'R01', 'S01', 'BIN-WH4-A01', 'NEW', TRUE),
    ('13000000-0000-0000-0000-000000000006', '12000000-0000-0000-0000-000000000005', 'Z-A', 'R01', 'S01', 'BIN-WH5-A01', 'NEW', TRUE),
    ('13000000-0000-0000-0000-000000000007', '12000000-0000-0000-0000-000000000006', 'Z-C', 'RC1', 'S01', 'BIN-SH1-C01', 'NEW', TRUE),
    ('13000000-0000-0000-0000-000000000008', '12000000-0000-0000-0000-000000000007', 'Z-C', 'RC1', 'S01', 'BIN-SH2-C01', 'NEW', TRUE),
    ('13000000-0000-0000-0000-000000000009', '12000000-0000-0000-0000-000000000008', 'Z-C', 'RC1', 'S01', 'BIN-SH3-C01', 'NEW', TRUE)
ON CONFLICT (location_id, code) DO NOTHING;

INSERT INTO auto_org.cash_register (id, location_id, code, name, active)
VALUES
    ('14000000-0000-0000-0000-000000000001', '12000000-0000-0000-0000-000000000006', 'REG-SH1-01', 'Caisse Comptoir Akwa #1', TRUE),
    ('14000000-0000-0000-0000-000000000002', '12000000-0000-0000-0000-000000000007', 'REG-SH2-01', 'Caisse Comptoir Mokolo #1', TRUE),
    ('14000000-0000-0000-0000-000000000003', '12000000-0000-0000-0000-000000000008', 'REG-SH3-01', 'Caisse Comptoir Bafoussam #1', TRUE)
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- 2. M02: Complete 20 OPES AUTO Roles & Full Permission Catalog
-- ============================================================================
INSERT INTO "authorization".role_definition (role_code, title, entry_route, scope_contract, layout_preset, is_staff)
VALUES
    ('OWNER', 'Propriétaire / Direction Générale', '/dashboard', 'ENTITY_ALL', 'executive', TRUE),
    ('ADMINISTRATOR', 'Administrateur Système & IAM', '/admin', 'ENTITY_ALL', 'admin', TRUE),
    ('STOCK_MANAGER', 'Responsable Stock Réseau', '/transfers', 'ENTITY_ALL', 'operations', TRUE),
    ('DEPUTY_STOCK_MANAGER', 'Responsable Stock Adjoint', '/transfers', 'ENTITY_ALL', 'operations', TRUE),
    ('WAREHOUSE_CLERK', 'Magasinier Entrepôt', '/dispatch', 'ASSIGNED_LOCATION', 'scan', TRUE),
    ('SHOP_MANAGER', 'Responsable Boutique', '/stock-release', 'ASSIGNED_LOCATION', 'operations', TRUE),
    ('SHOP_EMPLOYEE', 'Employé Boutique', '/pos', 'ASSIGNED_LOCATION', 'pos', TRUE),
    ('SALESPERSON', 'Commercial Comptoir & B2B', '/pricing', 'ASSIGNED_LOCATION', 'pos', TRUE),
    ('CASHIER', 'Caissier(ère)', '/cash-shifts', 'ASSIGNED_LOCATION', 'pos', TRUE),
    ('CATALOG_CLERK', 'Gestionnaire Catalogue & Fitment', '/catalog', 'ENTITY_ALL', 'workbench', TRUE),
    ('BUYER', 'Acheteur Approvisionnement', '/procurement', 'ENTITY_ALL', 'workbench', TRUE),
    ('FINANCE', 'Directeur Financier', '/accounting', 'ENTITY_ALL', 'finance', TRUE),
    ('ACCOUNTANT', 'Chef Comptable SYSCOHADA', '/accounting', 'ENTITY_ALL', 'finance', TRUE),
    ('AUDITOR', 'Auditeur Interne (Lecture Seule)', '/audit', 'ENTITY_ALL', 'analytics', TRUE),
    ('BRANCH_MANAGER', 'Directeur d''Agence', '/dashboard', 'ASSIGNED_BRANCH', 'operations', TRUE),
    ('HR_MANAGER', 'Directeur Ressources Humaines', '/hr', 'ENTITY_ALL', 'operations', TRUE),
    ('HR_OFFICER', 'Chargé Administration RH', '/attendance', 'ENTITY_ALL', 'workbench', TRUE),
    ('PAYROLL_OFFICER', 'Gestionnaire Paie & CNPS', '/payroll', 'ENTITY_ALL', 'workbench', TRUE),
    ('EMPLOYEE_SELF_SERVICE', 'Portail Employé (ESS)', '/ess', 'SELF_ONLY', 'self', TRUE),
    ('TREASURY_OFFICER', 'Trésorier Principal', '/treasury', 'ENTITY_ALL', 'finance', TRUE)
ON CONFLICT (role_code) DO NOTHING;

INSERT INTO "authorization".permission (code, module_id, page_id, label, http_method, endpoint, risk_tier, maker_checker_required, status)
VALUES
    ('auto.fitment.verify', 'M04', 'M04-AUTO', 'Verify or reject vehicle fitment compatibility links', 'POST', '/api/v1/auto/catalog/fitments/verify', 'T2_SENSITIVE', TRUE, 'ACTIVE'),
    ('auto.quote.manage', 'M11', 'M11-AUTO', 'Create, issue, or convert sales quotations and pricing', 'POST', '/api/v1/auto/commerce/quotations', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.customer.manage', 'M13', 'M13-AUTO', 'Manage B2B customers, credit limits and AR settlements', 'POST', '/api/v1/auto/commerce/customers', 'T2_SENSITIVE', FALSE, 'ACTIVE'),
    ('auto.cash.shift', 'M15', 'M15-AUTO', 'Open and submit blind close on shop cash shift', 'POST', '/api/v1/auto/commerce/cash-shifts', 'T2_SENSITIVE', FALSE, 'ACTIVE'),
    ('auto.dashboard.read', 'M20', 'M20-AUTO', 'View OPES AUTO operational KPIs and executive dashboard', 'GET', '/api/v1/auto/dashboard/summary', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.audit.read', 'M21', 'M21-AUTO', 'Read immutable hash-chained audit trail and exceptions', 'GET', '/api/v1/auto/governance/audit', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.documents.read', 'M23', 'M23-AUTO', 'Render and log operational vouchers and statements', 'GET', '/api/v1/auto/governance/documents', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.admin.manage', 'M24', 'M24-AUTO', 'Manage system gates, strict release policy and backups', 'POST', '/api/v1/auto/governance/admin', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.rbac.manage', 'M02', 'M02-AUTO', 'Manage user accounts, role assignments and offline devices', 'POST', '/api/v1/auto/governance/rbac', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.recruitment.manage', 'M28', 'M28-AUTO', 'Manage vacancies, candidates, appraisals and training', 'POST', '/api/v1/auto/hr/recruitment', 'T2_SENSITIVE', FALSE, 'ACTIVE')
ON CONFLICT (code) DO NOTHING;

-- Complete role_permission assignments across all 20 AUTO roles (idempotent)
WITH role_perm_seed(role_code, permission_code, grant_status, context_rule, withheld_reason) AS (
    VALUES
    -- OWNER: oversight + approvals, withheld direct inventory/dispatch/payroll-finalize-without-pack
    ('OWNER', 'auto.org.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.org.manage', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('OWNER', 'auto.rbac.manage', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('OWNER', 'auto.catalog.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.catalog.publish', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('OWNER', 'auto.fitment.verify', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('OWNER', 'auto.inventory.read-network', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.transfer.request', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.transfer.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('OWNER', 'auto.discrepancy.resolve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('OWNER', 'auto.stocktake.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('OWNER', 'auto.procurement.draft', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.procurement.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('OWNER', 'auto.release.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('OWNER', 'auto.return.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('OWNER', 'auto.ap.match-pay', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('OWNER', 'auto.replenishment.execute', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.audit.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.offline.allocate', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.admin.manage', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.hr.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.hr.salary.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.assets.manage', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.budget.manage', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.treasury.manage', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('OWNER', 'auto.customer.manage', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('OWNER', 'auto.dispatch.execute', 'WITHHELD', 'DENY_WITHHELD', 'Warehouse dispatch reserved for warehouse clerks.'),

    -- ADMINISTRATOR
    ('ADMINISTRATOR', 'auto.org.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('ADMINISTRATOR', 'auto.org.manage', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('ADMINISTRATOR', 'auto.rbac.manage', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('ADMINISTRATOR', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('ADMINISTRATOR', 'auto.audit.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('ADMINISTRATOR', 'auto.offline.allocate', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('ADMINISTRATOR', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('ADMINISTRATOR', 'auto.admin.manage', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('ADMINISTRATOR', 'auto.hr.salary.read', 'WITHHELD', 'DENY_WITHHELD', 'System administrator cannot read restricted payroll salaries.'),

    -- STOCK_MANAGER & DEPUTY_STOCK_MANAGER
    ('STOCK_MANAGER', 'auto.org.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('STOCK_MANAGER', 'auto.catalog.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('STOCK_MANAGER', 'auto.catalog.draft', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('STOCK_MANAGER', 'auto.catalog.publish', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('STOCK_MANAGER', 'auto.fitment.verify', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('STOCK_MANAGER', 'auto.inventory.read-network', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('STOCK_MANAGER', 'auto.transfer.request', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('STOCK_MANAGER', 'auto.transfer.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('STOCK_MANAGER', 'auto.discrepancy.resolve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('STOCK_MANAGER', 'auto.stocktake.count', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('STOCK_MANAGER', 'auto.stocktake.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('STOCK_MANAGER', 'auto.procurement.receive', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('STOCK_MANAGER', 'auto.release.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('STOCK_MANAGER', 'auto.replenishment.execute', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('STOCK_MANAGER', 'auto.offline.allocate', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('STOCK_MANAGER', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('STOCK_MANAGER', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),

    ('DEPUTY_STOCK_MANAGER', 'auto.org.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('DEPUTY_STOCK_MANAGER', 'auto.catalog.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('DEPUTY_STOCK_MANAGER', 'auto.inventory.read-network', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('DEPUTY_STOCK_MANAGER', 'auto.transfer.request', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('DEPUTY_STOCK_MANAGER', 'auto.transfer.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('DEPUTY_STOCK_MANAGER', 'auto.discrepancy.resolve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('DEPUTY_STOCK_MANAGER', 'auto.stocktake.count', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('DEPUTY_STOCK_MANAGER', 'auto.stocktake.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('DEPUTY_STOCK_MANAGER', 'auto.procurement.receive', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('DEPUTY_STOCK_MANAGER', 'auto.replenishment.execute', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('DEPUTY_STOCK_MANAGER', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('DEPUTY_STOCK_MANAGER', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),

    -- WAREHOUSE_CLERK
    ('WAREHOUSE_CLERK', 'auto.org.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('WAREHOUSE_CLERK', 'auto.catalog.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('WAREHOUSE_CLERK', 'auto.inventory.read-local', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('WAREHOUSE_CLERK', 'auto.transfer.request', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('WAREHOUSE_CLERK', 'auto.dispatch.execute', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('WAREHOUSE_CLERK', 'auto.receipt.confirm', 'CONDITIONAL_ALLOW', 'DISPATCHER_NE_RECEIVER', NULL),
    ('WAREHOUSE_CLERK', 'auto.stocktake.count', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('WAREHOUSE_CLERK', 'auto.procurement.receive', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('WAREHOUSE_CLERK', 'auto.release.execute', 'CONDITIONAL_ALLOW', 'APPROVED_RELEASE_ONLY', NULL),
    ('WAREHOUSE_CLERK', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('WAREHOUSE_CLERK', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('WAREHOUSE_CLERK', 'auto.transfer.approve', 'WITHHELD', 'DENY_WITHHELD', 'Warehouse clerk cannot approve own transfers.'),
    ('WAREHOUSE_CLERK', 'auto.stocktake.approve', 'WITHHELD', 'DENY_WITHHELD', 'Warehouse clerk cannot approve stocktake variances.'),

    -- SHOP_MANAGER, SHOP_EMPLOYEE, SALESPERSON, CASHIER
    ('SHOP_MANAGER', 'auto.org.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_MANAGER', 'auto.catalog.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('SHOP_MANAGER', 'auto.inventory.read-local', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_MANAGER', 'auto.transfer.request', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_MANAGER', 'auto.transfer.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('SHOP_MANAGER', 'auto.receipt.confirm', 'CONDITIONAL_ALLOW', 'DISPATCHER_NE_RECEIVER', NULL),
    ('SHOP_MANAGER', 'auto.stocktake.count', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_MANAGER', 'auto.quote.manage', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_MANAGER', 'auto.pos.sale', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_MANAGER', 'auto.customer.manage', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_MANAGER', 'auto.return.create', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_MANAGER', 'auto.return.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('SHOP_MANAGER', 'auto.cash.shift', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_MANAGER', 'auto.release.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('SHOP_MANAGER', 'auto.release.execute', 'CONDITIONAL_ALLOW', 'APPROVED_RELEASE_ONLY', NULL),
    ('SHOP_MANAGER', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_MANAGER', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),

    ('SHOP_EMPLOYEE', 'auto.org.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_EMPLOYEE', 'auto.catalog.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('SHOP_EMPLOYEE', 'auto.inventory.read-local', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_EMPLOYEE', 'auto.transfer.request', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_EMPLOYEE', 'auto.receipt.confirm', 'CONDITIONAL_ALLOW', 'DISPATCHER_NE_RECEIVER', NULL),
    ('SHOP_EMPLOYEE', 'auto.stocktake.count', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_EMPLOYEE', 'auto.quote.manage', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_EMPLOYEE', 'auto.pos.sale', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_EMPLOYEE', 'auto.return.create', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_EMPLOYEE', 'auto.release.execute', 'CONDITIONAL_ALLOW', 'APPROVED_RELEASE_ONLY', NULL),
    ('SHOP_EMPLOYEE', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SHOP_EMPLOYEE', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),

    ('SALESPERSON', 'auto.catalog.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('SALESPERSON', 'auto.inventory.read-local', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SALESPERSON', 'auto.quote.manage', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SALESPERSON', 'auto.pos.sale', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SALESPERSON', 'auto.customer.manage', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SALESPERSON', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SALESPERSON', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('SALESPERSON', 'auto.release.approve', 'WITHHELD', 'DENY_WITHHELD', 'Salesperson cannot self-approve stock release.'),

    ('CASHIER', 'auto.catalog.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('CASHIER', 'auto.inventory.read-local', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('CASHIER', 'auto.pos.sale', 'CONDITIONAL_ALLOW', 'OPEN_CASH_SHIFT', NULL),
    ('CASHIER', 'auto.cash.shift', 'CONDITIONAL_ALLOW', 'OPEN_CASH_SHIFT', NULL),
    ('CASHIER', 'auto.customer.manage', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('CASHIER', 'auto.return.create', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('CASHIER', 'auto.release.execute', 'CONDITIONAL_ALLOW', 'APPROVED_RELEASE_ONLY', NULL),
    ('CASHIER', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('CASHIER', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_LOCATION', NULL),
    ('CASHIER', 'auto.release.approve', 'WITHHELD', 'DENY_WITHHELD', 'Cashier cannot self-approve stock release.'),

    -- CATALOG_CLERK & BUYER
    ('CATALOG_CLERK', 'auto.catalog.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('CATALOG_CLERK', 'auto.catalog.draft', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('CATALOG_CLERK', 'auto.catalog.publish', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('CATALOG_CLERK', 'auto.fitment.verify', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('CATALOG_CLERK', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),

    ('BUYER', 'auto.org.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('BUYER', 'auto.catalog.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('BUYER', 'auto.inventory.read-network', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('BUYER', 'auto.procurement.draft', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('BUYER', 'auto.replenishment.execute', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('BUYER', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('BUYER', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('BUYER', 'auto.procurement.approve', 'WITHHELD', 'DENY_WITHHELD', 'Buyer cannot self-approve own PO.'),

    -- FINANCE, ACCOUNTANT, TREASURY_OFFICER, AUDITOR, BRANCH_MANAGER
    ('FINANCE', 'auto.org.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('FINANCE', 'auto.inventory.read-network', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('FINANCE', 'auto.procurement.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('FINANCE', 'auto.ap.match-pay', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('FINANCE', 'auto.customer.manage', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('FINANCE', 'auto.return.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('FINANCE', 'auto.accounting.post', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('FINANCE', 'auto.accounting.reverse', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('FINANCE', 'auto.assets.manage', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('FINANCE', 'auto.budget.manage', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('FINANCE', 'auto.treasury.manage', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('FINANCE', 'auto.payroll.finalize', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('FINANCE', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('FINANCE', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),

    ('ACCOUNTANT', 'auto.inventory.read-network', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('ACCOUNTANT', 'auto.ap.match-pay', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('ACCOUNTANT', 'auto.customer.manage', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('ACCOUNTANT', 'auto.accounting.post', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('ACCOUNTANT', 'auto.accounting.reverse', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('ACCOUNTANT', 'auto.assets.manage', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('ACCOUNTANT', 'auto.budget.manage', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('ACCOUNTANT', 'auto.treasury.manage', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('ACCOUNTANT', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('ACCOUNTANT', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),

    ('TREASURY_OFFICER', 'auto.ap.match-pay', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('TREASURY_OFFICER', 'auto.customer.manage', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('TREASURY_OFFICER', 'auto.treasury.manage', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('TREASURY_OFFICER', 'auto.cash.shift', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('TREASURY_OFFICER', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('TREASURY_OFFICER', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),

    ('AUDITOR', 'auto.org.read', 'CONDITIONAL_ALLOW', 'READ_ONLY_AUDIT', NULL),
    ('AUDITOR', 'auto.catalog.read', 'CONDITIONAL_ALLOW', 'READ_ONLY_AUDIT', NULL),
    ('AUDITOR', 'auto.inventory.read-network', 'CONDITIONAL_ALLOW', 'READ_ONLY_AUDIT', NULL),
    ('AUDITOR', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'READ_ONLY_AUDIT', NULL),
    ('AUDITOR', 'auto.audit.read', 'CONDITIONAL_ALLOW', 'READ_ONLY_AUDIT', NULL),
    ('AUDITOR', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'READ_ONLY_AUDIT', NULL),
    ('AUDITOR', 'auto.hr.read', 'CONDITIONAL_ALLOW', 'READ_ONLY_AUDIT', NULL),
    ('AUDITOR', 'auto.hr.salary.read', 'WITHHELD', 'DENY_WITHHELD', 'Auditor has read-only access and no raw salary visibility.'),
    ('AUDITOR', 'auto.transfer.approve', 'WITHHELD', 'DENY_WITHHELD', 'Auditor is strictly read-only.'),
    ('AUDITOR', 'auto.accounting.post', 'WITHHELD', 'DENY_WITHHELD', 'Auditor is strictly read-only.'),

    ('BRANCH_MANAGER', 'auto.org.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_BRANCH', NULL),
    ('BRANCH_MANAGER', 'auto.catalog.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('BRANCH_MANAGER', 'auto.inventory.read-network', 'CONDITIONAL_ALLOW', 'ASSIGNED_BRANCH', NULL),
    ('BRANCH_MANAGER', 'auto.transfer.request', 'CONDITIONAL_ALLOW', 'ASSIGNED_BRANCH', NULL),
    ('BRANCH_MANAGER', 'auto.transfer.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('BRANCH_MANAGER', 'auto.discrepancy.resolve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('BRANCH_MANAGER', 'auto.stocktake.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('BRANCH_MANAGER', 'auto.procurement.draft', 'CONDITIONAL_ALLOW', 'ASSIGNED_BRANCH', NULL),
    ('BRANCH_MANAGER', 'auto.procurement.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('BRANCH_MANAGER', 'auto.release.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('BRANCH_MANAGER', 'auto.return.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('BRANCH_MANAGER', 'auto.budget.manage', 'CONDITIONAL_ALLOW', 'ASSIGNED_BRANCH', NULL),
    ('BRANCH_MANAGER', 'auto.hr.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_BRANCH', NULL),
    ('BRANCH_MANAGER', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_BRANCH', NULL),
    ('BRANCH_MANAGER', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ASSIGNED_BRANCH', NULL),

    -- HR_MANAGER, HR_OFFICER, PAYROLL_OFFICER, EMPLOYEE_SELF_SERVICE
    ('HR_MANAGER', 'auto.hr.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('HR_MANAGER', 'auto.hr.manage', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('HR_MANAGER', 'auto.hr.salary.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('HR_MANAGER', 'auto.recruitment.manage', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('HR_MANAGER', 'auto.payroll.finalize', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('HR_MANAGER', 'auto.ess.self', 'CONDITIONAL_ALLOW', 'SELF_ONLY', NULL),
    ('HR_MANAGER', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('HR_MANAGER', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),

    ('HR_OFFICER', 'auto.hr.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('HR_OFFICER', 'auto.hr.manage', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('HR_OFFICER', 'auto.recruitment.manage', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('HR_OFFICER', 'auto.ess.self', 'CONDITIONAL_ALLOW', 'SELF_ONLY', NULL),
    ('HR_OFFICER', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),

    ('PAYROLL_OFFICER', 'auto.hr.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('PAYROLL_OFFICER', 'auto.hr.salary.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('PAYROLL_OFFICER', 'auto.payroll.finalize', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL),
    ('PAYROLL_OFFICER', 'auto.ess.self', 'CONDITIONAL_ALLOW', 'SELF_ONLY', NULL),
    ('PAYROLL_OFFICER', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),
    ('PAYROLL_OFFICER', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'ENTITY_ALL', NULL),

    ('EMPLOYEE_SELF_SERVICE', 'auto.ess.self', 'CONDITIONAL_ALLOW', 'SELF_ONLY', NULL),
    ('EMPLOYEE_SELF_SERVICE', 'auto.dashboard.read', 'CONDITIONAL_ALLOW', 'SELF_ONLY', NULL),
    ('EMPLOYEE_SELF_SERVICE', 'auto.documents.read', 'CONDITIONAL_ALLOW', 'SELF_ONLY', NULL)
)
INSERT INTO "authorization".role_permission (role_code, permission_code, grant_status, context_rule, withheld_reason, policy_version)
SELECT role_code, permission_code, grant_status, context_rule, withheld_reason, 2
FROM role_perm_seed
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 3. Keycloak Local OIDC Principals & Assignments (http://opes.auto/realms/opes-auto)
-- ============================================================================
UPDATE identity.principal
SET username = username || '.legacy'
WHERE id IN ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002')
  AND username NOT LIKE '%.legacy';

INSERT INTO identity.principal (id, issuer, subject, username, display_name, email, identity_type, status, employee_id)
VALUES
    ('20000000-0000-0000-0000-000000000101', 'http://opes.auto/realms/opes-auto', '20000000-0000-0000-0000-000000000101', 'exec.demo', 'Paul-Henri Ndjock (OWNER)', 'exec@opesauto.local', 'STAFF', 'ACTIVE', '60000000-0000-0000-0000-000000000001'),
    ('20000000-0000-0000-0000-000000000102', 'http://opes.auto/realms/opes-auto', '20000000-0000-0000-0000-000000000102', 'admin.demo', 'Lionel Ebongue (ADMIN)', 'admin@opesauto.local', 'STAFF', 'ACTIVE', '60000000-0000-0000-0000-000000000030'),
    ('20000000-0000-0000-0000-000000000103', 'http://opes.auto/realms/opes-auto', '20000000-0000-0000-0000-000000000103', 'stock.mgr', 'Alain Fotso (STOCK_MANAGER)', 'stock.mgr@opesauto.local', 'STAFF', 'ACTIVE', '60000000-0000-0000-0000-000000000002'),
    ('20000000-0000-0000-0000-000000000104', 'http://opes.auto/realms/opes-auto', '20000000-0000-0000-0000-000000000104', 'wh.clerk', 'Rodrigue Biloa (WAREHOUSE_CLERK)', 'wh.clerk@opesauto.local', 'STAFF', 'ACTIVE', '60000000-0000-0000-0000-000000000011'),
    ('20000000-0000-0000-0000-000000000105', 'http://opes.auto/realms/opes-auto', '20000000-0000-0000-0000-000000000105', 'shop.emp', 'Kévin Ndoumbe (SHOP_EMPLOYEE)', 'shop.emp@opesauto.local', 'STAFF', 'ACTIVE', '60000000-0000-0000-0000-000000000016'),
    ('20000000-0000-0000-0000-000000000106', 'http://opes.auto/realms/opes-auto', '20000000-0000-0000-0000-000000000106', 'cashier.sh1', 'Chantal Eyenga (CASHIER)', 'cashier.sh1@opesauto.local', 'STAFF', 'ACTIVE', '60000000-0000-0000-0000-000000000017'),
    ('20000000-0000-0000-0000-000000000107', 'http://opes.auto/realms/opes-auto', '20000000-0000-0000-0000-000000000107', 'finance.dir', 'Mireille Abena (FINANCE)', 'finance.dir@opesauto.local', 'STAFF', 'ACTIVE', '60000000-0000-0000-0000-000000000004'),
    ('20000000-0000-0000-0000-000000000108', 'http://opes.auto/realms/opes-auto', '20000000-0000-0000-0000-000000000108', 'hr.mgr', 'Clarisse Mballa (HR_MANAGER)', 'hr.mgr@opesauto.local', 'STAFF', 'ACTIVE', '60000000-0000-0000-0000-000000000005'),
    ('20000000-0000-0000-0000-000000000109', 'http://opes.auto/realms/opes-auto', '20000000-0000-0000-0000-000000000109', 'auditor.ro', 'Jean-Marc Mbarga (AUDITOR)', 'auditor.ro@opesauto.local', 'STAFF', 'ACTIVE', '60000000-0000-0000-0000-000000000027'),
    ('20000000-0000-0000-0000-000000000110', 'http://opes.auto/realms/opes-auto', '20000000-0000-0000-0000-000000000110', 'ess.staff', 'Christian Ateba (ESS)', 'ess.staff@opesauto.local', 'STAFF', 'ACTIVE', '60000000-0000-0000-0000-000000000021')
ON CONFLICT (id) DO NOTHING;

-- Link auto_hr.employee.principal_id to seeded principals
UPDATE auto_hr.employee SET principal_id = '20000000-0000-0000-0000-000000000101' WHERE id = '60000000-0000-0000-0000-000000000001' AND principal_id IS NULL;
UPDATE auto_hr.employee SET principal_id = '20000000-0000-0000-0000-000000000102' WHERE id = '60000000-0000-0000-0000-000000000030' AND principal_id IS NULL;
UPDATE auto_hr.employee SET principal_id = '20000000-0000-0000-0000-000000000103' WHERE id = '60000000-0000-0000-0000-000000000002' AND principal_id IS NULL;
UPDATE auto_hr.employee SET principal_id = '20000000-0000-0000-0000-000000000104' WHERE id = '60000000-0000-0000-0000-000000000011' AND principal_id IS NULL;
UPDATE auto_hr.employee SET principal_id = '20000000-0000-0000-0000-000000000105' WHERE id = '60000000-0000-0000-0000-000000000016' AND principal_id IS NULL;
UPDATE auto_hr.employee SET principal_id = '20000000-0000-0000-0000-000000000106' WHERE id = '60000000-0000-0000-0000-000000000017' AND principal_id IS NULL;
UPDATE auto_hr.employee SET principal_id = '20000000-0000-0000-0000-000000000107' WHERE id = '60000000-0000-0000-0000-000000000004' AND principal_id IS NULL;
UPDATE auto_hr.employee SET principal_id = '20000000-0000-0000-0000-000000000108' WHERE id = '60000000-0000-0000-0000-000000000005' AND principal_id IS NULL;
UPDATE auto_hr.employee SET principal_id = '20000000-0000-0000-0000-000000000109' WHERE id = '60000000-0000-0000-0000-000000000027' AND principal_id IS NULL;
UPDATE auto_hr.employee SET principal_id = '20000000-0000-0000-0000-000000000110' WHERE id = '60000000-0000-0000-0000-000000000021' AND principal_id IS NULL;

INSERT INTO "authorization".role_assignment (id, principal_id, role_code, scope_type, scope_id, valid_from, status, requested_by, approved_by, activated_by, justification)
VALUES
    ('22000000-0000-0000-0000-000000000101', '20000000-0000-0000-0000-000000000101', 'OWNER', 'ENTITY_ALL', 'COMPANY', now(), 'ACTIVE', '20000000-0000-0000-0000-000000000102', '20000000-0000-0000-0000-000000000107', '20000000-0000-0000-0000-000000000102', 'Owner primary assignment'),
    ('22000000-0000-0000-0000-000000000102', '20000000-0000-0000-0000-000000000102', 'ADMINISTRATOR', 'ENTITY_ALL', 'COMPANY', now(), 'ACTIVE', '20000000-0000-0000-0000-000000000101', '20000000-0000-0000-0000-000000000107', '20000000-0000-0000-0000-000000000101', 'System administrator assignment'),
    ('22000000-0000-0000-0000-000000000103', '20000000-0000-0000-0000-000000000103', 'STOCK_MANAGER', 'ENTITY_ALL', 'COMPANY', now(), 'ACTIVE', '20000000-0000-0000-0000-000000000102', '20000000-0000-0000-0000-000000000101', '20000000-0000-0000-0000-000000000102', 'Network stock manager assignment'),
    ('22000000-0000-0000-0000-000000000104', '20000000-0000-0000-0000-000000000104', 'WAREHOUSE_CLERK', 'ASSIGNED_LOCATION', 'WH1', now(), 'ACTIVE', '20000000-0000-0000-0000-000000000102', '20000000-0000-0000-0000-000000000103', '20000000-0000-0000-0000-000000000102', 'WH1 warehouse clerk assignment'),
    ('22000000-0000-0000-0000-000000000105', '20000000-0000-0000-0000-000000000105', 'SHOP_EMPLOYEE', 'ASSIGNED_LOCATION', 'SH1', now(), 'ACTIVE', '20000000-0000-0000-0000-000000000102', '20000000-0000-0000-0000-000000000101', '20000000-0000-0000-0000-000000000102', 'SH1 shop employee assignment'),
    ('22000000-0000-0000-0000-000000000106', '20000000-0000-0000-0000-000000000106', 'CASHIER', 'ASSIGNED_LOCATION', 'SH1', now(), 'ACTIVE', '20000000-0000-0000-0000-000000000102', '20000000-0000-0000-0000-000000000107', '20000000-0000-0000-0000-000000000102', 'SH1 cashier assignment'),
    ('22000000-0000-0000-0000-000000000107', '20000000-0000-0000-0000-000000000107', 'FINANCE', 'ENTITY_ALL', 'COMPANY', now(), 'ACTIVE', '20000000-0000-0000-0000-000000000102', '20000000-0000-0000-0000-000000000101', '20000000-0000-0000-0000-000000000102', 'Finance director assignment'),
    ('22000000-0000-0000-0000-000000000108', '20000000-0000-0000-0000-000000000108', 'HR_MANAGER', 'ENTITY_ALL', 'COMPANY', now(), 'ACTIVE', '20000000-0000-0000-0000-000000000102', '20000000-0000-0000-0000-000000000101', '20000000-0000-0000-0000-000000000102', 'HR manager assignment'),
    ('22000000-0000-0000-0000-000000000109', '20000000-0000-0000-0000-000000000109', 'AUDITOR', 'ENTITY_ALL', 'COMPANY', now(), 'ACTIVE', '20000000-0000-0000-0000-000000000102', '20000000-0000-0000-0000-000000000101', '20000000-0000-0000-0000-000000000102', 'Internal auditor read-only assignment'),
    ('22000000-0000-0000-0000-000000000110', '20000000-0000-0000-0000-000000000110', 'EMPLOYEE_SELF_SERVICE', 'SELF_ONLY', 'SELF', now(), 'ACTIVE', '20000000-0000-0000-0000-000000000102', '20000000-0000-0000-0000-000000000108', '20000000-0000-0000-0000-000000000102', 'Employee self-service assignment'),
    ('22000000-0000-0000-0000-000000000111', '20000000-0000-0000-0000-000000000101', 'EMPLOYEE_SELF_SERVICE', 'SELF_ONLY', 'SELF', now(), 'ACTIVE', '20000000-0000-0000-0000-000000000102', '20000000-0000-0000-0000-000000000108', '20000000-0000-0000-0000-000000000102', 'Owner ESS self-service assignment')
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 4. Activate Core SYSCOHADA GL Accounts for OPES AUTO Live Postings
-- ============================================================================
UPDATE accounting.gl_account
SET status = 'ACTIVE'
WHERE code IN ('571100', '521100', '411100', '443200', '419800', '401100', '681300', '284500', '604200', '624100', '661100');

-- Ensure period 2026-12 exists and is OPEN for live postings
INSERT INTO accounting.fiscal_period (id, starts_on, ends_on, status)
VALUES ('31000000-0000-0000-0000-000000002026', '2026-12-01', '2026-12-31', 'OPEN')
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 5. Missing Operational Tables (Lines, Shifts, AR Payments, M28 HR, Form Drafts)
-- ============================================================================
CREATE TABLE IF NOT EXISTS auto_commerce.purchase_order_line (
    id UUID PRIMARY KEY,
    purchase_order_id UUID NOT NULL REFERENCES auto_commerce.purchase_order(id),
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    ordered_qty NUMERIC(18,6) NOT NULL CHECK (ordered_qty > 0),
    received_qty NUMERIC(18,6) NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
    rejected_qty NUMERIC(18,6) NOT NULL DEFAULT 0 CHECK (rejected_qty >= 0),
    unit_cost_xaf NUMERIC(20,0) NOT NULL CHECK (unit_cost_xaf >= 0),
    line_total_xaf NUMERIC(20,0) NOT NULL CHECK (line_total_xaf >= 0)
);

CREATE TABLE IF NOT EXISTS auto_commerce.sale_order_line (
    id UUID PRIMARY KEY,
    sale_order_id UUID NOT NULL REFERENCES auto_commerce.sale_order(id),
    part_id UUID NOT NULL REFERENCES auto_catalog.part(id),
    quantity NUMERIC(18,6) NOT NULL CHECK (quantity > 0),
    unit_price_xaf NUMERIC(20,0) NOT NULL CHECK (unit_price_xaf >= 0),
    discount_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (discount_pct >= 0 AND discount_pct <= 100),
    unit_cost_snapshot_xaf NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (unit_cost_snapshot_xaf >= 0),
    line_total_xaf NUMERIC(20,0) NOT NULL CHECK (line_total_xaf >= 0)
);

CREATE TABLE IF NOT EXISTS auto_commerce.cash_shift (
    id UUID PRIMARY KEY,
    shift_no VARCHAR(48) NOT NULL UNIQUE,
    location_id UUID NOT NULL REFERENCES auto_org.location(id),
    register_id UUID REFERENCES auto_org.cash_register(id),
    cashier_id UUID NOT NULL,
    opening_float_xaf NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (opening_float_xaf >= 0),
    expected_close_xaf NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (expected_close_xaf >= 0),
    counted_close_xaf NUMERIC(20,0),
    variance_xaf NUMERIC(20,0),
    status VARCHAR(24) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'BLIND_CLOSED', 'RECONCILED')),
    opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    closed_at TIMESTAMPTZ,
    reconciled_by UUID,
    version BIGINT NOT NULL DEFAULT 1,
    CHECK (reconciled_by IS NULL OR reconciled_by <> cashier_id)
);

CREATE TABLE IF NOT EXISTS auto_commerce.customer_payment (
    id UUID PRIMARY KEY,
    payment_no VARCHAR(48) NOT NULL UNIQUE,
    customer_id UUID NOT NULL REFERENCES auto_commerce.customer(id),
    amount_xaf NUMERIC(20,0) NOT NULL CHECK (amount_xaf > 0),
    payment_method VARCHAR(24) NOT NULL CHECK (payment_method IN ('CASH', 'BANK_TRANSFER', 'MOBILE_MONEY')),
    external_ref VARCHAR(120),
    recorded_by UUID NOT NULL,
    gl_journal_id UUID,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_hr.job_vacancy (
    id UUID PRIMARY KEY,
    code VARCHAR(32) NOT NULL UNIQUE,
    title VARCHAR(160) NOT NULL,
    department_id UUID NOT NULL REFERENCES auto_hr.department(id),
    branch_code VARCHAR(32) NOT NULL,
    headcount INTEGER NOT NULL DEFAULT 1 CHECK (headcount > 0),
    status VARCHAR(24) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('DRAFT', 'OPEN', 'CLOSED')),
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_hr.candidate_application (
    id UUID PRIMARY KEY,
    vacancy_id UUID NOT NULL REFERENCES auto_hr.job_vacancy(id),
    candidate_name VARCHAR(160) NOT NULL,
    contact VARCHAR(160) NOT NULL,
    stage VARCHAR(24) NOT NULL DEFAULT 'SCREENING' CHECK (stage IN ('SCREENING', 'INTERVIEW', 'OFFER_REVIEW', 'HIRED', 'REJECTED')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_hr.performance_review (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL REFERENCES auto_hr.employee(id),
    period_label VARCHAR(32) NOT NULL,
    score_out_of_5 NUMERIC(3,2) NOT NULL CHECK (score_out_of_5 >= 0 AND score_out_of_5 <= 5),
    summary TEXT NOT NULL,
    reviewer_id UUID NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('DRAFT', 'SUBMITTED', 'ACKNOWLEDGED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auto_hr.training_record (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL REFERENCES auto_hr.employee(id),
    course_name VARCHAR(180) NOT NULL,
    provider VARCHAR(140) NOT NULL,
    completed_on DATE NOT NULL,
    expires_on DATE,
    cost_xaf NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK (cost_xaf >= 0),
    status VARCHAR(24) NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('PLANNED', 'COMPLETED', 'EXPIRED'))
);

CREATE TABLE IF NOT EXISTS auto_governance.form_draft (
    principal_id UUID NOT NULL,
    form_key VARCHAR(160) NOT NULL,
    payload JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (principal_id, form_key)
);

CREATE TABLE IF NOT EXISTS auto_governance.document_print_log (
    id UUID PRIMARY KEY,
    document_kind VARCHAR(48) NOT NULL,
    reference_no VARCHAR(64) NOT NULL,
    printed_by UUID NOT NULL,
    printed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 6. Initial Automotive Spare-Parts Catalog, Fitment, Stock, Customers & Assets
-- ============================================================================
INSERT INTO auto_catalog.part (id, sku, brand, manufacturer_part_no, normalized_search_key, name_fr, name_en, category, base_uom, tracking_mode, part_condition, tax_class, lifecycle_status, warranty_months, min_stock_default, created_by, reviewed_by)
VALUES
    ('70000000-0000-0000-0000-000000000001', 'OA-0001', 'Bosch', '0986494612', 'OA-0001 BOSCH 0986494612 PLAQUETTES FREIN MERCEDES ACTROS', 'Jeu de Plaquettes de Frein Avant Actros MP4', 'Front Brake Pad Set Actros MP4', 'Freinage', 'SET', 'NONE', 'NEW', 'STANDARD_VAT', 'PUBLISHED', 12, 8, '20000000-0000-0000-0000-000000000103', '20000000-0000-0000-0000-000000000101'),
    ('70000000-0000-0000-0000-000000000002', 'OA-0002', 'Mann-Filter', 'HU945/2X', 'OA-0002 MANN HU9452X FILTRE HUILE SINOTRUK HOWO', 'Filtre à Huile Moteur Poids Lourds', 'Heavy-Duty Engine Oil Filter', 'Filtration', 'UNIT', 'NONE', 'NEW', 'STANDARD_VAT', 'PUBLISHED', 6, 15, '20000000-0000-0000-0000-000000000103', '20000000-0000-0000-0000-000000000101'),
    ('70000000-0000-0000-0000-000000000003', 'OA-0003', 'Sachs', '3482083032', 'OA-0003 SACHS 3482083032 EMBRAYAGE RENAULT KERAX', 'Kit d''Embrayage Renforcé 430mm Kerax', 'Heavy-Duty Clutch Kit 430mm Kerax', 'Transmission', 'KIT', 'SERIAL', 'NEW', 'STANDARD_VAT', 'PUBLISHED', 12, 4, '20000000-0000-0000-0000-000000000103', '20000000-0000-0000-0000-000000000101'),
    ('70000000-0000-0000-0000-000000000004', 'OA-0004', 'Valeo', '438179', 'OA-0004 VALEO 438179 DEMARREUR TOYOTA HILUX', 'Démarreur 24V / 12V Toyota Hilux & Prado', 'Starter Motor Toyota Hilux & Prado', 'Électricité', 'UNIT', 'SERIAL', 'REMANUFACTURED', 'STANDARD_VAT', 'PUBLISHED', 12, 5, '20000000-0000-0000-0000-000000000103', '20000000-0000-0000-0000-000000000101'),
    ('70000000-0000-0000-0000-000000000005', 'OA-0005', 'SKF', 'VKBA5424', 'OA-0005 SKF VKBA5424 ROULEMENT MOYEU VOLVO FH', 'Kit Roulement de Moyeu Arrière Volvo FH13', 'Rear Hub Bearing Kit Volvo FH13', 'Suspension & Trains', 'KIT', 'LOT', 'NEW', 'STANDARD_VAT', 'PUBLISHED', 12, 6, '20000000-0000-0000-0000-000000000103', '20000000-0000-0000-0000-000000000101'),
    ('70000000-0000-0000-0000-000000000006', 'OA-0006', 'Sinotruk OEM', 'WG9725520286', 'OA-0006 SINOTRUK WG9725520286 LAME RESSORT HOWO', 'Paquet de Lames de Ressort Arrière Howo A7', 'Rear Leaf Spring Pack Howo A7', 'Suspension & Trains', 'UNIT', 'NONE', 'NEW', 'STANDARD_VAT', 'PUBLISHED', 6, 4, '20000000-0000-0000-0000-000000000103', '20000000-0000-0000-0000-000000000101')
ON CONFLICT (sku) DO NOTHING;

INSERT INTO auto_catalog.vehicle_fitment (id, part_id, vehicle_make, vehicle_model, series, year_from, year_to, engine_code, axle_config, qualifier, evidence_source, review_status, reviewed_by)
VALUES
    ('71000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 'Mercedes-Benz', 'Actros', 'MP4', 2012, 2024, 'OM471', '4x2 / 6x4', 'Essieu avant 7.5T disque', 'SYNTHETIC_DEMO_VERIFIED', 'REVIEWED_VERIFIED', '20000000-0000-0000-0000-000000000101'),
    ('71000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000002', 'Sinotruk', 'Howo A7', '371/420', 2010, 2025, 'WD615', '6x4', 'Cartouche filtre principal', 'SYNTHETIC_DEMO_VERIFIED', 'REVIEWED_VERIFIED', '20000000-0000-0000-0000-000000000101'),
    ('71000000-0000-0000-0000-000000000003', '70000000-0000-0000-0000-000000000003', 'Renault Trucks', 'Kerax', 'DXi11', 2008, 2020, 'DXi11', '6x4 / 8x4', 'Boîte ZF 16S', 'SYNTHETIC_DEMO_VERIFIED', 'REVIEWED_VERIFIED', '20000000-0000-0000-0000-000000000101'),
    ('71000000-0000-0000-0000-000000000004', '70000000-0000-0000-0000-000000000004', 'Toyota', 'Hilux', 'Revo / Vigo', 2011, 2025, '2KD-FTV / 1GD', '4x4', '12V 2.2kW', 'SYNTHETIC_DEMO', 'UNVERIFIED', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO auto_inventory.sku_cost (part_id, owned_qty, total_value_xaf, moving_avg_cost, version)
VALUES
    ('70000000-0000-0000-0000-000000000001', 42, 2730000, 65000, 1),
    ('70000000-0000-0000-0000-000000000002', 110, 1320000, 12000, 1),
    ('70000000-0000-0000-0000-000000000003', 18, 5040000, 280000, 1),
    ('70000000-0000-0000-0000-000000000004', 24, 2280000, 95000, 1),
    ('70000000-0000-0000-0000-000000000005', 30, 3150000, 105000, 1),
    ('70000000-0000-0000-0000-000000000006', 16, 2880000, 180000, 1)
ON CONFLICT (part_id) DO NOTHING;

-- Seed initial SELLABLE buckets & balances at WH1 & SH1
INSERT INTO auto_inventory.stock_bucket (id, location_id, part_id, condition, bucket_type)
VALUES
    ('72000000-0000-0000-0000-000000000001', '12000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 'NEW', 'SELLABLE'),
    ('72000000-0000-0000-0000-000000000002', '12000000-0000-0000-0000-000000000006', '70000000-0000-0000-0000-000000000001', 'NEW', 'SELLABLE'),
    ('72000000-0000-0000-0000-000000000003', '12000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002', 'NEW', 'SELLABLE'),
    ('72000000-0000-0000-0000-000000000004', '12000000-0000-0000-0000-000000000006', '70000000-0000-0000-0000-000000000002', 'NEW', 'SELLABLE'),
    ('72000000-0000-0000-0000-000000000005', '12000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000003', 'NEW', 'SELLABLE'),
    ('72000000-0000-0000-0000-000000000006', '12000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000004', 'NEW', 'SELLABLE'),
    ('72000000-0000-0000-0000-000000000007', '12000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000005', 'NEW', 'SELLABLE'),
    ('72000000-0000-0000-0000-000000000008', '12000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000006', 'NEW', 'SELLABLE')
ON CONFLICT DO NOTHING;

INSERT INTO auto_inventory.stock_balance (bucket_id, quantity, version)
VALUES
    ('72000000-0000-0000-0000-000000000001', 30, 1),
    ('72000000-0000-0000-0000-000000000002', 12, 1),
    ('72000000-0000-0000-0000-000000000003', 80, 1),
    ('72000000-0000-0000-0000-000000000004', 30, 1),
    ('72000000-0000-0000-0000-000000000005', 18, 1),
    ('72000000-0000-0000-0000-000000000006', 24, 1),
    ('72000000-0000-0000-0000-000000000007', 30, 1),
    ('72000000-0000-0000-0000-000000000008', 16, 1)
ON CONFLICT (bucket_id) DO NOTHING;

INSERT INTO auto_commerce.customer (id, code, name, customer_type, credit_limit_xaf, current_exposure_xaf, overdue_hold, active)
VALUES
    ('73000000-0000-0000-0000-000000000001', 'CUST-WALKIN', 'Client Comptoir Divers', 'WALK_IN', 0, 0, FALSE, TRUE),
    ('73000000-0000-0000-0000-000000000002', 'CUST-GAR-01', 'Garage Poids Lourds Bonabéri SARL', 'GARAGE', 5000000, 1250000, FALSE, TRUE),
    ('73000000-0000-0000-0000-000000000003', 'CUST-FLT-02', 'Trans-CEMAC Logistique SA', 'FLEET_CORP', 15000000, 4800000, FALSE, TRUE),
    ('73000000-0000-0000-0000-000000000004', 'CUST-WHS-03', 'Quincaillerie Auto Centre Yaoundé', 'WHOLESALE', 8000000, 0, FALSE, TRUE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO auto_treasury.fixed_asset (id, asset_code, label, syscohada_account, branch_code, acquisition_date, acquisition_cost_xaf, accumulated_depr_xaf, useful_life_years, status)
VALUES
    ('74000000-0000-0000-0000-000000000001', 'AST-WH1-FORK-01', 'Chariot Élévateur Toyota 3.5T WH1', '245100', 'BR-DLA', '2024-03-15', 18500000, 3700000, 5, 'IN_SERVICE'),
    ('74000000-0000-0000-0000-000000000002', 'AST-SH1-RACK-02', 'Rayonnages Industriels Lourds WH1/SH1', '231300', 'BR-DLA', '2023-06-01', 12000000, 3600000, 10, 'IN_SERVICE'),
    ('74000000-0000-0000-0000-000000000003', 'AST-ERP-SRV-03', 'Serveur & Terminaux POS Douala/Yaoundé', '213100', 'BR-YDE', '2025-01-10', 6400000, 1066667, 4, 'IN_SERVICE')
ON CONFLICT (asset_code) DO NOTHING;

INSERT INTO auto_treasury.budget_allocation (id, fiscal_year, branch_code, cost_center_code, syscohada_account, allocated_xaf, committed_xaf, actual_xaf)
VALUES
    ('75000000-0000-0000-0000-000000000001', 2026, 'BR-DLA', 'CC-STK-10', '601100', 85000000, 12000000, 41500000),
    ('75000000-0000-0000-0000-000000000002', 2026, 'BR-YDE', 'CC-COM-20', '624100', 18000000, 2400000, 8200000),
    ('75000000-0000-0000-0000-000000000003', 2026, 'BR-BFM', 'CC-COM-20', '604200', 12000000, 1500000, 5900000)
ON CONFLICT (fiscal_year, branch_code, cost_center_code, syscohada_account) DO NOTHING;

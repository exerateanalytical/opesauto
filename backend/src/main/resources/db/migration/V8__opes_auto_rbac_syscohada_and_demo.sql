-- OPES AUTO v1.2.0 RBAC Permission Catalog, Revised SYSCOHADA Merchandise COA & Non-Production Reference Seed (V8)
-- Never deploys production payroll rates without verified legal rule-pack sign-off.

-- 1. Ensure single-legal-entity OPES AUTO organization record exists
INSERT INTO auto_org.organization (
    id, legal_name, trade_name, niu, rccm, address, default_locale, currency, timezone, tax_regime, strict_sale_release_mode
)
VALUES (
    '10000000-0000-0000-0000-000000000001',
    'OPES AUTO PIÈCES & POIDS LOURDS S.A.',
    'OPES AUTO',
    'M092400184721A',
    'RC/DLA/2024/B/0841',
    'Zone Industrielle Bonabéri, Douala, Cameroun',
    'fr-CM',
    'XAF',
    'Africa/Douala',
    'UNCONFIGURED_PENDING_TAX_SIGN_OFF',
    TRUE
)
ON CONFLICT (id) DO NOTHING;

-- 2. Register unverified Cameroon statutory payroll rule-pack gate (fail-closed until certified)
INSERT INTO auto_governance.statutory_rule_pack (
    id, country_code, pack_type, version_tag, effective_from, verification_status, legal_source_ref
)
VALUES (
    '20000000-0000-0000-0000-000000000001',
    'CM',
    'CAMEROON_PAYROLL_CNPS',
    'CM-CNPS-IRPP-PENDING-REVIEW-2026',
    '2026-01-01',
    'UNVERIFIED_BLOCKED',
    'Awaiting accountant & labor-counsel signed CNPS/IRPP/CAC/CFC/FNE statutory pack before live payroll activation.'
)
ON CONFLICT (version_tag) DO NOTHING;

-- 3. Ensure OPES AUTO Role Definitions & Permissions exist in "authorization" (idempotent)
INSERT INTO "authorization".role_definition (role_code, title, entry_route, scope_contract, layout_preset, is_staff)
VALUES
    ('OWNER', 'Owner / Managing Director', '/dashboard', 'HQ_AGGREGATE + APPROVAL_ASSIGNMENT', 'executive', TRUE),
    ('STOCK_MANAGER', 'Network Stock Manager', '/transfers', 'HQ_STOCK_AND_TRANSFERS', 'operations', TRUE),
    ('WAREHOUSE_CLERK', 'Warehouse Clerk', '/dispatch', 'ASSIGNED_WAREHOUSE', 'scan', TRUE),
    ('SHOP_EMPLOYEE', 'Retail Shop Employee', '/pos', 'ASSIGNED_SHOP', 'pos', TRUE)
ON CONFLICT (role_code) DO NOTHING;

INSERT INTO "authorization".permission (code, module_id, page_id, label, http_method, endpoint, risk_tier, maker_checker_required, status)
VALUES
    ('auto.org.read', 'M01', 'M01-AUTO', 'View branches, warehouses, shops and bins', 'GET', '/api/v1/auto/org', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.org.manage', 'M01', 'M01-AUTO', 'Create or update branch/location configuration', 'POST', '/api/v1/auto/org', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.catalog.read', 'M03', 'M03-AUTO', 'Search spare-parts catalog and OEM references', 'GET', '/api/v1/auto/catalog', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.catalog.draft', 'M03', 'M03-AUTO', 'Create draft spare-part or fitment entry', 'POST', '/api/v1/auto/catalog', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.catalog.publish', 'M03', 'M03-AUTO', 'Review and publish spare-part or fitment data', 'POST', '/api/v1/auto/catalog/publish', 'T2_SENSITIVE', TRUE, 'ACTIVE'),
    ('auto.inventory.read-network', 'M05', 'M05-AUTO', 'View stock balances across all branches and locations', 'GET', '/api/v1/auto/inventory/network', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.inventory.read-local', 'M05', 'M05-AUTO', 'View stock balances at assigned physical location', 'GET', '/api/v1/auto/inventory/local', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.transfer.request', 'M06', 'M06-AUTO', 'Submit stock transfer request between locations', 'POST', '/api/v1/auto/transfers', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.transfer.approve', 'M06', 'M06-AUTO', 'Approve transfer and atomically reserve source stock', 'POST', '/api/v1/auto/transfers/approve', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.dispatch.execute', 'M07', 'M07-AUTO', 'Pick, pack and dispatch approved transfer into transit', 'POST', '/api/v1/auto/transfers/dispatch', 'T2_SENSITIVE', FALSE, 'ACTIVE'),
    ('auto.receipt.confirm', 'M07', 'M07-AUTO', 'Confirm independent received good/damaged/missing counts', 'POST', '/api/v1/auto/transfers/receive', 'T2_SENSITIVE', TRUE, 'ACTIVE'),
    ('auto.discrepancy.resolve', 'M07', 'M07-AUTO', 'Approve quarantine/loss resolution for transfer discrepancy', 'POST', '/api/v1/auto/transfers/discrepancy', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.stocktake.count', 'M08', 'M08-AUTO', 'Submit blind physical stock count', 'POST', '/api/v1/auto/stocktakes', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.stocktake.approve', 'M08', 'M08-AUTO', 'Approve stock adjustment and post variance ledger', 'POST', '/api/v1/auto/stocktakes/approve', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.procurement.draft', 'M09', 'M09-AUTO', 'Draft supplier purchase order', 'POST', '/api/v1/auto/procurement/pos', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.procurement.approve', 'M09', 'M09-AUTO', 'Independently approve supplier purchase order', 'POST', '/api/v1/auto/procurement/pos/approve', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.pos.sale', 'M12', 'M12-AUTO', 'Capture retail POS order and payment in open cash shift', 'POST', '/api/v1/auto/commerce/pos', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.release.approve', 'M16', 'M16-AUTO', 'Approve sale stock release under strict pilot policy', 'POST', '/api/v1/auto/commerce/release/approve', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.release.execute', 'M16', 'M16-AUTO', 'Physically release manager-approved sale stock', 'POST', '/api/v1/auto/commerce/release/execute', 'T2_SENSITIVE', FALSE, 'ACTIVE'),
    ('auto.accounting.post', 'M17', 'M17-AUTO', 'Post balanced revised SYSCOHADA journal entry', 'POST', '/api/v1/auto/finance/journals', 'T2_SENSITIVE', FALSE, 'ACTIVE'),
    ('auto.accounting.reverse', 'M17', 'M17-AUTO', 'Post one-time linked SYSCOHADA journal reversal', 'POST', '/api/v1/auto/finance/journals/reverse', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.payroll.finalize', 'M27', 'M27-AUTO', 'Finalize payroll run (blocked without verified rule pack)', 'POST', '/api/v1/auto/hr/payroll/finalize', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.offline.allocate', 'M22', 'M22-AUTO', 'Issue signed exclusive quantity-bound offline stock grant', 'POST', '/api/v1/auto/offline/allocate', 'T2_SENSITIVE', FALSE, 'ACTIVE')
ON CONFLICT (code) DO NOTHING;

-- 4. Explicit WITHHELD rules for Shop Employee (cannot self-approve, adjust, or dispatch)
INSERT INTO "authorization".role_permission (role_code, permission_code, grant_status, context_rule, withheld_reason, policy_version)
VALUES
    ('SHOP_EMPLOYEE', 'auto.transfer.approve', 'WITHHELD', 'DENY_WITHHELD', 'Shop employees may never independently approve stock transfers.', 2),
    ('SHOP_EMPLOYEE', 'auto.stocktake.approve', 'WITHHELD', 'DENY_WITHHELD', 'Shop employees may never independently adjust stock balances.', 2),
    ('SHOP_EMPLOYEE', 'auto.dispatch.execute', 'WITHHELD', 'DENY_WITHHELD', 'Shop employees cannot dispatch stock to another location.', 2),
    ('SHOP_EMPLOYEE', 'auto.release.approve', 'WITHHELD', 'DENY_WITHHELD', 'Strict pilot policy requires independent manager approval for sale stock release.', 2),
    ('SHOP_EMPLOYEE', 'auto.transfer.request', 'CONDITIONAL_ALLOW', 'ASSIGNED_SHOP', NULL, 2),
    ('SHOP_EMPLOYEE', 'auto.receipt.confirm', 'CONDITIONAL_ALLOW', 'DISPATCHER_NE_RECEIVER', NULL, 2),
    ('SHOP_EMPLOYEE', 'auto.inventory.read-local', 'CONDITIONAL_ALLOW', 'ASSIGNED_SHOP', NULL, 2),
    ('STOCK_MANAGER', 'auto.inventory.read-network', 'CONDITIONAL_ALLOW', 'HQ_STOCK', NULL, 2),
    ('STOCK_MANAGER', 'auto.transfer.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL, 2),
    ('STOCK_MANAGER', 'auto.discrepancy.resolve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL, 2),
    ('STOCK_MANAGER', 'auto.stocktake.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL, 2),
    ('STOCK_MANAGER', 'auto.release.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL, 2),
    ('WAREHOUSE_CLERK', 'auto.dispatch.execute', 'CONDITIONAL_ALLOW', 'ASSIGNED_WAREHOUSE', NULL, 2),
    ('WAREHOUSE_CLERK', 'auto.receipt.confirm', 'CONDITIONAL_ALLOW', 'DISPATCHER_NE_RECEIVER', NULL, 2),
    ('WAREHOUSE_CLERK', 'auto.stocktake.count', 'CONDITIONAL_ALLOW', 'ASSIGNED_WAREHOUSE', NULL, 2),
    ('CASHIER', 'auto.pos.sale', 'CONDITIONAL_ALLOW', 'OPEN_CASH_SHIFT', NULL, 2),
    ('CASHIER', 'auto.release.execute', 'CONDITIONAL_ALLOW', 'APPROVED_RELEASE_ONLY', NULL, 2),
    ('ACCOUNTANT', 'auto.accounting.post', 'CONDITIONAL_ALLOW', 'ASSIGNED_LEDGER', NULL, 2),
    ('ACCOUNTANT', 'auto.accounting.reverse', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL, 2),
    ('OWNER', 'auto.inventory.read-network', 'CONDITIONAL_ALLOW', 'HQ_AGGREGATE', NULL, 2),
    ('OWNER', 'auto.transfer.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL, 2),
    ('OWNER', 'auto.release.approve', 'CONDITIONAL_ALLOW', 'MAKER_NE_CHECKER', NULL, 2),
    ('OWNER', 'auto.org.manage', 'CONDITIONAL_ALLOW', 'HQ_AGGREGATE', NULL, 2)
ON CONFLICT DO NOTHING;

-- 5. Revised SYSCOHADA Automotive Merchandise & Inter-Branch Clearing Accounts
-- Note: Tax-rate labels omitted; statutory rates must come from accountant-verified effective-dated rule packs.
INSERT INTO accounting.gl_account (id, code, name, account_type, control_account, status)
VALUES
    ('30000000-0000-0000-0000-000000000185', '185000', 'Comptes de liaison inter-agences (OPES AUTO)', 'ASSET', TRUE, 'ACTIVE'),
    ('30000000-0000-0000-0000-000000000311', '311100', 'Stocks de marchandises — Pièces Auto & Poids Lourds', 'ASSET', TRUE, 'ACTIVE'),
    ('30000000-0000-0000-0000-000000000381', '381000', 'Stocks en cours de route (Transit inter-sites)', 'ASSET', TRUE, 'ACTIVE'),
    ('30000000-0000-0000-0000-000000000391', '391000', 'Dépréciations & Quarantaine des stocks de marchandises', 'ASSET', FALSE, 'ACTIVE'),
    ('30000000-0000-0000-0000-000000000601', '601100', 'Achats de marchandises — Pièces détachées', 'EXPENSE', FALSE, 'ACTIVE'),
    ('30000000-0000-0000-0000-000000000603', '603100', 'Variations des stocks de marchandises (COGS)', 'EXPENSE', FALSE, 'ACTIVE'),
    ('30000000-0000-0000-0000-000000000658', '658200', 'Pertes et manquants de stocks constatés (après validation)', 'EXPENSE', FALSE, 'ACTIVE'),
    ('30000000-0000-0000-0000-000000000701', '701100', 'Ventes de marchandises — Pièces détachées', 'REVENUE', FALSE, 'ACTIVE')
ON CONFLICT (code) DO NOTHING;

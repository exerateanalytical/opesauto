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

-- 3. Register OPES AUTO Permissions in authorization.permission (idempotent)
INSERT INTO authorization.permission (code, module_id, description, risk_tier, maker_checker_required, status)
VALUES
    ('auto.org.read', 'M01', 'View branches, warehouses, shops and bins', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.org.manage', 'M01', 'Create or update branch/location configuration', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.catalog.read', 'M03', 'Search spare-parts catalog and OEM references', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.catalog.draft', 'M03', 'Create draft spare-part or fitment entry', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.catalog.publish', 'M03', 'Review and publish spare-part or fitment data', 'T2_SENSITIVE', TRUE, 'ACTIVE'),
    ('auto.inventory.read-network', 'M05', 'View stock balances across all branches and locations', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.inventory.read-local', 'M05', 'View stock balances at assigned physical location', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.transfer.request', 'M06', 'Submit stock transfer request between locations', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.transfer.approve', 'M06', 'Approve transfer and atomically reserve source stock', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.dispatch.execute', 'M07', 'Pick, pack and dispatch approved transfer into transit', 'T2_SENSITIVE', FALSE, 'ACTIVE'),
    ('auto.receipt.confirm', 'M07', 'Confirm independent received good/damaged/missing counts', 'T2_SENSITIVE', TRUE, 'ACTIVE'),
    ('auto.discrepancy.resolve', 'M07', 'Approve quarantine/loss resolution for transfer discrepancy', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.stocktake.count', 'M08', 'Submit blind physical stock count', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.stocktake.approve', 'M08', 'Approve stock adjustment and post variance ledger', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.procurement.draft', 'M09', 'Draft supplier purchase order', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.procurement.approve', 'M09', 'Independently approve supplier purchase order', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.pos.sale', 'M12', 'Capture retail POS order and payment in open cash shift', 'T1_SCOPED_COMMAND', FALSE, 'ACTIVE'),
    ('auto.release.approve', 'M16', 'Approve sale stock release under strict pilot policy', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.release.execute', 'M16', 'Physically release manager-approved sale stock', 'T2_SENSITIVE', FALSE, 'ACTIVE'),
    ('auto.accounting.post', 'M17', 'Post balanced revised SYSCOHADA journal entry', 'T2_SENSITIVE', FALSE, 'ACTIVE'),
    ('auto.accounting.reverse', 'M17', 'Post one-time linked SYSCOHADA journal reversal', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.payroll.finalize', 'M27', 'Finalize payroll run (blocked without verified rule pack)', 'T3_INDEPENDENT_APPROVAL', TRUE, 'ACTIVE'),
    ('auto.offline.allocate', 'M22', 'Issue signed exclusive quantity-bound offline stock grant', 'T2_SENSITIVE', FALSE, 'ACTIVE')
ON CONFLICT (code) DO NOTHING;

-- 4. Explicit WITHHELD rules for Shop Employee (cannot self-approve, adjust, or dispatch)
INSERT INTO authorization.role_permission (role_code, permission_code, grant_status, withheld_reason, policy_version)
VALUES
    ('SHOP_EMPLOYEE', 'auto.transfer.approve', 'WITHHELD', 'Shop employees may never independently approve stock transfers.', 2),
    ('SHOP_EMPLOYEE', 'auto.stocktake.approve', 'WITHHELD', 'Shop employees may never independently adjust stock balances.', 2),
    ('SHOP_EMPLOYEE', 'auto.dispatch.execute', 'WITHHELD', 'Shop employees cannot dispatch stock to another location.', 2),
    ('SHOP_EMPLOYEE', 'auto.release.approve', 'WITHHELD', 'Strict pilot policy requires independent manager approval for sale stock release.', 2),
    ('SHOP_EMPLOYEE', 'auto.transfer.request', 'CONDITIONAL_ALLOW', NULL, 2),
    ('SHOP_EMPLOYEE', 'auto.receipt.confirm', 'CONDITIONAL_ALLOW', NULL, 2),
    ('SHOP_EMPLOYEE', 'auto.inventory.read-local', 'CONDITIONAL_ALLOW', NULL, 2),
    ('STOCK_MANAGER', 'auto.inventory.read-network', 'CONDITIONAL_ALLOW', NULL, 2),
    ('STOCK_MANAGER', 'auto.transfer.approve', 'CONDITIONAL_ALLOW', NULL, 2),
    ('STOCK_MANAGER', 'auto.discrepancy.resolve', 'CONDITIONAL_ALLOW', NULL, 2),
    ('STOCK_MANAGER', 'auto.stocktake.approve', 'CONDITIONAL_ALLOW', NULL, 2),
    ('STOCK_MANAGER', 'auto.release.approve', 'CONDITIONAL_ALLOW', NULL, 2),
    ('WAREHOUSE_CLERK', 'auto.dispatch.execute', 'CONDITIONAL_ALLOW', NULL, 2),
    ('WAREHOUSE_CLERK', 'auto.receipt.confirm', 'CONDITIONAL_ALLOW', NULL, 2),
    ('WAREHOUSE_CLERK', 'auto.stocktake.count', 'CONDITIONAL_ALLOW', NULL, 2),
    ('CASHIER', 'auto.pos.sale', 'CONDITIONAL_ALLOW', NULL, 2),
    ('CASHIER', 'auto.release.execute', 'CONDITIONAL_ALLOW', NULL, 2),
    ('ACCOUNTANT', 'auto.accounting.post', 'CONDITIONAL_ALLOW', NULL, 2),
    ('ACCOUNTANT', 'auto.accounting.reverse', 'CONDITIONAL_ALLOW', NULL, 2),
    ('OWNER', 'auto.inventory.read-network', 'CONDITIONAL_ALLOW', NULL, 2),
    ('OWNER', 'auto.transfer.approve', 'CONDITIONAL_ALLOW', NULL, 2),
    ('OWNER', 'auto.release.approve', 'CONDITIONAL_ALLOW', NULL, 2),
    ('OWNER', 'auto.org.manage', 'CONDITIONAL_ALLOW', NULL, 2)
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

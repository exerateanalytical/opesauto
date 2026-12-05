// OPES AUTO Acceptance Suite: 31-Module Coverage, 20-Role RBAC Policy Matrix,
// Withheld Precedence, SoD, Offline Gate, Cameroon XAF/Douala Formatting,
// Static Security Hygiene, and Production Backend/Migration/Mobile Artifact Integrity.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {
  evaluateActionPolicy,
  canSeeRestrictedSalary,
  maskPhoneForRole,
  canRoleAccessRoute,
} from '../../src/auth/rbacEngine';
import { formatXaf, formatDoualaDateTime } from '../../src/i18n/translations';
import { OPES_AUTO_MODULES, OPES_AUTO_ROLES } from '../../src/data/opesAutoModules';

// 1. Authoritative OPES AUTO Completeness Counts
assert.equal(OPES_AUTO_MODULES.length, 31, 'Expected exactly 31 OPES AUTO modules (M01..M31)');
assert.equal(OPES_AUTO_ROLES.length, 20, 'Expected exactly 20 OPES AUTO roles');

const internalIds = new Set(OPES_AUTO_MODULES.map((m) => m.internalId));
for (let i = 1; i <= 31; i++) {
  const id = `M${String(i).padStart(2, '0')}`;
  assert.ok(internalIds.has(id), `Missing OPES AUTO module ${id}`);
}

const routes = new Set(OPES_AUTO_MODULES.map((m) => m.route));
assert.equal(routes.size, 31, 'Every OPES AUTO module must map to a unique human-readable route');
for (const mod of OPES_AUTO_MODULES) {
  assert.equal(/\/m\d{2}/i.test(mod.route), false, `Technical module ID leaked into route: ${mod.route}`);
}

// 2. Runtime RBAC & Withheld Precedence across all 20 OPES AUTO roles
let verifiedWithheldCount = 0;
let verifiedAllowCount = 0;

for (const roleProfile of OPES_AUTO_ROLES) {
  for (const withheldPerm of Object.keys(roleProfile.withheldRules)) {
    const res = evaluateActionPolicy({ role: roleProfile.role, permission: withheldPerm, isOffline: false });
    assert.equal(res.allowed, false, `Withheld perm ${withheldPerm} for ${roleProfile.role} must be denied`);
    assert.equal(res.code, 'DENY_WITHHELD');
    verifiedWithheldCount++;
  }
}

for (const [role, perm] of [
  ['STOCK_MANAGER', 'auto.transfer.approve'],
  ['WAREHOUSE_CLERK', 'auto.dispatch.execute'],
  ['SHOP_MANAGER', 'auto.receipt.confirm'],
  ['CASHIER', 'auto.pos.sale'],
  ['ACCOUNTANT', 'auto.accounting.post'],
] as const) {
  const res = evaluateActionPolicy({ role, permission: perm, isOffline: false });
  assert.equal(res.allowed, true, `Expected ${role} to be allowed ${perm} online`);
  assert.equal(res.code, 'ALLOW');
  verifiedAllowCount++;
}

// 3. Client-Critical Security Invariants (SHOP_EMPLOYEE Restrictions, Maker!=Checker SoD, Offline Lock, Field Redaction)
for (const forbiddenForShopEmployee of [
  'auto.transfer.approve',
  'auto.stocktake.approve',
  'auto.dispatch.execute',
  'auto.release.approve',
]) {
  const res = evaluateActionPolicy({
    role: 'SHOP_EMPLOYEE',
    permission: forbiddenForShopEmployee,
    isOffline: false,
  });
  assert.equal(res.allowed, false, `SHOP_EMPLOYEE must never execute ${forbiddenForShopEmployee}`);
  assert.equal(res.code, 'DENY_WITHHELD');
}

const auditorMutation = evaluateActionPolicy({
  role: 'AUDITOR',
  permission: 'auto.accounting.post',
  isOffline: false,
});
assert.equal(auditorMutation.allowed, false);

const offlineTransferApproval = evaluateActionPolicy({
  role: 'STOCK_MANAGER',
  permission: 'auto.transfer.approve',
  isOffline: true,
});
assert.equal(offlineTransferApproval.allowed, false);
assert.equal(offlineTransferApproval.code, 'DENY_OFFLINE_T2_T3');

const selfApproval = evaluateActionPolicy({
  role: 'STOCK_MANAGER',
  permission: 'auto.transfer.approve',
  isOffline: false,
  makerId: 'USR-SAME-01',
  actorId: 'USR-SAME-01',
});
assert.equal(selfApproval.allowed, false);
assert.equal(selfApproval.code, 'DENY_MAKER_CHECKER_SOD');

assert.equal(canRoleAccessRoute('SHOP_EMPLOYEE', '/accounting'), false, 'SHOP_EMPLOYEE must not access /accounting');
assert.equal(canRoleAccessRoute('OWNER', '/dashboard'), true, 'OWNER must access /dashboard');

assert.equal(canSeeRestrictedSalary('SHOP_EMPLOYEE'), false, 'SHOP_EMPLOYEE salary must be redacted');
assert.equal(canSeeRestrictedSalary('HR_MANAGER'), true, 'HR_MANAGER sees salary');
assert.equal(canSeeRestrictedSalary('PAYROLL_OFFICER'), true, 'PAYROLL_OFFICER sees salary');
assert.notEqual(maskPhoneForRole('+237677112233', 'AUDITOR'), '+237677112233');

// 4. Cameroon XAF Integer & Africa/Douala Formatting
const xafFr = formatXaf(7500, 'fr-CM');
assert.ok(xafFr.endsWith('XAF') && !xafFr.includes('.'), `Expected integer XAF formatting, got ${xafFr}`);
const doualaTs = formatDoualaDateTime('2026-12-03T14:00:00Z', 'en-CM');
assert.ok(doualaTs.includes('15:00'), `Expected Africa/Douala UTC+1 offset (15:00), got ${doualaTs}`);

// 5. Static Security, Storage Isolation & Design Hygiene Check across /src
function walkFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else if (/\.(ts|tsx|css)$/.test(entry.name)) results.push(full);
  }
  return results;
}

const srcFiles = walkFiles('src');
for (const file of srcFiles) {
  const content = fs.readFileSync(file, 'utf8');
  assert.equal(content.includes('window.alert('), false, `Forbidden window.alert in ${file}`);
  assert.equal(content.includes('dangerouslySetInnerHTML'), false, `Forbidden raw HTML injection in ${file}`);
  assert.equal(/linear-gradient|radial-gradient|animate-pulse/.test(content), false, `Forbidden gradient/pulse styling in ${file}`);
  assert.equal(/habitere/i.test(content), false, `Forbidden Habitere cross-project artifact in ${file}`);
}

const oidcContent = fs.readFileSync('src/auth/oidcClient.ts', 'utf8');
assert.equal(/\b(localStorage|sessionStorage)\s*\./.test(oidcContent), false, 'OIDC tokens must remain strictly in memory');

const unifiedStoreContent = fs.readFileSync('src/store/ErpUnifiedStore.ts', 'utf8');
assert.equal(/\blocalStorage\s*\./.test(unifiedStoreContent), false, 'Financial/HR store must never persist to localStorage');

// 6. Verify Authoritative OPES AUTO Backend, Flyway, OpenAPI, Mobile & Governance Artifacts Exist
for (const requiredArtifact of [
  'backend/mvnw',
  'backend/src/main/resources/db/migration/V7__opes_auto_core_schema.sql',
  'backend/src/main/resources/db/migration/V8__opes_auto_rbac_syscohada_and_demo.sql',
  'backend/src/main/resources/db/migration/V9__opes_auto_hr_suppliers_replenishment_and_30_employees.sql',
  'backend/src/main/resources/db/migration/V10__enforce_strict_no_negative_stock_and_ledger_immutability.sql',
  'backend/src/main/resources/db/migration/V11__m03_m05_catalog_inventory_constraints_and_views.sql',
  'backend/src/main/resources/db/migration/V__001__init_inventory_m03_m05.sql',
  'backend/src/main/java/com/operator/transport/auto/catalog/model/CatalogEnums.java',
  'backend/src/main/java/com/operator/transport/auto/catalog/model/PartEntity.java',
  'backend/src/main/java/com/operator/transport/auto/catalog/model/PartIdentifierEntity.java',
  'backend/src/main/java/com/operator/transport/auto/catalog/model/VehicleFitmentEntity.java',
  'backend/src/main/java/com/operator/transport/auto/catalog/repository/PartCatalogSpecifications.java',
  'backend/src/main/java/com/operator/transport/auto/catalog/repository/PartRepository.java',
  'backend/src/main/java/com/operator/transport/auto/catalog/repository/PartIdentifierRepository.java',
  'backend/src/main/java/com/operator/transport/auto/catalog/repository/VehicleFitmentRepository.java',
  'backend/src/main/java/com/opesauto/modules/m03_m05/SparePart.java',
  'backend/src/main/java/com/opesauto/modules/m03_m05/Warehouse.java',
  'backend/src/main/java/com/opesauto/modules/m03_m05/Inventory.java',
  'backend/src/main/java/com/opesauto/modules/m03_m05/StockMovement.java',
  'backend/src/main/java/com/opesauto/modules/m03_m05/repository/SparePartRepository.java',
  'backend/src/main/java/com/opesauto/modules/m03_m05/repository/WarehouseRepository.java',
  'backend/src/main/java/com/opesauto/modules/m03_m05/repository/InventoryRepository.java',
  'backend/src/main/java/com/opesauto/modules/m03_m05/repository/StockMovementRepository.java',
  'backend/src/main/java/com/opesauto/modules/m03_m05/service/InventoryDispatchService.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/StockRules.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/model/LocationRefEntity.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/model/StockBucketType.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/model/StockBucketEntity.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/model/StockBalanceEntity.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/model/SkuCostEntity.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/model/StockTransactionEntity.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/model/StockEntryEntity.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/repository/LocationStockPositionProjection.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/repository/InventoryStockSpecifications.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/repository/StockBucketRepository.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/repository/StockBalanceRepository.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/repository/SkuCostRepository.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/repository/StockTransactionRepository.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/repository/StockEntryRepository.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/InventoryTransferService.java',
  'backend/src/main/java/com/operator/transport/auto/inventory/InventoryTransferController.java',
  'backend/src/main/java/com/operator/transport/auto/commerce/AutoCommerceController.java',
  'backend/src/main/java/com/operator/transport/auto/catalog/AutoCatalogAndFitmentController.java',
  'backend/src/main/java/com/operator/transport/auto/procurement/AutoProcurementAndPayablesController.java',
  'backend/src/main/java/com/operator/transport/auto/hr/AutoHrPayrollAndEssController.java',
  'backend/src/main/java/com/operator/transport/auto/finance/AutoTreasuryAssetsBudgetController.java',
  'backend/src/main/java/com/operator/transport/auto/offline/OfflineSyncController.java',
  'backend/src/test/java/com/operator/transport/OpesAutoDomainAndStockRulesTest.java',
  'backend/src/test/java/com/operator/transport/M03M05DomainModelsAndDbInvariantTest.java',
  'backend/src/test/java/com/operator/transport/InventoryDispatchServiceTest.java',
  'backend/src/test/java/com/operator/transport/M05DatabaseNoNegativeStockIT.java',
  'contracts/opes-auto-openapi.yaml',
  'mobile/App.tsx',
  'mobile/src/screens/MobileWorkspaces.tsx',
  'docs/opes-auto/DONOR_PROVENANCE.md',
  'docs/opes-auto/DECISIONS.md',
  'docs/opes-auto/IMPLEMENTATION_STATUS.json',
]) {
  assert.ok(fs.existsSync(requiredArtifact), `Expected OPES AUTO artifact missing: ${requiredArtifact}`);
}

// Verify V10, V11, and V__001 strictly enforce no-negative-stock, field constraints & immutable ledger
const v10Sql = fs.readFileSync(
  'backend/src/main/resources/db/migration/V10__enforce_strict_no_negative_stock_and_ledger_immutability.sql',
  'utf8'
);
assert.ok(v10Sql.includes('chk_stock_balance_non_negative'), 'V10 must define chk_stock_balance_non_negative');
assert.ok(v10Sql.includes('NEGATIVE_STOCK_FORBIDDEN'), 'V10 must define immediate negative-stock trigger');
assert.ok(v10Sql.includes('NEGATIVE_AVAILABLE_STOCK_FORBIDDEN'), 'V10 must define deferred cross-bucket available-stock trigger');
assert.ok(v10Sql.includes('IMMUTABLE_STOCK_LEDGER'), 'V10 must enforce append-only ledger immutability');

const v11Sql = fs.readFileSync(
  'backend/src/main/resources/db/migration/V11__m03_m05_catalog_inventory_constraints_and_views.sql',
  'utf8'
);
assert.ok(v11Sql.includes('chk_part_non_blank_fields'), 'V11 must define field-level CHECK constraints on auto_catalog.part');
assert.ok(v11Sql.includes('v_branch_stock_position'), 'V11 must define cross-branch stock position view');

const v001Sql = fs.readFileSync(
  'backend/src/main/resources/db/migration/V__001__init_inventory_m03_m05.sql',
  'utf8'
);
for (const expectedTable of ['CREATE TABLE IF NOT EXISTS warehouses', 'CREATE TABLE IF NOT EXISTS spare_parts', 'CREATE TABLE IF NOT EXISTS inventory', 'CREATE TABLE IF NOT EXISTS stock_movements']) {
  assert.ok(v001Sql.includes(expectedTable), `V__001 must define ${expectedTable}`);
}
assert.ok(v001Sql.includes('quantity_on_hand >= 0'), 'V__001 must enforce quantity_on_hand >= 0 CHECK constraint');
assert.ok(v001Sql.includes('trg_inventory_enforce_non_negative_stock'), 'V__001 must define SQL trigger preventing negative quantity_on_hand');
assert.ok(v001Sql.includes('trg_stock_movements_enforce_non_negative_balance'), 'V__001 must define BEFORE INSERT trigger validating non-negative inventory on every stock movement');
assert.ok(v001Sql.includes('fk_stock_movements_inventory_part_loc'), 'V__001 must enforce composite FK from stock_movements to inventory(id, part_id, location_id)');
assert.ok(v001Sql.includes('trg_stock_movements_immutable'), 'V__001 must enforce immutable stock_movements trigger');
const m05ItSrc = fs.readFileSync('backend/src/test/java/com/operator/transport/M05DatabaseNoNegativeStockIT.java', 'utf8');
assert.ok(m05ItSrc.includes('m03M05InventoryTriggerRejectsNegativeStockAndEnforcesOptimisticLocking'), 'M05DatabaseNoNegativeStockIT must cover V__001 triggers and @Version optimistic locking');

// Verify @Version optimistic locking on SparePart, Warehouse, Inventory, @ManyToOne on Inventory, and @EntityScan wiring
for (const versionedEntity of [
  'backend/src/main/java/com/opesauto/modules/m03_m05/SparePart.java',
  'backend/src/main/java/com/opesauto/modules/m03_m05/Warehouse.java',
  'backend/src/main/java/com/opesauto/modules/m03_m05/Inventory.java',
]) {
  assert.ok(fs.readFileSync(versionedEntity, 'utf8').includes('@Version'), `${versionedEntity} must declare @Version`);
}
const inventorySrc = fs.readFileSync('backend/src/main/java/com/opesauto/modules/m03_m05/Inventory.java', 'utf8');
assert.ok(inventorySrc.includes('@ManyToOne'), 'Inventory must map SparePart and Warehouse with @ManyToOne');
const dispatchSvc = fs.readFileSync('backend/src/main/java/com/opesauto/modules/m03_m05/service/InventoryDispatchService.java', 'utf8');
assert.ok(dispatchSvc.includes('@Transactional'), 'InventoryDispatchService must define @Transactional boundary');
assert.ok(dispatchSvc.includes('canDispatch('), 'InventoryDispatchService must verify stock availability before dispatch');
const appMain = fs.readFileSync('backend/src/main/java/com/operator/transport/TransportErpApplication.java', 'utf8');
assert.ok(appMain.includes('com.opesauto.modules.m03_m05'), 'TransportErpApplication must scan com.opesauto.modules.m03_m05');

console.log('ALL OPES AUTO RBAC, SECURITY & ARTIFACT ACCEPTANCE TESTS PASSED:', {
  modules: OPES_AUTO_MODULES.length,
  roles: OPES_AUTO_ROLES.length,
  verifiedWithheldCount,
  verifiedAllowCount,
  checkedSourceFiles: srcFiles.length,
});

// Authoritative Acceptance Test Suite: Specification Counts, RBAC Policy Engine,
// Withheld Precedence, SoD, Field Privacy, Offline Gate, and UX-SEC-002 Static Compliance
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { evaluateActionPolicy, canSeeRestrictedSalary, maskPhoneForRole } from '../../src/auth/rbacEngine';
import { formatXaf, formatDoualaDateTime } from '../../src/i18n/translations';
import { SPEC_DATA } from '../../src/data/generatedSpec';

const permCatalog = JSON.parse(fs.readFileSync('contracts/permission-catalog.json', 'utf8'));
const routeManifest = JSON.parse(fs.readFileSync('contracts/route-manifest.json', 'utf8'));
const schemaDict = JSON.parse(fs.readFileSync('contracts/schema-dictionary.json', 'utf8'));

// 1. Authoritative Specification Completeness Counts
assert.equal(SPEC_DATA.modules.length, 45, 'Expected 45 modules');
assert.equal(permCatalog.roles.length, 37, 'Expected 37 role workspaces');
assert.equal(routeManifest.erp_pages.length, 176, 'Expected 176 ERP pages');
assert.equal(routeManifest.public_pages.length, 16, 'Expected 16 public pages');
assert.equal(routeManifest.account_pages.length, 9, 'Expected 9 account pages');
assert.equal(permCatalog.action_grants.length, 793, 'Expected 793 action grants');

const entityCount = (schemaDict.entities || []).length;
assert.equal(entityCount, 255, `Expected 255 PostgreSQL entities, found ${entityCount}`);

const wildcards = permCatalog.action_grants.filter((a: { permission: string }) => a.permission.includes('*'));
assert.equal(wildcards.length, 0, 'Zero wildcard permissions permitted');

// 2. Runtime RBAC & UX-SEC-002 Precedence Verification across all 37 roles
let verifiedWithheldCount = 0;
let verifiedAllowCount = 0;

for (const ws of SPEC_DATA.roleWorkspaces) {
  for (const withheldPerm of ws.withheldActionPermissions) {
    const res = evaluateActionPolicy({ role: ws.role, permission: withheldPerm, isOffline: false });
    assert.equal(res.allowed, false, `Withheld perm ${withheldPerm} for ${ws.role} must be denied`);
    assert.equal(res.code, 'DENY_WITHHELD');
    verifiedWithheldCount++;
  }
  for (const grantedPerm of ws.conditionalActionPermissions.slice(0, 5)) {
    const res = evaluateActionPolicy({ role: ws.role, permission: grantedPerm, isOffline: false });
    assert.equal(res.allowed, true, `Granted perm ${grantedPerm} for ${ws.role} should be allowed online`);
    assert.equal(res.code, 'ALLOW');
    verifiedAllowCount++;
  }
}

// 3. Specific Security Invariants (Maker!=Checker SoD, Offline T2/T3 Lock, Field Redaction)
const dispatcherSuspend = evaluateActionPolicy({
  role: 'DISPATCHER',
  permission: 'routes.m03-p03.suspend',
  isOffline: false,
});
assert.equal(dispatcherSuspend.allowed, false);
assert.equal(dispatcherSuspend.code, 'DENY_WITHHELD');

const auditorMutation = evaluateActionPolicy({
  role: 'AUDITOR',
  permission: 'accounting.m32-p02.post',
  isOffline: false,
});
assert.equal(auditorMutation.allowed, false);

const offlineJournalReconcile = evaluateActionPolicy({
  role: 'ACCOUNTANT',
  permission: 'accounting.m32-p03.reconcile',
  isOffline: true,
});
assert.equal(offlineJournalReconcile.allowed, false);
assert.equal(offlineJournalReconcile.code, 'DENY_OFFLINE_T2_T3');

const selfApproval = evaluateActionPolicy({
  role: 'BRANCH_MANAGER',
  permission: 'cash.m33-p03.approve',
  isOffline: false,
  makerId: 'USER-SAME-01',
  actorId: 'USER-SAME-01',
});
assert.equal(selfApproval.allowed, false);
assert.equal(selfApproval.code, 'DENY_MAKER_CHECKER_SOD');

assert.equal(canSeeRestrictedSalary('HQ_EXEC'), false, 'HQ_EXEC salary must be redacted');
assert.equal(canSeeRestrictedSalary('HR_MANAGER'), true, 'HR_MANAGER sees salary');
assert.equal(canSeeRestrictedSalary('PAYROLL_OFFICER'), true, 'PAYROLL_OFFICER sees salary');
assert.notEqual(maskPhoneForRole('+237677112233', 'PUBLIC'), '+237677112233');

// 4. Cameroon XAF Integer & Africa/Douala Formatting
const xafFr = formatXaf(7500, 'fr-CM');
assert.ok(xafFr.endsWith('XAF') && !xafFr.includes('.'), `Expected integer XAF formatting, got ${xafFr}`);
const doualaTs = formatDoualaDateTime('2026-12-03T14:00:00Z', 'en-CM');
assert.ok(doualaTs.includes('15:00'), `Expected Africa/Douala UTC+1 offset (15:00), got ${doualaTs}`);

// 5. Static Security & UX-SEC-002 Design System Hygiene Check across /src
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

for (const requiredArtifact of [
  'backend/mvnw',
  'edge/mvnw',
  'backend/src/main/java/com/operator/transport/domain/DomainModuleController.java',
  'backend/src/main/java/com/operator/transport/commerce/PaymentWebhookController.java',
  'backend/src/main/java/com/operator/transport/platform/OutboxRelayService.java',
  'backend/src/main/resources/db/migration/V5__outbox_dlq_and_operational_seeds.sql',
  'backend/src/test/java/com/operator/transport/ComprehensiveModuleAndWebhookTest.java',
  'tests/e2e/browser-ui-a11y.playwright.spec.ts',
  'playwright.config.ts',
]) {
  assert.ok(fs.existsSync(requiredArtifact), `Expected artifact missing: ${requiredArtifact}`);
}

console.log('ALL TRANSPORT-ERP ACCEPTANCE TESTS PASSED:', {
  modules: SPEC_DATA.modules.length,
  roles: permCatalog.roles.length,
  erpPages: routeManifest.erp_pages.length,
  publicPages: routeManifest.public_pages.length,
  accountPages: routeManifest.account_pages.length,
  entities: entityCount,
  actionGrants: permCatalog.action_grants.length,
  wildcards: wildcards.length,
  verifiedWithheldCount,
  verifiedAllowCount,
  checkedSourceFiles: srcFiles.length,
});

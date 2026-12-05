import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const uxPath = path.join(root, 'public/assets/aistudio/Transport_ERP_UX_RBAC_Security_Sustainability_Supplement_v1.0_7d5b9a9c.json');
const srsPath = path.join(root, 'public/assets/aistudio/Transport_ERP_Master_Specification_v1.0_b9c27ac6.json');

const ux = JSON.parse(fs.readFileSync(uxPath, 'utf8'));
const srs = JSON.parse(fs.readFileSync(srsPath, 'utf8'));

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

ensureDir(path.join(root, 'contracts'));
ensureDir(path.join(root, 'contracts/events'));
ensureDir(path.join(root, 'backend/src/main/resources/db/migration'));
ensureDir(path.join(root, 'src/data'));
ensureDir(path.join(root, 'docs'));

// 1. Permission Catalog
const permissionCatalog = {
  spec_version: ux.identity.version,
  parent_sha256: ux.identity.parent_sha256,
  model: ux.rbac.model,
  policy_order: ux.rbac.policy_order,
  scope_vocabulary: ux.rbac.scope_vocabulary,
  data_classes: ux.rbac.data_classes,
  separation_of_duties: ux.rbac.separation_of_duties,
  risk_tiers: ux.rbac.risk_tiers,
  approval_defaults: ux.rbac.approval_defaults,
  public_allowlist: ux.rbac.public_allowlist,
  roles: ux.role_workspaces.map(rw => ({
    role: rw.role,
    title: rw.title,
    entry: rw.entry,
    scope_contract: rw.scope_contract,
    layout_preset: rw.layout_preset,
  })),
  page_read_grants: ux.rbac.page_read_grants,
  action_grants: ux.rbac.action_grants,
};
fs.writeFileSync(path.join(root, 'contracts/permission-catalog.json'), JSON.stringify(permissionCatalog, null, 2));

// 2. Route Manifest
const routeManifest = {
  surfaces: ux.application_shell.surfaces,
  navigation_groups: ux.application_shell.navigation_groups,
  erp_pages: ux.page_layout_registry.map(p => ({
    module_id: p.module_id,
    page_id: p.page_id,
    route: p.route,
    title: p.title,
    icon: p.icon,
    pattern: p.pattern,
    read_permission: p.read_permission,
    candidate_roles: p.candidate_roles,
    action_count: (p.actions || []).length,
  })),
  public_pages: ux.public_customer_layout_registry.public_pages,
  account_pages: ux.public_customer_layout_registry.account_pages,
  shared_routes: ux.public_customer_layout_registry.shared_routes,
};
fs.writeFileSync(path.join(root, 'contracts/route-manifest.json'), JSON.stringify(routeManifest, null, 2));

// 3. Schema Dictionary (255 entities across 45 schemas)
const pgTypeMap = {
  text: 'TEXT',
  uuid: 'UUID',
  timestamptz: 'TIMESTAMPTZ',
  enum: 'TEXT',
  numeric: 'NUMERIC(18,2)',
  char3: 'CHAR(3)',
  int: 'INTEGER',
  geography: 'TEXT',
  bool: 'BOOLEAN',
  time: 'TIME',
  date: 'DATE',
  tstzrange: 'TSTZRANGE',
  geometry: 'TEXT',
  jsonb: 'JSONB',
  bigint: 'BIGINT',
  int4range: 'INT4RANGE',
  bytea: 'BYTEA',
};

const schemaDict = {
  postgres_version_target: '18.x / 16+ compatible',
  entities: [],
};
srs.modules.forEach(m => {
  (m.entities || []).forEach(ent => {
    schemaDict.entities.push({
      module_id: m.id,
      schema: ent.schema,
      table: ent.table,
      columns: (ent.columns || []).map(c => ({
        name: c.name,
        logical_type: c.type,
        pg_type: pgTypeMap[c.type] || 'TEXT',
      })),
    });
  });
});
fs.writeFileSync(path.join(root, 'contracts/schema-dictionary.json'), JSON.stringify(schemaDict, null, 2));

// 4. Requirements Traceability Matrix
const traceability = {
  parent_spec: srs.identity.document_id,
  supplement_spec: ux.identity.id,
  parent_sha256: ux.identity.parent_sha256,
  modules: srs.modules.map(m => ({
    id: m.id,
    key: m.key,
    name: m.name,
    roles: m.roles,
    pages: (m.pages || []).map(p => p.id),
    workflows: (m.workflows || []).map(w => w.id),
    entities: (m.entities || []).map(e => `${e.schema}.${e.table}`),
    reports: m.reports || [],
  })),
  roles: ux.role_workspaces.map(r => ({
    role: r.role,
    title: r.title,
    entry: r.entry,
    read_permissions_count: (r.read_permissions || []).length,
    conditional_actions_count: (r.conditional_action_permissions || []).length,
    withheld_actions_count: (r.withheld_action_permissions || []).length,
    acceptance: r.acceptance,
  })),
  acceptance_gates: ux.acceptance_gates,
  end_to_end_flows: srs.end_to_end_flows,
};
fs.writeFileSync(path.join(root, 'contracts/requirements-traceability.json'), JSON.stringify(traceability, null, 2));

// 5. Generate Flyway V1, V2, V3 SQL Migrations
const v1Sql = `-- V1__initial_schema.sql
-- Authoritative Platform, Identity, Authorization, Workspace, Audit & Outbox Schemas
-- Aligned with TRANSPORT-ERP-SRS-001 & TRANSPORT-ERP-UX-SEC-002

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "btree_gist";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE SCHEMA IF NOT EXISTS identity;
CREATE SCHEMA IF NOT EXISTS authorization;
CREATE SCHEMA IF NOT EXISTS workspace;
CREATE SCHEMA IF NOT EXISTS audit;
CREATE SCHEMA IF NOT EXISTS outbox;

-- Identity Principals (Keycloak OIDC mapped; zero plaintext local passwords)
CREATE TABLE identity.principal (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  issuer TEXT NOT NULL,
  subject TEXT NOT NULL,
  username VARCHAR(128) NOT NULL UNIQUE,
  display_name VARCHAR(160) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  identity_type TEXT NOT NULL CHECK (identity_type IN ('STAFF','CUSTOMER','CORPORATE_BOOKER','DEVICE')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED','REVOKED')),
  revocation_version BIGINT NOT NULL DEFAULT 0,
  employee_id UUID,
  customer_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  UNIQUE (issuer, subject)
);

-- Explicit Deny-by-Default Permission Catalog (176 page reads + 793 action grants; no wildcards)
CREATE TABLE authorization.permission (
  code TEXT PRIMARY KEY,
  module_id VARCHAR(16) NOT NULL,
  page_id VARCHAR(32) NOT NULL,
  label TEXT NOT NULL,
  http_method VARCHAR(16) NOT NULL,
  endpoint TEXT NOT NULL,
  risk_tier TEXT NOT NULL,
  maker_checker_required BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','DEPRECATED')),
  CHECK (code NOT LIKE '%*%')
);

CREATE TABLE authorization.role_definition (
  role_code VARCHAR(64) PRIMARY KEY,
  title TEXT NOT NULL,
  entry_route TEXT NOT NULL,
  scope_contract TEXT NOT NULL,
  layout_preset TEXT NOT NULL,
  is_staff BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE authorization.role_permission (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  role_code VARCHAR(64) NOT NULL REFERENCES authorization.role_definition(role_code),
  permission_code TEXT NOT NULL REFERENCES authorization.permission(code),
  grant_status TEXT NOT NULL CHECK (grant_status IN ('CONDITIONAL_ALLOW','WITHHELD')),
  context_rule TEXT NOT NULL,
  withheld_reason TEXT,
  policy_version INTEGER NOT NULL DEFAULT 1,
  approved_by UUID,
  activated_at TIMESTAMPTZ,
  UNIQUE (role_code, permission_code, policy_version)
);

CREATE TABLE authorization.role_assignment (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  principal_id UUID NOT NULL REFERENCES identity.principal(id),
  role_code VARCHAR(64) NOT NULL REFERENCES authorization.role_definition(role_code),
  scope_type TEXT NOT NULL,
  scope_id TEXT NOT NULL,
  permissions_version INTEGER NOT NULL DEFAULT 1,
  valid_from TIMESTAMPTZ NOT NULL,
  valid_to TIMESTAMPTZ,
  status TEXT NOT NULL CHECK (status IN ('PENDING','ACTIVE','SUSPENDED','REVOKED','EXPIRED')),
  delegation_limit_minor BIGINT,
  currency CHAR(3) NOT NULL DEFAULT 'XAF',
  requested_by UUID NOT NULL REFERENCES identity.principal(id),
  approved_by UUID REFERENCES identity.principal(id),
  activated_by UUID REFERENCES identity.principal(id),
  revoked_at TIMESTAMPTZ,
  justification TEXT NOT NULL,
  version BIGINT NOT NULL DEFAULT 0,
  CHECK (requested_by <> approved_by)
);

-- Separation of Duties Immutable Approval Registry
CREATE TABLE authorization.approval (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_service TEXT NOT NULL,
  subject_ref TEXT NOT NULL,
  action_code TEXT NOT NULL REFERENCES authorization.permission(code),
  payload_digest TEXT NOT NULL,
  source_version BIGINT NOT NULL,
  amount_minor BIGINT,
  currency CHAR(3) DEFAULT 'XAF',
  maker_id UUID NOT NULL REFERENCES identity.principal(id),
  checker_id UUID REFERENCES identity.principal(id),
  dual_authorizer_id UUID REFERENCES identity.principal(id),
  status TEXT NOT NULL CHECK (status IN ('PENDING','APPROVED','REJECTED','EXPIRED','CONSUMED')),
  reason TEXT NOT NULL,
  evidence_id UUID,
  approval_policy_revision INTEGER NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  idempotency_key TEXT NOT NULL UNIQUE,
  audit_ref UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  CHECK (checker_id IS NULL OR maker_id <> checker_id),
  CHECK (dual_authorizer_id IS NULL OR (dual_authorizer_id <> maker_id AND dual_authorizer_id <> checker_id))
);

-- Scoped Workflow Task Projection (never authoritative business state)
CREATE TABLE workspace.task (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_service TEXT NOT NULL,
  source_event_id UUID NOT NULL,
  task_type TEXT NOT NULL,
  subject_ref TEXT NOT NULL,
  title TEXT NOT NULL,
  assigned_role VARCHAR(64) NOT NULL REFERENCES authorization.role_definition(role_code),
  scope_type TEXT NOT NULL,
  scope_id TEXT NOT NULL,
  claimed_by UUID REFERENCES identity.principal(id),
  priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('CRITICAL','HIGH','NORMAL','LOW')),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLAIMED','COMPLETED','ESCALATED','CANCELLED')),
  due_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  UNIQUE (owner_service, source_event_id, task_type)
);

CREATE TABLE workspace.preference (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  principal_id UUID NOT NULL REFERENCES identity.principal(id),
  surface TEXT NOT NULL,
  locale VARCHAR(16) NOT NULL DEFAULT 'fr-CM',
  sidebar_collapsed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  UNIQUE (principal_id, surface)
);

-- Append-Only Tamper-Evident Audit Chain
CREATE TABLE audit.event (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  seq_num BIGSERIAL NOT NULL,
  event_key TEXT NOT NULL UNIQUE,
  actor_id UUID,
  acting_role VARCHAR(64),
  scope_type TEXT,
  scope_id TEXT,
  command_code TEXT NOT NULL,
  subject_ref TEXT,
  decision TEXT NOT NULL CHECK (decision IN ('ALLOW','DENY','CONTAINMENT')),
  reason_code TEXT NOT NULL,
  correlation_id UUID NOT NULL,
  policy_revision INTEGER NOT NULL,
  payload_digest TEXT NOT NULL,
  previous_digest TEXT NOT NULL,
  checkpoint_digest TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

CREATE TABLE outbox.event_outbox (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  aggregate_type TEXT NOT NULL,
  aggregate_id UUID NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);

CREATE TABLE outbox.idempotency_record (
  idempotency_key TEXT PRIMARY KEY,
  actor_id UUID NOT NULL,
  role_code VARCHAR(64) NOT NULL,
  scope_id TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  response_status INTEGER NOT NULL,
  response_body JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()
);
`;
fs.writeFileSync(path.join(root, 'backend/src/main/resources/db/migration/V1__initial_schema.sql'), v1Sql);

// Generate V2__domain_schemas_and_constraints.sql from all 255 SRS entities + seat exclusion constraint + RLS
const uniqueSchemas = [...new Set(schemaDict.entities.map(e => e.schema))];
let v2Sql = `-- V2__domain_schemas_and_constraints.sql
-- All 45 Bounded-Context Domain Schemas, 255 Normalized Entities, GIST Seat Exclusion Constraint & RLS Policies

`;
uniqueSchemas.forEach(s => {
  v2Sql += `CREATE SCHEMA IF NOT EXISTS ${s};\n`;
});
v2Sql += `\n`;

const seenTables = new Set();
schemaDict.entities.forEach(ent => {
  const fqn = `${ent.schema}.${ent.table}`;
  if (seenTables.has(fqn)) return;
  seenTables.add(fqn);

  // Special handling for seats.seat_claim using exact normative starter
  if (fqn === 'seats.seat_claim') {
    return; // emitted explicitly after trip_seat
  }

  const colDefs = [
    `id UUID PRIMARY KEY DEFAULT uuid_generate_v4()`,
  ];
  const seenCols = new Set(['id', 'created_at', 'updated_at', 'version']);
  ent.columns.forEach(col => {
    const colName = col.name.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
    if (seenCols.has(colName)) return;
    seenCols.add(colName);
    colDefs.push(`${colName} ${col.pg_type}`);
  });
  colDefs.push(`version BIGINT NOT NULL DEFAULT 0`);
  colDefs.push(`created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()`);
  colDefs.push(`updated_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp()`);

  v2Sql += `-- Module ${ent.module_id}\nCREATE TABLE IF NOT EXISTS ${fqn} (\n  ${colDefs.join(',\n  ')}\n);\n\n`;
});

// Add exact seats.seat_claim with btree_gist nonoverlap exclusion constraint per SRS-001
v2Sql += `-- Authoritative Concurrency-Critical Seat Claim Constraint (SRS-001)
ALTER TABLE IF EXISTS seats.trip_seat ADD COLUMN IF NOT EXISTS trip_id UUID;
ALTER TABLE IF EXISTS seats.trip_seat ADD CONSTRAINT trip_seat_trip_id_uq UNIQUE (trip_id, id);

CREATE TABLE IF NOT EXISTS seats.seat_claim (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trip_id UUID NOT NULL,
  trip_seat_id UUID NOT NULL,
  segment INT4RANGE NOT NULL,
  claim_type TEXT NOT NULL CHECK (claim_type IN ('BOOKING','OFFLINE_LEASE','BLOCK')),
  state TEXT NOT NULL CHECK (state IN ('HELD','PAYMENT_PENDING','CONFIRMED','CONSUMED','LEASED','BLOCKED','EXPIRED','RELEASED')),
  booking_leg_id UUID,
  lease_id UUID,
  expires_at TIMESTAMPTZ,
  version BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT transaction_timestamp(),
  CONSTRAINT seat_claim_trip_seat_fk FOREIGN KEY (trip_id, trip_seat_id) REFERENCES seats.trip_seat(trip_id, id),
  CONSTRAINT seat_claim_valid_segment CHECK (NOT isempty(segment) AND NOT lower_inf(segment) AND NOT upper_inf(segment) AND lower(segment) >= 0 AND lower_inc(segment) AND NOT upper_inc(segment)),
  CONSTRAINT seat_claim_hold_expiry CHECK (state NOT IN ('HELD','PAYMENT_PENDING') OR expires_at IS NOT NULL),
  CONSTRAINT seat_claim_source CHECK (
    (claim_type = 'BOOKING' AND booking_leg_id IS NOT NULL AND lease_id IS NULL)
    OR (claim_type = 'OFFLINE_LEASE' AND lease_id IS NOT NULL AND booking_leg_id IS NULL)
    OR (claim_type = 'BLOCK' AND booking_leg_id IS NULL AND lease_id IS NULL)
  ),
  CONSTRAINT seat_claim_nonoverlap EXCLUDE USING gist (trip_id WITH =, trip_seat_id WITH =, segment WITH &&)
    WHERE (state IN ('HELD','PAYMENT_PENDING','CONFIRMED','CONSUMED','LEASED','BLOCKED'))
);

CREATE UNIQUE INDEX IF NOT EXISTS seat_claim_active_leg_uq ON seats.seat_claim(booking_leg_id)
  WHERE booking_leg_id IS NOT NULL AND state IN ('HELD','PAYMENT_PENDING','CONFIRMED','CONSUMED');
CREATE INDEX IF NOT EXISTS seat_claim_expiry_idx ON seats.seat_claim(expires_at)
  WHERE state IN ('HELD','PAYMENT_PENDING');

-- Defense-in-Depth PostgreSQL Row-Level Security (RLS) on Branch-Scoped Tables
ALTER TABLE cash.cash_shift ENABLE ROW LEVEL SECURITY;
ALTER TABLE cash.cash_shift FORCE ROW LEVEL SECURITY;
CREATE POLICY cash_shift_branch_isolation ON cash.cash_shift
  USING (
    current_setting('app.acting_role', true) IN ('FINANCE_MANAGER','AUDITOR','HQ_EXEC')
    OR branch_id::text = current_setting('app.branch_id', true)
  );
`;
fs.writeFileSync(path.join(root, 'backend/src/main/resources/db/migration/V2__domain_schemas_and_constraints.sql'), v2Sql);

// Generate V3__seed_rbac_catalog_and_demo.sql (37 roles + 176 page reads + 793 actions + withheld checks)
const escSql = (s) => String(s ?? '').replace(/'/g, "''");

let v3Sql = `-- V3__seed_rbac_catalog_and_demo.sql
-- Exact 37 Role Definitions, 176 Page Read Grants, 793 Action Grants (strict UX-SEC-002 withheld filtering)

INSERT INTO authorization.role_definition (role_code, title, entry_route, scope_contract, layout_preset, is_staff) VALUES
${ux.role_workspaces.map(r => `('${escSql(r.role)}', '${escSql(r.title)}', '${escSql(r.entry)}', '${escSql(r.scope_contract)}', '${escSql(r.layout_preset)}', ${!['CUSTOMER','PUBLIC'].includes(r.role)})`).join(',\n')}
ON CONFLICT (role_code) DO NOTHING;

INSERT INTO authorization.permission (code, module_id, page_id, label, http_method, endpoint, risk_tier, maker_checker_required) VALUES
`;
const permRows = [];
ux.rbac.page_read_grants.forEach(pg => {
  const modId = pg.page_id.split('-')[0];
  permRows.push(`('${escSql(pg.permission)}', '${escSql(modId)}', '${escSql(pg.page_id)}', 'Read page ${escSql(pg.page_id)}', 'GET', '/api/v1/${escSql(pg.page_id.toLowerCase())}', 'T1_SCOPED_READ_OR_SAFE_QUERY', FALSE)`);
});
ux.rbac.action_grants.forEach(ag => {
  const modId = ag.page.split('-')[0];
  permRows.push(`('${escSql(ag.permission)}', '${escSql(modId)}', '${escSql(ag.page)}', '${escSql(ag.label)}', '${escSql(ag.method)}', '${escSql(ag.endpoint)}', '${escSql(ag.risk)}', ${Boolean(ag.parent_maker_checker)})`);
});
v3Sql += permRows.join(',\n') + `\nON CONFLICT (code) DO NOTHING;\n\n`;

v3Sql += `-- Role-Permission Matrix (Conditional Allow vs Explicitly Withheld; zero wildcard grants)\nINSERT INTO authorization.role_permission (role_code, permission_code, grant_status, context_rule, withheld_reason) VALUES\n`;
const rpRows = [];
const seenRp = new Set();
ux.rbac.page_read_grants.forEach(pg => {
  (pg.candidate_roles || []).forEach(role => {
    const key = `${role}::${pg.permission}`;
    if (seenRp.has(key)) return;
    seenRp.add(key);
    rpRows.push(`('${escSql(role)}', '${escSql(pg.permission)}', 'CONDITIONAL_ALLOW', '${escSql(pg.condition)}', NULL)`);
  });
});
ux.rbac.action_grants.forEach(ag => {
  (ag.conditional_allow || []).forEach(ca => {
    const key = `${ca.role}::${ag.permission}`;
    if (seenRp.has(key)) return;
    seenRp.add(key);
    rpRows.push(`('${escSql(ca.role)}', '${escSql(ag.permission)}', 'CONDITIONAL_ALLOW', '${escSql(ca.context)}', NULL)`);
  });
  (ag.withheld || []).forEach(w => {
    const key = `${w.role}::${ag.permission}`;
    if (seenRp.has(key)) return;
    seenRp.add(key);
    rpRows.push(`('${escSql(w.role)}', '${escSql(ag.permission)}', 'WITHHELD', 'DENY_BY_SUPPLEMENT', '${escSql(w.reason)}')`);
  });
});
v3Sql += rpRows.join(',\n') + `\nON CONFLICT (role_code, permission_code, policy_version) DO NOTHING;\n`;
fs.writeFileSync(path.join(root, 'backend/src/main/resources/db/migration/V3__seed_rbac_catalog_and_demo.sql'), v3Sql);

// 6. Generate /src/data/generatedSpec.ts (complete machine-verified frontend specification registry)
const frontendSpec = {
  identity: ux.identity,
  parentIdentity: srs.identity,
  navigationGroups: ux.application_shell.navigation_groups,
  surfaces: ux.application_shell.surfaces,
  modules: srs.modules.map(m => ({
    id: m.id,
    key: m.key,
    name: m.name,
    icon: m.icon,
    scope: m.scope,
    roles: m.roles,
    businessDependencies: m.business_dependencies || [],
    reports: m.reports || [],
    workflows: m.workflows || [],
    entityCount: (m.entities || []).length,
    entities: (m.entities || []).map(e => ({ schema: e.schema, table: e.table, columns: (e.columns || []).map(c => c.name) })),
  })),
  pages: ux.page_layout_registry.map(p => ({
    moduleId: p.module_id,
    pageId: p.page_id,
    route: p.route,
    title: p.title,
    icon: p.icon,
    pattern: p.pattern,
    domainOverride: p.domain_override,
    readPermission: p.read_permission,
    candidateRoles: p.candidate_roles,
    fields: (p.fields_from_parent || []).map(f => ({
      label: f.label,
      fieldKey: f.field_key,
      uiTypeHint: f.ui_type_hint,
    })),
    actions: (p.actions || []).map(a => ({
      label: a.label,
      permission: a.permission,
      endpoint: a.endpoint,
      method: a.method,
    })),
  })),
  publicPages: ux.public_customer_layout_registry.public_pages,
  accountPages: ux.public_customer_layout_registry.account_pages,
  sharedRoutes: ux.public_customer_layout_registry.shared_routes,
  roleWorkspaces: ux.role_workspaces.map(r => ({
    role: r.role,
    title: r.title,
    parentScope: r.parent_scope,
    scopeContract: r.scope_contract,
    entry: r.entry,
    layoutPreset: r.layout_preset,
    quickActions: r.quick_actions || [],
    urgentQueue: r.urgent_queue,
    kpiCards: r.kpi_cards || [],
    workflow: r.workflow || [],
    denyExamples: r.deny_examples,
    readPermissions: r.read_permissions || [],
    conditionalActionPermissions: r.conditional_action_permissions || [],
    withheldActionPermissions: r.withheld_action_permissions || [],
    crossRoleHandoff: r.cross_role_handoff,
    acceptance: r.acceptance || [],
  })),
  actionGrantsByPerm: Object.fromEntries(
    ux.rbac.action_grants.map(ag => [
      ag.permission,
      {
        permission: ag.permission,
        page: ag.page,
        label: ag.label,
        method: ag.method,
        endpoint: ag.endpoint,
        risk: ag.risk,
        makerChecker: ag.parent_maker_checker,
        withheldRoles: (ag.withheld || []).map(w => ({ role: w.role, reason: w.reason })),
      },
    ])
  ),
  separationOfDuties: ux.rbac.separation_of_duties,
  endToEndFlows: srs.end_to_end_flows,
  accountingPostingMatrix: srs.accounting_posting_matrix,
  sustainabilityMetrics: ux.sustainability.environmental_transport_metrics,
};

const tsOutput = `// AUTO-GENERATED FROM AUTHORITATIVE TRANSPORT-ERP-SRS-001 & TRANSPORT-ERP-UX-SEC-002 JSON SPECS
// Do not edit manually; regenerate via scripts/build-spec-artifacts.mjs

export const SPEC_DATA = ${JSON.stringify(frontendSpec)} as const;
`;
fs.writeFileSync(path.join(root, 'src/data/generatedSpec.ts'), tsOutput);

console.log('Generated:', {
  modules: frontendSpec.modules.length,
  pages: frontendSpec.pages.length,
  publicPages: frontendSpec.publicPages.length,
  accountPages: frontendSpec.accountPages.length,
  roles: frontendSpec.roleWorkspaces.length,
  actionGrants: Object.keys(frontendSpec.actionGrantsByPerm).length,
  entities: schemaDict.entities.length,
  rolePermissionRows: rpRows.length,
});

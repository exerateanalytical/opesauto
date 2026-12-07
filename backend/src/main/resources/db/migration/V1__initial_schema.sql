-- V1__initial_schema.sql
-- Authoritative Platform, Identity, Authorization, Workspace, Audit & Outbox Schemas
-- Aligned with TRANSPORT-ERP-SRS-001 & TRANSPORT-ERP-UX-SEC-002

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "btree_gist";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE SCHEMA IF NOT EXISTS identity;
CREATE SCHEMA IF NOT EXISTS "authorization";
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
CREATE TABLE "authorization".permission (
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

CREATE TABLE "authorization".role_definition (
  role_code VARCHAR(64) PRIMARY KEY,
  title TEXT NOT NULL,
  entry_route TEXT NOT NULL,
  scope_contract TEXT NOT NULL,
  layout_preset TEXT NOT NULL,
  is_staff BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE "authorization".role_permission (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  role_code VARCHAR(64) NOT NULL REFERENCES "authorization".role_definition(role_code),
  permission_code TEXT NOT NULL REFERENCES "authorization".permission(code),
  grant_status TEXT NOT NULL CHECK (grant_status IN ('CONDITIONAL_ALLOW','WITHHELD')),
  context_rule TEXT NOT NULL,
  withheld_reason TEXT,
  policy_version INTEGER NOT NULL DEFAULT 1,
  approved_by UUID,
  activated_at TIMESTAMPTZ,
  UNIQUE (role_code, permission_code, policy_version)
);

CREATE TABLE "authorization".role_assignment (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  principal_id UUID NOT NULL REFERENCES identity.principal(id),
  role_code VARCHAR(64) NOT NULL REFERENCES "authorization".role_definition(role_code),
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
CREATE TABLE "authorization".approval (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_service TEXT NOT NULL,
  subject_ref TEXT NOT NULL,
  action_code TEXT NOT NULL REFERENCES "authorization".permission(code),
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
  assigned_role VARCHAR(64) NOT NULL REFERENCES "authorization".role_definition(role_code),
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

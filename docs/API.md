# Transport ERP API Documentation (v1.0.0)

Authoritative REST API served by the **Java 21 + Spring Boot 3.4** modular monolith backed by **PostgreSQL 16**.  
Machine-readable schemas: `contracts/openapi.yaml` (OpenAPI 3.1.0) and `contracts/events/asyncapi.yaml` (AsyncAPI 3.0.0).

## Authentication & Fail-Closed Security Rules
- All endpoints under `/api/v1/**` (except `/api/v1/public/**` and `/actuator/health`) require a verified **OIDC/JWT Bearer token**.
- Server derives `ActorContext` (principal ID, active role, assigned branch/self scope, MFA verification, policy revision) exclusively from validated JWT + active rows in `authorization.role_assignment`. Client headers or query params are never trusted for role or branch privileges.
- All errors return **RFC 9457 ProblemDetails** (`type`, `title`, `status`, `code`, `correlationId`, `detail`, `fieldErrors`). No stack traces.

## Implemented Endpoints Summary

| Domain | Method & Path | Controller | Invariant Enforced |
|---|---|---|---|
| **Universal Shell** | `GET /api/v1/workspace/context` | `WorkspaceController` | Active JWT + PostgreSQL role assignment resolution |
| **Role Switch** | `POST /api/v1/workspace/context/switch` | `WorkspaceController` | Never merges privileges; switches single active role & clears cache |
| **Navigation** | `GET /api/v1/workspace/navigation` | `WorkspaceController` | Filtered against explicit `.read` grants in `authorization.role_permission` |
| **Tasks / Queue** | `GET /api/v1/workspace/tasks`, `POST /api/v1/workspace/tasks/{id}/claim` | `WorkspaceController` | Optimistic CAS claim using `If-Match` version check (`409` on race) |
| **Seat Holds** | `POST /api/v1/reservations/holds` | `CommerceController` | PostgreSQL `btree_gist` `int4range` exclusion (`23P01` -> `409 SEAT_UNAVAILABLE`) + `Idempotency-Key` |
| **Mobile Payments** | `POST /api/v1/payments/initiate` | `CommerceController` | MTN MoMo / Orange Money fail-closed (`503 SERVICE_UNAVAILABLE` when unconfigured) |
| **T3 Approvals** | `POST /api/v1/approvals`, `POST /api/v1/approvals/{id}/decide` | `ApprovalController` | Separation of Duties (`maker_id <> checker_id`) + immutable SHA-256 payload digest |
| **SYSCOHADA Ledger** | `POST /api/v1/accounting/journals/post` | `FinanceController` | Integer XAF Debit == Credit + `ACTIVE` accountant-approved chart check |
| **Blind Cash Close** | `POST /api/v1/cash/shifts/{shiftId}/blind-count` | `FinanceController` | Expected drawer cash masked prior to blind count submission |
| **Public Catalog / Track** | `GET /api/v1/public/catalog/corridors`, `GET /api/v1/public/parcels/{waybill}` | `OperationsAndGovernanceController` | Company-only corridors + redacted phone/PII projection (`PUBLIC`) |
| **HR Compensation** | `GET /api/v1/hr/employees/summary` | `OperationsAndGovernanceController` | Field-level salary redaction (`HQ_EXEC` redacted; `HR_MANAGER`/`PAYROLL_OFFICER` unmasked) |
| **Audit & CO2** | `GET /api/v1/audit/events`, `GET /api/v1/governance/sustainability` | `OperationsAndGovernanceController` | Tamper-evident SHA-256 linked audit chain & `gCO2e/pkm` computation |

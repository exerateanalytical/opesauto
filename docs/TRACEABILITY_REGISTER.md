# Requirements Traceability & Implementation Phase Register

Authoritative Specs: `TRANSPORT-ERP-SRS-001` & `TRANSPORT-ERP-UX-SEC-002` (Excludes `HABITERE-LEGACY-PARITY-IMPLEMENTATION-v1.1`)  
Note: Sandbox preview environment runs Node/Vite only (`java`, `psql`, `docker`, and Chromium binary are absent). Java 21 / Testcontainers verification (`./mvnw verify` in `backend/` and `edge/`) and Playwright Chromium execution require external CI/developer runtime and are marked transparently without fabrication.

## Delivery Phases (SRS-001 §14)

| Phase | Scope | Implementation Artifacts | Verification & Evidence Status |
|---|---|---|---|
| **P0** | Repo setup, CI/contracts, design tokens, OIDC PKCE, scope, SoD approval, audit/outbox DLQ, Maven wrappers | `contracts/*`, `V1__initial_schema.sql`, `V5__outbox_dlq_and_operational_seeds.sql`, `SecurityConfig.java`, `PolicyDecisionEngine.java`, `ApprovalService.java`, `AuditChainService.java`, `OutboxRelayService.java`, `backend/mvnw`, `edge/mvnw`, `src/auth/oidcClient.ts`, `UniversalAppShell.tsx` | **FRONTEND VERIFIED** (`tsc`, `vite build`, `rbac-and-accessibility.spec.ts`); **BACKEND PENDING JVM** (`RbacAndSecurityTest.java`, `ArchitectureBoundariesTest.java`) |
| **P1** | All 45 modules / 255 PostgreSQL entities generic & domain SQL endpoints, Routes/Trips/Seats/Ticketing (`M03–M12`), Safety gates (`M22/M23`), SYSCOHADA GL/Journals & Blind Cash (`M32/M33`), Agency POS & Public Portal | `V2` (with `cash_shift.branch_id` fix), `V4` (`branches.branch.kind` & `gl_account` fix), `V5`, `DomainEntityRegistry.java`, `DomainModuleController.java`, `HoldBookingHandler.java`, `CommerceController.java`, `FinanceController.java`, `AccountingPostingService.java`, `AgencyPosSurface`, `PublicWebAndCustomerSurface` | **FRONTEND VERIFIED**; **BACKEND PENDING JVM** (`DomainServicesAndSodTest.java`, `ComprehensiveModuleAndWebhookTest.java`) |
| **P2** | Parcels & Logistics (`M16–M20`) SQL & custody persistence, Fleet/Maintenance/Workshop/Stock/Fuel (`M21, M24–M28`), Edge offline lease validator | `V2`, `V5`, `EdgeLeaseValidator.java`, `OperationsAndGovernanceController.java`, `ModulePageRenderer.tsx`, `FieldRoleSurface` | **FRONTEND VERIFIED**; **BACKEND/EDGE PENDING JVM** |
| **P3** | Passes/Loyalty/Corporate (`M13–M15`), HR/Attendance/Payroll (`M29–M31`), Treasury/Expenses/Assets/Budget (`M34–M39`), CRM/Support/Comms (`M40–M42`), Fail-closed MTN MoMo / Orange Money OAuth + HMAC-SHA256 webhooks | `FieldProjectionService.java`, `PaymentGatewayAdapter.java` (OAuth + HTTPS SSRF guard + constant-time HMAC), `PaymentWebhookController.java`, `ModulePageRenderer.tsx` (bespoke panels for M12–M15, M18–M21, M22–M28, M38–M42) | **FRONTEND VERIFIED** (`HQ_EXEC` salary redaction + `503` PSP guard); **PSP LIVE CALLS FAIL CLOSED (503)** without operator secrets |
| **P4** | Executive & Sustainability Dashboards (`M01, M44`), Expo Native Mobile App (Camera QR + OIDC PKCE + SecureStore T1 Queue), Full 37-Role Workspaces, Playwright + axe-core WCAG 2.1 AA tests, Docker & Runbooks | `SustainabilityMetricsService.java`, `RoleWorkspaceView.tsx` (37 roles), `/mobile/*`, `tests/e2e/browser-ui-a11y.playwright.spec.ts`, `playwright.config.ts`, `/infra/compose.dev.yml`, `docs/*` | **FRONTEND & MOBILE TYPECHECK VERIFIED** (`mobile run typecheck`, `tsc`, `vite build`, `tsx rbac-and-accessibility`); **PLAYWRIGHT/JVM PENDING EXTERNAL RUNTIME** |

## Specification Coverage Counts (Verified by `tests/e2e/rbac-and-accessibility.spec.ts`)
- **Modules:** 45 / 45 (`M01`–`M45`)
- **ERP Pages:** 176 / 176 (plus 16 Public Web pages & 9 Customer Account routes)
- **Roles:** 37 / 37 individualized workspaces (`withheld` overrides `candidate` grants)
- **Permissions:** 969 explicit permissions (176 read + 793 action grants, `0` wildcards, 2,149 role mappings)
- **PostgreSQL Entities:** 255 domain entities across 45 module schemas + 5 platform schemas

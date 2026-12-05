# OPES AUTO — Donor Provenance Register

## Donor Snapshot Baseline
- **Donor Repository**: `exerateanalytical/Opes-Transport` (read-only import; never connected as an upstream push remote)
- **Initial Pinned Commit**: `86f1e1af98cbb816f36dead29a1ff557b85c9c9c` (144 tracked files verified)
- **Incremental Donor Update**: `ac19e2de09f4ab5df30284b3ba23664b99ab57fb` (`src/components/analytics/DashboardSummary.tsx`, blob SHA `b720be66388a0c0e6ea69f4ccd3e03dd05e80a4f`)
- **Functional Specification Authority**: `OPES-AUTO-SRS-001 v1.2.0` (`docs/opes-auto/specifications/OPES_AUTO_SRS_001_v1.2.0.json`, SHA-256 `8eaeaf3681cbe0e3ff27cf1d498ac324dec7fa3b3be214715160ffc595f3738c`)
- **Phase 1 Stock-Rule Reference**: `docs/opes-auto/reference/phase1/StockRules.java.txt` adapted into `backend/src/main/java/com/operator/transport/auto/inventory/StockRules.java` and mirrored in `src/store/OpesAutoEngine.ts`

## Retained & Hardened Donor Components (In-Place)
| Donor Path | OPES AUTO Role | Key Adaptations Applied |
|---|---|---|
| `backend/.../authorization/PolicyDecisionEngine.java` | M02 Identity & Access | Preserved 7-step fail-closed engine; added strict branch/location rejection and AUTO role/permission alignment |
| `backend/.../authorization/ActorContextResolver.java`, `ApprovalService.java`, `AuditChainService.java`, `IdempotencyService.java` | M02 / M21 Platform | Preserved server actor resolution, maker-checker approvals, SHA-256 audit chain, and idempotency ledger |
| `backend/.../finance/AccountingPostingService.java` & `FinanceController.java` | M17 SYSCOHADA Accounting | Hardened branch validation (rejects invalid/unauthorized branch overrides instead of falling back to actor branch); enforced one-time linked reversals and unique source event keys |
| `backend/.../domain/DomainModuleController.java` | M24 Platform Guardrail | Closed generic CRUD bypass for protected inventory, finance, approval, and payroll schemas |
| `backend/src/main/resources/db/migration/V1..V6` | Shared Schema History | Preserved intact without rewriting migration history; extended additively via `V7__opes_auto_core_schema.sql` and `V8__opes_auto_rbac_syscohada_and_demo.sql` |
| `src/components/accounting/*` (SYSCOHADA Suite, General Ledger, Period Closing, Tax Reconciliation, Bank Reconciliation, Recurring Transactions, Fixed Assets, Budget Planner, Audit Trail, Document Center) | M17 / M29 / M30 / M31 | Retained working double-entry, fixed assets, budgets, treasury, and document engines; re-anchored data to OPES AUTO spare-parts branches, merchandise COA, and zero localStorage authority |
| `src/components/hr/HrCnpsSuite.tsx` & `src/components/surfaces/EmployeePortalWorkspace.tsx` | M25–M28 HR & Payroll | Retained directory, attendance, leave, lifecycle, and employee self-service; added explicit statutory rule-pack gate blocking unverified Cameroon payroll finalization and replaced transport job titles/rosters with automotive branch staff |
| `src/components/shell/UniversalAppShell.tsx`, `src/components/ui/SharedPrimitives.tsx`, `src/i18n/translations.ts` | Shared Shell & i18n | Adapted in place to OPES AUTO tokens (`#172B3E`, `#0F766E`, `#F4F6F8`, `Inter`), 31-module human-readable navigation, 20 AUTO roles, FR/EN default `fr-CM`, and visible `DEMO / NOT CONNECTED` preview banner |
| `mobile/*` | M22 Expo Native App | Adapted in place to OPES AUTO task-first mobile operations (SKU barcode scan, warehouse pick/dispatch, shop receipt confirmation, blind stock count, counter lookup, employee self-service, signed offline grant sync) |

## Retired Transport-Only Artifacts
- Duplicate legacy transport demo backend under `app/applet/backend/src/main/java/com/transport/erp/...` (removed)
- Transport coach/cabin marketing imagery (`src/assets/images/hero_vip_coach_*.jpg`, `vip_cabin_interior_*.jpg`, `tech_dispatch_hub_*.jpg`) (removed)
- Transport booking, passenger ticketing, seat lease, corridor, parcel waybill, and bus crew routes/surfaces retired from the active OPES AUTO application shell and RBAC catalog.

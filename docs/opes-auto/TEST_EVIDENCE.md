# OPES AUTO — Test & Verification Evidence Register

**Generated (UTC):** `2026-12-05T18:25:00Z`
**Environment:** AI Studio Web Sandbox (`node v22.23.5`, `npm 10.9.9`; no `java`, `mvn`, `psql`, `docker`, Chromium Playwright binaries, or native Android/iOS Expo build toolchains installed).

> **Evidence Integrity Policy (AGENTS.md §7):** Web preview compilation and Node/TypeScript unit checks do **not** prove Spring Boot runtime execution, PostgreSQL Flyway migration/concurrency safety, or Expo native device builds. Every unexecuted gate is listed explicitly below as `BLOCKED_ENVIRONMENT` or `BLOCKED_GOVERNANCE`.

---

## 1. Executed Checks & Actual Results

| Check | Exact Command | Result | Summary |
|---|---|---|---|
| TypeScript Strict Typecheck | `npm run lint` (`tsc --noEmit`) | **PASS** (exit 0) | 0 TypeScript errors across `src/` and `tests/`. |
| Vite Production Bundle | `npm run build` (`vite build`) | **PASS** (exit 0) | Clean production SPA bundle compiled. |
| Stock Conservation (10,000 cases), SoD, M09–M19 Commerce/AP/Returns/Replenishment, 30 Staff & SYSCOHADA Parity | `npx tsx tests/unit/opesAutoStockRules.spec.ts` | **PASS** (exit 0) | Verified 10,000 randomized 6-bucket conservation iterations, 3 branches / 5 warehouses / 3 shops / 2,000 enriched SKUs / 30 synthetic employees / 6 suppliers / 6 departments, `SHOP_EMPLOYEE` `DENY_WITHHELD`, Maker≠Checker & Dispatcher≠Receiver SoD, strict per-sale manager approval release, Mobile Money `DENY_PSP_UNCONFIGURED`, `M11` below-cost/discount-cap guard & quote conversion, `M13` AR settlement, `M14` return cap & credit-note reversal, `M18` 3-way AP match & payment, `M19` replenishment routing, zero inter-branch transfer profit, and `0 XAF` Trial Balance / Bilan variance. |
| 31-Module, 20-Role RBAC, Static Hygiene & Artifact Integrity | `npx tsx tests/e2e/rbac-and-accessibility.spec.ts` | **PASS** (exit 0) | Verified `modules: 31`, `roles: 20`, `verifiedWithheldCount: 32`, `verifiedAllowCount: 5`, `checkedSourceFiles: 53`, zero `window.alert`/`dangerouslySetInnerHTML`/gradients/pulses, zero `localStorage` in OIDC & unified financial store, XAF integer + `Africa/Douala` formatting, and presence of `db/migration/V__001__init_inventory_m03_m05.sql` (`warehouses`, `spare_parts`, `inventory`, `stock_movements`, `quantity_on_hand >= 0` CHECK, `trg_inventory_enforce_non_negative_stock`, `trg_stock_movements_enforce_non_negative_balance`, `fk_stock_movements_inventory_part_loc`, `trg_stock_movements_immutable`), `@Version` on `SparePart`/`Warehouse`/`Inventory`, `@Transactional` + `canDispatch()` in `InventoryDispatchService`, `M05DatabaseNoNegativeStockIT`, plus all V7–V11 migrations, OpenAPI 3.1 contract, Mobile & Governance artifacts. |
| Auto-Save Form Hook & Draft API | `npx tsx tests/unit/useAutoSaveForm.spec.ts` | **PASS** (exit 0) | Verified all 6 auto-save statuses, `403 DENY_WITHHELD` propagation, `AbortController` handling, and `SharedPrimitives.tsx` integration. |

---

## 2. Unexecuted / Blocked Gates (Must Run on Target CI / Staging Host)

| Gate | Exact Command / Action | Status | Exact Reason |
|---|---|---|---|
| Java 21 Spring Boot Compile & Unit Tests (`OpesAutoDomainAndStockRulesTest`, `M03M05DomainModelsAndDbInvariantTest`, `InventoryDispatchServiceTest`, `RbacAndSecurityTest`, `DomainServicesAndSodTest`, `ArchitectureBoundariesTest`) | `cd backend && ./mvnw test` | `BLOCKED_ENVIRONMENT` | `java` (JDK 21) and `mvn` are not installed in this sandbox container. |
| PostgreSQL 16 Flyway Migrations (`V1..V11` + `V__001` renamed to `V12__` per DEC-011), `M05DatabaseNoNegativeStockIT` & Concurrent Optimistic/Pessimistic Lock Tests | `cd backend && ./mvnw test -Dtest=M05DatabaseNoNegativeStockIT` (with Docker/Testcontainers + PostgreSQL 16) | `BLOCKED_ENVIRONMENT` | `docker` and `psql` are not installed in this sandbox container. |
| Playwright Browser End-to-End & Accessibility Audit | `npx playwright test` | `BLOCKED_ENVIRONMENT` | Headless Chromium browser binaries and live Spring Boot API backend are not provisioned in this sandbox. |
| Expo Mobile Typecheck & Native Android/iOS Device Builds (Camera Barcode, SecureStore, SQLCipher) | `cd mobile && npm install && npx tsc --noEmit && eas build --platform android --profile preview` | `BLOCKED_ENVIRONMENT` | `mobile/node_modules` and Expo EAS / Android SDK / Xcode native toolchains are not installed in this sandbox. |
| Cameroon Statutory Payroll Finalization (`M27`) | Chartered Accountant & Legal Sign-Off + Rule Pack Activation | `BLOCKED_GOVERNANCE` | Deliberately fail-closed (`UNVERIFIED_BLOCKED` in `V8`, `HTTP 428` in `AutoHrPayrollAndEssController.java` and `AutoCommerceController.java`, simulation-only lock in `HrCnpsSuite.tsx`) until official effective-dated CNPS/IRPP/CAC/FNE tables are verified and approved. |
| Mobile Money Live Payments (`M12`/`M15`) & Licensed OEM Fitment Data (`M04`) | Provision MTN MoMo / Orange Money merchant credentials & TecDoc/OEM license | `BLOCKED_GOVERNANCE` | Deliberately fail-closed (`DENY_PSP_UNCONFIGURED`) and labeled synthetic-only until licensed provider credentials are configured. |
| PostgreSQL Backup & Point-in-Time Restore Drill (`M24`) | `pg_dump` + restore verification on staging PostgreSQL 16 | `BLOCKED_ENVIRONMENT` | Requires live PostgreSQL staging server. |

---

## 3. Next-Step Register for Staging Deployment

1. Run `cd backend && ./mvnw test` on a JDK 21 + Maven host to compile and verify all OPES AUTO JPA entities (`SparePart`, `Warehouse`, `Inventory`, `StockMovement`), `@Transactional` `InventoryDispatchService`, Criteria specifications, repositories, controllers, and unit tests (`InventoryDispatchServiceTest`, `M03M05DomainModelsAndDbInvariantTest`).
2. Before running Flyway 10 alongside `V1..V11` on PostgreSQL 16, rename `V__001__init_inventory_m03_m05.sql` to `V12__init_inventory_m03_m05.sql` (see `DEC-011`) and execute `M05DatabaseNoNegativeStockIT` to verify Hibernate `ddl-auto=validate`, immediate & deferred no-negative-stock triggers, immutable ledger triggers, and optimistic/pessimistic concurrency.
3. Install `mobile/node_modules` and build an Android/iOS preview build via Expo EAS to test barcode scanning, OIDC PKCE `SecureStore`, and encrypted SQLite offline sync across all 6 mobile operational workspaces.
4. Obtain chartered accountant sign-off on the Cameroon fiscal & CNPS statutory rule pack before lifting the `UNVERIFIED_BLOCKED` gate on live payroll finalization (`M27`).

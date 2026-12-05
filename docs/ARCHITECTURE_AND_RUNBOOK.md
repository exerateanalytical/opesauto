# Transport ERP Architecture & Operations Runbook

## 1. System Topology
- **Web Frontend (`/` / `src/`)**: React 19 + TypeScript + Vite SPA styled strictly to `UX-SEC-002` slate/navy flat tokens (`#F6F8FA`, `#17446B`), served via Nginx (`/infra/nginx.conf`) in containerized deployments or Vite in development preview.
- **Core Backend (`/backend`)**: Java 21 LTS + Spring Boot 3.4 Modular Monolith using Spring Security OAuth2 Resource Server, Spring JDBC (`JdbcClient`), and Flyway migrations (`V1`–`V4`).
- **PostgreSQL 16 Database**: 45 bounded module schemas + 5 platform schemas (`identity`, `authorization`, `workspace`, `audit`, `outbox`), 255 domain entities, `btree_gist` non-overlap seat claims, and PostgreSQL Row-Level Security (RLS).
- **Branch Edge Validator (`/edge`)**: Offline signed edge-lease validator enforcing strict T1-only offline execution while blocking T2/T3 commands (`403 DENY_OFFLINE_PROHIBITED`).
- **Mobile Companion (`/mobile`)**: Expo / React Native app covering Customer Portal (`CUSTOMER-PWA`) and Staff Field Workbenches (`CREW`, `LOGISTICS`, `WORKSHOP`, `EMPLOYEE-SELF-SERVICE`).

## 2. Deployment & Startup Commands
```bash
# 1. Start full containerized stack (PostgreSQL + Backend + Edge + Frontend Nginx)
cp .env.example .env  # Configure DB_USER, DB_PASSWORD, OIDC_ISSUER
docker compose -f infra/compose.dev.yml up --build

# 2. Execute full Java Testcontainers + ArchUnit security suite (requires JDK 21 + Docker)
cd backend && ./mvnw verify

# 3. Execute Frontend Typecheck, Build, and Automated RBAC/Accessibility Tests
npm run lint
npm run build
npx tsx tests/e2e/rbac-and-accessibility.spec.ts
```

## 3. Backup, Restore & Rollback Procedure
- **Database Snapshot**: `pg_dump -Fc -U $DB_USER $DB_NAME > backup_$(date -u +%Y%m%dT%H%M%SZ).dump`
- **Verify Restore**: Restore into isolated staging instance (`pg_restore`) and run `SELECT COUNT(*) FROM authorization.role_permission;` (must equal 2,149) and `SELECT COUNT(*) FROM audit.event;`.
- **Fail-Closed Payment Safety**: Keep `PAYMENT_PROVIDER_ENABLED=false` unless valid MTN MoMo / Orange Money merchant credentials and webhook signing secrets are injected via secret manager.

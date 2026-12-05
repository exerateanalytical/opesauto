# OPES AUTO

Standalone, single-company, multi-branch automotive and truck spare-parts ERP.

**Engineering baseline — not production-ready.** The existing source is imported OPES Transport donor code awaiting selective automotive adaptation. The original donor commit is preserved in the import evidence; the original repository has not been modified.

**Build in place:** Extend the existing `src/`, `backend/`, and `mobile/` applications; do not create a replacement ERP. Retain reusable features and connect new automotive modules to the existing core.

## AI coding-agent entry point

1. Read [AGENTS.md](AGENTS.md) and [START_BUILD.md](docs/opes-auto/START_BUILD.md).
2. Read the [shared master](docs/opes-auto/specifications/01_shared_master.json) and the relevant module contract under [modules](docs/opes-auto/specifications/modules/).
3. Read the [donor reuse plan](docs/opes-auto/reuse/REUSE-PLAN.md) and implement a single canonical Java Spring Boot/PostgreSQL backend, React web interface and Expo mobile app.
4. Apply real source changes and verify the acceptance gates. Do not substitute a preview-only Node backend, browser data persistence or simulated production workflows.

## Specification

- [Full Markdown](docs/opes-auto/specifications/OPES_AUTO_SRS_001_v1.2.0.md)
- [Full checksum-verified JSON](docs/opes-auto/specifications/OPES_AUTO_SRS_001_v1.2.0.json)
- [31 modular JSON specifications](docs/opes-auto/specifications/modules/)
- [Manifest](docs/opes-auto/specifications/manifest.json)
- [Import status](docs/opes-auto/IMPORT_STATUS.md)
- [Selected stock-rule reference](docs/opes-auto/reference/phase1/README.md)

The official accounting and payroll rule packs, database runtime, integrations, security checks, mobile device tests and customer UAT remain mandatory release gates. This repository is public at handoff; never commit customer records, credentials or proprietary licensed data.

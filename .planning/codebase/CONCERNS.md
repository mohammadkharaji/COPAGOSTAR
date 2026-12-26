---
last_mapped_commit: c5e3703
last_mapped_at: 2026-12-26
---
# Codebase Concerns

**Analysis Date:** 2026-12-26 (Updated post-P0/P1/P2/P2+ audit hardening)

## Resolved Issues (2026-12-26)
- **PostgreSQL Case-Sensitivity & 180-Day Audit Retention:** All auth/role/session lookups use `LOWER(...)=LOWER(?)`; removed hardcoded 14-day audit purge from `GET /api/admin/audit`.
- **Excel Uploads Security & Responsiveness:** Added `run_in_threadpool`, `network_security.client_ip()`, streaming `_SafeXmlStream` DTD/ENTITY guard in `ET.iterparse`, zip-safety check in `convert_customers_xlsx`, and dynamic Jalali `_current_target_year()`.
- **Biometric & Credential Hardening:** Added optional Fernet at-rest encryption (`SR_FACE_ENC_KEY`, `enc:v1:`) for `user_faces.embedding_b64` (active on production), atomic `0o600` `tempfile.mkstemp()` for EWS `.curlcfg`, `0o600` permissions on `agent_config.json`, SSRF validation on agent `base_url` and `smtp_host`, and removed dead `passkey.send_email_otp()`.
- **Frontend Reliability, Privacy & HIG:** Reworked `INFLIGHT` GET deduplication with independent `AbortSignal`s, added `key={core}` core isolation, replaced all 23 `window.confirm()` calls with accessible `<ConfirmDialog />`, moved `offlineCache.js` snapshots to `sessionStorage`, fixed light-mode contrast and Persian digits (`billions1`), and tightened `DesignSystemGuard.test.jsx`.
- **CI, Dependencies & Pipeline:** Added live `postgres:16` + `redis:7` integration job (`backend-pg-redis`) and `ruff` fatal-bug lint in CI (`4/4` green); upgraded `vite 8.3.7`, `es-toolkit 1.54.0`, and `opentelemetry-api 1.46.2` (`npm audit --omit=dev`: `0` vulnerabilities); added streaming `_iter_records()` and accurate `"rows"` counts in `ingest.py`; converted `scripts/sync.py` to structured `sr.sync` logging; fixed `backup_server.ps1` `pipefail` glob crash; upgraded GitHub Actions to Node 24-compatible releases (`checkout@v7`, `setup-node@v7`, `setup-python@v7`, `setup-uv@v10.4.2`).
- **Playwright Cross-Platform Config:** Made `channel` opt-in via `PW_CHANNEL` in `frontend/playwright.config.mjs` so Linux/CI uses bundled Chromium.
- **Shared Admin Banner:** Extracted `CreatedCredentialsBanner` into `frontend/src/admin/rbacUi.jsx` (shared by `AdminPage.jsx` and `ChainAccessTab.jsx`).
- **Digest Email Resilience:** Added `is_transient_email_error()` and bounded auto-retry for scheduled Executive and Tier digests (preventing duplicate sends on partial failure).

## Remaining Tech Debt (Optional / Long-Term)

**Oversized Modules (Gradual Modularization):**
- Backend: `rbac.py` (~1,390 lines), `passkey.py` (~1,285 lines), `digest_tiers.py` (~2,200 lines), `api.py` (~1,220 lines), `excel_uploads.py` (~1,115 lines), `face_auth.py` (~1,130 lines).
- Frontend: `LoginPage.jsx` (~1,950 lines), `styles.css` (~1,650 lines), `TargetPage.jsx` (~1,285 lines), `TierDigestCards.jsx` (~1,300 lines), `HealthPage.jsx` (~1,225 lines), `AdminPage.jsx` (~1,170 lines).
- Approach: Split incrementally along domain boundaries with existing tests guarding contracts.

**Remaining Admin Form Duplication:**
- `AdminPage.jsx` and `ChainAccessTab.jsx` share `rbacUi.jsx` (including `CreatedCredentialsBanner`, `RolePermissionsTree`, `ScopePicker`) and modals, but still keep parallel user/role form submission handlers.

**Upstream `orjson 3.13.0` Advisories (4 Open Dependabot Alerts):**
- `1 critical, 2 high, 1 moderate` — all currently `patched: null` upstream. Track PyPI and run `uv lock --upgrade-package orjson` once a patched release ships.

**Frontend Linting & Self-Contained E2E in CI:**
- No ESLint (`eslint-plugin-react-hooks`, `jsx-a11y`) configured yet in `frontend/package.json`; `@playwright/test` is not yet installed in `frontend/package.json` for CI execution.

**Dual Database Dialect Shims (`rbac.py`, `club_store.py`):**
- String-based SQL translation (`_translate_sql`) remains in place, though live PostgreSQL 16 integration is now verified in CI (`backend-pg-redis`).

**Legacy Sync Path & Import-Time BI Fiscal Year:**
- `POST /api/sync` (`scripts/sync.py`, `run_dax.ps1`) still coexists with direct `bi_sync_service.py`; `BI_YEAR` is resolved at module import time (restart `sr-api` when crossing Farvardin 1).

**Performance Watch Items:**
- Full-file `sr.duckdb` copy on staging writes (mitigate via `python -m app.ingest archive-year <YYYY>`).
- Per-request `:memory:` DuckDB + `ATTACH` when Parquet archives exist.
- `copy.deepcopy()` overhead in L1 `_READ_CACHE`.
- In-process OpenCV YuNet/SFace model lock duplicated across 4 workers.

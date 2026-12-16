---
last_mapped_commit: 34db8ab6d85647747799dca0bd56e0ea73bad864
last_mapped_at: 2026-12-16
---
# Codebase Concerns

**Analysis Date:** 2026-12-16

## Tech Debt

**Oversized Backend Monolith Modules:**
- Issue: Core backend domains accumulate schema definitions, DB connection/translation shims, business logic, and helpers in single files exceeding 900–1,300 lines.
- Files: `backend/app/passkey.py` (1,343 lines), `backend/app/rbac.py` (1,342 lines), `backend/app/api.py` (1,202 lines), `backend/app/analytics_metrics.py` (1,082 lines), `backend/app/excel_uploads.py` (1,079 lines), `backend/app/face_auth.py` (1,070 lines), `backend/app/bi_sync_service.py` (973 lines), `backend/app/admin.py` (925 lines), `backend/app/inventory.py` (922 lines), `backend/app/digest_report.py` (881 lines)
- Impact: High merge-conflict frequency on shared files (`api.py`, `rbac.py`), slow onboarding, and elevated risk of unintended side effects during edits.
- Fix approach: Split `rbac.py` into `rbac_store.py` (DDL/PG adapter), `rbac_policy.py` (`PAGES`/`EXACT`/`PREFIX`/scope clauses), and `rbac_service.py`; extract `passkey.py` into challenge store, WebAuthn verification, and emergency OTP modules; move remaining route groups out of `api.py`.

**Oversized Frontend Page Components and Global Stylesheet:**
- Issue: Several primary UI pages and the global stylesheet remain monolithic, combining data fetching, state machines, modals, charts, and layout markup in single files.
- Files: `frontend/src/LoginPage.jsx` (1,946 lines), `frontend/src/styles.css` (1,537 lines), `frontend/src/TargetPage.jsx` (1,235 lines), `frontend/src/HealthPage.jsx` (1,202 lines), `frontend/src/branch/BranchRegionPage.jsx` (1,159 lines), `frontend/src/tour/tourSteps.js` (1,159 lines), `frontend/src/AdminPage.jsx` (1,052 lines), `frontend/src/CustomerStatusPage.jsx` (991 lines), `frontend/src/CustomerMetricsPage.jsx` (957 lines), `frontend/src/InventoryPage.jsx` (939 lines)
- Impact: Difficult maintenance, large re-render surfaces, and fragile UI changes across authentication flows (`LoginPage.jsx` handles password, passkey, OTP, face auth, and password reset together).
- Fix approach: Decompose `LoginPage.jsx` into dedicated flow views (`PasswordLoginForm`, `PasskeyFlow`, `FaceAuthFlow`, `EmergencyOtpFlow`), split `styles.css` into scoped token/component CSS modules, and extract chart/table subcomponents from the 900+ line analytics pages.

**String-Based Dual Database Dialect Shims (SQLite/DuckDB vs. PostgreSQL):**
- Issue: `rbac.py` runs SQLite-flavored SQL through `_translate_sql()` (string replacement of `COLLATE NOCASE`, `INTEGER PRIMARY KEY AUTOINCREMENT`, `BEGIN IMMEDIATE`, and `?` placeholders) to target PostgreSQL; `club_store.py` similarly maintains dual DuckDB/PostgreSQL DDL and `is_pg` branches.
- Files: `backend/app/rbac.py`, `backend/app/club_store.py`
- Impact: Subtle dialect mismatches (e.g., case-insensitive uniqueness without `COLLATE NOCASE` in Postgres, sequence drift, type coercion differences) can pass local SQLite/DuckDB tests and fail in production PostgreSQL.
- Fix approach: Consolidate auth and club persistence behind a unified repository layer or SQLAlchemy Core schema with explicit Alembic migrations, and run CI against real PostgreSQL.

**No Static Type Checking or Linting in Frontend or Backend:**
- Issue: The frontend is plain JavaScript/JSX (`frontend/package.json` exposes only `dev`, `build`, `preview`, `test`, `test:watch`) with no TypeScript or ESLint; `backend/pyproject.toml` defines no `ruff`, `flake8`, or `mypy` configuration.
- Files: `frontend/package.json`, `backend/pyproject.toml`
- Impact: Prop-shape mismatches, unused imports, and API contract drift are only caught at runtime or when a test explicitly exercises the affected branch.
- Fix approach: Add `ruff` + `mypy` to `backend/pyproject.toml` and ESLint (and incremental JSDoc/`checkJs` or TypeScript migration) to `frontend/package.json`.

**Legacy Workbook/TSV Sync Coexisting with Direct BI Sync:**
- Issue: Two separate sync pipelines exist: the direct SQL Server BI sync (`bi_sync_service.py`, `bi_scheduler.py`, `/api/admin/bi-sync/*`) and the legacy TSV/PowerShell/Excel DAX sync (`POST /api/sync`, `scripts/sync.py`, `backend/app/sql_source.py` invoking `scripts/run_dax.ps1` against `SR-1405.xlsx`).
- Files: `backend/app/api.py`, `backend/app/sql_source.py`, `scripts/sync.py`, `scripts/run_dax.ps1`
- Impact: Dual status files (`sync_status.json` vs. `bi_sync_status.json`), duplicated column-mapping logic, and confusion over which pipeline is authoritative.
- Fix approach: Deprecate and remove the legacy `POST /api/sync` and `run_dax.ps1` path once manual Excel uploads (`excel_uploads.py`) and `bi_sync_service.py` cover 100% of operational workflows.

**Broad `except Exception` Handling in Critical Pipelines:**
- Issue: High density of broad `except Exception` clauses across ingestion, sync, diagnostics, and auth modules, some of which swallow errors silently (`pass`).
- Files: `backend/app/bi_sync_service.py` (15 occurrences), `backend/app/ingest.py` (12), `backend/app/diagnostics.py` (9), `backend/app/club_egm.py` (8), `backend/app/passkey.py` (8), `backend/app/api.py` (5)
- Impact: Masks unexpected runtime failures (e.g., Redis serialization errors, scheduler startup failures in `api.py` lifespan, partial cleanup failures) and complicates root-cause diagnosis.
- Fix approach: Narrow exception handlers to expected error tuples and ensure all caught exceptions log structured context with stack traces.

## Known Bugs

**Async Event-Loop Blocking and Wrong Client IP on Excel Uploads:**
- Symptoms: Uploading a large `.xlsx` file (up to 100 MB) freezes all other HTTP requests routed to that `uvicorn` worker until XML parsing and full DuckDB `ingest_all()` complete; audit logs record `127.0.0.1` instead of the admin's real IP behind nginx.
- Files: `backend/app/excel_uploads.py` (lines 991–1079)
- Trigger: `POST /api/admin/uploads/{kind}` with a large workbook behind the nginx reverse proxy. `handle_excel_upload` is `async def` but calls synchronous `convert_*_xlsx()` and `ingest.ingest_all()` inline, and reads `request.client.host` directly instead of `network_security.client_ip(request)`.
- Workaround: Upload smaller files during off-peak hours; wrap synchronous conversion/ingest in `starlette.concurrency.run_in_threadpool` and switch IP extraction to `network_security.client_ip(request)`.

**Process-Local Sync State Under Multi-Worker Uvicorn:**
- Symptoms: In the 4-worker production deployment (`--workers 4`), triggering sync from different workers can bypass in-memory guards (`_is_running`, `_sync_lock` in `bi_sync_service.py`; `_sync_proc` in `api.py`), returning HTTP 202 before the second worker hits the file lock, or reporting stale status across workers.
- Files: `backend/app/bi_sync_service.py` (lines 65–67, 929–940), `backend/app/api.py` (lines 524–577), `deploy/sr-api.service`
- Trigger: Rapid or concurrent `POST /api/admin/bi-sync/trigger` or `POST /api/sync` requests balanced across different workers.
- Workaround: Cross-process `sync.lock` prevents actual data corruption, but status/dedup checks should coordinate via Redis (`SR_REDIS_URL`) or a shared lockfile probe before returning HTTP 202.

**Import-Time Fiscal Year Binding in BI Sync:**
- Symptoms: `BI_YEAR = _bi_year()`, `SALES_TABLE`, `PROMO_TABLE`, and `RETURNS_TABLE` are computed once at module import time. When the Jalali fiscal year rolls over (or `SR_BI_YEAR` changes), long-running workers continue querying the prior year's table names until restarted.
- Files: `backend/app/bi_sync_service.py` (lines 39–52, 118–122)
- Trigger: Crossing Farvardin 1 without restarting `sr-api`.
- Workaround: Restart `sr-api` after setting `SR_BI_YEAR` in `/etc/sr/bi.env`.

## Security Considerations

**Plaintext Third-Party Secrets Stored in Data Directory JSON Files:**
- Risk: LLM gateway API keys (`api_key` in `data/agent_config.json`) and SMTP/Exchange credentials (`smtp_password` in `data/login_alerts_config.json`) are stored in plaintext JSON on disk. Additionally, Exchange EWS delivery writes `user:password` to a temporary `.curlcfg` file to invoke `curl --ntlm` via `subprocess.run`.
- Files: `backend/app/agent/llm.py` (lines 30–75), `backend/app/login_alerts.py` (lines 62–88, 527–574)
- Current mitigation: `login_alerts.py` applies `0o600` permissions on POSIX (`restrict=True`) and deletes the temporary `.curlcfg` in a `finally` block; `sr-api.service` sets `UMask=0077`.
- Recommendations: Encrypt secrets at rest using a key derived from `SR_AUTH_SECRET` (or keep credentials strictly in root-owned `/etc/sr/*.env`), apply `0o600` to `agent_config.json`, and replace the `curl` subprocess + temp file with an in-process Python HTTP/NTLM client (`httpx` + `httpx-ntlm` or `requests-ntlm`).

**Unencrypted Business Data Cached in Browser `localStorage`:**
- Risk: Scoped sales snapshots are stored in plaintext in `localStorage` (`sr_offline_snap_v1:*`) for up to 7 days (`DEFAULT_MAX_AGE_MS`), allowing subsequent users of a shared workstation to inspect cached KPIs if the previous session expired without an explicit logout.
- Files: `frontend/src/lib/offlineCache.js`, `frontend/src/api.js`
- Current mitigation: `clearOfflineSnapshots()` is wired on explicit logout/unauthorized handling.
- Recommendations: Restrict offline snapshots to non-sensitive metadata or store them in `sessionStorage` (cleared on tab/browser close), and clear snapshots immediately on any 401/session change.

**Systemd Service Restart via `sudo` from API Process:**
- Risk: `diagnostics.restart_services()` executes `sudo -n /usr/bin/systemctl restart sr-sync` and spawns `/bin/sh -c "sleep 0.6 && sudo -n /usr/bin/systemctl restart sr-api"`. Any compromise of an admin session gains service-restart capability; furthermore, `deploy/sr-api.service` sets `NoNewPrivileges=true`, which blocks `sudo` privilege escalation unless overridden on the host.
- Files: `backend/app/diagnostics.py` (lines 246–283), `deploy/sr-api.service` (line 16)
- Current mitigation: Restricted to `is_admin` endpoints and fixed unit names (`sr-sync`, `sr-api`).
- Recommendations: Replace `sudo systemctl` calls with a dedicated unprivileged restart trigger (e.g., systemd path/socket unit or scoped polkit/dbus rule) so `NoNewPrivileges=true` remains intact.

**2D Face Auth Liveness and Unencrypted Biometric Embeddings:**
- Risk: Face verification relies on 2D geometric yaw delta (`YAW_DELTA_MIN = 0.06`) and static-frame correlation (`STATIC_PHOTO_CORR_THRESHOLD = 0.996`), which can be defeated by video playback on a high-resolution screen; SFace embeddings are stored unencrypted as base64 (`user_faces.embedding_b64`).
- Files: `backend/app/face_auth.py` (lines 22–36), `backend/app/rbac.py` (lines 249–256)
- Current mitigation: Rate-limited in nginx (`sr_login`), 5-attempt session cap, and used alongside password/MFA policies.
- Recommendations: Encrypt `embedding_b64` at rest with an application key, require randomized multi-step liveness challenges for high-privilege roles, and treat face auth as convenience MFA rather than sole factor for admin accounts.

**Cookie-Only Session Auth Without Defense-in-Depth CSRF Token:**
- Risk: Mutating endpoints (`POST`/`PATCH`/`DELETE`) rely exclusively on `SameSite=Strict` cookies (`sr_session`) without an explicit CSRF header/token validation.
- Files: `backend/app/api.py` (lines 88–146, 292–300)
- Current mitigation: `httponly=True`, `samesite="strict"`, `secure=True`, strict CSP (`frame-ancestors 'none'`), and `X-Frame-Options: DENY` in `deploy/nginx/copadash.amadehlaziz.com-ssl.conf`.
- Recommendations: Enforce a custom non-simple header check (e.g., `X-Requested-With` or `Origin`/`Referer` verification) on state-changing `/api/*` requests as defense-in-depth.

**Stdlib XML Parser Used for Admin `.xlsx` Uploads:**
- Risk: `excel_uploads.py` parses uploaded `.xlsx` zip XML entries using `xml.etree.ElementTree` rather than `defusedxml`, leaving XML entity expansion / zip-bomb vectors if a malicious workbook is uploaded by an admin.
- Files: `backend/app/excel_uploads.py` (lines 14, 60–70)
- Current mitigation: Admin-only RBAC gate and 100 MB compressed upload cap (`MAX_UPLOAD_BYTES`).
- Recommendations: Add uncompressed size ratio checks on zip entries and switch XML parsing to `defusedxml` or `python-calamine` (already in `backend/pyproject.toml`).

## Performance Bottlenecks

**Full-File `sr.duckdb` Copy on Every Write:**
- Problem: Every BI sync or manual Excel upload duplicates the entire `data/sr.duckdb` file via `shutil.copy2()` into a staging file before mutating and atomically replacing it.
- Files: `backend/app/db.py` (lines 94–120), `backend/app/bi_sync_service.py` (line 61)
- Cause: DuckDB enforces single-writer / read-only reader isolation across processes, so staging copies are used to avoid blocking `read_only=True` API workers.
- Improvement path: Periodically archive closed fiscal years with `python -m app.ingest archive-year <YYYY>` to keep `sr.duckdb` compact, or move mutable operational tables (targets, personnel, inventory snapshots) to PostgreSQL so `sr.duckdb` is only rewritten on BI sales sync.

**Per-Request `:memory:` DuckDB + `ATTACH` + `CREATE VIEW` When Archives Exist:**
- Problem: When any `data/archive/fact_sales_*.parquet` file exists, every single `connect(read_only=True)` call opens a fresh `:memory:` DuckDB instance, executes `ATTACH ... (READ_ONLY)`, queries `information_schema.tables`, and creates views for every table.
- Files: `backend/app/db.py` (lines 19–43)
- Cause: Dynamic view assembly is performed per connection rather than cached or pre-materialized.
- Improvement path: Reuse a thread-local or pooled read-only connection invalidated on `db_version()` change, or maintain a read-only catalog file referencing the Parquet archives.

**Deep-Copy Overhead and Multi-Worker Duplication in L1 Query Cache:**
- Problem: `cache_get()` and `cache_set()` execute `copy.deepcopy()` on every cache hit/write for large analytics payloads, and each of the 4 `uvicorn` workers maintains its own `_READ_CACHE` up to 4,096 entries.
- Files: `backend/app/query_helpers.py` (lines 19–25, 111–149)
- Cause: Defensive copying to prevent callers from mutating cached dicts in place.
- Improvement path: Store immutable serialized JSON bytes (or frozen structures) in L1 to avoid `copy.deepcopy` CPU spikes, and cap L1 size by byte budget rather than entry count when Redis L2 is active.

**In-Process OpenCV Face Inference Contention:**
- Problem: Face detection (YuNet) and embedding extraction (SFace) run synchronously inside `sr-api` workers behind a process-wide `_MODEL_LOCK`, duplicating ONNX models in RAM across all 4 workers.
- Files: `backend/app/face_auth.py` (lines 42–120)
- Cause: OpenCV `FaceDetectorYN` / `FaceRecognizerSF` instances are loaded lazily per worker process and serialized per worker.
- Improvement path: Offload face inference to a dedicated lightweight internal worker/service (or single-instance microservice) if concurrent face-login volume grows.

## Fragile Areas

**RBAC Triple-Registration & Scope-Clause Invariants:**
- Files: `backend/app/rbac.py`, `backend/app/admin.py`, `frontend/src/layout/navConfig.js`
- Why fragile: Adding a new page requires synchronized updates in `rbac.PAGES`, `rbac.EXACT`/`PREFIX`, and persisted `roles.pages` rows in `accounts.sqlite`/PostgreSQL; missing any one silently hides the page or returns HTTP 403. Meanwhile, `scope_clause`, `customer_scope_clause`, and `branch_supervisor_scope_clause` must be applied consistently to every new DuckDB query to prevent cross-branch data leaks.
- Safe modification: Register the page in all three places plus a DB migration for default roles, and add a corresponding case in `backend/tests/test_rbac.py` and `backend/tests/test_cache_isolation.py`.
- Test coverage: Well-covered for existing routes (`test_rbac.py`, `test_chain_rbac.py`, `test_cache_isolation.py`), but no automated test asserts that every FastAPI route is explicitly mapped in `rbac.EXACT`/`PREFIX`/`SHELL`/`PUBLIC_API`.

**BI SQL Server Column & Schema Mappings:**
- Files: `backend/app/bi_sync_service.py`, `backend/app/inventory_sync.py`
- Why fragile: Hardcoded Persian and English SQL Server column aliases (`[گرید بندی]`, `[طبقه حساب مشتری]`, `Superviser`, `Supervisore`, `InvoiceInvsertDateTime`, `OperationBranches`) differ between `kg` and `ch` cores and between sales, promos, and returns procedures. Any upstream BI rename breaks sync.
- Safe modification: Verify schema changes with a dry-run query against staging BI views and update `test_bi_sync.py` / `test_bi_chain_source.py` fixtures simultaneously.
- Test coverage: Unit-tested with mocked rows; no automated schema contract check against live SQL Server views.

**DuckDB Join Predicates on `dim_product`:**
- Files: `backend/app/target_sales.py`, `backend/app/target_chain.py`, `backend/app/club_ladder_data.py`
- Why fragile: Adding non-equijoin predicates (`OR`, `IS NOT NULL` across tables) inside `LEFT JOIN dim_product ON ...` causes DuckDB to fall back from Hash Join to Nested Loop Join, degrading query latency from ~150 ms to >30 seconds.
- Safe modification: Keep `ON` clauses strictly equijoin (`=`) and apply fallback logic with `COALESCE` in `SELECT` or `WHERE`.
- Test coverage: Functional correctness is tested (`test_target.py`, `test_target_chain.py`, `test_club_ladder.py`), but there is no automated query-plan or latency regression benchmark.

**WebAuthn Challenge Store Fallback:**
- Files: `backend/app/passkey.py` (lines 110–150)
- Why fragile: `_save_challenge()` / `_peek_challenge()` silently fall back to process-local `_MEM_CHALLENGES` if Redis is unreachable or unconfigured. Under `--workers 4`, `/options` on worker A followed by `/verify` on worker B fails with an expired/missing challenge error.
- Safe modification: Keep Redis healthy in production and log a warning whenever Redis fallback occurs.
- Test coverage: `test_passkey.py` tests single-process memory fallback; multi-worker Redis failover is not tested.

## Scaling Limits

**Single-File DuckDB Analytical Store (`data/sr.duckdb`):**
- Current capacity: Single fiscal year operational sales + returns + targets + inventory + 84,780 `dim_customer` rows in one local DuckDB file.
- Limit: Full-file `shutil.copy2` staging on writes (`db.py`) and single-host RAM/disk I/O degrade as `sr.duckdb` grows beyond several gigabytes or when multiple fiscal years remain hot.
- Scaling path: Enforce scheduled `archive-year` Parquet offloading per closed year, and separate frequently mutated tables (inventory snapshots, targets, personnel) into PostgreSQL.

**4-Worker Uvicorn Memory & DB Connection Footprint:**
- Current capacity: 4 `uvicorn` workers (`deploy/sr-api.service`), each holding up to 4,096 L1 cache entries (`query_helpers.py`), OpenCV ONNX models (`face_auth.py`), and PostgreSQL pools (`max_size=12` in `rbac.py` + `club_store.py` = up to 96 Postgres connections across 4 workers).
- Limit: Increasing `--workers` linearly multiplies RAM usage (especially L1 cache + OpenCV models) and can exhaust PostgreSQL `max_connections` (default 100).
- Scaling path: Tune `max_size` per pool based on worker count (or place PgBouncer in front of PostgreSQL), bound L1 cache by memory size, and run BI sync in a dedicated background service instead of an API worker thread.

## Dependencies at Risk

**`pyodbc` + Native Microsoft ODBC Driver:**
- Risk: Requires OS-level ODBC driver installation and TLS configuration on Linux (`sr-prod`) and Windows dev machines; silent breakage on OS/OpenSSL upgrades.
- Impact: Direct BI sync (`bi_sync_service.py`, `inventory_sync.py`) and legacy SQL extraction (`sql_source.py`) fail completely.
- Migration plan: Pin tested ODBC driver versions in server provisioning docs and consider `pymssql` or `mssql-python` as a fallback evaluation if driver issues recur.

**`opencv-python-headless` + External ONNX Models (`data/models/`):**
- Risk: Large native binary wheel and manually provisioned external ONNX weights (`face_detection_yunet_2023mar.onnx`, `face_recognition_sface_2021dec.onnx`) not tracked in git.
- Impact: Face authentication endpoints return HTTP 503 if models are missing on a fresh server; wheel upgrades can subtly alter OpenCV DNN behavior.
- Migration plan: Pin `opencv-python-headless` and add a model checksum verification check to startup/health diagnostics.

**`langchain-openai` + `langgraph` (`backend/pyproject.toml`):**
- Risk: Unbounded lower-bound version pins (`>=1.7.4`, `>=1.2.20`) in a rapidly evolving ecosystem with frequent breaking API changes; chat feature depends on external OpenAI-compatible gateway availability.
- Impact: Fresh environment installs may break `backend/app/agent/graph.py` or `backend/app/agent/llm.py`.
- Migration plan: Pin compatible minor ranges (or commit a lockfile via `uv.lock`) and keep `backend/app/agent/` thin around standard OpenAI SDK calls.

**Bleeding-Edge Frontend Caret Ranges (`frontend/package.json`):**
- Risk: `react` `^19.3.0`, `vite` `^8.3.4`, `vitest` `^5.1.0`, `recharts` `^3.10.1`, `tailwindcss` `^4.3.3` use caret ranges on very recent major versions.
- Impact: Non-deterministic upgrades during `npm install` can introduce chart rendering or bundler regressions.
- Migration plan: Enforce `npm ci` against a committed `package-lock.json` for all builds and deployments.

**System `curl` Binary for Exchange EWS NTLM (`backend/app/login_alerts.py`):**
- Risk: Relies on host `curl` binary being installed and compiled with NTLM support.
- Impact: Exchange EWS login alert emails fail if `curl` is missing or built without NTLM.
- Migration plan: Replace with a pure-Python NTLM/EWS client library.

## Missing Critical Features

**No Automated CI/CD Pipeline:**
- Problem: There is no `.github/workflows/` or equivalent CI pipeline running `pytest`, `vitest`, and `vite build` automatically before merging or deploying; deployments run manually via `scripts/deploy.ps1`.
- Blocks: Automated regression gating, reproducible builds, and safe multi-contributor merging.

**No End-to-End Browser Test Suite:**
- Problem: All frontend tests run in `jsdom` with mocked `fetch` calls (`vitest`); there are no Playwright/Cypress E2E tests exercising real backend + DuckDB + auth cookies + RBAC flows.
- Blocks: Catching nginx/cookie/proxy issues, real WebAuthn/camera UI regressions, and cross-page navigation bugs before production deploy.

## Test Coverage Gaps

**Frontend Analytics & Auth Pages Without Dedicated Unit Tests:**
- What's not tested: Only 31 `.test.jsx` files exist for 96 `.jsx` source files. Major pages lack dedicated unit test suites, including `LoginPage.jsx` (1,946 lines), `InventoryPage.jsx` (939 lines), `CustomerStatusPage.jsx` (991 lines), `CustomerMetricsPage.jsx` (957 lines), `ProductBrandPage.jsx` (787 lines), `VipCustomersPage.jsx` (761 lines), `VisitorPage.jsx` (823 lines), `ReturnsPage.jsx`, `SupervisorPage.jsx`, `InvoicePage.jsx`, `ParetoPage.jsx`, `InactiveCustomersPage.jsx`, `ChatPage.jsx`, `TicketsPage.jsx`, `KnowledgeBasePage.jsx`, `ProfilePage.jsx`, `FaceAuthPage.jsx`, `monthly/MonthlyTrend.jsx`, `trend/DailyTrend.jsx`, and `growth/GrowthAnalysis.jsx`.
- Files: `frontend/src/LoginPage.jsx`, `frontend/src/InventoryPage.jsx`, `frontend/src/CustomerStatusPage.jsx`, `frontend/src/CustomerMetricsPage.jsx`, `frontend/src/VisitorPage.jsx`, `frontend/src/ProductBrandPage.jsx`
- Risk: UI regressions, broken filter wiring, or RTL/formatting bugs on high-traffic executive views can ship unnoticed.
- Priority: High (especially `LoginPage.jsx` and `InventoryPage.jsx`).

**Backend Modules Without Dedicated Direct Test Suites:**
- What's not tested: Direct unit tests are absent for `digest_report.py` (881 lines), `inventory_sync.py` (327 lines, only indirectly exercised), `api_inactive.py`, `api_invoice.py`, `api_quantity.py`, `api_visitors.py`, `manual_uploads.py`, and `xlsx.py` export generation.
- Files: `backend/app/digest_report.py`, `backend/app/inventory_sync.py`, `backend/app/api_inactive.py`, `backend/app/api_invoice.py`, `backend/app/api_quantity.py`, `backend/app/api_visitors.py`, `backend/app/manual_uploads.py`, `backend/app/xlsx.py`
- Risk: Broken Excel exports, silent digest report formatting errors, or inventory sync edge cases.
- Priority: Medium.

**PostgreSQL Dialect & Multi-Worker Parity Tests:**
- What's not tested: Standard `pytest` runs exercise the SQLite (`accounts.sqlite`) and DuckDB (`club.duckdb`) fallback paths rather than PostgreSQL (`SR_AUTH_PG_DSN`, `SR_CLUB_PG_DSN`) and Redis (`SR_REDIS_URL`).
- Files: `backend/app/rbac.py`, `backend/app/club_store.py`, `backend/app/passkey.py`, `backend/app/query_helpers.py`
- Risk: `_translate_sql()` bugs, PostgreSQL constraint/sequence issues, or Redis serialization failures only surface in production.
- Priority: High.

---

*Concerns audit: 2026-12-16*

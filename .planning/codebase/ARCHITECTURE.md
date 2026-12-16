---
last_mapped_commit: 34db8ab6d85647747799dca0bd56e0ea73bad864
last_mapped_at: 2026-12-16
---
<!-- refreshed: 2026-12-16 -->
# Architecture

**Analysis Date:** 2026-12-16

## System Overview

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                       Clients & Edge Proxy                              │
├──────────────────────┬────────────────────────┬─────────────────────────┤
│   React 19 SPA / PWA │   Android Home Widget  │   Nginx HTTPS Reverse   │
│   `frontend/src/`    │   `android-app/`       │   `deploy/nginx/`       │
└──────────┬───────────┴───────────┬────────────┴────────────┬────────────┘
           │                       │                         │
           └───────────────────────┴─────────────────────────┘
                                   │ HTTPS / JSON + HttpOnly Cookie / Bearer
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│               FastAPI Multi-Worker Application (`uvicorn --workers 4`)  │
│               `backend/app/api.py` (middleware, RBAC, 25+ routers)      │
├──────────────────┬──────────────────┬──────────────────┬────────────────┤
│ Analytics & BI   │ Club & EGM       │ Auth/RBAC/Admin  │ LangGraph AI   │
│ `api_*.py`,      │ `club.py`,       │ `auth.py`,       │ `backend/app/  │
│ `target*.py`,    │ `club_egm*.py`,  │ `rbac.py`,       │  agent/`       │
│ `inventory.py`,  │ `club_ladder*`   │ `passkey.py`,    │                │
│ `returns.py`,    │                  │ `face_auth.py`,  │                │
│ `business_*`     │                  │ `admin.py`       │                │
└────────┬─────────┴────────┬─────────┴────────┬─────────┴───────┬────────┘
         │                  │                  │                 │
         ▼                  ▼                  ▼                 ▼
┌───────────────────┐ ┌───────────────┐ ┌──────────────┐ ┌────────────────┐
│ Analytical Store  │ │ Club Store    │ │ Auth & RBAC  │ │ L2 Shared Cache│
│ DuckDB read-only  │ │ PostgreSQL 16 │ │ PostgreSQL 16│ │ Redis          │
│ `data/sr.duckdb`  │ │ `SR_CLUB_PG_  │ │ `SR_AUTH_PG_ │ │ `SR_REDIS_URL` │
│ + `data/archive/  │ │  DSN` (local: │ │  DSN` (local:│ │ + in-process   │
│  *.parquet`       │ │ `club.duckdb`)│ │ `accounts.   │ │ LRU L1 cache   │
│                   │ │               │ │  sqlite`)    │ │                │
└────────▲──────────┘ └───────────────┘ └──────────────┘ └────────────────┘
         │ Atomic staged swap (`db.staged_connect` + `sync.lock`)
┌────────┴────────────────────────────────────────────────────────────────┐
│                  Data Ingestion & Background Sync                       │
├────────────────────────────────────┬────────────────────────────────────┤
│ Direct BI SQL Server Sync          │ Manual Excel & TSV Pipeline        │
│ `bi_scheduler.py` +                │ `excel_uploads.py` + `ingest.py` + │
│ `bi_sync_service.py` +             │ `tools/*` + `scripts/sync.py`      │
│ `inventory_sync.py`                │                                    │
└────────────────────────────────────┴────────────────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| ASGI Entry & Middleware | FastAPI app, lifespan scheduler startup, unified auth/RBAC/blocklist/network middleware, router mounting, static SPA serving | `backend/app/api.py` |
| Configuration | Environment-driven paths, fiscal cores (`kg`, `ch`), holidays, experimental agent flag | `backend/app/config.py` |
| Analytical DB & Staged Writes | Read-only DuckDB connections with transparent `UNION ALL BY NAME` over archived Parquet files; cross-process file-locked staged atomic replacement | `backend/app/db.py` |
| Query & Cache Helpers | L1 in-process LRU + L2 zlib-compressed Redis cache keyed by `db_version()` and `scope_signature()`; core validation, dimension filter builders | `backend/app/query_helpers.py` |
| Auth & RBAC Engine | Signed cookies, passkeys (WebAuthn), face auth, password reset, role/page/core/row-scope enforcement, `ContextVar` request principal, audit log (PostgreSQL or SQLite) | `backend/app/rbac.py`, `backend/app/auth.py` |
| Domain Analytics Routers | Modular FastAPI routers for overview, breakdown/growth/pareto, target (`kg` & `ch`), returns, inventory, business managers, VIP, supervisors, visitors, customers, invoices, quantity | `backend/app/api_*.py`, `backend/app/target*.py`, `backend/app/inventory.py`, `backend/app/returns.py`, `backend/app/business_managers.py` |
| Loyalty & EGM Clubs | Customer Club (`club_b2b`) and Sales Power Club (`club_visitor`) plans, KPI ladders, monthly snapshots, EGM rules/ledger/missions/rewards backed by PostgreSQL or `club.duckdb` | `backend/app/club.py`, `backend/app/club_egm.py`, `backend/app/club_egm_engine.py`, `backend/app/club_ladder*.py`, `backend/app/club_store.py` |
| BI & Inventory Sync | Single-leader scheduler (`scheduler.lock`) extracting `SRSalesProcedure`, `SRPromotionsProcedure`, `SRDatedSalesReturnProcedurewithVAT`, `dbo.Remain`, `dbo.TotalRemain` from SQL Server into staged DuckDB | `backend/app/bi_scheduler.py`, `backend/app/bi_sync_service.py`, `backend/app/inventory_sync.py` |
| Manual Upload & TSV Ingest | Direct `.xlsx` upload conversion and idempotent `\x1f`/`\x1e`-delimited TSV ingestion into DuckDB dimensions and facts | `backend/app/excel_uploads.py`, `backend/app/ingest.py`, `backend/app/schema.py` |
| LangGraph AI Sales Agent | Experimental 3-node StateGraph (`recall` -> `semantic_tools` -> `answer`) grounded in DuckDB semantic queries and persistent agent memory | `backend/app/agent/graph.py`, `backend/app/agent/sales_tool.py`, `backend/app/agent/llm.py`, `backend/app/agent/db.py` |
| Frontend Auth Gate & Router | Lazy-loaded auth gate (password, passkey, face, password reset), hash-based routing, core/month/dimension filter state, error boundary | `frontend/src/main.jsx`, `frontend/src/App.jsx` |
| Executive Shell & Navigation | Two-tier workspace navigation (`SIDEBAR_WORKSPACES` + contextual workspace tabs), RTL layout, pinned shortcuts, mobile dock, notifications, guided tour | `frontend/src/shell/AppShell.jsx`, `frontend/src/layout/navConfig.js`, `frontend/src/DynamicIslandHeader.jsx` |
| Frontend API Client | Fetch wrapper with 15s GET cache, in-flight deduplication, `X-Device-Id` header, automatic 401 `sr-unauthorized` event dispatch, offline snapshot cache | `frontend/src/api.js`, `frontend/src/lib/offlineCache.js` |

## Pattern Overview

**Overall:** Modular Monolith with CQRS-style Read/Write Separation and Dual-Core Multi-Tenancy (`kg` Koopa Gostar vs `ch` Chain Stores).

**Key Characteristics:**
- **Read-only analytical serving:** API workers open `data/sr.duckdb` exclusively with `read_only=True` (`backend/app/db.py:19`), eliminating reader/writer lock contention across the 4 Uvicorn workers.
- **Zero-downtime staged writes:** All DuckDB mutations (BI sync, inventory sync, manual Excel/TSV uploads) operate on a staging copy guarded by `db.sync_file_lock` and atomically swap via `os.replace` (`backend/app/db.py:95-135`).
- **Dual-backend transactional persistence:** Auth/RBAC (`rbac.py`) and Club/EGM (`club_store.py`) target PostgreSQL 16 in production (`SR_AUTH_PG_DSN`, `SR_CLUB_PG_DSN`) and fall back transparently to local SQLite (`accounts.sqlite`) and DuckDB (`club.duckdb`) for local development and pytest suites.
- **Request-scoped RBAC via `ContextVar`:** Middleware sets `rbac.CURRENT` once per request (`backend/app/api.py:133`), allowing all downstream query builders to enforce row-level `branch`, `office`, `supervisor`, `trade_supervisor`, and `business_manager` scoping without threading user parameters through every function.
- **Strict dual-core isolation:** Koopa Gostar (`kg`, field/capillary sales) and Chain (`ch`, chain stores) share the analytical schema (`core` column) but enforce separate RBAC roles (`rbac.SHARED_CORE_ROLES`), separate target pipelines (`fact_target` vs `fact_target_chain`), separate warehouse maps (`inventory_sync.py`), and `KG_ONLY_PAGES` guards on both backend and frontend.

## Layers

**Edge & Transport Layer:**
- Purpose: TLS termination, HTTP security headers (CSP, HSTS, X-Frame-Options), and per-endpoint rate limiting (`sr_login` 5r/m, `sr_analytics` 15r/s, `sr_club` 8r/s).
- Location: `deploy/nginx/copadash.amadehlaziz.com-ssl.conf`, `deploy/sr-api.service`
- Contains: Nginx vhost rules, systemd unit with filesystem hardening (`ProtectSystem=strict`, `ReadWritePaths=/opt/sr/data`).
- Depends on: Local Uvicorn upstream on `127.0.0.1:8000`.
- Used by: Browser SPA/PWA and Android widget clients.

**HTTP Gateway & Middleware Layer:**
- Purpose: Request ID tagging, IP/device/session blocklist enforcement, cookie or widget Bearer authentication, network allowlist check, RBAC route authorization, structured JSON access logging, and static SPA delivery.
- Location: `backend/app/api.py` (lines 88-146, 1179-1202)
- Contains: `require_login` HTTP middleware, `PUBLIC_API` allowlist, auth endpoints, router registrations, `StaticFiles` mount for `frontend/dist/`.
- Depends on: `auth.py`, `rbac.py`, `network_security.py`, `widget_tokens.py`, `login_alerts.py`.
- Used by: All `/api/*` endpoints.

**Domain & Analytics Service Layer:**
- Purpose: Business logic, Jalali calendar calculations, SQL query construction over DuckDB, target pacing, club scoring, and Excel/XLSX export.
- Location: `backend/app/api_*.py`, `backend/app/queries.py`, `backend/app/target*.py`, `backend/app/returns.py`, `backend/app/inventory.py`, `backend/app/club*.py`, `backend/app/business_managers.py`, `backend/app/supervisor.py`, `backend/app/vip.py`
- Contains: FastAPI `APIRouter` modules, pure calculation engines (`club_egm_engine.py`, `club_ladder.py`, `jalali.py`, `normalize.py`), and report builders.
- Depends on: `query_helpers.py`, `db.py`, `rbac.py`, `club_store.py`.
- Used by: `backend/app/api.py`.

**Data Ingestion & Sync Layer:**
- Purpose: Automated SQL Server BI extraction (`kg` + optional `ch`), warehouse inventory snapshots, and manual Excel-to-TSV-to-DuckDB ingestion.
- Location: `backend/app/bi_scheduler.py`, `backend/app/bi_sync_service.py`, `backend/app/inventory_sync.py`, `backend/app/excel_uploads.py`, `backend/app/ingest.py`, `backend/app/schema.py`, `tools/*`, `scripts/sync.py`
- Contains: SQLAlchemy/pyodbc extractors, PyArrow staging loaders, TSV parsers, Parquet year archiving (`archive-year`).
- Depends on: `db.py`, `config.py`, `normalize.py`, `jalali.py`.
- Used by: FastAPI lifespan task (`bi_scheduler.run`), admin trigger endpoints, and CLI scripts.

**Frontend Presentation Layer:**
- Purpose: RTL Persian executive BI interface with lazy-loaded page chunks, hash-synced filter state, Recharts visualizations, theme tokens (`tokens.css`), and PWA/offline support.
- Location: `frontend/src/`
- Contains: Auth gate (`main.jsx`), route/filter controller (`App.jsx`), shell (`shell/AppShell.jsx`), domain pages (`overview/`, `club/`, `admin/`, `branch/`, `returns/`, `target/`, etc.), shared UI primitives (`ui.jsx`, `components/`).
- Depends on: `frontend/src/api.js`, `frontend/src/format.js`, `frontend/src/layout/navConfig.js`.
- Used by: End users via browser/PWA.

## Data Flow

### Primary Request Path (Authenticated Analytics Query)

1. Client calls `get('/breakdown', params)` (`frontend/src/api.js:63`), checking the 15s in-memory `GET_CACHE` and `INFLIGHT` deduplication map, attaching `X-Device-Id`.
2. Nginx applies `sr_analytics` rate limit and proxies `/api/breakdown` to Uvicorn (`deploy/nginx/copadash.amadehlaziz.com-ssl.conf`).
3. `require_login` middleware (`backend/app/api.py:88-146`) validates blocklist, decodes the `HttpOnly` signed session cookie via `rbac.principal_from_token()`, checks IP allowlist (`rbac.check_network_access`), verifies page/method permission (`rbac.allowed`), and binds `principal` into `rbac.CURRENT`.
4. Route handler (e.g. `backend/app/api_analytics.py`) validates `core` via `query_helpers._core()`, constructs a scoped cache key with `cache_key()` combining `db_version()`, `endpoint`, `core`, `scope_signature(p)`, and allowlisted query params (`backend/app/query_helpers.py:81-84`).
5. `api_cache_get()` checks L1 in-process `OrderedDict` and then L2 Redis (`sr:cache:<sha256>`, zlib-compressed JSON).
6. On cache miss, `api_con()` opens `data/sr.duckdb` in `read_only=True` mode (attaching `data/archive/fact_sales_*.parquet` as a unified `fact_sales` view when present), executes scoped SQL applying `unit_multiplier` for carton calculations, stores the result in L1+L2 caches, and closes the connection.
7. Middleware strips `rbac.CURRENT`, attaches `Cache-Control: no-store` and `X-Request-ID`, logs structured JSON latency, and returns JSON to the SPA.

### Automated BI & Inventory Sync Flow

1. On FastAPI startup (`backend/app/api.py:33-40`), each worker spawns `bi_scheduler.run()` (`backend/app/bi_scheduler.py:13`).
2. Only one worker acquires the non-blocking advisory lock `data/scheduler.lock` (`bi_scheduler.py:19`); the remaining workers sleep and retry every 60s for automatic leader failover.
3. At 00:30 nightly and hourly during 08:00–18:00 (or via `POST /api/admin/bi-sync/trigger`), `bi_sync_service` extracts sales, promotions, and returns from SQL Server (`BI_DB_*` for `kg`, optional `CHAIN_BI_DB_*` for `ch`), plus `inventory_sync` extracts `dbo.Remain` / `dbo.TotalRemain`.
4. Sync writes a heartbeat to `data/bi_sync_status.json` every 30s (`SR_SYNC_HEARTBEAT_SECONDS`), loads data into `data/sr_staging.duckdb`, reconciles totals, and atomically replaces `data/sr.duckdb` via `db.safe_replace()` under `sync.lock`.
5. The mtime/size change on `data/sr.duckdb` automatically invalidates `db_version()` across all 4 workers and Redis without explicit cache purges.

### Manual Excel Upload Flow

1. Admin uploads an `.xlsx` workbook from `HealthPage.jsx` to `POST /api/admin/uploads/{kind}` (`backend/app/api.py:1166`).
2. `excel_uploads.handle_excel_upload()` validates extension/size, converts the workbook into `\x1f`/`\x1e`-delimited TSV in `data/raw/` (e.g. `personnel.tsv`, `business_managers.tsv`, `target_kg_<YYYYMM>.tsv`, `target_ch_<YYYYMM>.tsv`, `ret_*.tsv`, `customer.tsv`, `product.tsv`).
3. `ingest.py` opens a staged DuckDB copy via `db.staged_connect()`, upserts the target table, updates `ingest_manifest`, and atomically swaps `data/sr.duckdb`.

**State Management:**
- **Backend:** Stateless HTTP workers; request-scoped identity in `rbac.CURRENT` (`ContextVar`); shared L2 cache in Redis; persistent state split across DuckDB (analytics), PostgreSQL/SQLite (auth/RBAC/audit/tickets/KB), and PostgreSQL/DuckDB (club/EGM).
- **Frontend:** URL hash (`#page/arg?core=kg&month=140509&branch=...`) is the source of truth for navigation and shared dimension filters (`frontend/src/App.jsx:83-96`); React `useState` holds session/filter state; `AppearanceContext.jsx` manages theme/density; `localStorage` stores device ID, pinned nav items, and offline read snapshots (`offlineCache.js`).

## Key Abstractions

**`Principal` & `ContextVar` Row Scoping:**
- Purpose: Encapsulates authenticated user identity, role, allowed pages, allowed cores (`kg`/`ch`), `scope_mode` (`all`, `branch`, `office`, `supervisor`), and per-user assignments (`branches`, `supervisors`, `trade_supervisors`, `business_managers`).
- Examples: `backend/app/rbac.py`, `backend/app/query_helpers.py`
- Pattern: Ambient request context (`rbac.CURRENT`) with fail-closed SQL predicate generation (`rbac.scope_sql()`).

**Two-Tier Scoped Read Cache:**
- Purpose: Eliminates repeated analytical aggregations across 4 workers while preventing cross-tenant/cross-scope data leaks.
- Examples: `backend/app/query_helpers.py` (`db_version`, `scope_signature`, `cache_key`, `cache_get`, `cache_set`)
- Pattern: Version-keyed L1 LRU (`OrderedDict`, max 4096) + L2 Redis (zlib JSON, 6h TTL).

**Staged Atomic DuckDB Writer:**
- Purpose: Enables concurrent multi-worker read-only DuckDB serving while supporting full refreshes and incremental Excel uploads without reader lock failures.
- Examples: `backend/app/db.py` (`sync_file_lock`, `staged_connect`, `safe_replace`)
- Pattern: Copy-on-write staging file + cross-process advisory file lock + retrying `os.replace`.

**Dual-Core Target Dispatch:**
- Purpose: Keeps capillary sales targets (`kg`, `fact_target`) and chain-store targets (`ch`, `fact_target_chain`) completely decoupled in schema, upload format, and reporting dimensions.
- Examples: `backend/app/target.py`, `backend/app/target_sales.py`, `backend/app/target_chain.py`
- Pattern: Core-based router dispatch delegating `ch` to `target_chain.build_chain_report()`.

**Workspace-Tab Navigation & Lazy Chunk Loader:**
- Purpose: Groups 28+ RBAC pages into 8 top-level sidebar workspaces with contextual sub-tabs while keeping initial JS bundle minimal and resilient to post-deploy chunk hash changes.
- Examples: `frontend/src/layout/navConfig.js`, `frontend/src/lib/lazyWithRetry.js`, `frontend/src/App.jsx`
- Pattern: Declarative navigation registry + retry-and-reload dynamic `import()` wrapper.

## Entry Points

**Production ASGI Server:**
- Location: `backend/app/api.py` (re-exported by `backend/app/main.py`)
- Triggers: `uvicorn app.api:app --host 127.0.0.1 --port 8000 --workers 4` via `deploy/sr-api.service`
- Responsibilities: Serves all `/api/*` endpoints, starts single-leader BI scheduler, and serves built SPA assets from `frontend/dist/`.

**CLI Data Ingestion & Archival:**
- Location: `backend/app/ingest.py` (`python -m app.ingest`)
- Triggers: Manual CLI execution, `SR.bat`, `scripts/sync.py`, or `archive-year <YYYY>` maintenance
- Responsibilities: Loads `\x1f`/`\x1e` TSV extracts into `data/sr.duckdb` or archives closed fiscal years to ZSTD Parquet in `data/archive/`.

**Browser SPA / PWA Entry:**
- Location: `frontend/index.html` -> `frontend/src/main.jsx`
- Triggers: Browser navigation to `/`
- Responsibilities: Loads Vazirmatn fonts and design tokens, mounts `AppearanceProvider` and `Gate`, probes `/api/auth/me`, registers `/sw.js`, and lazy-loads `LoginPage` or `App`.

**Android Home-Screen Widget:**
- Location: `android-app/src/main/java/com/copagostar/widget/CopaWidgetProvider.java`
- Triggers: Android AppWidget update broadcast / manual refresh
- Responsibilities: Calls `GET /api/mobile/widget-pulse` with a read-only Bearer widget token (`backend/app/widget_tokens.py`).

## Architectural Constraints

- **Threading & Concurrency:** FastAPI runs 4 separate Uvicorn worker processes (`deploy/sr-api.service:12`). DuckDB does not support multi-process concurrent read/write on a single file; therefore API workers must only open `sr.duckdb` with `read_only=True`, and all writes must go through `db.staged_connect()` + `sync.lock`. Background sync scheduling uses a file lock (`scheduler.lock`) so only one worker runs `bi_scheduler`.
- **Global State:** Module-level singletons exist in `backend/app/query_helpers.py` (`_READ_CACHE`, `_redis_clients`), `backend/app/db.py` (`_STAGED_WRITE_LOCK`, `_SYNC_LOCK_DEPTH`), `backend/app/club_store.py` (`write_lock`, `_pg_pools`, `_ready`), `backend/app/bi_sync_service.py` (`_sync_lock`, `_is_running`), and `frontend/src/api.js` (`GET_CACHE`, `INFLIGHT`). In multi-worker production, per-process caches rely on `db_version()` for consistency and Redis for sharing.
- **Circular Imports & Late Binding:** `backend/app/api.py` imports 25+ domain routers at the bottom of the module (lines 1035-1091) after `app` and middleware are defined, and re-exports helper functions for backwards-compatible test imports (`query_helpers.api_con()` checks `sys.modules["app.api"]` for monkeypatches). `backend/app/agent/graph.py` is imported lazily inside `/api/chat` to avoid LangGraph startup overhead.
- **RBAC Three-Point Synchronization:** Every new frontend page must be registered in `backend/app/rbac.py` (`PAGES` and `PREFIX`/`EXACT`), seeded/updated in the `roles.pages` column of `accounts.sqlite`/PostgreSQL, and added to `frontend/src/layout/navConfig.js` and `frontend/src/App.jsx`.
- **DuckDB Join Optimization:** `LEFT JOIN` clauses against `dim_product` must use pure equality conditions in `ON` (applying fallback priority via `COALESCE` in `SELECT`), avoiding `OR`/`IS NOT NULL` predicates in `ON` that degrade DuckDB Hash Joins into nested loops.
- **Dual-Core Data Isolation:** `ch` (Chain) queries must never join `dim_personnel` or expose `dim_customer` database totals; `branch = 'داخلی'` rows are excluded from `ch` during sync and TSV ingest.

## Anti-Patterns

### Opening `sr.duckdb` Writable from an API Worker

**What happens:** Calling `db.connect(read_only=False)` directly inside an HTTP request handler.
**Why it's wrong:** With 4 Uvicorn workers holding open read-only handles to `data/sr.duckdb`, opening a direct writable handle triggers DuckDB file-lock conflicts and stalls or crashes concurrent requests.
**Do this instead:** Use `query_helpers.api_con()` for reads and `db.staged_connect()` for any DuckDB write (`backend/app/db.py:95`).

### Non-Equality Conditions in `dim_product` `LEFT JOIN`

**What happens:** Writing `LEFT JOIN dim_product p ON (s.unique_product_code = p.unique_product_code OR (s.unique_product_code IS NULL AND s.product_code = p.product_code))`.
**Why it's wrong:** Forces DuckDB into a nested-loop join, inflating `month_sales` queries from ~150 ms to >35 seconds.
**Do this instead:** Use two separate equality `LEFT JOIN`s (by `unique_product_code` and by `product_code`) and resolve priority with `COALESCE` in `SELECT` (`backend/app/target_sales.py`, `backend/app/target_chain.py`).

### Hardcoding Raw Quantities Without `unit_multiplier`

**What happens:** Summing `qty` without applying the official `unit_multiplier` factor derived from `dim_sales_unit`.
**Why it's wrong:** Diverges from official Excel `Sum of QTY` carton totals across SKUs with non-unit sales multipliers.
**Do this instead:** Always use `unit_multiplier`-adjusted carton expressions consistent with `backend/app/ingest.py` and `backend/app/api_quantity.py`.

### Unscoped Cache Keys or Bypassing `scope_signature()`

**What happens:** Caching analytical query results keyed only on URL parameters without `rbac.CURRENT` scope metadata.
**Why it's wrong:** Causes branch/supervisor/business-manager scoped users to receive cached responses computed for another scope or for an unrestricted admin.
**Do this instead:** Always construct keys through `query_helpers.cache_key()` which embeds `db_version()` and `scope_signature(p)` (`backend/app/query_helpers.py:65-84`).

## Error Handling

**Strategy:** Fail-closed authorization and explicit HTTP status codes with Persian user-facing `detail` messages.

**Patterns:**
- **API Middleware & Routes:** Auth/RBAC failures return `401` (`نیاز به ورود`) or `403` (`دسترسی به این بخش مجاز نیست`) with `Cache-Control: no-store`. Missing DuckDB returns `503`. Invalid core or `kg`-only feature called with `core=ch` returns `400`.
- **Database Fallbacks:** Redis cache errors are caught and logged at debug level, degrading gracefully to L1 + DuckDB (`backend/app/query_helpers.py:129-148`). DuckDB `safe_replace` retries transient file locks up to 15 times with exponential backoff (`backend/app/db.py:123-135`).
- **Frontend:** `frontend/src/api.js` normalizes FastAPI `detail` (string or Pydantic validation array) into `Error` objects with `.status` and `.code`, and dispatches the global `sr-unauthorized` event on any `401` to clear offline caches and return to `LoginPage`. `App.jsx` wraps page rendering in an `ErrorBoundary` that auto-reloads on stale Vite chunk errors (`lazyWithRetry.js`).

## Cross-Cutting Concerns

**Logging:**
- Structured JSON access logging per `/api/*` request (`req_id`, `method`, `path`, `status`, `ms`, `user`) via `sr.api` logger (`backend/app/api.py:141-144`).
- Domain loggers (`sr.db`, `sr.cache`, `sr.ingest`, `bi_sync`, `bi_sync.inventory`) emit operational and retry diagnostics.
- Security and admin actions are persisted to `audit_log` (180-day retention via `SR_AUDIT_RETENTION_DAYS`, cleaned on startup).

**Validation:**
- Request bodies validated with Pydantic v2 (`BaseModel`, `Field` length/range limits) and FastAPI `Query` constraints.
- Username, date (`YYYYMM`, Jalali `YYYY/MM/DD`), and `X-Request-ID` formats validated via compiled regexes (`rbac.USERNAME_RE`, `api._REQ_ID_RE`, `bi_sync_service._MONTH_RE`).
- Uploaded Excel files validated for extension, size limits, and required sheet/column structure (`excel_uploads.py`, `vip.py`).

**Authentication:**
- Multi-modal authentication: username/password (salted hash), WebAuthn/Passkeys (`passkey.py`, `api_passkey.py`), camera-based face verification (`face_auth.py`, `api_face.py`), emergency admin OTP, self-service password reset (`password_reset.py`), and read-only Bearer widget tokens (`widget_tokens.py`).
- Brute-force protection via `auth.LoginLimiter` persisted in `login_failures`, plus real-time admin login alerting (`login_alerts.py`) over SMTP or Exchange EWS (HTTPS/NTLM).
- Network security layer (`network_security.py`) enforces IP CIDR allowlists, IP/device/session blocklists, and `Sec-CH-UA-Platform` device fingerprinting.

---

*Architecture analysis: 2026-12-16*

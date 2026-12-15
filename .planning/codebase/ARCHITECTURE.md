---
last_mapped_commit: 8f0af3a65d715c63b022e6eeade74bf31c318b23
last_mapped_at: 2026-12-15
---
# Architecture

**Analysis Date:** 2026-12-15

## Pattern Overview

**Overall:** Hybrid OLAP/OLTP modular monolith with a React SPA frontend served alongside a multi-worker FastAPI backend.

**Key Characteristics:**
- **Dual-Core Domain Isolation (`kg` vs `ch`):** Every analytical query, cache key, RBAC role, target table, and inventory warehouse is scoped by `core` (`kg` = Koopa Gostar capillary sales, `ch` = Chain stores).
- **Read-Only Analytical Engine:** API workers open `sr.duckdb` with `read_only=True` (`backend/app/db.py`), while background sync and uploads use `sync_file_lock` + staged writes to prevent lock contention.
- **Fail-Closed RBAC & Scope ContextVar:** Authentication and RBAC run in `require_login` HTTP middleware (`backend/app/api.py`), injecting a `Principal` into `rbac.CURRENT` (`ContextVar`) so query helpers automatically enforce branch/supervisor/business-manager row scopes.
- **Single-Leader Background Scheduler:** `bi_scheduler.py` acquires a file lock (`data/scheduler.lock`) so only one of the 4 `uvicorn` workers runs scheduled BI syncs.

## Layers

**1. Edge & Middleware (`backend/app/api.py`, `deploy/nginx/`):**
- Nginx terminates TLS (`https://copadash.amadehlaziz.com/`) and applies rate limits (`sr_login`, `sr_analytics`, `sr_club`).
- FastAPI `require_login` middleware checks IP/device blocklists (`network_security.py`), resolves cookie or widget bearer tokens (`auth.py`, `widget_tokens.py`), verifies IP allowlists, enforces `rbac.allowed(principal, method, path)`, and sets `X-Request-ID` + structured JSON logging.

**2. Modular API Routers (`backend/app/`):**
- `api.py` — Core auth, overview, breakdown, filters, health, admin, and static SPA serving
- Domain routers: `api_analytics.py`, `api_quantity.py`, `api_visitors.py`, `api_profile.py`, `api_customer_status.py`, `api_inactive.py`, `api_invoice.py`
- Specialized subsystems: `target.py`, `target_chain.py`, `returns.py`, `inventory.py`, `business_managers.py`, `supervisor.py`, `vip.py`, `club.py`, `club_egm.py`, `club_ladder.py`, `tickets.py`, `notifications.py`, `login_alerts.py`, `knowledge_base.py`, `tour.py`

**3. Analytical & Query Layer (`backend/app/queries.py`, `query_helpers.py`, `analytics_metrics.py`, `target_sales.py`):**
- Shared DuckDB SQL builders using `query_helpers.py` (`_dims`, `_where`, `CHAIN_REGIONS`)
- `fact_sales.qty` is pre-converted to cartons via `unit_multiplier` at ingest/sync time (`ingest.py`, `bi_sync_service.py`)
- Jalali calendar arithmetic handled in `backend/app/jalali.py`

**4. Data Ingestion & Sync (`backend/app/bi_sync_service.py`, `ingest.py`, `excel_uploads.py`, `inventory_sync.py`):**
- Pulls incremental/monthly data from SQL Server (`sql_source.py`) or `.xlsx`/`.tsv` uploads into staging, validates totals, and atomically swaps/updates DuckDB tables.
- Supports `python -m app.ingest archive-year <YYYY>` to offload closed fiscal years to compressed Parquet (`ZSTD`) in `data/archive/`.

**5. Frontend SPA (`frontend/src/`):**
- `main.jsx` — Lazy-loads `App.jsx` and `LoginPage.jsx` with `AppearanceProvider` and stale-chunk reload recovery (`vite:preloadError`).
- `ExecutiveDashboard.jsx` — Two-level navigation shell (`SIDEBAR_WORKSPACES` + `data-workspace-tabs`), pinning, quick search across 29 pages, and `DynamicIslandHeader.jsx`.
- Domain views lazy-loaded via `lazyWithRetry.js` (`frontend/src/lib/`), with offline snapshot caching (`offlineCache.js`).

## Entry Points

- **Backend API:** `backend/app/main.py` -> exports `app` from `backend/app/api.py`
- **Background TSV Watcher:** `scripts/sync.py` (run by `deploy/sr-sync.service`)
- **CLI Ingestion / Archival:** `backend/app/ingest.py` (`python -m app.ingest ...`)
- **Frontend SPA:** `frontend/index.html` -> `frontend/src/main.jsx` -> `frontend/src/App.jsx`

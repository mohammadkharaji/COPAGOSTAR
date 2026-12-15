---
last_mapped_commit: 8f0af3a65d715c63b022e6eeade74bf31c318b23
last_mapped_at: 2026-12-15
---
# Codebase Concerns & Technical Debt

**Analysis Date:** 2026-12-15

## Performance & Query Sensitivity

- **DuckDB Join Plans:** `LEFT JOIN` clauses on `dim_product` or large fact tables degrade severely (~36s vs ~150ms) if non-equality predicates (`IS NOT NULL` or cross-table `OR`) are placed in `ON` instead of `COALESCE` in `SELECT`. Any new analytical query in `queries.py`, `target_sales.py`, `target_chain.py`, or `returns.py` must be checked for Hash Join compatibility.
- **N+1 Query Risk:** Endpoints aggregating across slices (e.g., `returns.py`, `club_ladder_data.py`) must use grouped CTEs rather than per-entity loops.
- **Large Monolithic Modules:** `backend/app/api.py` (1,081 lines) and `backend/app/rbac.py` (1,112 lines) still concentrate middleware, core routes, and schema/migration logic, though domain routers (`api_quantity.py`, `api_visitors.py`, `api_profile.py`) have begun splitting them up.

## Concurrency & Multi-Worker Fragility

- **DuckDB Single-Writer Constraint:** In production (`deploy/sr-api.service`), 4 `uvicorn` workers open `sr.duckdb` in `read_only=True` mode while `sync.py` / `bi_sync_service.py` / `excel_uploads.py` write via `db.sync_file_lock`. Any code path opening `sr.duckdb` writable without `sync_file_lock` or inside an API request handler will cause file-lock contention or corruption.
- **Concurrent Multi-Agent Deployments:** Because `frontend/dist/` is a single compiled bundle and `api.py`/`rbac.py` are shared, deploying without checking `ls -lt /opt/sr/backend/app/` and rebasing `origin/main` risks overwriting another agent's live changes.
- **Stale Chunk Reloads:** Frontend deployments invalidate hashed Vite chunks; `lazyWithRetry.js` and `vite:preloadError` in `main.jsx` mitigate this, but cached HTML or service workers can still trigger transient chunk load errors.

## Security & Access Control

- **Three-Point RBAC Drift:** Adding a page in `frontend/src/` without updating `rbac.PAGES`, `rbac.PREFIX`/`EXACT`, and `roles.pages` in `accounts.sqlite`/`sr_auth` silently hides the page or triggers `403` errors.
- **Core Separation (`kg` vs `ch`):** Chain (`ch`) queries must never join `dim_personnel`, expose `dim_customer` database metrics (`customer_status`, `customer_metrics`), or include `branch = 'داخلی'` rows. Regression coverage relies on `test_chain_rbac.py`, `test_chain_separation.py`, and `ChainSeparation.test.jsx`.
- **Credential & Data Hygiene:** Root directory (`D:/SR/`) contains numerous `.xlsx` reference/data files (`SR-1405.xlsx`, `Product.xlsx`, `اطلاعات کامل مشتریان.xlsx`, etc.) and `.env` files; strict `.gitignore` discipline and explicit `git add <file>` are required to prevent accidental commits.

## Experimental / Optional Subsystems

- **AI Chat Agent (`backend/app/agent/`):** Gated by `ENABLE_EXPERIMENTAL_AGENT` (disabled by default in production) and relies on external OpenAI-compatible LLM endpoints configured in `data/agent_config.json`.
- **Workspace Clutter:** Root directory contains legacy backup folders (`backup-local-*`, `backup-shadcn-pre`, `backup-sync-*`) and `.bat` scripts alongside active `scripts/*.ps1` tooling.

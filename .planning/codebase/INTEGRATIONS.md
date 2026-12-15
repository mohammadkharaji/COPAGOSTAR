---
last_mapped_commit: 8f0af3a65d715c63b022e6eeade74bf31c318b23
last_mapped_at: 2026-12-15
---
# External Integrations

**Analysis Date:** 2026-12-15

## Databases & Storage

**DuckDB (Analytical OLAP):**
- `data/sr.duckdb` via `backend/app/db.py` (`connect(read_only=True)` in API workers, staged write lock via `sync_file_lock` for ingestion/sync)
- Cold archive support: `data/archive/fact_sales_*.parquet` automatically unioned via `UNION ALL BY NAME` in `db.connect(read_only=True)`
- Local fallback for Club DB: `data/club.duckdb` (`backend/app/club_store.py`) when `SR_CLUB_PG_DSN` is unset

**PostgreSQL 16 (Production OLTP):**
- `SR_AUTH_PG_DSN` (`backend/app/rbac.py`) - Users, roles, sessions, widget tokens, audit log, tickets
- `SR_CLUB_PG_DSN` (`backend/app/club_store.py`) - B2B & Visitor loyalty plans, member links, points, EGM gamification ledger/tiers/missions
- Local fallback for Auth DB: `data/accounts.sqlite` (SQLite)

**Redis (Shared L2 Cache):**
- `SR_REDIS_URL` - Shared report cache and club sync state across the 4 `uvicorn` workers (`scope_signature` isolated)

## Upstream BI / ERP Data Sources

**SQL Server (Primary `kg` Core):**
- `backend/app/sql_source.py` & `backend/app/bi_sync_service.py`
- Connects via `pyodbc` (`ODBC Driver 18 for SQL Server`) using read-only `SELECT` queries
- Source procedures/tables: `SRSalesProcedure1405`, `SRPromotionsProcedure1405`, `SRDatedSalesReturnProcedurewithVAT1405`, `dbo.Remain` (inventory)
- Credentials configured via `/etc/sr/bi.env` on server (or `.env` locally)

**SQL Server (Chain `ch` Core):**
- Configured optionally via `CHAIN_BI_DB_HOST` in `/etc/sr/bi_chain.env`
- Syncs chain sales (`branch = 'داخلی'` excluded) and `dbo.TotalRemain` inventory (`backend/app/inventory_sync.py`)

**Excel & TSV Manual Uploads:**
- `backend/app/excel_uploads.py` & `backend/app/manual_uploads.py`
- Direct `.xlsx` uploads via `POST /api/admin/uploads/{kind}` (personnel, business managers, daily returns, customers, monthly targets for `kg` and `targets_chain` for `ch`, products)
- Parsed with `python-calamine` and converted to TSV / ingested into DuckDB

## AI & LLM Services

**LangGraph / OpenAI-Compatible Endpoint:**
- `backend/app/agent/` (`graph.py`, `llm.py`, `sales_tool.py`, `db.py`)
- Uses `langchain-openai` and `langgraph` for natural-language sales analytics chat (`frontend/src/ChatPage.jsx`)
- Runtime config stored in `data/agent_config.json` (`API_KEY`, `BASE_URL`, `MODEL`, allowed models) and manageable via `/api/admin/agent/config` and `/api/admin/agent/test`
- Guarded by `ENABLE_EXPERIMENTAL_AGENT` flag in `backend/app/config.py`

## Email & Notifications

**Login Alerts Mailer (`backend/app/login_alerts.py`):**
- Dispatches asynchronous admin security alerts via FastAPI `BackgroundTasks`
- Supports two transports:
  - `smtp` (STARTTLS / SSL / plain via `smtplib`)
  - `exchange_ews` (Exchange Web Services over HTTPS port 443 with NTLM)
- Configured in `data/login_alerts_config.json` with fallback to `SR_SMTP_*` / `SR_EMAIL_TRANSPORT` env vars

## Mobile & Client Integrations

**Android Widget (`android-app/`):**
- Authenticates via bearer token against `GET /api/mobile/widget-pulse` (`backend/app/widget.py`, `backend/app/widget_tokens.py`)
- Enforced read-only in `require_login` middleware (`backend/app/api.py`)

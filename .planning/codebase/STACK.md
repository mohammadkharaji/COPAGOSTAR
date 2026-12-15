---
last_mapped_commit: 8f0af3a65d715c63b022e6eeade74bf31c318b23
last_mapped_at: 2026-12-15
---
# Technology Stack

**Analysis Date:** 2026-12-15

## Languages

**Primary:**
- Python 3.11+ (`>=3.11` in `backend/pyproject.toml`) - Backend API, OLAP queries, BI sync, ingestion, RBAC, AI agent
- JavaScript (ES Modules, JSX) - React frontend (`frontend/src/`)

**Secondary:**
- SQL (DuckDB SQL, PostgreSQL, SQLite, T-SQL for upstream SQL Server)
- PowerShell (`scripts/*.ps1`) & Batch (`*.bat`) - Windows local tooling, deploy, and backup scripts
- Shell (`install.sh`, `ubuntu-server/`) - Linux production setup

## Runtime

**Backend:**
- Python 3.11+ managed with `uv` (`backend/uv.lock`, `backend/.venv/Scripts/python.exe` locally)
- ASGI server: `uvicorn>=0.54.0` (4 workers in production via `deploy/sr-api.service`)

**Frontend:**
- Node.js + npm (`frontend/package-lock.json`)
- Dev/Build bundler: `vite@^8.3.4` (`frontend/vite.config.js`)

## Frameworks & Core Dependencies

**Backend (`backend/pyproject.toml`):**
- `fastapi>=0.143.0` - REST API framework (`backend/app/api.py` and modular routers `api_*.py`)
- `duckdb>=1.5.6` - Embedded OLAP engine for sales, returns, targets, inventory, and dimensions (`data/sr.duckdb`)
- `pyarrow>=26.0.1` - Parquet archive reading/writing (`data/archive/fact_sales_*.parquet`)
- `psycopg[binary]>=3.2` & `psycopg-pool>=3.2` - PostgreSQL 16 driver & pool for production `sr_club` and `sr_auth`
- `redis>=5.0` - Shared L2 cache across `uvicorn` workers
- `pyodbc>=5.3.0` - ODBC Driver 18 for SQL Server BI sync (`backend/app/sql_source.py`, `backend/app/bi_sync_service.py`)
- `python-calamine>=0.9.0` - Fast Excel `.xlsx` parsing (`backend/app/excel_uploads.py`, `backend/app/xlsx.py`)
- `sqlalchemy>=2.1.8` - SQL toolkit used by AI agent DB layer (`backend/app/agent/db.py`)
- `langchain-openai>=1.7.4` & `langgraph>=1.2.20` - AI agent graph & LLM orchestration (`backend/app/agent/`)

**Frontend (`frontend/package.json`):**
- `react@^19.3.0` & `react-dom@^19.3.0` - UI library
- `tailwindcss@^4.3.3` & `@tailwindcss/vite@^4.3.3` - Utility-first CSS v4
- `recharts@^3.10.1` - Data visualization charts (code-split into `charts-vendor` chunk)
- `lucide-react@^1.55.0` - Iconography
- `@fontsource/vazirmatn@^5.2.8` - Persian/Arabic & Latin typography (`arabic-*` and `latin-*` subsets)
- `clsx@^2.1.1` & `tailwind-merge@^3.7.0` - Class name composition (`frontend/src/lib/`)

**Testing (`backend/pyproject.toml`, `frontend/package.json`):**
- `pytest>=9.1.1` & `httpx>=0.28.1` - Backend unit/integration tests (`backend/tests/`)
- `vitest@^5.1.0`, `@testing-library/react@^16.3.3`, `@testing-library/jest-dom@^7.0.1`, `jsdom@^31.0.1`, `axe-core@^4.14.1` - Frontend unit, design-system guard, and accessibility tests
- `@playwright/test` (`frontend/playwright.config.mjs`) - E2E smoke tests (`frontend/e2e/smoke.spec.mjs`)

## Configuration

**Environment & Files:**
- `backend/app/config.py` - Central paths (`SR_DATA_DIR`, `SR_RAW_DIR`, `SR_DB_PATH`), Jalali holidays (`SR_HOLIDAYS`, `SR_HOLIDAYS_1405`), cores (`kg`, `ch`), feature flags (`ENABLE_EXPERIMENTAL_AGENT`)
- Production env files (referenced in `deploy/sr-api.service`): `/etc/sr/auth.env` (`SR_AUTH_PG_DSN`, `SR_CLUB_PG_DSN`, `SR_REDIS_URL`, `SR_AUTH_USER`, `SR_AUTH_PASS_HASH`), `/etc/sr/bi.env`, `/etc/sr/bi_chain.env`
- Runtime JSON configs in `data/`: `agent_config.json` (LLM config), `login_alerts_config.json` (SMTP/EWS alerts)
- `frontend/vite.config.js` - Dev proxy `/api` -> `http://127.0.0.1:8000`, manual vendor chunk splitting (`react-vendor`, `charts-vendor`)

## Platform & Infrastructure

- **Production OS:** Ubuntu Linux (`178.252.136.184`, SSH port `2222`, domain `https://copadash.amadehlaziz.com/`)
- **Reverse Proxy:** Nginx (`deploy/nginx/`) with rate limiting (`sr_login`, `sr_analytics`, `sr_club`)
- **Daemons:** `deploy/sr-api.service` (FastAPI + static `frontend/dist`), `deploy/sr-sync.service` (`scripts/sync.py` TSV watcher)
- **Mobile Widget:** Android companion app (`android-app/`, `build.ps1`) consuming `/api/mobile/widget-pulse`

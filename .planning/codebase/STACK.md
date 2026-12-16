---
last_mapped_commit: 34db8ab6d85647747799dca0bd56e0ea73bad864
last_mapped_at: 2026-12-16
---
# Technology Stack

**Analysis Date:** 2026-12-16

## Languages

**Primary:**
- Python >=3.11 (local venv: 3.14.0, CI target: 3.11) - Backend REST API, OLAP query layer, BI sync pipeline, RBAC/auth, WebAuthn/face auth, loyalty club engine, and LangGraph AI agent (`backend/app/`)
- JavaScript (ES Modules, JSX) - React single-page dashboard frontend (`frontend/src/`)

**Secondary:**
- SQL (DuckDB SQL, T-SQL, PostgreSQL/SQLite) - Analytical queries (`backend/app/queries.py`, `backend/app/api_*.py`), BI SQL Server extraction (`backend/app/bi_sync_service.py`, `backend/app/sql_source.py`, `backend/app/inventory_sync.py`), and RBAC/club persistence (`backend/app/rbac.py`, `backend/app/club_store.py`)
- Java 17 - Native Android home-screen sales widget (`android-app/src/main/java/com/copagostar/widget/`)
- PowerShell & Windows Batch - Guarded production deploy, backups, DAX/Excel extraction, and Android APK build (`scripts/*.ps1`, `android-app/build.ps1`, `SR.bat`, `start-dashboard.bat`)
- Bash - Ubuntu server provisioning and systemd setup (`install.sh`)
- CSS (Tailwind CSS v4 + custom design tokens) - RTL Persian UI styling (`frontend/src/styles.css`, `frontend/src/styles/tokens.css`)

## Runtime

**Environment:**
- Python >=3.11 (managed by `uv`; CI runs Python 3.11; local dev uses Python 3.14.0 in `backend/.venv`)
- Node.js >=20.19.0 (production `install.sh` and CI target Node 22; local dev runs v26.13.1)
- Android SDK (compile/platform `android-36`, `minSdkVersion` 23, `targetSdkVersion` 34, JDK 17) for `android-app/`

**Package Manager:**
- Backend: `uv` (local v0.11.29) with `backend/pyproject.toml`
  - Lockfile: present (`backend/uv.lock`)
- Frontend: `npm` (local v11.20.0) with `frontend/package.json`
  - Lockfile: present (`frontend/package-lock.json`)
- Android: Direct Android SDK CLI toolchain (`aapt2`, `javac`, `d8`, `zipalign`, `apksigner` via `android-app/build.ps1`) — no Gradle wrapper

## Frameworks

**Core:**
- FastAPI `>=0.143.0` - Backend HTTP API, middleware, background tasks, and SPA static serving (`backend/app/api.py`, `backend/app/api_*.py`)
- Uvicorn `>=0.54.0` - ASGI server (`uvicorn app.api:app --workers 4` in `deploy/sr-api.service`)
- React `^19.3.0` & `react-dom ^19.3.0` - Frontend SPA UI (`frontend/src/main.jsx`, `frontend/src/App.jsx`)
- Tailwind CSS `^4.3.3` (`@tailwindcss/vite ^4.3.3`) - Utility-first styling integrated into Vite (`frontend/vite.config.js`)
- LangGraph `>=1.2.20` & `langchain-openai >=1.7.4` - Experimental conversational sales analytics agent (`backend/app/agent/graph.py`, `backend/app/agent/llm.py`)

**Testing:**
- Pytest `>=9.1.1` & HTTPX `>=0.28.1` - Backend unit/API/RBAC/cache-isolation tests (`backend/tests/`, configured in `backend/pyproject.toml`)
- Vitest `^5.1.0` & jsdom `^31.0.1` - Frontend unit/component tests (`frontend/vitest.config.js`, `frontend/src/**/*.test.{js,jsx}`)
- React Testing Library (`@testing-library/react ^16.3.3`, `@testing-library/jest-dom ^7.0.1`) - Component assertions (`frontend/src/test-setup.js`)
- `axe-core ^4.14.1` - Automated WCAG accessibility assertions in Vitest (`frontend/src/`)
- Playwright (`@playwright/test`) - Browser E2E suite targeting `msedge` in `fa-IR` locale (`frontend/playwright.config.mjs`, `frontend/e2e/`)

**Build/Dev:**
- Vite `^8.3.4` (`@vitejs/plugin-react ^6.1.2`) - Frontend dev server (proxies `/api` to `http://127.0.0.1:8000`) and production bundler with manual vendor chunk splitting (`react-vendor`, `charts-vendor`) in `frontend/vite.config.js`
- `agentation ^3.1.2` - Frontend dev tooling dependency (`frontend/package.json`)

## Key Dependencies

**Critical:**
- `duckdb >=1.5.6` - Embedded analytical OLAP engine for `sr.duckdb` (read-only API connections + atomic staged writes + Parquet archive `UNION ALL` in `backend/app/db.py`) and local fallback for `club.duckdb`
- `pyarrow >=26.0.1` - Columnar data transfer during BI sync and ZSTD Parquet fiscal-year archiving (`backend/app/bi_sync_service.py`, `backend/app/inventory_sync.py`, `backend/app/ingest.py`)
- `psycopg[binary] >=3.2` & `psycopg-pool >=3.2` - PostgreSQL 16 driver and connection pooling for multi-worker RBAC (`sr_auth`) and club (`sr_club`) stores (`backend/app/rbac.py`, `backend/app/club_store.py`)
- `pyodbc >=5.3.0` & `sqlalchemy >=2.1.8` - Direct SQL Server BI extraction (`backend/app/bi_sync_service.py`, `backend/app/sql_source.py`) and SQLite ORM for agent memory (`backend/app/agent/db.py`)
- `redis >=5.0` - Shared L2 report cache across 4 Uvicorn workers and multi-worker WebAuthn challenge store (`backend/app/query_helpers.py`, `backend/app/passkey.py`)
- `webauthn >=2.5,<4` & `@simplewebauthn/browser ^14.2.0` - FIDO2 / Passkey passwordless and MFA authentication (`backend/app/passkey.py`, `frontend/src/`)
- `opencv-python-headless >=4.9` & `numpy >=1.26` - Local camera-based face detection/recognition (YuNet + SFace ONNX models) and geometric liveness checks (`backend/app/face_auth.py`)
- `python-calamine >=0.9.0` - Fast Rust-backed Excel (`.xlsx`) reader for direct server uploads (`backend/app/excel_uploads.py`, `backend/app/xlsx.py`)
- `recharts ^3.10.1` - Data visualization charts in the React dashboard (`frontend/src/`)
- `lucide-react ^1.55.0` - UI icon set
- `qrcode ^1.5.4` - Client-side QR generation for PC-to-phone Passkey/Face Auth enrollment and widget pairing
- `@fontsource/vazirmatn ^5.2.8` - Self-hosted Persian typography (Arabic/Latin subsets; zero external font CDN calls)
- `clsx ^2.1.1` & `tailwind-merge ^3.7.0` - Conditional Tailwind class merging

**Infrastructure:**
- `nginx` - HTTPS reverse proxy, HTTP/2, security headers/CSP, and multi-zone rate limiting (`deploy/nginx/copadash.amadehlaziz.com-ssl.conf`)
- `systemd` - Service supervision and sandboxing for `sr-api` and `sr-sync` (`deploy/sr-api.service`, `deploy/sr-sync.service`)
- `unixodbc-dev` / `ODBC Driver 18 for SQL Server` - System ODBC stack required by `pyodbc` (`.github/workflows/ci.yml`, `backend/app/sql_source.py`)
- `curl` - Invoked via `subprocess` for Microsoft Exchange EWS NTLM email delivery (`backend/app/login_alerts.py`)

## Configuration

**Environment:**
- Backend reads environment variables via `os.environ` (populated in production by systemd `EnvironmentFile` units `/etc/sr/auth.env`, `/etc/sr/bi.env`, `/etc/sr/bi_chain.env` in `deploy/sr-api.service`) and local `.env` fallback in `backend/app/sql_source.py` and `backend/app/agent/llm.py`.
- Runtime-editable JSON configs in `DATA_DIR` (`backend/app/config.py`): `data/agent_config.json`, `data/login_alerts_config.json`, `data/login_alerts_state.json`, `data/bi_sync_status.json`.
- Key config categories: auth (`SR_AUTH_USER`, `SR_AUTH_PASS_HASH`, `SR_AUTH_SECRET`, `SR_COOKIE_SECURE`), PostgreSQL (`SR_AUTH_PG_DSN`, `SR_CLUB_PG_DSN`), Redis (`SR_REDIS_URL`), BI SQL Server (`BI_DB_*`, `CHAIN_BI_DB_*`, `SR_BI_YEAR`), WebAuthn (`SR_WEBAUTHN_*`), Face Auth (`SR_FACE_*`), Agent (`ENABLE_EXPERIMENTAL_AGENT`, `AGENT_LLM_*`, `SR_AGENT_DB`), Email (`SR_EMAIL_TRANSPORT`, `SR_SMTP_*`), and Jalali holidays (`SR_HOLIDAYS`, `SR_HOLIDAYS_<YYYY>`).

**Build:**
- `backend/pyproject.toml` - Python project metadata, dependencies, `pytest` configuration
- `frontend/vite.config.js` - Vite build, React & Tailwind v4 plugins, `@` path alias, dev `/api` proxy, manual vendor chunking
- `frontend/vitest.config.js` - Vitest jsdom environment and test setup
- `frontend/playwright.config.mjs` - Playwright E2E runner configuration
- `frontend/jsconfig.json` - `@/*` import alias for editor tooling
- `android-app/build.ps1` - End-to-end Android APK compilation, dexing, zipaligning, and signing

## Platform Requirements

**Development:**
- Windows (PowerShell; `;` command separator) or Linux/macOS
- Python >=3.11 + `uv` (plus `unixodbc-dev` on Linux if installing `pyodbc` from source)
- Node.js >=20.19 (recommended 22) + `npm`
- Optional: Microsoft ODBC Driver 17/18 for SQL Server (for direct BI sync), JDK 17 + Android SDK Build-Tools 35 / Platform 36 (for `android-app/build.ps1`), ONNX face models in `data/models/` (for face auth)

**Production:**
- Ubuntu 22.04+ Linux server (`/opt/sr/`, domain `copadash.amadehlaziz.com`)
- Systemd services: `sr-api` (4 Uvicorn workers bound to `127.0.0.1:8000`) and `sr-sync` (`scripts/sync.py` TSV watcher)
- Nginx TLS 1.2/1.3 reverse proxy with strict CSP and rate-limit zones
- Local PostgreSQL 16 (`sr_auth`, `sr_club`) and Redis instance
- Network access to internal BI SQL Server instances (port 1433) and optional Exchange/SMTP server

---

*Stack analysis: 2026-12-16*

---
last_mapped_commit: 34db8ab6d85647747799dca0bd56e0ea73bad864
last_mapped_at: 2026-12-16
---
<!-- refreshed: 2026-12-16 -->
# Codebase Structure

**Analysis Date:** 2026-12-16

## Directory Layout

```text
SR/
├── backend/                    # FastAPI Python backend, DuckDB/PG analytics, BI sync, tests
│   ├── app/                    # Application package (ASGI app, routers, services, storage)
│   │   └── agent/              # LangGraph experimental AI sales assistant
│   ├── scripts/                # Backend maintenance & seeding scripts
│   ├── tests/                  # Pytest unit, integration, RBAC, and isolation suites
│   ├── pyproject.toml          # Python dependencies and tool config
│   └── uv.lock                 # Locked uv dependency graph
├── frontend/                   # React 19 + Vite + Tailwind v4 RTL Persian SPA/PWA
│   ├── public/                 # Static PWA assets (manifest, service worker, icons)
│   ├── src/                    # Frontend source code and Vitest tests
│   │   ├── admin/              # Admin panel tabs (RBAC, chain access, login alerts, network)
│   │   ├── assets/             # Bundled images/media
│   │   ├── branch/             # Branch & region analytics page
│   │   ├── club/               # B2B Customer Club, Visitor Sales Power Club & EGM UI
│   │   ├── components/         # Shared dashboard primitives, modals, overlays
│   │   ├── customer_status/    # Customer database status table components
│   │   ├── customers/          # Cohort, RFM, and churn analysis panels
│   │   ├── exec/               # Executive summary widgets
│   │   ├── face/               # Face authentication camera capture component
│   │   ├── growth/             # Growth & decline analysis page
│   │   ├── layout/             # Navigation & workspace configuration (`navConfig.js`)
│   │   ├── lib/                # Utility modules (`lazyWithRetry.js`, `offlineCache.js`)
│   │   ├── monthly/            # Monthly sales trend page
│   │   ├── overview/           # Sales overview page, KPI cards, charts, alerts, header
│   │   ├── passkey/            # WebAuthn passkey onboarding & settings panels
│   │   ├── returns/            # Distribution returns charts & tables
│   │   ├── shell/              # AppShell, RailSidebar, MobileDock, NotificationBell
│   │   ├── styles/             # Design tokens (`tokens.css`) and surface styles
│   │   ├── target/             # Target page UI primitives
│   │   ├── tour/               # Guided onboarding tour state & components
│   │   └── trend/              # Daily sales trend page
│   ├── index.html              # SPA HTML entry
│   ├── package.json            # Frontend dependencies & scripts
│   └── vite.config.js          # Vite build, manual chunks, and dev API proxy
├── android-app/                # Native Android home-screen widget project (Java + APK build)
├── deploy/                     # Production systemd unit files and Nginx HTTPS configs
│   └── nginx/                  # Nginx vhost configs with CSP and rate-limiting zones
├── scripts/                    # PowerShell/Python deploy, publish, backup, and DAX sync scripts
├── tools/                      # Standalone Excel-to-TSV converters for manual data extracts
│   ├── convert_customer/       # Master customer workbook converter
│   ├── convert_product/        # Product master workbook converter
│   ├── monthly-target/         # Monthly target workbook converter
│   └── returns/                # Distribution returns workbook converter
├── docs/                       # Architecture audits, EGM roadmap, and feature specs
│   ├── audit-sr/               # 360-degree BI/RBAC/UX audit reports & 4-phase roadmap
│   └── superpowers/            # Design specs and implementation plans
├── .planning/                  # GSD planning artifacts, codebase maps, phase plans/summaries
├── data/                       # Runtime DuckDB/SQLite databases, raw TSVs, Parquet archives (gitignored)
├── AGENTS.md                   # Universal AI agent directives and golden invariants
├── CLAUDE.md                   # Claude-specific project guide and operational reference
├── GEMINI.md                   # Gemini/Antigravity project rules and stack reference
└── NOTEBOOK_MEMORY.md          # Persistent domain memory (data model, KPIs, rules)
```

## Directory Purposes

**`backend/app/`:**
- Purpose: Core FastAPI backend serving all REST endpoints, authentication, RBAC, analytical DuckDB queries, club/EGM logic, BI SQL Server sync, and manual Excel uploads.
- Contains: 66 Python modules (routers, services, storage adapters, sync pipelines) plus `agent/` subpackage.
- Key files: `backend/app/api.py`, `backend/app/rbac.py`, `backend/app/db.py`, `backend/app/query_helpers.py`, `backend/app/bi_sync_service.py`, `backend/app/ingest.py`, `backend/app/club_store.py`.

**`backend/app/agent/`:**
- Purpose: Experimental LangGraph-based Persian sales assistant (`ENABLE_EXPERIMENTAL_AGENT`).
- Contains: StateGraph workflow, semantic DuckDB query tools, LLM provider config/health, and agent memory store.
- Key files: `backend/app/agent/graph.py`, `backend/app/agent/sales_tool.py`, `backend/app/agent/llm.py`, `backend/app/agent/db.py`.

**`backend/tests/`:**
- Purpose: Automated backend test suite covering APIs, RBAC, dual-core separation, cache isolation, BI sync, inventory, club/EGM, and auth flows.
- Contains: 65 pytest test modules and shared fixtures.
- Key files: `backend/tests/conftest.py`, `backend/tests/test_api.py`, `backend/tests/test_rbac.py`, `backend/tests/test_cache_isolation.py`, `backend/tests/test_chain_separation.py`, `backend/tests/test_inventory.py`.

**`frontend/src/`:**
- Purpose: React 19 RTL executive BI dashboard, club portals, admin console, and Vitest component/accessibility tests.
- Contains: Top-level page components, 18 feature subdirectories, design tokens, API client, and 26 `.test.jsx` test suites.
- Key files: `frontend/src/main.jsx`, `frontend/src/App.jsx`, `frontend/src/api.js`, `frontend/src/ExecutiveDashboard.jsx`, `frontend/src/layout/navConfig.js`, `frontend/src/shell/AppShell.jsx`, `frontend/src/styles/tokens.css`.

**`frontend/src/club/`:**
- Purpose: Role-split lazy chunks for Customer Club (`B2BClubPage.jsx`), Sales Power Club (`VisitorClubPage.jsx`), Club Admin (`ClubAdminPage.jsx`), achievement ladders, and EGM panels.
- Contains: 10 JSX components, 1 domain helper (`ladder.js`), and 4 test files.
- Key files: `frontend/src/club/B2BClubPage.jsx`, `frontend/src/club/VisitorClubPage.jsx`, `frontend/src/club/ClubAdminPage.jsx`, `frontend/src/club/LadderLeaderboard.jsx`.

**`frontend/src/admin/`:**
- Purpose: Lazy-loaded administrative sub-tabs for RBAC roles/users, chain core access, network IP/device security, passkey tools, login alerts, and activity logs.
- Contains: 7 JSX modules and 1 test file.
- Key files: `frontend/src/admin/ChainAccessTab.jsx`, `frontend/src/admin/NetworkSecurityTab.jsx`, `frontend/src/admin/LoginAlertsTab.jsx`, `frontend/src/admin/AdminLoginAlerts.jsx`.

**`deploy/`:**
- Purpose: Production Linux server configuration for `copadash.amadehlaziz.com`.
- Contains: Systemd service definitions and Nginx HTTPS/HTTP reverse-proxy configs.
- Key files: `deploy/sr-api.service`, `deploy/sr-sync.service`, `deploy/nginx/copadash.amadehlaziz.com-ssl.conf`.

**`scripts/` & `tools/`:**
- Purpose: Operational automation for Windows-to-Linux deployment, database backup/transfer, DAX extraction, and standalone Excel-to-TSV conversion.
- Contains: PowerShell scripts (`.ps1`), Python converters (`.py`), and Windows batch launchers (`.bat`).
- Key files: `scripts/deploy.ps1`, `scripts/publish_to_server.ps1`, `scripts/backup_server.ps1`, `scripts/sync.py`, `tools/monthly-target/convert_target.py`, `tools/returns/convert_returns.py`.

**`android-app/`:**
- Purpose: Lightweight Android home-screen widget displaying live sales pulse via `/api/mobile/widget-pulse`.
- Contains: Java source (`CopaWidgetProvider.java`, `MainActivity.java`), Android XML resources, and `build.ps1`.
- Key files: `android-app/src/main/java/com/copagostar/widget/CopaWidgetProvider.java`, `android-app/build.ps1`.

**`docs/`:**
- Purpose: Technical specifications, 360-degree architecture/UX/BI audits, and feature design docs.
- Contains: Markdown audit reports, roadmaps, and specs.
- Key files: `docs/audit-sr/00-SR-ROADMAP.md`, `docs/audit-sr/LIVE_360_AUDIT_REPORT.md`, `docs/visitor-club.md`, `docs/mobile-widget.md`.

## Key File Locations

**Entry Points:**
- `backend/app/api.py`: Primary FastAPI ASGI application (`app`), middleware, router assembly, and static SPA mount.
- `backend/app/main.py`: Thin re-export of `app` from `backend/app/api.py`.
- `backend/app/ingest.py`: CLI entry point (`python -m app.ingest`) for TSV ingestion and fiscal-year Parquet archival.
- `frontend/src/main.jsx`: React root, font/token imports, `Gate` auth bootstrap, and service worker registration.
- `frontend/src/App.jsx`: Authenticated SPA controller, hash routing, lazy page registry, and shared filter state.

**Configuration:**
- `backend/app/config.py`: Paths (`DATA_DIR`, `RAW_DIR`, `DB_PATH`), `CORES`, `HOLIDAYS`, and feature flags.
- `backend/app/schema.py`: Column mappings, dimension schemas, and `LIMITATIONS` metadata.
- `backend/pyproject.toml`: Python runtime and dev/test dependencies.
- `frontend/vite.config.js`: Vite build config, `react-vendor`/`charts-vendor` manual chunking, and `/api` dev proxy.
- `frontend/src/styles/tokens.css`: Semantic CSS custom properties for dark and light themes.
- `deploy/sr-api.service`: Production 4-worker Uvicorn launch command and env file bindings (`/etc/sr/*.env`).

**Core Logic:**
- `backend/app/db.py`: Read-only DuckDB + Parquet archive view attachment and file-locked staged atomic replacement.
- `backend/app/rbac.py`: Roles, users, scopes, `PAGES`/`PREFIX`/`EXACT`, sessions, audit log, and PostgreSQL/SQLite persistence.
- `backend/app/query_helpers.py`: L1/L2 Redis scoped caching, `scope_signature()`, core enforcement, and shared SQL filter helpers.
- `backend/app/bi_sync_service.py` & `backend/app/inventory_sync.py`: SQL Server to DuckDB direct sync pipelines for `kg` and `ch`.
- `backend/app/target.py`, `backend/app/target_sales.py`, `backend/app/target_chain.py`: Target vs actual and pacing engines for capillary (`kg`) and chain (`ch`) cores.
- `backend/app/club_egm_engine.py` & `backend/app/club_ladder.py`: Loyalty scoring, gamification rules, and KPI ladder calculations.
- `frontend/src/api.js`: HTTP client with caching, deduplication, device headers, and 401 handling.
- `frontend/src/layout/navConfig.js`: Canonical `NAV`, `WORKSPACES`, `SIDEBAR_WORKSPACES`, and mobile dock registry.

**Testing:**
- `backend/tests/conftest.py`: Pytest environment isolation (temp data dirs, mock auth/DB setup).
- `backend/tests/test_*.py`: 65 backend test modules covering endpoints, RBAC, sync, club, inventory, and security.
- `frontend/src/test-setup.js`: Vitest + React Testing Library + jsdom setup.
- `frontend/src/**/*.test.jsx`: 26 frontend unit, layout, RBAC, accessibility (`axe-core`), and design-system guard tests.

## Naming Conventions

**Files:**
- Backend routers extracted from `api.py`: `api_<domain>.py` (e.g., `backend/app/api_analytics.py`, `backend/app/api_visitors.py`, `backend/app/api_quantity.py`).
- Backend domain services/routers: `snake_case.py` (e.g., `business_managers.py`, `inventory_sync.py`, `login_alerts.py`).
- Backend tests: `test_<feature>.py` inside `backend/tests/` (e.g., `test_chain_separation.py`, `test_cache_isolation.py`).
- Frontend page & UI components: `PascalCase.jsx` (e.g., `TargetPage.jsx`, `InventoryPage.jsx`, `OverviewKPICards.jsx`).
- Frontend utilities, hooks, and config modules: `camelCase.js` or `use<Name>.js(x)` (e.g., `navConfig.js`, `lazyWithRetry.js`, `useOverviewLayout.jsx`).
- Frontend tests: `<ComponentOrFeature>.test.jsx` co-located beside the component or under `frontend/src/` (e.g., `DesignSystemGuard.test.jsx`, `SalesOverviewLayout.test.jsx`).
- Raw TSV extracts in `data/raw/`: `sr_<core>_<YYYYMM>.tsv`, `target_<core>_<YYYYMM>.tsv`, `ret_<core>_<YYYYMMDD>_<HHMM>.tsv`.

**Directories:**
- Backend packages: `lowercase` (`app/`, `agent/`, `tests/`, `scripts/`).
- Frontend feature directories: `lowercase` or `snake_case` matching domain/page IDs (`overview/`, `club/`, `admin/`, `customer_status/`, `shell/`, `returns/`, `target/`).

## Where to Add New Code

**New Analytical Page / Feature:**
- Backend router & logic: `backend/app/api_<feature>.py` (or `backend/app/<feature>.py`), mounted in `backend/app/api.py` via `app.include_router(...)`.
- RBAC registration (mandatory 3-point sync): Add page ID to `PAGES` and route prefix to `PREFIX`/`EXACT` in `backend/app/rbac.py`, seed/migrate default roles in `backend/app/admin.py` / `rbac.py`.
- Frontend page: `frontend/src/<Feature>Page.jsx` (or `frontend/src/<feature>/<Feature>Page.jsx`), lazy-loaded in `frontend/src/App.jsx` via `lazyWithRetry(...)`, and registered in `frontend/src/layout/navConfig.js`.
- Tests: `backend/tests/test_<feature>.py` and `frontend/src/<Feature>.test.jsx`.

**New Club or Admin Sub-Panel:**
- Club UI: `frontend/src/club/<PanelName>.jsx` + backend logic in `backend/app/club*.py`.
- Admin UI: `frontend/src/admin/<TabName>Tab.jsx` (lazy-loaded in `frontend/src/AdminPage.jsx`) + backend routes in `backend/app/admin.py`.

**Shared Utilities & UI Primitives:**
- Backend query/cache/scope helpers: `backend/app/query_helpers.py`
- Backend Jalali date & Persian text helpers: `backend/app/jalali.py`, `backend/app/normalize.py`
- Frontend formatting & API helpers: `frontend/src/format.js`, `frontend/src/api.js`, `frontend/src/lib/`
- Frontend reusable UI components: `frontend/src/ui.jsx`, `frontend/src/components/`

## Special Directories

**`data/`:**
- Purpose: Runtime analytical DuckDB (`sr.duckdb`), local fallback databases (`accounts.sqlite`, `club.duckdb`), raw TSV files (`data/raw/`), archived fiscal-year Parquet files (`data/archive/fact_sales_*.parquet`), JSON runtime configs (`agent_config.json`, `login_alerts_config.json`), sync status (`bi_sync_status.json`), and advisory locks (`sync.lock`, `scheduler.lock`).
- Generated: Yes
- Committed: No (excluded by `.gitignore`)

**`frontend/dist/`:**
- Purpose: Production Vite bundle served directly by FastAPI `StaticFiles` at `/` (`backend/app/api.py:1179-1202`).
- Generated: Yes (`npm run build` in `frontend/`)
- Committed: No

**`graphify-out/`:**
- Purpose: Project knowledge graph generated by `graphify update .`.
- Generated: Yes
- Committed: No (tracked locally via `.graphifyignore`)

**`.planning/`:**
- Purpose: GSD project state, roadmap, requirements, phase plans/summaries, and `.planning/codebase/` architecture maps.
- Generated: Maintained by GSD workflows
- Committed: Yes (filtered out when creating clean PR branches)

**Root Excel workbooks (`*.xlsx`) & local `backup-*` folders:**
- Purpose: Local operational source workbooks and historical local snapshots in the developer workspace.
- Generated: Manual / operational
- Committed: No (`*.xlsx`, `*.tsv`, `*.duckdb`, `*.sqlite` are excluded from git)

---

*Structure analysis: 2026-12-16*

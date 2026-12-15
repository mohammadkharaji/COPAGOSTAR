---
last_mapped_commit: 8f0af3a65d715c63b022e6eeade74bf31c318b23
last_mapped_at: 2026-12-15
---
# Codebase Structure

**Analysis Date:** 2026-12-15

## Directory Layout

```
D:/SR/
├── backend/                  # Python FastAPI backend & tests
│   ├── app/                  # Application modules & routers
│   │   ├── agent/            # LangGraph AI chat agent (db.py, graph.py, llm.py, sales_tool.py)
│   │   ├── api*.py           # Main API & modular domain routers
│   │   ├── club*.py          # Loyalty club, EGM gamification, & ladder engines
│   │   ├── target*.py        # Capillary (kg) & chain (ch) target calculations
│   │   ├── bi_*.py           # SQL Server BI sync & leader-locked scheduler
│   │   ├── inventory*.py     # Warehouse inventory sync & reporting
│   │   ├── rbac.py           # Roles, pages, scopes, & audit log
│   │   └── ...               # Auth, Jalali, normalization, Excel/TSV ingest
│   ├── scripts/              # Backend maintenance & seeding scripts (e.g., seed_azar1405_club_plans.py)
│   ├── tests/                # Pytest test suite (test_*.py, conftest.py)
│   ├── pyproject.toml        # Python dependencies & pytest config
│   └── uv.lock               # Locked dependency graph
├── frontend/                 # React 19 + Vite + Tailwind v4 SPA
│   ├── src/
│   │   ├── admin/            # Admin tabs (ChainAccessTab, LoginAlertsTab, AdminLoginAlerts, etc.)
│   │   ├── branch/           # Branch & regional analysis views
│   │   ├── club/             # Role-split Club pages (B2B, Visitor, Admin)
│   │   ├── components/       # Shared UI components
│   │   ├── customer_status/  # Customer database status components
│   │   ├── customers/        # Customer analytics components
│   │   ├── exec/             # Executive overview & KPI components
│   │   ├── growth/           # Growth comparison components
│   │   ├── layout/           # Navigation config (navConfig.js) & layout primitives
│   │   ├── lib/              # Utilities (lazyWithRetry.js, offlineCache.js, etc.)
│   │   ├── monthly/          # Monthly breakdown components
│   │   ├── overview/         # OverviewHeader & cascading filter bar
│   │   ├── returns/          # ReturnsCharts & return analysis
│   │   ├── shell/            # ExecShell & workspace chrome
│   │   ├── styles/           # tokens.css & antigravity.css
│   │   ├── target/           # targetPrimitives & target subviews
│   │   ├── tour/             # Guided product tour
│   │   ├── trend/            # Trend chart components
│   │   ├── *.jsx             # Top-level page components (*Page.jsx)
│   │   └── *.test.jsx        # Vitest unit, guard, & axe-core accessibility tests
│   ├── e2e/                  # Playwright E2E smoke tests (smoke.spec.mjs)
│   ├── vite.config.js        # Vite build & proxy configuration
│   └── vitest.config.js      # Vitest test configuration
├── deploy/                   # Production systemd units & Nginx configs
│   ├── nginx/                # Reverse proxy & rate-limiting configuration
│   ├── sr-api.service        # FastAPI 4-worker systemd unit
│   └── sr-sync.service       # TSV sync watcher systemd unit
├── scripts/                  # Deployment, backup, reconciliation, & sync scripts
├── android-app/              # Native Android mobile widget (build.ps1)
├── docs/                     # Audit reports & roadmaps (docs/audit-sr/)
├── data/                     # Runtime DBs & raw/archive files (gitignored)
└── .planning/                # GSD planning & codebase maps
```

## Key Locations & Naming Conventions

**Backend (`backend/app/`):**
- **Routers:** `api_<domain>.py` (e.g., `api_analytics.py`, `api_quantity.py`, `api_visitors.py`, `api_profile.py`)
- **Domain Engines:** `<domain>.py` (e.g., `returns.py`, `inventory.py`, `business_managers.py`, `vip.py`)
- **Tests:** `backend/tests/test_<feature>.py`

**Frontend (`frontend/src/`):**
- **Page Components:** PascalCase ending in `Page.jsx` (e.g., `TargetPage.jsx`, `InventoryPage.jsx`, `HealthPage.jsx`)
- **Feature Folders:** lowercase domain folders (`admin/`, `club/`, `overview/`, `target/`, `returns/`)
- **Tests:** Co-located `*.test.jsx` in `frontend/src/` (plus `frontend/e2e/*.spec.mjs`)

**RBAC Synchronization Points (Mandatory for New Pages):**
1. `backend/app/rbac.py` -> `PAGES` tuple and `PREFIX` / `EXACT` route map
2. Auth DB (`accounts.sqlite` / PostgreSQL `sr_auth`) -> `roles.pages` JSON array
3. `frontend/src/ExecutiveDashboard.jsx` & `frontend/src/App.jsx` -> Navigation & route registration

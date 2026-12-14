# Codebase Architecture Map — SR (نبض فروش | کوپا گستر)

> **Mapped:** 2026-12-14

## High-Level Topology

```
[Nginx + SSL + Rate Limit]
   ├── /assets/*, /index.html  ──► React 19 SPA (frontend/dist, RTL Persian, Vazirmatn)
   └── /api/*, /health/*       ──► FastAPI (4 Uvicorn workers, backend/app/api.py + modular api_*.py)
                                      ├── DuckDB (data/sr.duckdb, read_only=True + data/archive/*.parquet)
                                      ├── PostgreSQL 16 (sr_auth RBAC/sessions/audit + sr_club B2B/Visitor)
                                      └── Redis (L2 report cache scoped by scope_signature)
```

## Frontend Architecture (`frontend/src/`)

- **Entry & Auth Gate:** `main.jsx` wraps `<Gate />` in `MotionConfig` (`./lib/motionShim`) and `AppearanceProvider`, switching between `LoginPage.jsx` and `App.jsx`.
- **Shell & Routing:** `App.jsx` manages hash-based routing (`#<page>?<dims>`), core switching (`kg` vs `ch`), shared cascading filter state (`SHARED_KEYS`), and lazy page imports. `ExecutiveDashboard.jsx` (`1,501` lines) currently holds both the executive shell (`ExecShell`, `NAV`, `WORKSPACES`, `SIDEBAR_WORKSPACES`, mobile drawer/dock, workspace sub-tab bar) and dashboard helpers.
- **Design System:**
  - `DESIGN.md` defines Apple HIG + Liquid Glass (floating chrome only) + Fluid Physical Motion + Persian typography rules.
  - `styles/tokens.css` defines semantic CSS variables (`--sr-*`) for light/dark themes, reduced-transparency, and increased-contrast.
  - `styles.css` (`1,678` lines) + `kokonut.css` carry legacy and utility styles with `286` `!important` overrides.
- **Domain Modules:**
  - `overview/` (`SalesOverview.jsx`, `OverviewHeader.jsx`, `OverviewKPICards.jsx`, `OverviewCharts.jsx`, `HoldingAndAlertsSection.jsx`)
  - `monthly/`, `trend/`, `growth/`, `branch/`
  - `club/` + `ClubPages.jsx` (B2B Club, Visitor Club Ladder, Admin Club)
  - `admin/` + `AdminPage.jsx` (`ChainAccessTab`, `AdminLoginAlerts`, `LoginAlertsTab`, `AdminActivityTabs`, `rbacUi`)
  - Standalone analytical pages: `TargetPage`, `ReturnsPage`, `InventoryPage`, `CustomerMetricsPage`, `CustomerStatusPage`, `ProductBrandPage`, `VisitorPage`, `SupervisorPage`, `VipCustomersPage`, `BusinessManagersPage`, `HealthPage`, `KnowledgeBasePage`, `TicketsPage`, `ChatPage`.

## Non-Negotiable Invariants

1. **RBAC 3-Point Sync:** New pages must be registered in `backend/app/rbac.py` (`PAGES` + `PREFIX`/`EXACT`), `roles.pages` migration, and frontend `NAV`/`WORKSPACES`.
2. **Core Isolation (`kg` vs `ch`):** Chain (`ch`) excludes `club_b2b`, `club_visitor`, `visitor`, `vip_customers`, `potential`, personnel hierarchy filters, and Kopa `dim_customer` stats.
3. **Direct-on-`main` Workflow:** No feature branches or worktrees; explicit per-file `git add`; `graphify update .`, `CLAUDE.md`, and `GEMINI.md` updated after every task.
4. **RTL & Numeric Precision:** `lang="fa" dir="rtl"`, chart containers `dir="ltr"`, numbers via `.sr-num-display`/`.sr-num-inline` (`tabular-nums`), zero negative `letter-spacing` on Persian text.

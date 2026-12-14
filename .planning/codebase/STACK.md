# Codebase Stack Map — SR (نبض فروش | کوپا گستر)

> **Mapped:** 2026-12-14  
> **Source:** Direct workspace inspection (`D:\SR`), `frontend/package.json`, `frontend/vite.config.js`, `CLAUDE.md`, `NOTEBOOK_MEMORY.md`

## Core Runtime & Frameworks

| Layer | Technology | Version / Details |
|---|---|---|
| **Frontend** | React + Vite + Tailwind CSS + Recharts | React `19.3.0`, Vite `8.3.4`, Tailwind CSS `4.3.3` (`@tailwindcss/vite`), Recharts `3.10.1`, `lucide-react` `1.55.0`, `@fontsource/vazirmatn` `5.2.8` |
| **Frontend Tests** | Vitest + Testing Library + axe-core | Vitest `5.1.0`, `@testing-library/react` `16.3.3`, `jsdom` `31.0.1`, `axe-core` `4.14.1` (18 test files, 93 tests) |
| **Backend** | FastAPI + DuckDB + PostgreSQL 16 + Redis | Python `>=3.11` (`uv` venv), 57 modules in `backend/app/`, 59 test files in `backend/tests/`, `uvicorn --workers 4` |
| **Data Stores** | DuckDB (`sr.duckdb` + ZSTD Parquet archives), PostgreSQL 16 (`sr_auth`, `sr_club`; SQLite/DuckDB fallback in tests), Redis L2 cache | Read-only DuckDB connections in API; single-leader `bi_scheduler` lock |
| **Deployment** | Ubuntu 24.04 (`sr-prod`, `178.252.136.184:2222`), Nginx + systemd (`sr-api`, `sr-sync`) | Canonical deploy: `scripts/deploy.ps1` directly from `main` |

## Measured Frontend Bundle Snapshot (2026-12-14, `vite build`)

| Asset / Chunk | Raw Size | Gzip Size | Notes |
|---|---:|---:|---|
| `charts-vendor-*.js` | `442.41 kB` | `123.39 kB` | Recharts + d3 + victory-vendor (imported by 20 page/chart modules) |
| `index-*.css` | `320.47 kB` | `46.19 kB` | `styles.css` (1,678 lines / 108.9 KB) + `tokens.css` + `kokonut.css` + Tailwind + Fontsource |
| `react-vendor-*.js` | `207.13 kB` | `64.96 kB` | React + ReactDOM + scheduler |
| `index-*.js` (entry) | `186.66 kB` | `49.79 kB` | Eagerly bundles `App.jsx`, `LoginPage.jsx` (771L), `ExecutiveDashboard.jsx` (1,501L) |
| `ClubPages-*.js` | `118.38 kB` | `27.31 kB` | Monolithic `ClubPages.jsx` (1,170L) serving 3 roles (`ClubPage`, `MyClub`, `MyVisitorClub`) |
| `AdminPage-*.js` | `103.30 kB` | `20.02 kB` | All admin tabs bundled in one chunk |
| `SalesOverview-*.js` | `66.30 kB` | `15.88 kB` | Primary landing dashboard |
| `HealthPage-*.js` | `65.56 kB` | `14.73 kB` | Data health + manual Excel uploads + agent config |
| `CustomerMetricsPage-*.js` | `52.78 kB` | `10.97 kB` | Customer cohorts & metrics |
| `MobileWidgetView-*.js` | `39.33 kB` | `10.89 kB` | Disabled widget (`WIDGET_ENABLED = False`), 862 lines |
| Font files (`vazirmatn-*`) | 30 files | — | `woff` + `woff2` across `arabic`, `latin`, `latin-ext` (weights 400–800) |
| `motion` (`package.json`) | Dead dep | — | Listed in `package.json` (`^14.13.0`) & `vite.config.js`, **0 imports** in `src/` |

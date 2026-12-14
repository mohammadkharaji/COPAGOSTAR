# Phase 1 Research — Frontend Audit, Test Hygiene & Bundle Optimization

> **Phase:** `01-frontend-audit-perf-ux`  
> **Date:** 2026-12-14  
> **Requirements Covered:** `FE-01`, `FE-02`, `FE-03`, `FE-04`

## 1. Live Test Baseline Findings (`FE-01`)

Running `npm --prefix D:/SR/frontend test -- --run` on 2026-12-14 produced:
- **Result:** `1 failed | 17 passed (18 files)` — `92 passed | 1 failed (93 tests)` in `12.38s`.
- **Root Cause of Failure:** `frontend/src/ChainSeparation.test.jsx:125` (`still shows the club tab and the visitor tab for kg`) asserts `screen.getAllByText('پروفایل ویزیتور').length > 0` in the top-level sidebar. In the uncommitted 2-level navigation refactor in `frontend/src/ExecutiveDashboard.jsx`, `'پروفایل ویزیتور'` moved inside the workspace sub-tab bar (`data-workspace-tabs`) rather than top-level `SIDEBAR_WORKSPACES`.
- **React `act(...)` Warnings:**
  - `src/ChainSeparation.test.jsx` (`AgentHealthSection` async config fetch resolves after unmount/assertion).
  - `src/AdminPage.test.jsx` (`AdminPage` async tab fetches resolve without `waitFor`/flush).

## 2. Measured Bundle & Asset Analysis (`FE-02`, `FE-03`, `FE-04`)

Running `npm --prefix D:/SR/frontend run build` (`vite v8.3.4`, `2.41s`) measured:

| Artifact | Current Raw | Current Gzip | Finding |
|---|---:|---:|---|
| `index-*.js` | `186.66 kB` | `49.79 kB` | `main.jsx` eagerly imports `LoginPage.jsx` (`771`L) + `App.jsx` (`450`L), and `App.jsx:4` eagerly imports `ExecutiveDashboard.jsx` (`1,501`L). |
| `index-*.css` | `320.47 kB` | `46.19 kB` | `styles.css` (`1,678`L, `286` `!important`), `tokens.css`, `kokonut.css`, Tailwind v4, and 5 full Fontsource weights (`400`–`800`). |
| `ClubPages-*.js` | `118.38 kB` | `27.31 kB` | `ClubPages.jsx` (`1,170`L) exports `ClubPage`, `MyClub`, `MyVisitorClub` from one file; every club role downloads all 3 views. |
| `AdminPage-*.js` | `103.30 kB` | `20.02 kB` | `AdminPage.jsx` (`778`L) eagerly imports `ChainAccessTab` (`673`L), `AdminActivityTabs` (`477`L), `LoginAlertsTab` (`448`L), etc. |
| `charts-vendor-*.js` | `442.41 kB` | `123.39 kB` | Shared Recharts chunk across 20 files; already split from `index.js`, so keeping shell free of `recharts` keeps non-chart roles (`login`, `admin`, `tickets`) off this chunk. |
| `MobileWidgetView-*.js` | `39.33 kB` | `10.89 kB` | Lazy chunk, `862`L; keep isolated until product decides on archival. |
| `motion` package | `0` imports | — | Dead dependency in `frontend/package.json` (`^14.13.0`) and `vite.config.js` (`motion-vendor`). |
| Vazirmatn fonts | 30 files | — | `@fontsource/vazirmatn/{400..800}.css` emits `arabic` + `latin` + `latin-ext` in both `.woff2` and legacy `.woff`. Using `arabic-*.css` + `latin-*.css` (or variable woff2) eliminates `latin-ext` and cuts font asset count. |

## 3. Design System Audit Preview (Feeds Phase 2)

Static scan of `frontend/src/` on 2026-12-14 recorded baseline counts for Phase 2 tracking:
- `transition-all`: **217** occurrences (forbidden by `DESIGN.md`).
- `!important` in CSS: **286** occurrences.
- `tracking-tight` / negative `letter-spacing`: **80** occurrences (must be verified as numeric/Latin-only, zero on Persian text).
- `backdrop-blur` in JSX: **56** occurrences (must be floating chrome only).
- Hardcoded `#0F1412` / `#090C0B`: **27** occurrences (must migrate to `tokens.css` variables).

## 4. Risks & Guardrails

- **RBAC & Core Isolation:** Extracting `navConfig.js` / `AppShell.jsx` from `ExecutiveDashboard.jsx` must preserve all named exports (`ExecShell`, `NAV`, `WORKSPACES`, `SIDEBAR_WORKSPACES`, `MODULAR_PILLARS`) or re-export them from `ExecutiveDashboard.jsx` so existing imports and tests never break.
- **No Backend / API Contract Changes:** Phase 1 is 100% frontend + test hygiene; all tasks are `two-way` reversible.
- **Direct-on-`main`:** Keep commits atomic (one concern per commit) and do not stage unrelated backend uncommitted files unless explicitly part of the commit.

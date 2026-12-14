# Phase 3 Research — Heavy Page Decomposition, Chunk Slimming & Visual/Test QA

> **Phase:** `03-heavy-page-decomposition-qa`  
> **Date:** 2026-12-14  
> **Scope:** Decompose the heaviest >1,000-line frontend files along clean domain seams, lazy-load secondary tabs in `HealthPage`, silence remaining test stderr noise in `SalesOverviewLayout.test.jsx`, and verify production build & deploy readiness.

## 1. Measured Oversized Files (2026-12-14)

| File | Lines | Size | Built Chunk (Raw / Gzip) | Clean Extraction Seam |
|---|---:|---:|---|---|
| `ExecutiveDashboard.jsx` | `1,567` | `71 KB` | Inside `App-*.js` (`131.93 kB` / `34.20 kB`) | Lines `62–267` → `layout/navConfig.js`; mobile drawer/dock → `layout/MobileNavChrome.jsx` |
| `TargetPage.jsx` | `1,503` | `64 KB` | `TargetPage-*.js` (`42.64 kB` / `9.50 kB`) | Lines `31–337` (constants, `TrajectoryTooltip`, `StatusBadge`, `TargetProgressBar`) → `target/targetPrimitives.jsx` |
| `HealthPage.jsx` | `1,238` | `64 KB` | `HealthPage-*.js` (`65.69 kB` / `14.79 kB`) | Lazy-load `AgentHealthSection` (`587`L) + extract manual Excel upload cards (`health/ManualUploadsTab.jsx`) |
| `ReturnsPage.jsx` | `1,054` | `51 KB` | `ReturnsPage-*.js` (`41.13 kB` / `9.92 kB`) | Lines `36–490` (`AppleDonutBreakdown`, `MonthlyReturnTrend`, tooltips, badges) → `returns/ReturnsCharts.jsx` |
| `branch/BranchRegionPage.jsx` | `1,171` | `60 KB` | `BranchRegionPage-*.js` (`38.49 kB` / `8.45 kB`) | Defer to follow-on if needed (already modularized under `branch/`). |

## 2. Remaining Test Stderr Noise

- `frontend/src/overview/SalesOverviewLayout.test.jsx` passes `5/5` tests, but emits React stderr warnings (`The tag <linearGradient> is unrecognized in this browser` / `<stop>` / `<defs>`) because its Recharts mock renders child `<defs><linearGradient>` inside a `<div>` instead of an `<svg>`. Updating the mock to render `<svg>` for chart wrappers eliminates all remaining stderr noise from `vitest run`.

## 3. Backward-Compatibility & RBAC Guardrails

- `ExecutiveDashboard.jsx` MUST continue re-exporting `ExecShell`, `NAV`, `WORKSPACES`, `SIDEBAR_WORKSPACES`, `ADMIN_NAV`, `MODULAR_PILLARS`, `UTILITY_PILLAR`, and `getDockTabs` so `App.jsx` and all 19 test files require zero breaking import rewrites.
- `HealthPage.jsx` lazy-loaded `AgentHealthSection` must wrap in `<Suspense>` and keep `HealthPage.test.jsx` and `ChainSeparation.test.jsx` 100% green.
- All tasks are `two-way` reversible pure refactors with zero API, RBAC, or behavioral changes.

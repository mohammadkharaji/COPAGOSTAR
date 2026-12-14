# Codebase Concerns & Measured Technical Debt — SR

> **Mapped:** 2026-12-14 (verified via live `vite build`, `vitest run`, and static code audit)

## 1. Active Regression (Blocking)

- **Failing Vitest Suite (`1 failed / 93 total`):** `src/ChainSeparation.test.jsx:125` (`still shows the club tab and the visitor tab for kg`) fails against the uncommitted 2-level sidebar refactor in `ExecutiveDashboard.jsx`, where `'پروفایل ویزیتور'` moved from top-level sidebar into a workspace sub-tab.
- **React `act(...)` warnings** persist in `ChainSeparation.test.jsx` (`AgentHealthSection`) and `AdminPage.test.jsx` (`AdminPage`).

## 2. Frontend Bundle & Loading Performance

- **Oversized CSS (`320.47 kB` raw / `46.19 kB` gzip):** `styles.css` (`1,678` lines, `108.9 KB`) contains `286` `!important` declarations and legacy rules duplicating Tailwind v4 & `tokens.css`.
- **Heavy Entry Chunk (`186.66 kB` raw / `49.79 kB` gzip):** `main.jsx` eagerly imports both `LoginPage.jsx` (`771` lines) and `App.jsx`, while `App.jsx:4` eagerly imports the `1,501`-line `ExecutiveDashboard.jsx` instead of extracting a lightweight `AppShell` + `navConfig`.
- **Monolithic Role/Tab Chunks:**
  - `ClubPages-*.js` (`118.38 kB` raw / `27.31 kB` gzip) bundles admin, B2B, and visitor clubs together.
  - `AdminPage-*.js` (`103.30 kB` raw / `20.02 kB` gzip) bundles all admin tabs eagerly.
- **Dead / Unneeded Assets:**
  - `motion` (`^14.13.0`) in `frontend/package.json` & `vite.config.js` has **0 imports** across `frontend/src/`.
  - `MobileWidgetView.jsx` (`862` lines, `39.33 kB` chunk) is built despite `WIDGET_ENABLED = False`.
  - 30 Vazirmatn font files (`woff` + `woff2`, including unused `latin-ext` and legacy `.woff`).

## 3. UI/UX & Design System Drift (`DESIGN.md` & Apple HIG)

- **`transition-all` violations (`217` occurrences):** Violates `DESIGN.md` motion rules (animates layout/paint properties instead of GPU-composited `transform`/`opacity`).
- **Negative `letter-spacing` / `tracking-tight` (`80` occurrences):** Risk of breaking Persian (`Vazirmatn`) ligatures whenever applied to Persian headings/labels instead of numeric/Latin spans.
- **`backdrop-blur` in JSX (`56` occurrences):** Needs audit to ensure blur/Liquid Glass is strictly restricted to floating chrome (headers, sidebars, drawers, popovers, sheets) and removed from content cards/tables.
- **Hardcoded dark hex (`#0F1412` / `#090C0B` — `27` occurrences):** Bypasses `tokens.css` semantic variables (`--sr-bg-canvas`, `--sr-bg-surface`), creating light/dark drift and contrast inconsistencies.
- **Oversized Page Components:** 9 files exceed 900 lines (`styles.css` 1,678; `ExecutiveDashboard.jsx` 1,501; `TargetPage.jsx` 1,431; `HealthPage.jsx` 1,196; `ClubPages.jsx` 1,170; `BranchRegionPage.jsx` 1,123; `ReturnsPage.jsx` 993; `CustomerMetricsPage.jsx` 956; `CustomerStatusPage.jsx` 944).

# Phase 2 Research — Design System Unification, Persian Typography & Apple HIG Craft

> **Phase:** `02-design-system-hig-craft`  
> **Date:** 2026-12-14  
> **Requirements Covered:** `FE-05`, `FE-06`  
> **Design Authorities:** [DESIGN.md](file:///D:/SR/DESIGN.md), Apple HIG (`liquid-glass.md`, `accessibility.md`, `color.md`, `typography.md`), `styles/tokens.css`

## 1. Measured Violation Inventory (2026-12-14, Non-Test `frontend/src/`)

| Category | Total Count | Files Affected | Top Offenders | Rule Violated |
|---|---:|---:|---|---|
| **Hardcoded Dark Hex (`#0F1412`, `#090C0B`, `#0B100E`)** | **45** | 25 | `BranchRegionPage.jsx` (6), `ProfilePage.jsx` (4), `OverviewHeader.jsx` (4), `InventoryPage.jsx` (3), `BusinessManagersPage.jsx` (2), `CustomerPage.jsx` (2), `InactiveCustomersPage.jsx` (2), `ProductBrandPage.jsx` (2), `SupervisorPage.jsx` (2), `GrowthAnalysis.jsx` (2) | `DESIGN.md` & HIG Lens 3: single token source (`tokens.css`); no hardcoded dark hex |
| **`transition-all` / `transition: all`** | **217** | 37 | `CustomerStatusPage.jsx` (28), `ReturnsPage.jsx` (16), `BranchRegionPage.jsx` (16), `MobileWidgetView.jsx` (15), `TargetPage.jsx` (12), `GrowthAnalysis.jsx` (10), `DailyTrend.jsx` (10), `MonthlyTrend.jsx` (9), `ProductBrandPage.jsx` (8), `CustomerStatusTable.jsx` (8) | `DESIGN.md` Interaction & Motion: `transition-all` is forbidden; animate only `transform`/`opacity`/`colors` |
| **Negative `letter-spacing` / `tracking-tight`** | **80** | 29 | `CustomerMetricsPage.jsx` (13), `styles.css` (7), `ProductBrandPage.jsx` (5), `TargetPage.jsx` (5), `GrowthAnalysis.jsx` (5), `BranchRegionPage.jsx` (4), `MonthlyTrend.jsx` (4), `DailyTrend.jsx` (4), `HealthPage.jsx` (3), `OverviewKPICards.jsx` (3) | `DESIGN.md` Typography: `letter-spacing: 0` mandatory on Persian (`Vazirmatn`) text; negative tracking allowed ONLY on numbers/Latin |
| **`backdrop-blur` in JSX** | **57** | 30 | `MobileWidgetView.jsx` (4), `ReturnsPage.jsx` (4), `VisitorPage.jsx` (4), `CustomerPage.jsx` (3), `KnowledgeBasePage.jsx` (3), `ActivityRingsWidget.jsx` (2), `AdminPage.jsx` (2), `ChatPage.jsx` (2), `DynamicIslandHeader.jsx` (2), `InactiveCustomersPage.jsx` (2) | `liquid-glass.md` §Where the material belongs & `DESIGN.md` Surfaces: Liquid Glass strictly on floating chrome, NEVER on content cards/tables |
| **`!important` in CSS** | **293** | 2 | `styles.css` (289), `styles/tokens.css` (4) | Maintainability & Dark/Light token predictability |

## 2. Apple HIG Layer Discipline Check (`liquid-glass.md`)

- **Allowed floating chrome (keep `.sr-liquid-glass` / `backdrop-blur`):**
  - Desktop floating sidebar, mobile top bar, mobile bottom dock (`ExecutiveDashboard.jsx`)
  - `DynamicIslandHeader.jsx` & its popover
  - Modals, dialogs, bottom sheets, popovers, dropdown menus, chart tooltips
- **Content layer (MUST remove `backdrop-blur`, use `.sr-surface-card` / `bg-[var(--sr-bg-surface)]`):**
  - KPI cards, filter bars embedded in page flow, summary panels, data tables, tab bars inside content pages (`AdminPage.jsx`, `ReturnsPage.jsx`, `VisitorPage.jsx`, `CustomerPage.jsx`, `KnowledgeBasePage.jsx`, `ActivityRingsWidget.jsx`, etc.).

## 3. Accessibility & Regression Prevention Gaps (`FE-06`)

- `frontend/src/Accessibility.test.jsx` currently runs `axe-core` on `LoginPage` and `DynamicIslandHeader`, plus RTL checks on `index.html`.
- **Missing automated guards:**
  1. `axe-core` check on `ExecShell` (desktop sidebar + 2-level workspace sub-tab bar + mobile header/dock) in both **Dark** and **Light** appearance modes.
  2. A lightweight static **Design System Guard test** (`frontend/src/DesignSystemGuard.test.jsx`) that enforces zero regressions for hardcoded `#0F1412`/`#090C0B`/`#0B100E`, zero `transition-all` in cleaned modules, and zero Persian-heading `tracking-tight`!

## 4. Risks & Guardrails

- **No Functional / Business Logic Changes:** Phase 2 touches styling, CSS tokens, transitions, typography classes, and tests only. All tasks are `two-way` reversible.
- **Visual Parity:** Replacing `#0F1412`/`#0B100E` with `var(--sr-bg-surface)` (`#14171D` in dark, `#FFFFFF` in light) and `#090C0B` with `var(--sr-bg-canvas)` (`#090B0E` in dark, `#F5F5F7` in light) aligns every page with `tokens.css` WCAG AA+ contrast (`≥ 4.5:1`).

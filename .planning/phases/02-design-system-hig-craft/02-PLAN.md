---
phase: 2
slug: 02-design-system-hig-craft
title: "یکپارچه‌سازی سیستم طراحی، تایپوگرافی فارسی و انطباق Apple HIG"
requirements: [FE-05, FE-06]
mode: tracer-first
reversibility: two-way
status: planned
created: 2026-12-14
---

# Phase 2 Plan — Design System Unification, Persian Typography & Apple HIG Craft

> **Objective:** Eliminate `DESIGN.md` & Apple HIG drift across `frontend/src/` (`45` hardcoded dark hex values, `217` `transition-all` usages, `80` `tracking-tight`/negative-spacing usages audited for Persian text, `57` `backdrop-blur` usages audited for layer discipline), prune redundant `!important` blocks in `styles.css`, and lock the gains with automated `axe-core` + `DesignSystemGuard` tests.

---

## Wave 1 (Tracer Slice): Token Unification & Automated Guardrails (`FE-05`, `FE-06`)

> **Why first (Tracer):** Eliminating all `45` hardcoded dark hex values (`#0F1412`, `#090C0B`, `#0B100E`) and adding `DesignSystemGuard.test.jsx` proves the semantic token pipeline end-to-end and prevents drift from returning.

### Task 1.1 — Replace All 45 Hardcoded Dark Hex Values with Semantic `tokens.css` Variables
- **Reversibility:** `two-way`
- **Files:** 25 files in `frontend/src/` (led by `branch/BranchRegionPage.jsx`, `ProfilePage.jsx`, `overview/OverviewHeader.jsx`, `InventoryPage.jsx`, `AdminPage.jsx`, `BusinessManagersPage.jsx`, `CustomerPage.jsx`, `InactiveCustomersPage.jsx`, `ProductBrandPage.jsx`, `SupervisorPage.jsx`, `growth/GrowthAnalysis.jsx`, etc.)
- **Action:**
  1. Map surface backgrounds (`bg-[#0F1412]/...`, `bg-[#0B100E]/...`) → `bg-[var(--sr-bg-surface)]` (or `.sr-surface-card` for cards).
  2. Map canvas backgrounds (`bg-[#090C0B]`) → `bg-[var(--sr-bg-canvas)]`.
  3. Preserve Light/Dark readability using `tokens.css` variables rather than hardcoded dark hexes.
- **Verification:** Static grep for `#0F1412|#090C0B|#0B100E` across non-test `frontend/src/` returns **`0`** matches.

### Task 1.2 — Add `DesignSystemGuard.test.jsx` & Expand `Accessibility.test.jsx`
- **Reversibility:** `two-way`
- **Files:**
  - `frontend/src/DesignSystemGuard.test.jsx` (new)
  - `frontend/src/Accessibility.test.jsx`
- **Action:**
  1. Create `DesignSystemGuard.test.jsx` asserting:
     - `0` hardcoded `#0F1412`/`#090C0B`/`#0B100E` in non-test `src/`.
     - `0` `transition-all` once Wave 2 completes (incrementally tightened per wave).
     - `tokens.css` preserves `@media (prefers-reduced-transparency: reduce)` and `@media (prefers-contrast: more)`.
  2. Extend `Accessibility.test.jsx` with `axe-core` checks for `ExecShell` (2-level workspace sidebar + sub-tab bar) in both `dark` and `light` appearance modes.
- **Verification:** `npm --prefix D:/SR/frontend test -- --run src/Accessibility.test.jsx src/DesignSystemGuard.test.jsx` → 100% green.

---

## Wave 2 (Parallelizable): Motion Hygiene & Persian Typography Audit (`FE-05`)

### Task 2.1 — Replace All 217 `transition-all` / `transition: all` Usages with Explicit Properties
- **Reversibility:** `two-way`
- **Files:** 37 files in `frontend/src/` (top: `CustomerStatusPage.jsx` 28, `ReturnsPage.jsx` 16, `BranchRegionPage.jsx` 16, `MobileWidgetView.jsx` 15, `TargetPage.jsx` 12, `GrowthAnalysis.jsx` 10, `DailyTrend.jsx` 10, `MonthlyTrend.jsx` 9, `ProductBrandPage.jsx` 8, `CustomerStatusTable.jsx` 8, etc.)
- **Action:**
  1. Replace `transition-all` on buttons/tabs/cards/inputs with `transition-colors` (when only color/bg/border changes) or `transition-[background-color,border-color,color,transform]` (when scale/translate is also used).
  2. Replace `transition: all` in CSS with explicit `transform`, `opacity`, `background-color`, `border-color`.
  3. Enable the `0 transition-all` assertion in `DesignSystemGuard.test.jsx`.
- **Verification:** Static grep for `transition-all|transition:\s*all` across non-test `frontend/src/` returns **`0`** matches.

### Task 2.2 — Audit & Fix All 80 `tracking-tight` / Negative `letter-spacing` Usages for Persian RTL
- **Reversibility:** `two-way`
- **Files:** 29 files in `frontend/src/` (top: `CustomerMetricsPage.jsx` 13, `styles.css` 7, `ProductBrandPage.jsx` 5, `TargetPage.jsx` 5, `GrowthAnalysis.jsx` 5, `BranchRegionPage.jsx` 4, `MonthlyTrend.jsx` 4, `DailyTrend.jsx` 4, `HealthPage.jsx` 3, `OverviewKPICards.jsx` 3)
- **Action:**
  1. Remove `tracking-tight` / negative `letter-spacing` from every Persian heading, label, badge, or button text (preserving `letter-spacing: 0` so Vazirmatn letter connections never break).
  2. Keep negative tracking strictly on numeric KPI values (`tabular-nums` / `.sr-num-display`) or Latin identifiers where intentional.
- **Verification:** All Persian headings/labels across the 29 files have zero negative `letter-spacing`; Vitest suite green.

---

## Wave 3: Liquid Glass Layer Discipline & `styles.css` `!important` Reduction (`FE-05`)

### Task 3.1 — Enforce Apple HIG Liquid Glass Layer Discipline Across 57 `backdrop-blur` Usages
- **Reversibility:** `two-way`
- **Files:** 30 files in `frontend/src/` (focus on content pages: `ReturnsPage.jsx`, `VisitorPage.jsx`, `CustomerPage.jsx`, `KnowledgeBasePage.jsx`, `ActivityRingsWidget.jsx`, `AdminPage.jsx`, `ChatPage.jsx`, `InactiveCustomersPage.jsx`, `MobileWidgetView.jsx`)
- **Action:**
  1. Keep `.sr-liquid-glass` / `backdrop-blur` strictly on floating functional chrome (`ExecutiveDashboard.jsx` sidebar/mobile header/dock, `DynamicIslandHeader.jsx`, modals, popovers, sheets, chart tooltips).
  2. Remove `backdrop-blur-*` from all content-layer cards, KPI tiles, filter panels, and tables, migrating them to opaque `.sr-surface-card` / `bg-[var(--sr-bg-surface)]`.
- **Verification:** Every remaining `backdrop-blur` in `frontend/src/` is documented as floating chrome (modals, popovers, sheets, header, sidebar, dock, tooltips); zero content cards use blur.

### Task 3.2 — Prune Redundant Dark-Mode `!important` Overrides in `styles.css` (`289` → `< 120`)
- **Reversibility:** `two-way`
- **Files:** `frontend/src/styles.css`
- **Action:**
  1. Audit the dark-mode fallback blocks (`styles.css` lines ~1480–1628 and ~659–862) and remove dead/redundant `!important` overrides for classes already migrated to `tokens.css` or removed in Phase 1.
  2. Keep essential compatibility rules intact and verify both Dark & Light rendering + `Accessibility.test.jsx`.
- **Verification:** `!important` count in `styles.css` drops significantly (`< 150` or documented safe floor); `index-*.css` size drops further; all tests pass.

---

## Wave 4: Full Verification Gate & Post-Task Sync (`FE-05`, `FE-06`)

### Task 4.1 — End-to-End Verification & Mandatory Repository Updates
- **Commands:**
  1. `npm --prefix D:/SR/frontend test -- --run` (100% green, 0 `act(...)` warnings, including `DesignSystemGuard.test.jsx` & expanded `Accessibility.test.jsx`)
  2. `npm --prefix D:/SR/frontend run build` (record before/after CSS & violation metrics in `.planning/phases/02-design-system-hig-craft/02-SUMMARY.md`)
  3. `graphify update .` + sync `CLAUDE.md`, `GEMINI.md`, `.planning/ROADMAP.md`, `.planning/STATE.md`.

---

## Success Criteria (Goal-Backward Check)

- [ ] `FE-05a`: `0` hardcoded `#0F1412`/`#090C0B`/`#0B100E` in non-test `frontend/src/`.
- [ ] `FE-05b`: `0` `transition-all` / `transition: all` in non-test `frontend/src/`.
- [ ] `FE-05c`: `0` negative `letter-spacing` / `tracking-tight` on Persian copy.
- [ ] `FE-05d`: `backdrop-blur` restricted strictly to floating functional chrome (`liquid-glass.md`).
- [ ] `FE-05e`: Redundant `!important` overrides pruned from `styles.css`.
- [ ] `FE-06`: `Accessibility.test.jsx` (`axe-core` Dark + Light) and `DesignSystemGuard.test.jsx` pass 100%.

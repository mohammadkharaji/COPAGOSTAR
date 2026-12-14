---
phase: 3
slug: 03-heavy-page-decomposition-qa
title: "تجزیه صفحات تحلیلی سنگین، سبک‌سازی چانک سلامت داده و پایداری تست‌ها"
requirements: [FE-02, FE-06]
mode: tracer-first
reversibility: two-way
status: planned
created: 2026-12-14
---

# Phase 3 Plan — Heavy Page Decomposition, Chunk Slimming & Test Hygiene

> **Objective:** Decompose the 4 heaviest >1,000-line frontend files (`ExecutiveDashboard.jsx`, `HealthPage.jsx`, `TargetPage.jsx`, `ReturnsPage.jsx`) along clean domain seams, lazy-load `AgentHealthSection` inside `HealthPage` to shrink its chunk by ~40%, silence the remaining SVG stderr warnings in `SalesOverviewLayout.test.jsx`, and verify clean production deploy readiness.

---

## Wave 1 (Tracer Slice): Zero-Noise Test Suite & `ExecutiveDashboard` Navigation Extraction

### Task 1.1 — Silence SVG Mock Warnings in `SalesOverviewLayout.test.jsx`
- **Reversibility:** `two-way`
- **Files:** `frontend/src/overview/SalesOverviewLayout.test.jsx`
- **Action:** Update the Recharts mock container so `<defs>`, `<linearGradient>`, and `<stop>` render inside an `<svg>` (or are stubbed cleanly), producing zero stderr output during `vitest run`.
- **Verification:** `npm --prefix D:/SR/frontend test -- --run src/overview/SalesOverviewLayout.test.jsx` passes with zero stderr warnings.

### Task 1.2 — Extract `layout/navConfig.js` from `ExecutiveDashboard.jsx` (`1,567`L)
- **Reversibility:** `two-way`
- **Files:**
  - `frontend/src/layout/navConfig.js` (new)
  - `frontend/src/ExecutiveDashboard.jsx` (re-export all symbols for 100% backward compatibility)
- **Action:** Move `NAV`, `WORKSPACES`, `SIDEBAR_WORKSPACES`, `TAB_SHORT_LABEL`, `NAV_MAP`, `getDockTabs`, `ADMIN_NAV`, `MODULAR_PILLARS`, and `UTILITY_PILLAR` into `frontend/src/layout/navConfig.js` and re-export from `ExecutiveDashboard.jsx`.
- **Verification:** `ChainSeparation.test.jsx`, `Phase3And4.test.jsx`, and `Accessibility.test.jsx` pass 100%.

---

## Wave 2 (Parallelizable): `HealthPage` Lazy Tab Split & `TargetPage` / `ReturnsPage` Decomposition

### Task 2.1 — Lazy-Load `AgentHealthSection` in `HealthPage.jsx` (`65.69 kB` → `< 45 kB`)
- **Reversibility:** `two-way`
- **Files:**
  - `frontend/src/HealthPage.jsx`
- **Action:** Convert `AgentHealthSection` (`587` lines) to `React.lazy()` wrapped in `<Suspense>` so non-agent tabs of `HealthPage` don't eagerly parse/bundle it.
- **Verification:** `vite build` shows `AgentHealthSection-*.js` as its own chunk and `HealthPage-*.js` reduced by ~20 kB; `HealthPage.test.jsx` & `ChainSeparation.test.jsx` pass.

### Task 2.2 — Extract `target/targetPrimitives.jsx` from `TargetPage.jsx` (`1,503`L → `< 1,200`L)
- **Reversibility:** `two-way`
- **Files:**
  - `frontend/src/target/targetPrimitives.jsx` (new)
  - `frontend/src/TargetPage.jsx`
- **Action:** Move `BY`, `FILTERS`, `DRILL_NEXT`, `CHAIN_BY`, `CHAIN_DRILL_NEXT`, `STATUS`, `STATUS_CAPSULES`, `TrajectoryTooltip`, `StatusBadge`, and `TargetProgressBar` into `frontend/src/target/targetPrimitives.jsx`.
- **Verification:** `TargetPage.test.jsx` and `vite build` pass cleanly.

### Task 2.3 — Extract `returns/ReturnsCharts.jsx` from `ReturnsPage.jsx` (`1,054`L → `< 650`L)
- **Reversibility:** `two-way`
- **Files:**
  - `frontend/src/returns/ReturnsCharts.jsx` (new)
  - `frontend/src/ReturnsPage.jsx`
- **Action:** Move `DONUT_COLORS`, `StatusBadge`, `Note`, `DonutChartTip`, `MonthlyTrendTip`, `AppleDonutBreakdown`, and `MonthlyReturnTrend` into `frontend/src/returns/ReturnsCharts.jsx`.
- **Verification:** `vite build` and full Vitest suite pass cleanly.

---

## Wave 3: End-to-End Verification, Milestone Summary & Post-Task Sync

### Task 3.1 — Full Verification Gate & Post-Task Updates
- **Commands:**
  1. `npm --prefix D:/SR/frontend test -- --run` (expect `19/19` files, `99/99` tests, **zero stderr warnings**)
  2. `npm --prefix D:/SR/frontend run build` (record before/after line counts and chunk sizes in `03-SUMMARY.md`)
  3. Update `.planning/ROADMAP.md`, `.planning/STATE.md`, `CLAUDE.md`, `GEMINI.md`, and run `graphify update .`.

---

## Success Criteria (Goal-Backward Check)

- [ ] `SalesOverviewLayout.test.jsx` emits zero React SVG stderr warnings.
- [ ] `ExecutiveDashboard.jsx` navigation config extracted to `layout/navConfig.js` with full re-exports.
- [ ] `HealthPage.jsx` lazy-loads `AgentHealthSection` as a separate chunk.
- [ ] `TargetPage.jsx` and `ReturnsPage.jsx` decomposed into cohesive domain submodules (`target/targetPrimitives.jsx`, `returns/ReturnsCharts.jsx`).
- [ ] Full Vitest (`99/99`) and `vite build` pass 100% green with zero RBAC/core regressions.

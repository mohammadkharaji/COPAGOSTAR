---
phase: 1
slug: 01-frontend-audit-perf-ux
title: "ممیزی فرانت‌اند، رفع رگرسیون تست‌ها و بهینه‌سازی باندل پایه"
requirements: [FE-01, FE-02, FE-03, FE-04]
mode: tracer-first
reversibility: two-way
status: planned
created: 2026-12-14
---

# Phase 1 Plan — Frontend Audit, Test Hygiene & Bundle Optimization

> **Objective:** Restore a 100% green, warning-free Vitest suite (`FE-01`), slim the entry JS & CSS/font payloads (`FE-02`, `FE-04`), remove dead dependencies, and split monolithic `ClubPages` and `AdminPage` chunks (`FE-03`) — with zero RBAC or API regressions.

---

## Wave 1 (Tracer Slice): Green Test Baseline & Warning Hygiene (`FE-01`)

> **Why first (Tracer):** Every subsequent bundle/shell refactor depends on a trustworthy, 100% green Vitest suite.

### Task 1.1 — Fix `ChainSeparation.test.jsx` Navigation Assertion & Verify 2-Level Nav (`kg` vs `ch`)
- **Reversibility:** `two-way`
- **Files:**
  - `frontend/src/ChainSeparation.test.jsx` (around line 123–126)
  - `frontend/src/ExecutiveDashboard.jsx` (read-only verification of `SIDEBAR_WORKSPACES` / `WORKSPACES` for `kg` vs `ch`)
- **Action:**
  1. Inspect `ChainSeparation.test.jsx:115-130` and verify how the 2-level navigation exposes `'باشگاه‌ها'` and the visitor workspace/sub-tab (`'پروفایل ویزیتور'`) for `kg` while hiding them for `ch`.
  2. Update the test to assert the actual 2-level navigation contract (top-level workspace entry + sub-tab / `kg`-allowed visibility, and complete absence in `ch`), without weakening core-isolation coverage.
- **Verification:** `npm --prefix D:/SR/frontend test -- --run src/ChainSeparation.test.jsx` → all 12 tests pass.

### Task 1.2 — Eliminate React `act(...)` Warnings in `ChainSeparation.test.jsx` & `AdminPage.test.jsx`
- **Reversibility:** `two-way`
- **Files:**
  - `frontend/src/ChainSeparation.test.jsx`
  - `frontend/src/AdminPage.test.jsx`
- **Action:**
  1. Await async `AgentHealthSection` / `AdminPage` state settles using `waitFor` / `findBy*` (or clean abort-on-unmount in test mocks) so no React state updates fire outside `act(...)`.
- **Verification:** `npm --prefix D:/SR/frontend test -- --run` → `18/18` test files, `93/93` tests pass, **0** `not wrapped in act(...)` warnings in stderr.

---

## Wave 2 (Parallelizable): Entry Chunk, Dead Dependency & Route Splitting (`FE-02`, `FE-03`)

### Task 2.1 — Lazy-Load `LoginPage` vs `App` & Remove Dead `motion` Dependency
- **Reversibility:** `two-way`
- **Files:**
  - `frontend/src/main.jsx`
  - `frontend/package.json`
  - `frontend/vite.config.js`
- **Action:**
  1. In `main.jsx`, switch `LoginPage` and `App` to `React.lazy()` wrapped in `<Suspense>` with a lightweight RTL skeleton fallback (`CLS = 0`), so unauthenticated visitors never download the dashboard shell and authenticated users never download `LoginPage.jsx` (`771` lines).
  2. Verify zero imports of `motion` / `framer-motion` across `frontend/src/`, then remove `"motion"` from `frontend/package.json` and the unused `motion-vendor` branch from `frontend/vite.config.js`.
- **Verification:** `npm --prefix D:/SR/frontend run build` succeeds; `LoginPage-*.js` appears as its own lazy chunk; `index-*.js` raw size drops.

### Task 2.2 — Split `ClubPages.jsx` (`118.38 kB`) into 3 Role-Specific Lazy Chunks
- **Reversibility:** `two-way`
- **Files:**
  - `frontend/src/ClubPages.jsx` (keep as thin barrel re-export for backward compatibility with tests/imports)
  - `frontend/src/club/ClubAdminPage.jsx` (new — extracted `ClubPage`)
  - `frontend/src/club/B2BClubPage.jsx` (new — extracted `MyClub`)
  - `frontend/src/club/VisitorClubPage.jsx` (new — extracted `MyVisitorClub`)
  - `frontend/src/App.jsx` (lines 33–35: point each `lazy()` directly to its dedicated file)
- **Action:**
  1. Extract shared helpers/constants into `frontend/src/club/clubShared.jsx` (if needed), then split `ClubPage`, `MyClub`, and `MyVisitorClub` into their own modules.
  2. Update `App.jsx:33-35` to lazy-import each role module independently so B2B customers, visitors, and club admins only download their own view.
- **Verification:**
  - `npm --prefix D:/SR/frontend run build` → 3 distinct chunks, each `< 45 kB` raw.
  - `npm --prefix D:/SR/frontend test -- --run src/club/` → all club tests pass.

### Task 2.3 — Lazy-Load Heavy Tabs Inside `AdminPage.jsx` (`103.30 kB`)
- **Reversibility:** `two-way`
- **Files:**
  - `frontend/src/AdminPage.jsx`
- **Action:**
  1. Convert heavy secondary admin tabs (`ChainAccessTab`, `AdminActivityTabs`, `LoginAlertsTab`, and network/audit views) to `React.lazy()` with an RTL `<Suspense>` fallback.
- **Verification:**
  - `npm --prefix D:/SR/frontend run build` → `AdminPage-*.js` base chunk `< 45 kB` raw.
  - `npm --prefix D:/SR/frontend test -- --run src/AdminPage.test.jsx src/admin/AdminLoginAlerts.test.jsx` → green.

---

## Wave 3: CSS & Font Payload Slimming (`FE-04`)

### Task 3.1 — Trim Unused Vazirmatn Subsets & Audit `styles.css` (`320.47 kB` → `< 160 kB`)
- **Reversibility:** `two-way`
- **Files:**
  - `frontend/src/main.jsx` (lines 3–7)
  - `frontend/src/styles.css` (`1,678` lines)
  - `frontend/src/kokonut.css`
- **Action:**
  1. Replace generic `@fontsource/vazirmatn/{400..800}.css` imports in `main.jsx` with `arabic-{400..800}.css` and `latin-{400..800}.css` (dropping unused `latin-ext` subsets; check if `@fontsource/vazirmatn` ships `.woff2`-only CSS or variable weight).
  2. Audit `frontend/src/styles.css` and `kokonut.css` for dead/unreferenced selectors (grep every class selector against `frontend/src/`), remove dead legacy blocks and redundant `!important` rules already handled by `tokens.css` + Tailwind v4.
- **Verification:**
  - `npm --prefix D:/SR/frontend run build` → measure before/after `index-*.css` size (target `< 160 kB` raw, zero broken fonts in Persian/Latin).
  - `npm --prefix D:/SR/frontend test -- --run src/Accessibility.test.jsx src/Phase3And4.test.jsx` → green.

---

## Wave 4: End-to-End Verification & Mandatory Post-Task Updates

### Task 4.1 — Full Verification Gate & Post-Task Sync
- **Commands:**
  1. `npm --prefix D:/SR/frontend test -- --run` (expect `100%` pass, `0` `act(...)` warnings)
  2. `npm --prefix D:/SR/frontend run build` (record before/after bundle table in `.planning/phases/01-frontend-audit-perf-ux/01-SUMMARY.md`)
  3. `D:/SR/backend/.venv/Scripts/python.exe -m pytest -q D:/SR/backend/tests` (ensure backend stays 100% green)
  4. `graphify update .` + sync `CLAUDE.md` and `GEMINI.md` per repository mandate.

---

## Success Criteria (Goal-Backward Check)

- [ ] `FE-01`: `vitest run` exits `0` with all tests passing and `0` `act(...)` warnings.
- [ ] `FE-02`: `LoginPage` and `App` split lazily; `motion` removed; `index-*.js` reduced by ≥ 30%.
- [ ] `FE-03`: `ClubPages` split into 3 role chunks (`< 45 kB` each); `AdminPage` base chunk `< 45 kB`.
- [ ] `FE-04`: `index-*.css` reduced toward `< 160 kB` with unused `latin-ext` fonts and dead CSS pruned.
- [ ] Zero RBAC, `kg`/`ch` isolation, or backend regressions.

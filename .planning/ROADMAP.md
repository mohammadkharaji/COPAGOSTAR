# ROADMAP — SR Frontend Audit, Performance & UI/UX Craft (v2.0)

> **Created:** 2026-12-14  
> **Scope:** Comprehensive frontend audit, bundle optimization, test hygiene, and Apple HIG / `DESIGN.md` UI/UX craft.

## Phases

### Phase 1: ممیزی فرانت‌اند، رفع رگرسیون تست‌ها و بهینه‌سازی باندل پایه (Frontend Audit, Test Hygiene & Entry/CSS/Chunk Optimization)
- **Status:** Completed (2026-12-14)
- **Requirements:** `FE-01`, `FE-02`, `FE-03`, `FE-04`
- **Goal:** Establish a 100% green, warning-free frontend test baseline, slim the initial JS/CSS/font payload, remove dead dependencies (`motion`), and split monolithic shell/club/admin chunks without altering any RBAC or API contracts.
- **Plan:** [.planning/phases/01-frontend-audit-perf-ux/01-PLAN.md](file:///D:/SR/.planning/phases/01-frontend-audit-perf-ux/01-PLAN.md) · **Summary:** [01-SUMMARY.md](file:///D:/SR/.planning/phases/01-frontend-audit-perf-ux/01-SUMMARY.md)

### Phase 2: یکپارچه‌سازی سیستم طراحی، تایپوگرافی فارسی و انطباق Apple HIG (Design System, Motion & HIG Craft)
- **Status:** Pending
- **Requirements:** `FE-05`, `FE-06`
- **Goal:** Eliminate `DESIGN.md` drift (`transition-all`, hardcoded `#0F1412`/`#090C0B`, negative `letter-spacing` on Persian text, `backdrop-blur` on content cards), reduce `!important` overrides in `styles.css`, and verify Dark/Light WCAG AA+ contrast and `360px` mobile ergonomics with automated tests.

### Phase 3: ممیزی عمیق صفحات تحلیلی سنگین و پایداری بصری (Heavy Page Decomposition & Visual QA)
- **Status:** Pending
- **Requirements:** Follow-on maintainability & visual polish
- **Goal:** Decompose remaining >900-line pages (`TargetPage`, `HealthPage`, `BranchRegionPage`, `ReturnsPage`), verify CLS = 0 skeletons and chart responsiveness across `kg` and `ch` cores, and confirm clean production deploy via `scripts/deploy.ps1`.

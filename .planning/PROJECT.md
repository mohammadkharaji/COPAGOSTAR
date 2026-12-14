# PROJECT — SR Sales Dashboard (نبض فروش | کوپا گستر)

> **Initialized:** 2026-12-14 (Brownfield GSD Onboarding)  
> **Primary Reference Docs:** [NOTEBOOK_MEMORY.md](file:///D:/SR/NOTEBOOK_MEMORY.md), [CLAUDE.md](file:///D:/SR/CLAUDE.md), [GEMINI.md](file:///D:/SR/GEMINI.md), [DESIGN.md](file:///D:/SR/DESIGN.md), [00-SR-ROADMAP.md](file:///D:/SR/docs/audit-sr/00-SR-ROADMAP.md)

## Vision & Domain

**نبض فروش (SR)** is the enterprise Persian (RTL, Jalali fiscal year 1405) sales analytics, target tracking, warehouse inventory, and B2B/Visitor club platform for **Kopa Gostar (Holding Amadeh Laziz)**. It serves two strictly isolated sales cores:
- **`kg` (کوپا گستر):** Capillary/traditional distribution (default core).
- **`ch` (زنجیره‌ای):** Chain/modern retail (independent BI sync, targets, inventory, and RBAC).

## Current Milestone: Frontend Excellence, Performance & UI/UX Craft (v2.0)

Following completion of the 2026-12-09 EGM 4-phase stabilization roadmap and recent additions (Warehouse Inventory subsystem, 2-level Workspace Navigation, Regional Manager role), this milestone audits and hardens the **frontend architecture, bundle/loading performance, test reliability, and Apple HIG / `DESIGN.md` UI/UX craft**.

## Architectural Constraints & Guardrails

- **Branching:** Work directly on `main`; no feature branches or worktrees; stage only task-specific files.
- **RBAC & Core Safety:** Preserve 3-point RBAC synchronization and `kg`/`ch` core isolation across all navigation and route refactors.
- **Design Contract:** Strictly enforce [DESIGN.md](file:///D:/SR/DESIGN.md) (Liquid Glass only on floating chrome, `letter-spacing: 0` on Persian text, `.sr-num-display` for numbers, `44×44px` touch targets, no `transition-all`, semantic `tokens.css` variables).
- **Verification Gate:** `npm --prefix frontend test` (Vitest + axe-core), `npm --prefix frontend run build`, and `backend\.venv\Scripts\python.exe -m pytest -q backend/tests` must all pass green.
- **Post-Task Mandate:** Run `graphify update .` and sync `CLAUDE.md` + `GEMINI.md` after every execution task.

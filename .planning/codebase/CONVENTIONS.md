---
last_mapped_commit: 8f0af3a65d715c63b022e6eeade74bf31c318b23
last_mapped_at: 2026-12-15
---
# Coding Conventions

**Analysis Date:** 2026-12-15

## Language & Formatting

**Python (`backend/app/`):**
- `from __future__ import annotations` at top of modules
- Type annotations on function signatures and Pydantic models (`BaseModel`, `Field`)
- `snake_case` for functions, variables, and module names; `UPPER_CASE` for module constants and SQL DDL
- `logging.getLogger("sr.<module>")` with structured JSON payloads in `api.py` (`X-Request-ID` correlation)

**JavaScript / React (`frontend/src/`):**
- Functional components with React 19 hooks (`useState`, `useEffect`, `useCallback`, `useMemo`)
- `PascalCase` for page and component files (`TargetPage.jsx`, `DynamicIslandHeader.jsx`); `camelCase` for helpers (`format.js`, `api.js`, `lazyWithRetry.js`)
- RTL-first (`dir="rtl"`, `locale: 'fa-IR'`), Persian UI copy and Jalali date formatting (`format.js`)

## Design System & Styling Conventions

- **Design Tokens (`frontend/src/styles/tokens.css`, `frontend/src/styles/antigravity.css`):**
  - All colors and surfaces use CSS custom properties (`var(--sr-bg-canvas)`, `var(--sr-text-secondary)`, etc.) supporting both Dark and Light themes (`AppearanceContext.jsx`).
  - Hardcoded dark hex colors (`#0F1412`, `#090C0B`, `#0B100E`), `transition-all`, `tracking-tight` on Persian text, and `backdrop-blur` on content cards are prohibited and enforced by `frontend/src/DesignSystemGuard.test.jsx`.
- **Typography:** `@fontsource/vazirmatn` loaded for `arabic` and `latin` subsets only (`frontend/src/main.jsx`).
- **Code Splitting:** Heavy pages, tabs, and modals use `lazyWithRetry` (`frontend/src/lib/lazyWithRetry.js`) with `vite:preloadError` stale-chunk recovery.

## Architectural & Data Patterns

- **Fail-Closed RBAC:** Middleware (`backend/app/api.py`) resolves `Principal` into `rbac.CURRENT` `ContextVar`. Scoped users with empty branch/supervisor/business-manager lists see zero rows rather than falling back to unfiltered data.
- **DuckDB Hash Join Rule:** Never place cross-table inequality or `OR`/`IS NOT NULL` conditions inside `LEFT JOIN ... ON` clauses (causes nested-loop joins); join on equality keys and apply fallback priority with `COALESCE` in `SELECT`.
- **Pre-Converted Cartons:** `fact_sales.qty` is multiplied by `unit_multiplier` (`dim_sales_unit` / `dim_product`) during ingest/sync (`ingest.py`, `bi_sync_service.py`), so analytical endpoints aggregate `SUM(qty)` directly.
- **Cache Isolation:** L1/L2 (Redis) cache keys must include `scope_signature` so scoped users never share cached responses across different branches, supervisors, or cores (`kg` vs `ch`).

## Error Handling & Git Workflow

- **Migrations:** `rbac.ensure_store()` logs and re-raises migration errors rather than swallowing them silently.
- **Git & Shell (Windows PowerShell):**
  - Separate chained commands with `;` (never `&&`).
  - Work directly on `main` (no separate branches or worktrees); stage files explicitly (`git add <file1> <file2>`, never `git add .` or `-A`); `git pull --rebase origin main` before pushing.
  - Never commit `*.duckdb`, `*.sqlite`, `*.xlsx`, or `*.tsv` files.

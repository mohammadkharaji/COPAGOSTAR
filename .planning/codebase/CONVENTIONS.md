---
last_mapped_commit: 34db8ab6d85647747799dca0bd56e0ea73bad864
last_mapped_at: 2026-12-16
---
# Coding Conventions

**Analysis Date:** 2026-12-16

## Naming Patterns

**Files:**
- **Backend (`backend/app/`):** `snake_case.py` modules. Modular FastAPI routers use the `api_<domain>.py` prefix (`backend/app/api_analytics.py`, `backend/app/api_customer_status.py`, `backend/app/api_face.py`, `backend/app/api_inactive.py`, `backend/app/api_invoice.py`, `backend/app/api_passkey.py`, `backend/app/api_password_reset.py`, `backend/app/api_profile.py`, `backend/app/api_quantity.py`, `backend/app/api_visitors.py`). Domain service/data modules use plain `snake_case` (`backend/app/business_managers.py`, `backend/app/club_ladder_data.py`, `backend/app/inventory_sync.py`, `backend/app/query_helpers.py`).
- **Frontend (`frontend/src/`):** React page and component files use `PascalCase.jsx` (`frontend/src/AdminPage.jsx`, `frontend/src/InventoryPage.jsx`, `frontend/src/overview/SalesOverview.jsx`, `frontend/src/shell/RailSidebar.jsx`). Hooks use `use<Name>.js` or `use<Name>.jsx` (`frontend/src/usePwaInstall.js`, `frontend/src/overview/useOverviewLayout.jsx`, `frontend/src/shell/useKeyboardShortcuts.js`, `frontend/src/tour/useTourState.js`). Utility, formatting, and config modules use `camelCase.js` (`frontend/src/api.js`, `frontend/src/format.js`, `frontend/src/layout/navConfig.js`, `frontend/src/lib/lazyWithRetry.js`, `frontend/src/lib/offlineCache.js`, `frontend/src/lib/utils.js`). Stylesheets use `lowercase.css` (`frontend/src/styles.css`, `frontend/src/styles/tokens.css`, `frontend/src/styles/antigravity.css`).
- **Android widget (`android-app/`):** Standard Java `PascalCase.java` under `android-app/src/main/java/`.

**Functions:**
- **Python:** `snake_case` for all functions and FastAPI route handlers (`distinct_months`, `complete_login`, `is_shared_role_name`). Module-private helpers are prefixed with a single underscore (`_client_key`, `_audit_name`, `_core`, `_dims`, `_range`).
- **JavaScript / React:** `PascalCase` for React components (`AdminPage`, `ExecShell`, `DynamicIslandHeader`, `ErrorBoundary`); `camelCase` for hooks (`useApi`, `useOverviewLayout`), API helpers (`getDeviceId`, `postJson`, `uploadFile`, `adminListPasskeys`), and formatters (`fa`, `fa1`, `billions`, `monthLabel`, `monthRange`).

**Variables:**
- **Python:** `UPPER_SNAKE_CASE` for module-level constants and compiled regexes (`PUBLIC_API`, `PAGES`, `SHARED_CORE_ROLES`, `METRICS_SQL`, `_REQ_ID_RE`, `DB_ERRORS`, `INTEGRITY_ERRORS`). Local variables use `snake_case`; short conventional abbreviations appear in query code (`con`, `ck`, `rng`, `dim`, `dargs`, `rows`).
- **JavaScript:** `UPPER_SNAKE_CASE` for module constants (`UNAUTHORIZED`, `DEVICE_ID_KEY`, `GET_CACHE`, `INFLIGHT`, `GET_TTL_MS`, `NO_CACHE_PATHS`, `CORES`, `SHARED_KEYS`, `KG_ONLY_PAGES`, `MONTHS`). State and locals use `camelCase` (`isDark`, `allowedPages`, `scopeMode`).

**Types:**
- **Python:** `from __future__ import annotations` with PEP 604 union syntax (`str | None`, `list[str]`, `dict | None`, `tuple[type[BaseException], ...]`). Pydantic `BaseModel` classes for request bodies (`LoginBody` in `backend/app/api.py`) and `dataclasses.dataclass` for domain records (`Principal` in `backend/app/rbac.py`).
- **JavaScript:** Plain JavaScript (`.js` / `.jsx`, no TypeScript compiler). Select shared modules (`frontend/src/api.js`, `frontend/src/format.js`) annotate public functions with JSDoc `@param`, `@returns`, and `@template` tags.

## Code Style

**Formatting:**
- **Tooling:** No Prettier, Black, or `.editorconfig` configuration file is committed in the repository. Formatting is maintained by convention:
  - **Python:** 4-space indentation, double quotes for strings, two blank lines between top-level functions/classes, line lengths generally around 100–130 characters.
  - **JavaScript/JSX:** 2-space indentation, single quotes for strings and imports, no semicolons in most files (note: `frontend/src/lib/utils.js` uses semicolons and double quotes), trailing commas in multiline objects/calls.
- **Line Endings:** Mixed CRLF/LF on Windows; `.gitattributes` is present at repo root.

**Linting:**
- **Tooling:** No ESLint, Ruff, Flake8, or Mypy configuration file is committed (`frontend/src/api.js` contains one `// eslint-disable-next-line react-hooks/exhaustive-deps` comment, and `backend/app/api.py` contains two `# noqa: E402` annotations).
- **Automated Style & Hygiene Guardrails:**
  - **CI hygiene job (`.github/workflows/ci.yml`):** Fails the build if any `*.duckdb`, `*.sqlite`, `*.xlsx`, or `*.tsv` file is tracked in git.
  - **Design system guardrail test (`frontend/src/DesignSystemGuard.test.jsx`):** Enforces `DESIGN.md` rules across all non-test `frontend/src/**/*.{js,jsx,css}` files:
    - Zero hardcoded legacy dark hex colors (`#0F1412`, `#090C0B`, `#0B100E`); use CSS custom properties from `frontend/src/styles/tokens.css`.
    - Zero `transition-all` or `transition: all` declarations.
    - Zero bare `outline-none` without a `focus:ring`, `focus-visible:ring`, `focus-visible:outline`, or `sr-focus-ring` replacement.
    - Zero `tracking-(tight|wide|wider|widest)` classes on Persian UI components (letter-spacing breaks Persian cursive ligatures).
    - Zero imports of removed dead modules (`kokonut.css`, `motionShim`, `ClubPages`).
    - `.apple-card` and `.apple-kpi-card` must remain opaque (no `backdrop-filter: blur` on content cards); `tokens.css` must include `prefers-reduced-transparency: reduce` and `prefers-contrast: more`.

## Import Organization

**Order (Python):**
1. `from __future__ import annotations`
2. Standard library imports (`asyncio`, `contextlib`, `datetime`, `json`, `logging`, `os`, `re`, `secrets`, `sqlite3`, `time`, `typing`)
3. Third-party imports (`fastapi`, `pydantic`, `duckdb`, `psycopg`, `redis`, `pyodbc`)
4. Local relative imports (`from . import rbac, auth, config`, `from .query_helpers import ...`)

**Order (Frontend JS/JSX):**
1. React and third-party libraries (`react`, `lucide-react`, `recharts`, `clsx`, `tailwind-merge`)
2. Local relative modules (`./api`, `./format`, `./AppearanceContext`, `./lib/lazyWithRetry`, `./components/...`)
3. Lazy page imports via `lazyWithRetry(() => import('./...'))` declared at module top level (`frontend/src/App.jsx`)

**Path Aliases:**
- `@/` is configured in `frontend/jsconfig.json`, `frontend/vite.config.js`, and `frontend/vitest.config.js` to resolve to `frontend/src/`, but source files consistently use relative imports (`./api`, `../AppearanceContext`, `./lib/utils`) rather than `@/`.

## Error Handling

**Patterns (Backend):**
- **HTTP errors:** FastAPI `HTTPException(status_code, detail)` in route handlers and `JSONResponse({"detail": ...}, status_code=...)` in HTTP middleware (`backend/app/api.py`, `backend/app/api_analytics.py`). User-facing error details are written in Persian (`"نیاز به ورود"`, `"دسترسی به این بخش مجاز نیست"`, `"بعد گزارش نامعتبر است"`).
- **Database & storage errors:** Dual-backend exception tuples (`DB_ERRORS = (sqlite3.Error, psycopg.Error)`, `INTEGRITY_ERRORS`, `DB_AND_OS_ERRORS` in `backend/app/rbac.py`) allow identical exception handling across local SQLite and production PostgreSQL.
- **Resource cleanup:** DuckDB connections from `api_con()` are closed in `try ... finally: con.close()` blocks (`backend/app/api_analytics.py`); SQLite/PG connections use `with closing(con):` (`backend/app/api.py`, `backend/app/rbac.py`). Request-scoped RBAC principal uses `ContextVar` (`ctx = rbac.CURRENT.set(principal)` with `finally: rbac.CURRENT.reset(ctx)`).
- **Fail-closed security:** Scoped users with empty assignments see zero rows; missing or invalid credentials return 401/403 with `Cache-Control: no-store`.

**Patterns (Frontend):**
- **Centralized HTTP error normalization (`frontend/src/api.js`):** `reject(res)` dispatches `window.dispatchEvent(new Event(UNAUTHORIZED))` on HTTP 401, parses FastAPI's `detail` (string or Pydantic validation error array joined with Persian comma `، `), and throws an `Error` augmented with `status` and optional `code`.
- **Hook-level error & abort handling (`useApi` in `frontend/src/api.js`):** Uses `AbortController` to cancel stale in-flight fetches on param change/unmount, ignores `AbortError`, and preserves previous `data` while exposing `error` and `errorStatus`.
- **Render-level recovery (`ErrorBoundary` in `frontend/src/App.jsx`):** Catches React render errors, logs via `console.error`, detects stale dynamic-import chunk errors via `isChunkLoadError()` + `reloadOnStaleChunk()` (`frontend/src/lib/lazyWithRetry.js`), and renders an RTL fallback card.

## Logging

**Framework:**
- **Backend:** Python standard library `logging` with explicit domain-prefixed logger names (`sr.api`, `sr.db`, `sr.ingest`, `sr.cache`, `sr.rbac`, `sr.excel_uploads`, `sr.login_alerts`, `sr.password_reset`, `sr.vip`, `bi_sync`, `bi_sync.inventory`, `club`, and `logging.getLogger(__name__)` in `backend/app/bi_scheduler.py`).
- **Frontend:** Browser `console.error` used sparingly for fatal/boundary errors (`ErrorBoundary` in `frontend/src/App.jsx`).

**Patterns:**
- **Structured request logging (`backend/app/api.py`):** HTTP middleware emits one JSON line per `/api/*` request via `_api_logger.info(json.dumps({"req_id", "method", "path", "status", "ms", "user"}, ensure_ascii=False))` and echoes `X-Request-ID` on responses.
- **Exception logging:** Background/migration/upload failures log with `.exception(...)` or `.warning(...)` without leaking stack traces to API clients (`backend/app/rbac.py`, `backend/app/vip.py`, `backend/app/club.py`).
- **Security audit trail:** Authentication, user/role mutations, and blocked login attempts are written to the persistent `audit_log` table via `rbac.audit(...)` with `_audit_name()` escaping control characters and capping length at 64 chars (`backend/app/api.py`).

## Comments

**When to Comment:**
- **Module docstrings (Python):** Used at the top of core backend modules to explain architectural invariants, storage boundaries, and business formulas (`backend/app/rbac.py`, `backend/app/queries.py`, `backend/app/api_analytics.py`, `backend/tests/conftest.py`).
- **Inline comments:** Focus on *why* a domain rule, SQL formula, or regression guard exists (e.g., workbook pivot formula parity in `backend/app/queries.py`, chain-core exclusions in `frontend/src/App.jsx`, `isDark` regression rationale in `frontend/src/AdminPage.test.jsx`).
- **Section dividers:** Major API groups in `frontend/src/api.js` use `// ---------- <Section Name> ----------` banners.

**JSDoc/TSDoc:**
- Used selectively on shared utility/client APIs (`frontend/src/api.js`, `frontend/src/format.js`) with `@template`, `@param`, and `@returns` annotations; not used on React page components.

## Function Design

**Size:**
- Pure helpers and formatters are compact single-purpose functions (1–20 lines in `frontend/src/format.js`, `frontend/src/lib/utils.js`, `backend/app/queries.py`).
- FastAPI endpoint handlers typically span 20–70 lines, delegating SQL/aggregation to helper modules (`query_helpers.py`, `queries.py`, `target_chain.py`, `club_ladder_report.py`).
- Large orchestration modules (`backend/app/api.py`, `backend/app/rbac.py`, `frontend/src/App.jsx`) are progressively split into focused sub-modules (`api_*.py`, `frontend/src/club/`, `frontend/src/overview/`, `frontend/src/shell/`, `frontend/src/admin/`, `frontend/src/target/`, `frontend/src/returns/`).

**Parameters:**
- **Python:** Keyword-only arguments (`*`) are used for optional configuration flags on shared helpers (`complete_login(..., *, domain="", auth_method="password", ...)` in `backend/app/api.py`, `default_passkey_policy_for_role(name, *, is_admin=False)` in `backend/app/rbac.py`). FastAPI `Query(...)` bounds validate numeric query params (`limit: int = Query(60, ge=1, le=500)`).
- **JavaScript:** Destructured options objects with defaults (`{ tolerate409 = false } = {}`, `params = {}`) and prop destructuring with defaults on React components.

**Return Values:**
- **Python:** Plain `dict` / `list[dict]` JSON-serializable payloads for API routes; tuples `(ok: bool, reason: str)` for access/validation checks (`check_blocklist_only`, `check_network_access`).
- **JavaScript:** Hooks return plain state objects (`{ data, error, errorStatus, loading }`); formatters return localized Persian strings (`'—'` for nullish values in `fa1`/`fa2`).

## Module Design

**Exports:**
- **Backend:** Modular FastAPI routers export a top-level `router = APIRouter()` mounted onto `app` in `backend/app/api.py`. Re-exports for backward compatibility with callers/tests are explicitly commented (`from .manual_uploads import _manual_uploads_status  # noqa: E402`).
- **Frontend:** Mixed default exports (pages and primary components like `AdminPage`, `App`, `DynamicIslandHeader`) and named exports (utilities, hooks, shared primitives, and multi-component modules like `api.js`, `format.js`, `ExecutiveDashboard.jsx`, `club/ClubAdminPage.jsx`). Note that `frontend/src/App.jsx` adapts named-export lazy pages with `.then((m) => ({ default: m.ComponentName }))`.

**Barrel Files:**
- Not used. There are no `index.js` / `index.jsx` barrel files in `frontend/src/`. Imports reference concrete component or utility file paths directly to preserve Vite/Rollup tree-shaking and route-level code splitting.

---

*Convention analysis: 2026-12-16*

---
last_mapped_commit: 34db8ab6d85647747799dca0bd56e0ea73bad864
last_mapped_at: 2026-12-16
---
# Testing Patterns

**Analysis Date:** 2026-12-16

## Test Framework

**Runner:**
- **Backend:** `pytest` `>=9.1.1` (managed via `uv` and `backend/pyproject.toml`, `httpx>=0.28.1` for FastAPI `TestClient`)
  - Config: `backend/pyproject.toml` (`[tool.pytest.ini_options]`, `pythonpath = ['.']`, `testpaths = ['tests']`)
- **Frontend Unit/Component:** `vitest` `^5.1.0` with `jsdom` `^31.0.1`
  - Config: `frontend/vitest.config.js` (`globals: true`, `environment: 'jsdom'`, `include: ['src/**/*.test.{js,jsx,ts,tsx}']`, `setupFiles: ['./src/test-setup.js']`)
- **Frontend E2E:** `@playwright/test`
  - Config: `frontend/playwright.config.mjs` (`testDir: './e2e'`, `channel: 'msedge'`, `locale: 'fa-IR'`, `timeout: 30_000`)

**Assertion Library:**
- **Backend:** Built-in `pytest` `assert` statements with `pytest.approx(...)` for floating-point metrics and `pytest.raises(...)` for error paths.
- **Frontend:** Vitest `expect` extended with `@testing-library/jest-dom/matchers` (loaded globally via `frontend/src/test-setup.js`), `@testing-library/react` (`^16.3.3`) for DOM queries/events, and `axe-core` (`^4.14.1`) for automated accessibility assertions (`frontend/src/Accessibility.test.jsx`).

**Run Commands:**
```bash
# Backend (from backend/)
uv run --frozen pytest -q tests          # Run all backend tests (CI command)
uv run pytest tests/test_rbac.py -v      # Run a single backend test file

# Frontend (from frontend/)
npm test                                 # Run all Vitest tests once (`vitest run`)
npm run test:watch                       # Watch mode (`vitest`)
npx vitest run src/AdminPage.test.jsx    # Run a single frontend test file

# E2E (from frontend/)
npx playwright test                      # Run Playwright smoke tests (serves dist via vite preview)
```

## Test File Organization

**Location:**
- **Backend:** Separate `backend/tests/` directory (65 `test_*.py` files + `backend/tests/conftest.py`).
- **Frontend Unit/Component:** Co-located next to source files across `frontend/src/` and feature subdirectories (31 `*.test.jsx` files + `frontend/src/test-setup.js`).
- **Frontend E2E:** Separate `frontend/e2e/` directory (`frontend/e2e/smoke.spec.mjs`).

**Naming:**
- **Backend:** `test_<module_or_feature>.py` (e.g., `test_api.py`, `test_rbac.py`, `test_inventory.py`, `test_bi_sync.py`, `test_chain_separation.py`, `test_target_chain.py`).
- **Frontend:** `<ComponentOrFeature>.test.jsx` (e.g., `AdminPage.test.jsx`, `DesignSystemGuard.test.jsx`, `Accessibility.test.jsx`, `club/ladder.test.jsx`, `lib/lazyWithRetry.test.jsx`, `shell/ShellRedesign.test.jsx`).
- **E2E:** `<name>.spec.mjs` (`frontend/e2e/smoke.spec.mjs`).

**Structure:**
```text
backend/
└── tests/
    ├── conftest.py                      # Autouse config restoration + metrics_data fixture
    ├── test_api.py                      # Shared build_client / make_row / product_tsv factories + API tests
    ├── test_rbac.py                     # Role, scope, and user lifecycle tests
    ├── test_bi_sync.py                  # BI sync, stale lock recovery, file lock tests
    └── test_<domain>.py                 # 62 additional domain, security, and phase regression suites

frontend/
├── e2e/
│   └── smoke.spec.mjs                   # RTL Persian login & authenticated navigation smoke test
└── src/
    ├── test-setup.js                    # Extends expect with @testing-library/jest-dom matchers
    ├── Accessibility.test.jsx           # axe-core WCAG checks in dark & light themes
    ├── DesignSystemGuard.test.jsx       # Static source-file guardrails for DESIGN.md & Apple HIG
    ├── <Page>.test.jsx                  # Co-located page tests
    └── <feature>/<Module>.test.jsx      # Co-located feature tests (admin/, club/, components/, lib/, overview/, shell/, tour/)
```

## Test Structure

**Suite Organization (Backend — `backend/tests/test_api.py`):**
```python
@pytest.fixture()
def lines_client(tmp_path, monkeypatch):
    s = "SRSalesProcedure1405"
    return build_client(tmp_path, monkeypatch, {
        "sr_kg_140506": [make_row(s, "L0", "C1", "100", "1", date="1405/06/20", vcode="11", vname="علی")],
        "sr_kg_140507": [
            make_row(s, "L1", "C1", "300", "3", date="1405/07/05", vcode="11", vname="علی"),
        ],
    })


def test_invoice_lines_count_only_sales_rows(lines_client):
    j = lines_client.get("/api/invoice-lines").json()
    assert j["total_invoices"] == 4 and j["total_lines"] == 7
    assert j["avg_lines_per_invoice"] == pytest.approx(7 / 4)
```

**Suite Organization (Frontend — `frontend/src/AdminPage.test.jsx`):**
```jsx
beforeEach(() => {
  global.fetch = vi.fn(async (url) => {
    const path = new URL(url, 'http://x').pathname
    return { ok: true, status: 200, json: async () => payloads[path] ?? {} }
  })
})

afterEach(() => vi.restoreAllMocks())

describe('AdminPage tabs render', () => {
  it('renders the users tab (default) with only kg/shared users and kg branches', async () => {
    render(<AppearanceProvider><AdminPage /></AppearanceProvider>)
    await waitFor(() => expect(screen.getByText('kg.user')).toBeInTheDocument())
    expect(screen.queryByText('ch.user')).not.toBeInTheDocument()
  })
})
```

**Patterns:**
- **Setup:** Backend tests isolate state per test using `tmp_path` + `monkeypatch.setenv(...)` + `importlib.reload(...)` via `build_client()` in `backend/tests/test_api.py`. Frontend tests wrap rendered trees in `<AppearanceProvider>` when components read theme state (`isDark`).
- **Teardown:** `backend/tests/conftest.py` defines an `autouse=True` fixture `restore_backend_config()` that snapshots and restores `(config.DATA_DIR, config.RAW_DIR, config.DB_PATH)` after every test so module reloads never leak temp paths. Frontend suites call `cleanup()` and `vi.restoreAllMocks()` in `afterEach`.
- **Assertion:** Semantic role/text queries (`screen.getByRole`, `screen.getByText`, `screen.queryByText`) for React UI; exact status codes and JSON field assertions (`pytest.approx` for ratios) for FastAPI responses.

## Mocking

**Framework:**
- **Backend:** `pytest` `monkeypatch` (primary) and `unittest.mock` (`patch`, `MagicMock`) for external services (LLM/agent calls, SMTP/EWS email, SQL Server/pyodbc, WebAuthn).
- **Frontend:** Vitest `vi.fn()`, `vi.spyOn()`, `vi.mock()`, and `global.fetch = vi.fn(...)`.

**Patterns (Backend — `backend/tests/test_bi_sync.py`):**
```python
def test_stale_lock_recovery(tmp_path, monkeypatch):
    fake_status_file = tmp_path / "bi_sync_status.json"
    monkeypatch.setattr(bi_sync_service, "STATUS_FILE", fake_status_file)
    monkeypatch.setattr(bi_sync_service, "STALE_LOCK_TIMEOUT_SECONDS", 300)
```

**Patterns (Frontend — `frontend/src/lib/lazyWithRetry.test.jsx`):**
```jsx
vi.mock('../api', async () => {
  const actual = await vi.importActual('../api')
  return {
    ...actual,
    useApi: () => ({ data: null, loading: false, error: null }),
  }
})
```

**What to Mock:**
- External network/IO dependencies: SQL Server (`pyodbc`), OpenAI/LangGraph LLM calls (`test_agent.py`), SMTP/Exchange email (`test_login_alerts.py`), Redis, and browser `fetch` / `useApi` in React component tests.
- Environment paths and secrets: `SR_RAW_DIR`, `SR_DB_PATH`, `SR_DATA_DIR`, `SR_AUTH_USER`, `SR_AUTH_PASS_HASH`, `SR_AUTH_SECRET`.

**What NOT to Mock:**
- DuckDB SQL execution, `ingest.ingest_all()`, RBAC middleware, and SQLite account/role persistence in backend API tests—tests build a real temporary DuckDB + SQLite instance under `tmp_path` and hit `TestClient(api.app, base_url="https://testserver")` end-to-end.
- Static CSS/source-file invariants in `DesignSystemGuard.test.jsx`—the test walks real files in `frontend/src/`.

## Fixtures and Factories

**Test Data (Backend — `backend/tests/test_api.py` & `backend/tests/conftest.py`):**
```python
def make_row(src, inv, cust, rv, qty, disc="0", d2="0", settle="0", vcode="", vname="", date="1405/07/18",
             branch="شعبه تهران", brand="", ucode="", line="", sup="", guild="", region="تهران", city="تهران", state="منطقه ۱"):
    d = dict.fromkeys(COLS, "")
    d.update({"SR[SourceTable]": src, "SR[InvoiceCode]": inv, "SR[CustomerCode]": cust, ...})
    return "\x1f".join(d[c] for c in COLS)
```
- `make_row()` generates `\x1f`/`\x1e`-delimited extract rows matching the real BI extract schema.
- `product_tsv()` generates `product.tsv` dimension files with carton multipliers and target categories.
- `build_client(tmp_path, monkeypatch, chunks, product=None)` writes TSVs, reloads backend modules against `tmp_path`, runs `ingest.ingest_all()`, logs in as `admin`, and returns an authenticated `TestClient`.
- `metrics_data` fixture in `backend/tests/conftest.py` provides a small deterministic 2-month sales dataset so metric tests never touch a developer's local database.

**Location:**
- Shared backend fixtures: `backend/tests/conftest.py` and factory helpers in `backend/tests/test_api.py` (imported by other test modules).
- Frontend fixtures: Defined inline as `const payloads = { '/api/...': ... }` maps at the top of each `*.test.jsx` file (`frontend/src/AdminPage.test.jsx`, `frontend/src/HealthPage.test.jsx`).

## Coverage

**Requirements:** None enforced in CI or test configuration (no `pytest-cov` or `@vitest/coverage-v8` dependency installed; `.github/workflows/ci.yml` gates on `pytest -q tests`, `npm test`, `npm run build`, and the git data-file hygiene check).

**View Coverage:**
```bash
# Coverage packages are not installed by default; to measure locally:
# Backend: uv run --with pytest-cov pytest --cov=app tests
# Frontend: npx vitest run --coverage   (requires @vitest/coverage-v8)
```

## Test Types

**Unit Tests:**
- Backend pure-logic modules: Jalali calendar math (`test_jalali.py`), text normalization (`test_normalize.py`), BI sync math/lock recovery (`test_bi_sync.py`), ladder scoring (`test_club_ladder.py`), target/returns Excel converters (`test_convert_target.py`, `test_convert_returns.py`).
- Frontend pure logic and static guards: `lib/lazyWithRetry.test.jsx`, `club/ladder.test.jsx`, `DesignSystemGuard.test.jsx`.

**Integration Tests:**
- Backend FastAPI + DuckDB + SQLite end-to-end route tests via `TestClient` (`test_api.py`, `test_rbac.py`, `test_chain_rbac.py`, `test_chain_separation.py`, `test_cache_isolation.py`, `test_inventory.py`, `test_target.py`, `test_target_chain.py`, `test_returns.py`, `test_club.py`, `test_business_managers.py`, `test_excel_uploads_and_cascading_filters.py`, `test_passkey.py`, `test_face_auth.py`, `test_login_alerts.py`).
- Frontend multi-component & accessibility tests via React Testing Library + mocked `fetch` + `axe-core` (`AdminPage.test.jsx`, `Accessibility.test.jsx`, `ChainSeparation.test.jsx`, `HealthPage.test.jsx`, `TargetPage.test.jsx`, `PasskeyAuth.test.jsx`, `shell/ShellRedesign.test.jsx`).

**E2E Tests:**
- Playwright (`frontend/playwright.config.mjs`, `frontend/e2e/smoke.spec.mjs`) verifies RTL Persian login rendering without runtime `pageerror` events and optionally runs authenticated navigation across `#overview`, `#customer_status`, and `#returns` when `E2E_USER` and `E2E_PASS` are set. Not run automatically in `.github/workflows/ci.yml`.

## Common Patterns

**Async Testing (Frontend — `frontend/src/AdminPage.test.jsx`):**
```jsx
render(<AppearanceProvider><AdminPage /></AppearanceProvider>)
await waitFor(() => expect(screen.getByText('کاربران سامانه')).toBeInTheDocument())
fireEvent.click(screen.getByRole('button', { name: /گزارش رویدادها/ }))
await waitFor(() => expect(screen.getByText('گزارش رویدادها (Audit Logs)')).toBeInTheDocument())
```

**Error Testing (Frontend — `frontend/src/lib/lazyWithRetry.test.jsx`):**
```jsx
const NonChunkLazy = lazyWithRetry(() => Promise.reject(new Error('Real code error')))
await expect(
  new Promise((_, reject) => {
    NonChunkLazy._payload._result().catch(reject)
  }),
).rejects.toThrow('Real code error')
```

**Error Testing (Backend):**
- API authorization/validation errors assert HTTP status codes (`400`, `401`, `403`, `404`, `422`, `429`) and Persian `detail` messages on `TestClient` responses (`test_rbac.py`, `test_network_security.py`, `test_widget_security.py`).
- Internal helper errors use `with pytest.raises(ValueError):` or `pytest.raises(HTTPException):`.

---

*Testing analysis: 2026-12-16*

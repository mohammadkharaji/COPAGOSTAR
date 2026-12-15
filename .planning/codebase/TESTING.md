---
last_mapped_commit: 8f0af3a65d715c63b022e6eeade74bf31c318b23
last_mapped_at: 2026-12-15
---
# Testing Patterns

**Analysis Date:** 2026-12-15

## Backend Testing (`pytest`)

**Framework & Config (`backend/pyproject.toml`):**
- `pytest>=9.1.1` + `httpx>=0.28.1` (FastAPI `TestClient`)
- `pythonpath = ['.']`, `testpaths = ['tests']`
- Run from `d:/SR/backend`: `.venv\Scripts\python.exe -m pytest -q`

**Test Organization (`backend/tests/`):**
- Shared fixtures in `backend/tests/conftest.py`
- Over 50 test modules covering:
  - **RBAC & Security:** `test_rbac.py`, `test_chain_rbac.py`, `test_chain_separation.py`, `test_network_security.py`, `test_login_alerts.py`, `test_widget_security.py`
  - **Cache & Multi-Worker Safety:** `test_cache_isolation.py`, `test_bi_scheduler.py`, `test_bi_sync.py`
  - **Analytics & Domain:** `test_api.py`, `test_target.py`, `test_target_chain.py`, `test_returns.py`, `test_inventory.py`, `test_business_managers.py`, `test_customer_metrics.py`, `test_customer_status_filters.py`, `test_product_metrics.py`, `test_supervisor.py`, `test_vip.py`, `test_jalali.py`
  - **Club & Gamification:** `test_club.py`, `test_club_azar1405_campaigns.py`, `test_club_egm.py`, `test_club_ladder.py`, `test_club_ladder_api.py`, `test_club_phase4.py`, `test_club_points.py`, `test_club_scorecard_v3.py`
  - **Ingestion & Uploads:** `test_convert_returns.py`, `test_convert_target.py`, `test_excel_uploads_and_cascading_filters.py`, `test_sql_source.py`, `test_sync.py`

**Mocking & Isolation:**
- Local/test runs fall back from PostgreSQL (`SR_AUTH_PG_DSN`, `SR_CLUB_PG_DSN`) to temporary SQLite (`accounts.sqlite`) and DuckDB (`club.duckdb`, `sr.duckdb`) fixtures.
- `api.py` skips starting `bi_scheduler.run()` when `PYTEST_CURRENT_TEST` is set in `os.environ`.

## Frontend Testing (`Vitest` & `Playwright`)

**Unit & Component Tests (`frontend/vitest.config.js`):**
- `vitest@^5.1.0` with `jsdom@^31.0.1`, `@testing-library/react@^16.3.3`, `@testing-library/jest-dom@^7.0.1`
- Setup file: `frontend/src/test-setup.js`
- Run from `d:/SR/frontend`: `npm test` (`vitest run`)
- Key test files (`frontend/src/*.test.jsx`):
  - `DesignSystemGuard.test.jsx` — Static/DOM guard enforcing Apple HIG & token rules (no hardcoded dark hex, no `transition-all`, no `tracking-tight`, no `backdrop-blur` on content cards)
  - `Accessibility.test.jsx` — `axe-core` accessibility audits on `ExecShell` in both Dark and Light themes
  - `ChainSeparation.test.jsx`, `AdminPage.test.jsx`, `HealthPage.test.jsx`, `TargetPage.test.jsx`, `BusinessManagersPage.test.jsx`, `MobileWidgetView.test.jsx`, `BranchProfile.test.jsx`, `BugfixAndCustomerSearch.test.jsx`, `Phase1.test.jsx`..`Phase3And4.test.jsx`

**E2E Smoke Tests (`frontend/playwright.config.mjs`):**
- `@playwright/test` targeting `frontend/e2e/smoke.spec.mjs`
- Configured for `msedge`, headless, `locale: 'fa-IR'`, serving `vite preview` on `127.0.0.1:4173` (or `E2E_BASE_URL`)

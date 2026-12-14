# SR — Sales dashboard (نبض فروش | کوپا گستر)

> ⚡ **MANDATORY INSTRUCTION FOR CLAUDE CODE & CLAUDE DESKTOP:**
> ALWAYS read and strictly follow `NOTEBOOK_MEMORY.md` before analyzing, executing, or editing code in this repository.
> `NOTEBOOK_MEMORY.md` contains the master memory, database schemas (DuckDB `fact_sales`, `dim_customer` with 84,780 master records, `dim_sales_unit` multiplier), RBAC synchronization invariants, deployment protocol (`sr-prod` alias in `~/.ssh/config`), and automated scripts.

Persian, right-to-left sales dashboard. Amounts are in Rial, dates are Jalali (1405 data). Default core is `kg` (کوپا گستر); `ch` (زنجیره‌ای) is shown separately.

## Layout

| Path | What it is |
|---|---|
| `backend/` | FastAPI + DuckDB (`sr.duckdb` read-only in API, auto-unions `data/archive/fact_sales_*.parquet` when present; `dim_personnel` from `personnel.tsv` drives `regional_manager` -> `manager` -> `supervisor` cascading filters; `dim_business_manager` from `business_managers.tsv` maps business managers to product groups for `business_managers.py`) + PostgreSQL 16 (`sr_club` via `SR_CLUB_PG_DSN`, `sr_auth` via `SR_AUTH_PG_DSN`; `club.duckdb` & `accounts.sqlite` fallback in tests) + Redis (`SR_REDIS_URL` L2 cache). Direct server-side Excel (`.xlsx`) upload & conversion via `excel_uploads.py` (`POST /api/admin/uploads/{kind}` for `personnel`, `business_managers`, `returns`, `customers`, `targets`, `products`). Python >=3.11, deps via `uv`. `ENABLE_EXPERIMENTAL_AGENT` flag in `config.py`; runtime agent LLM settings (`APIKEY`, `BASEURL`, `default_model`, `models`) stored in `data/agent_config.json` and manageable from Data Health (`AgentHealthSection.jsx`). |
| `frontend/` | React 19 + Vite + Tailwind 4 + Recharts, font Vazirmatn. Entry `src/App.jsx`, pages in `src/pages.jsx`, `src/ExecutiveDashboard.jsx`, modular overview in `src/overview/`, styles in `src/styles.css`. |
| `scripts/` | `sync.py` (loads new TSVs into DuckDB), `deploy.ps1` (canonical deploy to production), `publish_to_server.ps1`, `run_dax.ps1`, `gen_queries.py`. |
| `data/` | DuckDB + exported TSVs + `.dax` queries. Gitignored. |
| `deploy/` | systemd service definitions, nginx configurations for production. |
| `graphify-out/` | AST-based knowledge graph for codebase architecture (`graphify update .`). |
| `EGM_TECHNICAL_DESIGN_SPEC.md` | Formal Technical Design Specification (data model, 15 routers, RBAC, club ladder, technical debt). |
| `docs/audit-sr/` | Comprehensive EGM + 3-Team Swarm Audit (2026-12-09): `00-SR-ROADMAP.md` (`/egm-resolve` 4-phase plan; all 4 phases implemented), `01-bi-tech.md`, `02-sales-stakeholders.md`, `03-bi-visionaries.md`. |

## Repository and Deployment

- Working directory: `D:\SR` (Single unified git repository tracking `origin/main` on `mohammadkharaji/COPAGOSTAR`).
- Production server: SSH alias `sr-prod` (configured in `~/.ssh/config` or `$SR_DEPLOY_HOST`) — `/opt/sr` on Ubuntu 24.04, nginx (rate-limit zones: `sr_login`, `sr_analytics`, `sr_club`) + `sr-api` (`uvicorn --workers 4`) + `sr-sync` + PostgreSQL 16 (`sr_club`, `sr_auth`, daily cron backup in `/opt/sr/backups/pg/`) + Redis (`127.0.0.1:6379`).

### Rules that keep code safe:
- **`api.py` and `rbac.py` move together.** Any new endpoint also needs its page in `rbac.PAGES` and its entry in `EXACT`/`PREFIX`, or it is admin-only (fail closed) and the new page 403s for every other user. Prove it with a test that calls the route as a **non-admin**. Cache keys must use `query_helpers.scope_signature()` (covered by `backend/tests/test_cache_isolation.py`). Keep `api.py` modular (<1400 lines) by extracting cohesive `api_*.py` routers (`api_customer_status`, `api_inactive`, `api_invoice`, `api_quantity`, `api_visitors`, `api_profile`). Liveness/readiness probes live outside `/api/` at `/health/live` and `/health/ready`.
- **BI Sync & Multi-worker safety:** `bi_scheduler` uses an OS leader lock (`data/scheduler.lock`) so only one worker schedules BI syncs, and `bi_sync_service` emits a periodic heartbeat (`SR_SYNC_HEARTBEAT_SECONDS`, default `30`s) with configurable stale timeout (`SR_SYNC_STALE_TIMEOUT_SECONDS`, default `1800`s). Audit log retention defaults to `180` days (`SR_AUDIT_RETENTION_DAYS`).
- **Chain vs Traditional (`kg`) RBAC Separation:** Only `مدیرعامل`, `معاونت فروش`, `مدیر بیزینس` (`rbac.SHARED_CORE_ROLES`), and admin roles span both `kg` and `ch` cores (`["kg", "ch"]`). Two single-core planning roles are seeded by default: «مدیر برنامه‌ریزی کوپا» on `["kg"]` (scope `all`, every non-admin page) and «مدیر برنامه‌ریزی زنجیره‌ای» on `["ch"]` (scope `all`, chain-report pages), covered by `backend/tests/test_chain_rbac.py`. All other roles are single-core (`["kg"]` or `["ch"]`), enforced by `rbac._migrate` v4, `admin._role_fields`, per-core `scopes_by_core` in `/api/admin/options`, and `POST /api/admin/roles/defaults?core=ch` (covered by `backend/tests/test_chain_rbac.py`). Chain-only roles disallow `office` scope and `kg`-only pages (`club_b2b`, `club_visitor`, `visitor`, `vip_customers`, `potential`); `/api/vip/*` and `/api/customer_status/*` also exclude `ch`, `analytics_metrics.py`/`CustomerMetricsPage.jsx` omit Kopa `dim_customer` stats for `ch`, and `branch` filtering for `ch` uses the 12 Chain regions (`query_helpers.CHAIN_REGIONS`) mapped via `fact_target_chain.csp_name`. In `AdminPage.jsx`, Chain roles and users are managed in a dedicated «دسترسی‌های زنجیره‌ای» tab (`admin/ChainAccessTab.jsx`) backed by shared primitives (`admin/rbacUi.jsx`), while `UsersTab`/`RolesTab` handle مویرگی (`kg`) and shared accounts. User accounts support both soft-deactivation (`POST /api/admin/users/{id}/deactivate`) and hard deletion (`DELETE /api/admin/users/{id}`, which also purges that username's `sessions` and `widget_tokens` rows and is audited as `user.delete`; tickets cascade via FK). Both tabs show a «حذف» button beside edit/deactivate, covered by `backend/tests/test_rbac.py`.
- **Chain BI source (`ch`, optional):** `bi_sync_service` also syncs the chain core from its own SQL Server (`BI_Chain`) when `CHAIN_BI_DB_HOST` is set in `/etc/sr/bi_chain.env` (production only; credentials never go to git). Keys: `CHAIN_BI_DB_{HOST,PORT,NAME,USER,PASSWORD,TRUST_CERT}`; kg keeps `BI_DB_*`. The chain tables have no `grade` / `account_class` columns (and no `GROUP` in returns), so `_chain_spec` reads them as NULL. Chain sync (`_bi_where_clause`) and TSV ingest (`ingest_file`, `ingest_returns`) exclude internal sales (`branch = 'داخلی'`) for `ch` (and chain sync purges any legacy `داخلی` rows in `fact_sales` for `ch`). One run stages both cores and checks the reconciliation over both. The admin button "همگام‌سازی فوری" sends `{"core": "ch"}` to `/api/admin/bi-sync/trigger` from the chain tab, so it syncs only the chain core (`{"core": "kg"}` or no body runs the kg path, which also covers chain when configured). `/api/health` returns `last_data_date_by_core`, `/api/bi-sync/status` returns per-core `configured`, and `DynamicIslandHeader.jsx` shows «خلاصه گزارش سلامت داده زنجیره‌ای» instead of the B2B Club card when `core === 'ch'`.
- **Admin Login Notifications & Client-Hints Device Detection (`login_alerts.py`, `auth.py`, `admin.py`, `admin/AdminLoginAlerts.jsx`, `admin/LoginAlertsTab.jsx`):** `auth.device_of()` inspects `Sec-CH-UA-Platform` / `Sec-CH-UA-Mobile` before User-Agent fallback so Android Desktop-Site logins report `"اندروید"`. `login_alerts.py` classifies `login` / `login.blocked` / `login.locked` events (`admin_login`, `new_device`, `new_ip`, `login_blocked`, `login_locked`), serves `GET /api/admin/login-alerts`, stores runtime in-app & email preferences in `data/login_alerts_config.json` (env fallback `SR_SMTP_*` / `SR_EMAIL_TRANSPORT`, masked password), and dispatches HTML/text emails asynchronously via FastAPI `BackgroundTasks` over either SMTP (`smtplib`) or Microsoft Exchange EWS (`exchange_ews`, HTTPS 443 + NTLM via `curl`). Admins get a global Bell popover + Toast stack + opt-in Browser Notifications across all pages (`DynamicIslandHeader.jsx` `rightSlot`) and configure rules/email in the «اعلان‌های ورود» tab of `AdminPage.jsx`.
- **Per-Group / Per-Category Visitor Club Ladder (`club_ladder.py`, `club_ladder_data.py`, `club_ladder_report.py`, `frontend/src/club/`):** `Kpi` supports `coverage_count` (direct unique-customer count ladder), `target_categories`, and `branch_line_coverage_targets` (split per `(branch, line)` over targeted visitors, falling back to `avg3m_plus_10pct`). `club_ladder_data.py` computes deduplicated distinct buyers per `product_group` and `target_category` via `dim_product`; `club_ladder_report.py` scopes leaderboard membership, `sales_rial`, `customers_count`, and live `provisional_month.score` sorting when every KPI is scoped. `backend/scripts/seed_azar1405_club_plans.py` idempotently seeds the Azar 1405 campaigns (`اوکوپا`, `ویفر شکلاتی`, `آرایشی و بهداشتی EIN`).
- **Chain Target (`targets_chain`, `target_chain.py`, `fact_target_chain`):** Chain targets are completely separate from capillary (`kg`) targets and uploaded independently via `POST /api/admin/uploads/targets_chain` (dedicated «تارگت ماهانه زنجیره‌ای» card in `HealthPage.jsx` supporting multi-file `.xlsx` upload, sheet `اهداف`, Persian month filenames like `آذر 1405.xlsx` -> `target_ch_<YYYYMM>.tsv` -> `fact_target_chain`). `target.py` delegates `core == "ch"` to `target_chain.build_chain_report()`, which matches `گروه تجاری` -> `fact_sales.group_name`, `CSPName` -> `fact_sales.sales_point_name`, `TargetCategory` -> `dim_product.target_category`, `VisitorName` -> `fact_sales.visitor_code`, and computes both Rial (`AhdafeRial` vs `SUM(rial_vat)`) and Quantity (`Sum of AhdafTedadi` vs `SUM(qty)`). `TargetPage.jsx` switches axes to chain dimensions (`commercial_group`, `csp`, `region`, `line`, `zone`, `supervisor_1`, `supervisor_2`, `visitor`, `brand`, `group`, `category`) and offers a «تارگت ریالی / تارگت تعدادی» toggle when `core === 'ch'`.
- Data never enters the repo: `data/`, `*.xlsx`, `*.tsv`, `*.sqlite` are ignored. `scripts/sync.py` rebuilds DuckDB from raw data.
- **Work directly on `main` (no separate branches/worktrees):** All agents work directly on `main`. Do NOT create separate feature branches or `git worktree` checkouts. NEVER use `git add .` or `git add -A` (stage only the exact files for your task), run `git pull --rebase origin main` before pushing, push to `origin main`, and deploy with `scripts/deploy.ps1`.

## MCP servers

`.mcp.json` at the repo root configures the same three MCP servers used with Claude Code: `memory`
(`npx @modelcontextprotocol/server-memory`), `notebooklm` (local `node
C:/Users/m.kharaji/tools/notebooklm-mcp/dist/index.js`) and `playwright` (`npx @playwright/mcp@latest`).
The file holds no secrets, but the `notebooklm` path is machine-specific: edit that entry when the
checkout moves to another user or machine.

## Run and test

- Start everything: `start-dashboard.bat` (backend :8000, frontend :5173, sync watcher).
- Backend only: `cd backend && .venv\Scripts\python.exe -m uvicorn app.api:app --port 8000`
- Frontend only: `cd frontend && npm run dev` (Vite proxies `/api` to :8000).
- Backend tests: `backend\.venv\Scripts\python.exe -m pytest -q backend/tests` (full suite; keep it green before committing).
- Frontend tests: `npm --prefix frontend test` (Vitest).
- Frontend build: `npm --prefix frontend run build`.
- Knowledge graph: `graphify update .` to refresh the code-only AST graph.
- Archive closed fiscal year: `backend\.venv\Scripts\python.exe -m app.ingest archive-year <YYYY>` (exports ZSTD Parquet to `data/archive/` and prunes `fact_sales`).

## Hard rules

- Data Access: You have explicit permission to read, open, and process SR-1405.xlsx, Target.xlsx, and other files located in data/ directory when strictly necessary for the task.
- Never open or read .venv/, node_modules/, frontend/dist/.
- Never run `publish-to-server.bat` or `scripts/publish_to_server.ps1` unless explicitly requested.
- No secrets in files, commands or chat.
- Keep the UI RTL (`lang="fa" dir="rtl"`). Chart containers stay `direction: ltr`.
- Financial numbers must stay consistent between pages and with the overview; add or update a test in `backend/tests/` when changing a query.
- **DuckDB Hash-Join Invariant:** In `dim_product` `LEFT JOIN`s (`target_sales.py`, `target_chain.py`, `club_ladder_data.py`), keep `ON` clauses strictly as pure equality (`d_u.unique_product_code = s.unique_product_code`, `d_p.product_code = s.product_code`) and resolve priority with `COALESCE(d_u.target_category, d_p.target_category)` in `SELECT` — adding `IS NOT NULL` or cross-table `OR` conditions in `ON` forces DuckDB into nested-loop joins (36s+ vs ~150ms). Similarly, `returns.summary` uses grouped `_returned_slices` and `analytics_alerts._jdate_ordinal` is `@lru_cache`-memoized.
- Reading downloaded spreadsheets with `python -I`: on Windows the console codec is cp1252; put `sys.stdout.reconfigure(encoding="utf-8")` at the top of the script.
- **Warehouse Inventory Subsystem (`inventory_sync.py`, `inventory.py`, `InventoryPage.jsx`):** Syncs `dbo.Remain` (`BI_DB` for `kg`) and `dbo.TotalRemain` (`CHAIN_BI_DB` for `ch`) inside `bi_sync_service.py` into `fact_inventory_current` and daily snapshots `fact_inventory_history` (with carton conversion via `dim_sales_unit` + `dim_product`). Cores (`kg` vs `ch`) and branch scopes (`_inv_scope_clause`) are strictly isolated, and special warehouses (`special_unsellable`, `special_old_price`, `factory`, `central_payam`, `consignment`) are separated from sellable branch totals. Registered as page `'inventory'` in `rbac.PAGES`/`PREFIX` (migration v5).
- **Simplified 2-Level Workspace Navigation & Regional Manager Role (`ExecutiveDashboard.jsx`, `admin.py`, `rbac.py`):** The 22 sales pages are consolidated into 8 top-level `SIDEBAR_WORKSPACES` entries (including a dedicated `موجودی انبارها` entry) with a horizontal Workspace Sub-Tab Bar (`data-workspace-tabs`) for multi-tab workspaces, per-user pinned favorites (`sr_pinned_nav_v1_*`), and full 29-page quick search (`menuQuery`), while keeping `NAV`/`WORKSPACES`/`MODULAR_PILLARS` and RBAC routes intact. Default `kg`-only role `مدیر ناحیه` (`scope_mode="branch"`, `_SCOPED_PAGES`, migration v6) is added alongside `مدیر شعبه`.
- **Mandatory Post-Task Updates (ALL AGENTS):** After EVERY task (code change, feature, bugfix, or structural/config update), **every agent working on this repository** (Claude, Gemini, Antigravity, Cursor, Codex, etc.) MUST update all three of the following before finishing:
  1. **Knowledge graph (`graphify`):** Run `graphify update .` to keep `graphify-out/` current.
  2. **`CLAUDE.md`:** Review and update relevant sections (layout, commands, rules, or project state) to reflect the changes.
  3. **`GEMINI.md`:** Review and update relevant rules, architecture, or instructions in sync with `CLAUDE.md`.
- Use NotebookLM (via the `notebooklm` MCP server) for project memory.

## Existing design language

Tokens are in `frontend/src/styles.css`: `--ink #10253f`, `--petrol #174c5a`, `--saffron #e4a53a`, `--teal #2f9a88`, `--neg #b4443a`, `--paper #f4f7f5`, radius 14px, Vazirmatn. Dark sidebar, saffron active marker, KPI cards with a coloured top border.

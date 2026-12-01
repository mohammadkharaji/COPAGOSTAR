# Technical Design Spec — SR (نبض فروش | کوپا گستر)

> **EGM Phase 2 — Architecture Approved & Implementation Ready**
> Generated: 2026-11-24 | Status: Approved after Multi-Lens Goldfish Review | Scope: Entire project, widget excluded

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Architecture Topology](#2-architecture-topology)
3. [Data Model](#3-data-model)
4. [API Surface](#4-api-surface)
5. [Authentication & Authorization](#5-authentication--authorization)
6. [BI Sync Pipeline](#6-bi-sync-pipeline)
7. [Club & Ladder System](#7-club--ladder-system)
8. [Frontend Architecture](#8-frontend-architecture)
9. [Known Limitations & Technical Debt](#9-known-limitations--technical-debt)
10. [Architectural Recommendations](#10-architectural-recommendations)

---

## 1. System Overview

SR is a Persian, right-to-left sales dashboard for **کوپا گستر** (Copa Gostar). It serves as a real-time operational BI tool for sales managers, branch supervisors, and executives. All amounts are in **Rial**, all dates are **Jalali** (currently tracking year 1405 data).

### 1.1 Business Domain

| Concept | Description |
|---|---|
| **Cores** | `kg` (کوپا گستر, default) and `ch` (زنجیره‌ای, shown separately). Every query is scoped to exactly one core. |
| **Sales hierarchy** | Region → State → City → Branch → Office → Visitor → Customer |
| **Products** | Brand → Main Group → Sub Group → Product. Each product has a `product_code`, optional carton factor. |
| **Financial formula** | `gross = SUM(rial_vat)`, `promo_total = promo_kala + promison_rial + settlement`, `net = gross - promo_total` |
| **Working days** | Fridays + `SR_HOLIDAYS` are off. Expected pace = `elapsed_working_days / total_working_days`. |

### 1.2 Technology Stack

| Layer | Technology |
|---|---|
| Backend | Python ≥ 3.11, FastAPI, DuckDB (analytics), SQLite (accounts/RBAC), deps via `uv` |
| Frontend | React 19, Vite, Tailwind CSS 4, Recharts, Vazirmatn font, `motion/react` |
| Data sync | `scripts/sync.py` (TSV → DuckDB offline), `bi_sync_service.py` (SQL Server → DuckDB live) |
| Deployment | Ubuntu 24.04, nginx reverse proxy, systemd (`sr-api`, `sr-sync`) |
| Production | `178.252.136.184:2222`, path `/opt/sr`, public host `copadash.amadehlaziz.com` |

---

## 2. Architecture Topology

```
┌─────────────────────────────────────────────────────────┐
│                     BROWSER (SPA)                       │
│  React 19 + Vite + Tailwind 4 + Recharts               │
│  Hash-based routing (#overview, #branch, #club, ...)    │
│  RTL layout (lang="fa" dir="rtl")                       │
└─────────────────┬───────────────────────────────────────┘
                  │ HTTP (Vite proxy → :8000)
┌─────────────────▼───────────────────────────────────────┐
│                   FastAPI (:8000)                        │
│  ┌─────────┐ ┌──────────┐ ┌──────────┐ ┌─────────────┐ │
│  │ api.py  │ │returns.py│ │target.py │ │analytics_   │ │
│  │ (main)  │ │          │ │          │ │metrics.py   │ │
│  ├─────────┤ ├──────────┤ ├──────────┤ ├─────────────┤ │
│  │admin.py │ │club.py   │ │tickets.py│ │club_ladder_ │ │
│  │         │ │          │ │          │ │report.py    │ │
│  └────┬────┘ └────┬─────┘ └────┬─────┘ └──────┬──────┘ │
│       │           │            │               │        │
│  ┌────▼───────────▼────────────▼───────────────▼──────┐ │
│  │                   rbac.py                          │ │
│  │  ContextVar-based scope propagation                │ │
│  │  26 PAGES (incl. vip_customers), fail-closed, 1-dev │ │
│  └────────────────────┬───────────────────────────────┘ │
└───────────────────────┼─────────────────────────────────┘
                        │
        ┌───────────────┼───────────────┐
        ▼               ▼               ▼
  ┌──────────┐   ┌──────────┐   ┌──────────┐
  │ sr.duckdb│   │accounts. │   │club.     │
  │ (R/O     │   │sqlite    │   │duckdb    │
  │  analytics│  │ (users,  │   │ (plans,  │
  │  facts +  │  │  roles,  │   │  members,│
  │  dims)    │  │  sessions│   │  points) │
  └─────┬─────┘  │  tickets)│   └──────────┘
        │        └──────────┘
        │
  ┌─────▼─────────────────────┐
  │   BI SQL Server (live)    │
  │   3 stored procedures     │
  │   bi_sync_service.py      │
  │   (atomic staging refresh)│
  └───────────────────────────┘
```

### 2.1 Database Topology

| Database | Engine | Purpose | Access Pattern |
|---|---|---|---|
| `sr.duckdb` | DuckDB | Sales analytics: `fact_sales`, `dim_product`, `fact_target`, `fact_returns` | Read-only from API; written by sync/ingest |
| `accounts.sqlite` | SQLite | Users, roles, sessions, tickets, login limiter | Read/write from API |
| `club.duckdb` | DuckDB | Club plans, member links, points snapshots | Read/write from club API; isolated from sales |

### 2.2 Process Model

| systemd unit | Process | Role |
|---|---|---|
| `sr-api` | uvicorn + FastAPI | Serves all HTTP endpoints |
| `sr-sync` | `bi_scheduler.py` | Periodic BI sync from SQL Server to DuckDB |

---

## 3. Data Model

### 3.1 Fact Tables (sr.duckdb)

#### 3.1.1 fact_sales

The primary fact table. ~30 columns. Each row is a sales line item.

| Column Group | Columns | Notes |
|---|---|---|
| **Identity** | `core`, `jdate_key`, `year_month` | Core scopes the query. `jdate_key` is an integer yyyymmdd Jalali date. |
| **Geography** | `region`, `state`, `city_name`, `branch` | Hierarchical drill-down dimensions. |
| **Account** | `account_class` (office), `customer_name`, `customer_code` | `account_class` is the office dimension. |
| **Visitor** | `visitor`, `visitor_code` | Sales representative. |
| **Product** | `product_name`, `product_code`, `brand`, `group_name`, `main_group`, `sub_group`, `grade` | Product hierarchy. `unique_product_code` exists but is empty in published extracts. |
| **Measures** | `rial_vat` (gross), `qty`, `weight` | Base financial and quantity measures. |
| **Promotions** | `promo_kala`, `promison_rial`, `settlement` | `promo_total = promo_kala + promison_rial + settlement` |
| **Flags** | `is_promo`, `is_return`, `sales_type` | Boolean flags for filtering. `SALES_ONLY = "NOT is_promo AND NOT is_return"` |

**Key formula:**
```
net = gross - promo_total
    = SUM(rial_vat) - SUM(promo_kala + promison_rial + settlement)
```

#### 3.1.2 dim_product

Product dimension table. Contains:
- `product_code`, `product_name`, `brand`, `main_group`, `sub_group`
- `sales_unit`, `sales_unit_multiplier` — carton conversion factor mapped from `Product[SalesUnitMultiplyer]`
- `unique_product_code`, `target_category` — maps products to target reporting categories

**Ingest/sync-time carton conversion:** Both `ingest.py` and `bi_sync_service.py` bake `sales_unit_multiplier` from `dim_product` directly into `fact_sales.qty` (and persist the applied factor in `fact_sales.unit_multiplier`) at ingest/sync time. Because `fact_sales.qty` already holds the converted carton quantity, analytics endpoints read `SUM(qty)` directly without joining `dim_product` at query time.

#### 3.1.3 fact_target

Per-visitor, per-category targets. Columns: `core`, `branch`, `visitor`, `visitor_code`, `target_category`, `rial_target`, `jdate_key`, `year_month`, plus coverage targets.

Target achievement calculation uses **working-day pacing**: `expected% = elapsed_working / total_working` where Fridays and `SR_HOLIDAYS` are non-working days.

Status thresholds (from `target.py`):
- `above` ≥ expected pace → green
- `at` within tolerance → yellow
- `below` < expected pace → red

#### 3.1.4 fact_returns

Dispatch-order returns, upserted by `(core, branch, dispatch_no)` composite key. Contains:
- `dispatch_date`, `return_date` (Jalali integer keys)
- `qty_returned`, `rial_returned`, `weight_returned`
- `customer_name`, `visitor`, `product_name`
- Distribution-order level detail (not individual line items)

### 3.2 RBAC Tables (accounts.sqlite)

| Table | Purpose |
|---|---|
| `roles` | Named roles with `scope_mode` (all/branch/office/supervisor), `scope_value`, `pages` JSON, `cores` JSON |
| `users` | Username, password hash (scrypt), display name, role FK |
| `sessions` | Session tokens with expiry, user agent, device label, single-device enforcement |
| `tickets` | Support ticket system with 7-day retention purge for closed tickets |

### 3.3 Club Tables (club.duckdb)

| Table | Purpose |
|---|---|
| `plans` | Club plan definitions: name, core, date range, rules, `plan_type` (linear/ladder), `config` JSON |
| `member_links` | Plan ↔ visitor mapperships |
| `points` | Monthly points snapshots per visitor per plan |

Schema evolution via additive `_migrate()` — new columns added with `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.

### 3.4 Dimension Allow-List (query_helpers.py)

The `DIMS` dictionary is the **security boundary** for user-supplied filter parameters. Only these parameter names are accepted as query filters:

```
sales_type, region, state, city, branch, office, brand, group,
grade, visitor, main_group, sub_group, product
```

Values are always bound as SQL parameters (never interpolated).

### 3.5 Schema Constants (schema.py)

| Constant | Purpose |
|---|---|
| `COLUMN_MAP` | Maps Persian TSV headers → English column names for ingest |
| `NUMERIC` | Set of columns that must be cast to numeric on ingest |
| `PRODUCT_MAP` | Maps product TSV headers |
| `TARGET_COLS` | Target file column mapping |
| `RETURN_COLS` | Returns file column mapping |
| `LIMITATIONS` | Documents known data model limitations (see §9) |

---

## 4. API Surface

### 4.1 Main Router (api.py)

All endpoints are prefixed with `/api`. Core is a query parameter defaulting to `kg`.

#### 4.1.1 Authentication

| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/login` | Username + password → HMAC-signed session cookie |
| POST | `/api/auth/logout` | Invalidate current session |

#### 4.1.2 System

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Server health, last sync timestamp |
| GET | `/api/sync-status` | BI sync pipeline status |

#### 4.1.3 Core Analytics

| Method | Path | Description |
|---|---|---|
| GET | `/api/overview` | KPI summary: gross, net, promo, qty, weight, customer count, invoice count |
| GET | `/api/monthly` | Month-over-month aggregation |
| GET | `/api/trend` | Daily trend data |
| GET | `/api/filters` | Available filter values for the current scope |
| GET | `/api/breakdown` | Pivot by any dimension in `BREAKDOWN_BY` |
| GET | `/api/branch-offices` | Office breakdown within branches |
| GET | `/api/quantity` | Quantity and weight aggregations |

#### 4.1.4 Pareto & Visitors

| Method | Path | Description |
|---|---|---|
| GET | `/api/pareto` | Pareto analysis by customer/product/visitor/branch/day with cumulative share |
| GET | `/api/visitors` | Visitor list with metrics; personnel-only visitors tracked separately |
| GET | `/api/visitor-profile` | Deep visitor profile: months, days, splits, products, customers, dispatch returns |

#### 4.1.5 Growth

| Method | Path | Description |
|---|---|---|
| GET | `/api/growth` | Period-over-period growth (`kind` query param in `GROWTH_KINDS`: `month`, `season`, `half`; `GROWTH_FIELDS` for metric selection). |

### 4.2 Returns Router (returns.py — `/api/returns`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/returns/summary` | Aggregated return metrics |
| GET | `/api/returns/by-customer` | Returns grouped by customer |
| GET | `/api/returns/by-visitor` | Returns grouped by visitor |
| GET | `/api/returns/by-product` | Returns grouped by product |
| GET | `/api/returns/by-branch` | Returns grouped by branch |
| GET | `/api/returns/detail` | Line-level return detail |

### 4.3 Target Router (target.py — `/api/target`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/target` | Target achievement report with working-day pacing (`core`, `month`, `by`, and dimension filters) |

### 4.4 Admin Router (admin.py — `/api/admin`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/admin/roles` | List all roles |
| POST | `/api/admin/roles` | Create role |
| PATCH | `/api/admin/roles/{id}` | Update role |
| DELETE | `/api/admin/roles/{id}` | Delete role (blocked if users assigned) |
| GET | `/api/admin/users` | List all users |
| POST | `/api/admin/users` | Create user |
| PATCH | `/api/admin/users/{id}` | Update user |
| DELETE | `/api/admin/users/{id}` | Delete user |
| POST | `/api/admin/users/{id}/password` | Reset password |

**Safety invariants:**
- Cannot delete a role that has users assigned
- Cannot remove the last admin user
- `_clean()` validates scope values against allowed dimension lists

### 4.5 Tickets Router (tickets.py — `/api/tickets`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/tickets` | List tickets (admin: all; user: own) |
| POST | `/api/tickets` | Open new ticket |
| GET | `/api/tickets/{id}` | Get ticket with replies |
| POST | `/api/tickets/{id}/reply` | Add reply to ticket |
| PATCH | `/api/tickets/{id}/status` | Close or reopen ticket |

Env superadmin cannot create tickets. Closed tickets are purged after 7 days via `purge_closed()`.

### 4.6 Club Router (club.py — `/api/club`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/club/plans` | List plans |
| POST | `/api/club/plans` | Create plan (linear or ladder type) |
| PATCH | `/api/club/plans/{id}` | Update plan |
| DELETE | `/api/club/plans/{id}` | Delete plan |
| GET | `/api/club/plans/{id}/members` | List plan members |
| POST | `/api/club/plans/{id}/members` | Add members |
| DELETE | `/api/club/plans/{id}/members/{code}` | Remove member |
| GET | `/api/club/plans/{id}/points` | Calculate and return points |
| GET | `/api/club/plans/{id}/leaderboard` | Ladder plan leaderboard (see §7) |
| GET | `/api/club/plans/{id}/scorecard/{code}` | Visitor scorecard (see §7) |

**Plan types:**
- `linear` — rule-based points: each `Rule` has metric (rial/qty/lines/customers), ratio, factor, optional brand/main_group filters
- `ladder` — KPI-based scoring with weighted metrics, grade bands, dense-rank leaderboards

### 4.7 Analytics Router (analytics_metrics.py — `/api/analytics`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/analytics/customer-metrics` | 13 customer metrics across cohort windows |

**Lookback modes:** `prev_1m`, `prev_2m`, `ytd`

**Metrics:** purchase count, retention rate, churn rate, CLV, invoice metrics, new/lost customers, basket analysis (13 total).

### 4.8 Agent / Chat Endpoint (`api.py` + `agent/` — experimental)

| Method | Path | Description | Access Guard |
|---|---|---|---|
| POST | `/api/chat` | LangGraph-based conversational sales agent with memory recall and sales DB query tool | `ENABLE_EXPERIMENTAL_AGENT=true` & `p.is_admin` |

**Architecture:** LangGraph `StateGraph` with `AgentState` TypedDict (`question`, `memories`, `db_result`, `used_memory`, `used_db`, `answer`). Routes between memory recall, DB query, and direct answer nodes.
**Production Guard (Goldfish Resolved):** Disabled by default in production via `ENABLE_EXPERIMENTAL_AGENT=false` to protect the operational core and eliminate external model dependency risks.

### 4.9 Meetings Router (`meetings.py` — `/api/meetings`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/meetings/report` | Aggregated meeting/executive report data |

### 4.10 Knowledge Base Router (`knowledge_base.py` — `/api/knowledge-base`)

| Method | Path | Description |
|---|---|---|
| GET | `/api/knowledge-base` | List/search curated & admin-editable articles (`accounts.sqlite`) |
| GET | `/api/knowledge-base/{article_id}` | Fetch single knowledge base article |
| POST | `/api/knowledge-base` | Create article (admin) |
| PUT | `/api/knowledge-base/{article_id}` | Update article (admin) |
| DELETE | `/api/knowledge-base/{article_id}` | Delete article (admin) |

### 4.11 Club EGM Gamification Router (`club_egm.py`)

Mounted under `/api/club/visitor/egm`, `/api/club/b2b/egm`, and `/api/admin/club/visitor`:
- Member profile (`GET /profile`), missions, ledger, rewards catalog, and redemptions.
- Admin snapshot freeze/unfreeze and visitor/member overrides (`POST /snapshots/freeze`, `POST /snapshots/unfreeze`, `GET|PUT|DELETE /overrides`).

### 4.12 Club Scorecard v4 Router (`club_scorecard_v4_api.py`)

Mounted under `/api/club/visitor/v4` and `/api/admin/club/visitor/v4`:
- Member views: `GET /plans`, `GET /leaderboard`, `GET /scorecard`, `GET /nudge`.
- Admin configuration: `POST /plans`, `POST /rules`, `POST /sprints`, `PUT /grades`, `POST /snapshots/freeze`, `POST /targets/upload`.

### 4.13 VIP Customers Router (`vip.py`)

Mounted under `/api/vip` and `/api/admin/vip`:
- Member views: `GET /api/vip/filters`, `GET /api/vip/summary`, `GET /api/vip/customers`.
- Admin management: `GET /api/admin/vip/template`, `POST /api/admin/vip/upload`.

### 4.14 Mobile Widget Router (`widget.py` — `/api/mobile`)

| Method | Path | Description |
|---|---|---|
| POST | `/api/mobile/widget-token` | Issue per-device widget token |
| DELETE | `/api/mobile/widget-token` | Revoke widget token |
| GET | `/api/mobile/widget-pulse` | Fetch mobile pulse summary |

### 4.15 Diagnostics Module (`diagnostics.py`)

System diagnostics and systemd journal/log inspection helper module powering `GET /api/data-health` in `api.py` (admin-only).

---

## 5. Authentication & Authorization

### 5.1 Authentication (auth.py)

| Mechanism | Detail |
|---|---|
| **Password hashing** | scrypt (N=2^15, R=8, P=3) |
| **Session token** | `user|exp|version|sid` signed with HMAC-SHA256 |
| **Cookie** | `sr_session`, HttpOnly, SameSite=Strict |
| **Session TTL** | 12 hours |
| **Brute-force protection** | `LoginLimiter`: 5 failures → 15-minute lockout, 50K key cap with LRU pruning |
| **Single-device login** | New login invalidates all prior sessions for the same user |
| **Env superadmin** | `SR_AUTH_USER` / `SR_AUTH_PASS_HASH` / `SR_AUTH_SECRET` for bootstrap access |

**Device audit labels** (`device_of()`): Maps User-Agent strings to Persian labels — آیفون, اندروید, ویندوز, مک, لینوکس, etc. Used in admin session audit view.

### 5.2 Authorization (rbac.py)

RBAC is **fail-closed**: any endpoint not explicitly registered in `EXACT` or `PREFIX` is admin-only.

#### 5.2.1 Scope Model

| Scope Mode | Meaning |
|---|---|
| `all` | Sees everything within assigned cores |
| `branch` | Restricted to specific branches |
| `office` | Restricted to specific offices (account_class) |
| `supervisor` | Restricted to specific visitors under supervision |

Scope propagation uses Python `ContextVar`. The middleware sets the principal's scope before every request handler runs. `scope_clause()` returns SQL WHERE fragments that transparently filter all queries.

#### 5.2.2 Page Registration

26 pages defined in `rbac.PAGES` (`vip_customers` alongside the other 25). Each role has a JSON list of allowed page keys. The `EXACT` and `PREFIX` maps link URL paths to page keys:

- `EXACT`: Exact path match (e.g., `/api/overview` → `overview` page)
- `PREFIX`: Path prefix match (e.g., `/api/admin/` → `admin` page)

**Hard rule from CLAUDE.md:** Any new endpoint must have its page in `rbac.PAGES` and its entry in `EXACT`/`PREFIX`, or it defaults to admin-only. Must be proved with a test calling the route as a non-admin.

**Store migration:** `rbac.ensure_store()` upgrades an older `accounts.sqlite` in place (page grants, VIP role creation, per-user scope backfill). A migration error is logged and re-raised — it is never swallowed, because a silently half-applied migration would leave roles without newly granted pages while the store still reports itself ready.

#### 5.2.3 Principal

`Principal` is a frozen dataclass (`rbac.py`): `user`, `role`, `is_admin`, `pages`, `cores`, `scope_mode` (all/branch/office/supervisor), `branches`, `supervisors`, `offices` (as `branch|office` pairs), `trade_supervisors` (applied only in the VIP menu), `superadmin`, `display_name`, `token_version`. Scope is per-mode tuples rather than a single `scope_value`.

---

## 6. BI Sync Pipeline

### 6.1 Architecture

Two sync paths exist:

1. **Offline sync** (`scripts/sync.py`): Loads TSV files from `data/` into DuckDB. Used for initial load and development.
2. **Live sync** (`bi_sync_service.py` + `bi_scheduler.py`): Connects to BI SQL Server and runs stored procedures for real-time data refresh.

### 6.2 Live Sync Detail (bi_sync_service.py)

| Procedure | Data |
|---|---|
| `SRSalesProcedure{year}` | Sales transactions |
| `SRPromotionsProcedure{year}` | Promotion details |
| `SRDatedSalesReturnProcedurewithVAT{year}` | Returns with VAT |

**Year** is determined from env `SR_BI_YEAR` or current Jalali year.

**Refresh strategy:** Zero-downtime Blue-Green atomic file swapping (Goldfish Resolved). To eliminate file lock contention (`duckdb.IOException`) between analytical reads and background sync writes:
1. Connects to SQL Server via SQLAlchemy/pyodbc
2. Executes stored procedures
3. Stages data into an isolated temporary database file (`sr_staging.duckdb`), building tables and indices completely detached from the serving process
4. Executes an atomic filesystem file rename/swap (`sr_staging.duckdb` → `sr.duckdb`)
5. The API serving layer transparently re-opens its read-only DuckDB connection handle upon detection of the swapped file generation, guaranteeing zero read latency spikes or table lock errors for active users.

**Field mapping:** `SALES_SPEC`, `PROMO_SPEC`, `_TEXT_FROM_RETURNS` define Persian column → English column mappings, shared between `bi_sync_service.py` and `sql_source.py`.

### 6.3 Offline Sync (scripts/sync.py)

Watches `data/` for new TSV files. Uses `ingest.py` for DDL and row iteration. Deduplication via SHA-256 hash of file contents (`_sha256()`).

### 6.4 Ingest (ingest.py)

- `initialize()`: Creates tables from DDL definitions if they don't exist
- `_iter_rows()`: Streams TSV rows with column mapping and type casting via `schema.COLUMN_MAP` and `schema.NUMERIC`
- Handles both sales data and product dimension loads

---

## 7. Club & Ladder System

### 7.1 Overview

Two plan types serve different business needs:

| Type | Use Case | Scoring |
|---|---|---|
| **Linear** | B2B points club, simple reward rules | `net_sales × ratio × factor` per rule |
| **Ladder** | Visitor achievement program, multi-KPI evaluation | Weighted KPI scores with step-function ladders |

### 7.2 Linear Plans (club.py)

Each plan has `Rule` objects:
- **Metric**: `rial` (net sales), `qty`, `lines` (invoice lines), `customers` (unique customers)
- **Filters**: Optional `brand`, `main_group`, `new_customers` flag
- **Calculation**: `actual × ratio × factor`
- Points are stored monthly in `club.duckdb:points`

**Net sales SQL** (used for rial metric):
```sql
SUM(rial_vat) - SUM(promo_kala + promison_rial + settlement)
```

### 7.3 Ladder Plans (club_ladder.py + club_ladder_data.py + club_ladder_report.py)

#### 7.3.1 Data Model (Pydantic)

| Model | Fields |
|---|---|
| `Kpi` | `key`, `label`, `metric` (rial/coverage/basket), `weight`, `ladder` (step-function list), `product_groups`, `threshold` |
| `GradeBand` | `label`, `min_rial` threshold (Contract: 3 bands with C fixed at `min_rial=0`, while B and A thresholds are supplied by admin) |
| `PrizeRow` | `grade`, `prize_label`, `prize_value` |
| `LadderConfig` | `kpis`, `grade_bands`, `prizes` (with Pydantic validators) |

**Grade Bands Contract (Goldfish Resolved):** Resolves the drift between admin inputs and report cards. Admin supplies exactly 2 positive thresholds (`threshold_b` and `threshold_a`). The Pydantic model constructs 3 canonical bands:
- Grade C: Base floor (`min_rial = 0`)
- Grade B: Mid achievement (`min_rial = threshold_b`)
- Grade A: Top tier (`min_rial = threshold_a`, where `threshold_a > threshold_b`)

#### 7.3.2 Scoring Pipeline

1. **Data loading** (`club_ladder_data.py`):
   - `VisitorMonth` frozen dataclass: code, name, branch, month, rial_targets, rial_actuals, coverage_target/actual
   - `load_visitor_months()`: Loads target rows + actual sales per visitor-month
   - Product group mapping for KPI-specific filters

2. **Score calculation** (`club_ladder.py`):
   - `ladder_score()`: Step-function lookup — finds the highest ladder step where actual ≥ threshold
   - `month_score()`: Weighted sum across all KPIs for one visitor-month
   - Pure functions, no I/O

3. **Reporting** (`club_ladder_report.py`):
   - `leaderboard()`: All visitors scored, graded, dense-ranked at national/grade/branch/month levels
   - `scorecard()`: One visitor's breakdown with month KPI details and `next_step` hints
   - **Month completion rule**: A month is complete when `last_sales_key > month's last day`
   - **Grade window**: 3 prior completed months average → grade band lookup

#### 7.3.3 Default Ladders

```python
DEFAULT_LADDER = [[0.6, 8.75], [0.7, 11.38], [0.8, 14.79], [0.9, 19.23], [1.05, 25]]
DEFAULT_BASKET_LADDER = [[2, 8.75], [3, 11.38], [4, 14.79], [5, 19.23], [6, 25]]
DEFAULT_BASKET_THRESHOLD = 0.7
```

Each pair is `[threshold, score]`. The rial ladder is expressed as a ratio of the visitor's achievement percentage; the basket ladder uses the basket amount directly.

### 7.4 Shared Utilities (target_sales.py)

- `month_sales()`: Joins `fact_sales` with `dim_product` to get `target_category`, groups by branch/group/visitor/category/day
- `visitor_codes_by_name()` / `resolve_code()`: Visitor name → code resolution with ambiguity handling

---

## 8. Frontend Architecture

### 8.1 Overview

~22,000 lines across ~55 JSX/JS files. Single-page application with hash-based routing.

### 8.2 Routing (App.jsx)

Lazy-loaded pages via `React.lazy()`. Hash-based router (no server-side routing needed). `ErrorBoundary` wraps all pages.

### 8.3 Page Inventory

| Page Component | Lines | Route | Purpose |
|---|---|---|---|
| `SalesOverview.jsx` | 1,500 | `#overview` | Main KPI dashboard |
| `AdminPage.jsx` | 1,493 | `#admin` | User/role management, session audit |
| `ExecutiveDashboard.jsx` | 1,403 | `#executive` | Executive-level overview with animations |
| `ReturnsPage.jsx` | 1,140 | `#returns` | Returns analysis |
| `BranchRegionPage.jsx` | 1,023 | `#branch` | Branch/region drill-down |
| `TargetPage.jsx` | 1,000 | `#target` | Target achievement tracking |
| `CustomerMetricsPage.jsx` | 946 | `#customer-metrics` | Customer analytics (13 metrics) |
| `MobileWidgetView.jsx` | 935 | `#widget` | (Paused — excluded from scope) |
| `pages.jsx` | 889 | — | Re-exports, shared chart components |
| `metric-card.jsx` | 821 | — | Reusable KPI card component |
| `MonthlyTrend.jsx` | 797 | — | Month-over-month trend charts |
| `ClubPages.jsx` | 776 | `#club` | Club management UI |
| `ProductBrandPage.jsx` | 773 | `#product` | Product/brand analysis |
| `DailyTrend.jsx` | 771 | — | Daily trend visualization |
| `GrowthAnalysis.jsx` | 594 | `#growth` | Period-over-period growth |
| `kokonut-overview.jsx` | 557 | — | Alternative overview component |
| `VisitorPage.jsx` | 512 | `#visitors` | Visitor (sales rep) analytics |
| `InvoicePage.jsx` | 442 | `#invoices` | Invoice analysis |
| `DynamicIslandHeader.jsx` | 434 | — | Animated header component |
| `CustomerPage.jsx` | 415 | `#customers` | Customer list and analysis |
| `LoginPage.jsx` | 401 | `#login` | Authentication UI |
| `InactiveCustomersPage.jsx` | 309 | `#inactive` | Inactive customer tracking |
| `HealthPage.jsx` | 309 | `#health` | System health dashboard |
| `TicketsPage.jsx` | 267 | `#tickets` | Support ticket UI |
| `ProfilePage.jsx` | 243 | `#profile` | User profile |

### 8.4 Shared Infrastructure

| File | Lines | Purpose |
|---|---|---|
| `api.js` | 68 | `get()`, `send()`, `useApi()` hook, 401 → UNAUTHORIZED event |
| `format.js` | 30 | Persian number formatting (`fa()`, `billions()`), Jalali date labels |
| `ui.jsx` | 265 | Shared UI components (buttons, modals, tables) |
| `apple-activity-card.jsx` | 476 | Activity rings visualization |
| `ActivityRingsWidget.jsx` | 277 | Ring chart component |

### 8.5 Design Language

Executive Matte Dark tokens defined in `frontend/src/styles.css` (`:root`):

| Token | Value | Usage |
|---|---|---|
| `--executive-bg` | `#090C0B` | Primary dark canvas background |
| `--executive-card` | `#0F1412` | Elevated card / glass surface |
| `--executive-border` | `rgba(255, 255, 255, 0.06)` | Default card & container border |
| `--executive-border-hover` | `rgba(255, 255, 255, 0.12)` | Interactive hover border |
| `--executive-emerald` | `#10B981` | Primary emerald accent & positive indicators |
| `--executive-emerald-light` | `#34D399` | Highlighted emerald text & badges |
| `--executive-emerald-glow` | `rgba(16, 185, 129, 0.35)` | Active glow & focus emphasis |
| `--executive-text-main` | `#F1F5F9` | Primary foreground text |
| `--executive-text-muted` | `#94A3B8` | Secondary / muted labels |
| `--executive-divider` | `rgba(255, 255, 255, 0.08)` | Subtle section dividers |

Legacy light-mode base tokens (`--ink: #10253f`, `--paper: #f4f7f5`, `--petrol: #174c5a`, `--saffron: #e4a53a`, `--teal: #2f9a88`, `--neg: #b4443a`) also remain in `:root` for light-mode fallback.

Additional conventions: 14px border radius (`--radius: 14px`), Vazirmatn font, dark matte surfaces with emerald accents. Chart containers use `direction: ltr` within RTL layout.

### 8.6 Data Fetching Pattern

```javascript
// useApi hook (api.js)
const { data, loading, error } = useApi('/api/overview', { core, ...filters })
```

The hook manages `useState` + `useEffect` with key-based refresh. 401 responses fire an `UNAUTHORIZED` custom event that triggers global logout.

---

## 9. Known Limitations & Technical Debt

### 9.1 Data Model Limitations (from schema.py LIMITATIONS)

| Code | Limitation | Impact |
|---|---|---|
| `NO_COGS` | Cost of goods sold not in data model | Gross profit margin cannot be computed |
| `STALE_PROMO_MEASURE` | Promotion measurement may lag actual campaigns | Promo analytics may show stale data |

### 9.2 Drift Report Findings (2026-11-24)

#### Visitor Club Doc
- Scorecard month-end rule wording needs verification against `club_ladder_report.py` implementation
- Grade band form (`LadderPlanForm.jsx`) emits three bands vs. spec's two rial thresholds — needs alignment

#### Ladder Spec (draft status)
- Spec still marked "draft for approval" but code is largely built — update status
- ~~`ActivityRingsWidget.jsx:35` still uses invented fallback `data.collection_rate || 0.92`~~ — **resolved**: the component now guards with `data.collection_rate != null`

#### Ladder Plan Document
- Plan references `ubuntu-server/` paths that don't match current repo layout (`D:\SR/backend`, `D:\SR/frontend`)
- `cp` and `git -C` commands reference wrong root directory

#### Widget Doc (out of scope but noted)
- Token replacement model diverged: doc says per-account, code is per-device
- Widget page paused in `App.jsx` conflicts with doc claiming it's reachable at `/#widget`

### 9.3 Architectural Debt

| Issue | Severity | Description |
|---|---|---|
| **Frontend file sizes** | Medium | 6 files exceed 1,000 lines. `SalesOverview.jsx` (1,500), `AdminPage.jsx` (1,493), and `ExecutiveDashboard.jsx` (1,403) are the largest. These should be decomposed. |
| **No frontend type safety** | Medium | Entire frontend is plain JSX (no TypeScript). API contracts are implicit. |
| **Hash-based routing** | Low | Using `#` routing instead of HTML5 history. Functional but limits SEO and deep linking. |
| **Agent experimental** | Low | LangGraph agent module exists but marked experimental. No test coverage beyond basic smoke test (`test_agent.py`: 72 lines). |
| **Inline SQL** | Medium | SQL queries are built as f-strings with parameter binding. While safe from injection (params are bound), the SQL is scattered across many files rather than centralized. |
| **Single-process API** | Medium | No horizontal scaling story. DuckDB file locks prevent multi-process read-write. The read-only analytics path could scale, but club writes and admin ops are single-process. |
| **No API versioning** | Low | All endpoints under `/api/` with no version prefix. Breaking changes require coordinated frontend/backend deploys. |
| **Missing CORS configuration** | Low | CORS not explicitly configured — works because nginx proxies everything under the same origin. |
| **No rate limiting on API** | Medium | `LoginLimiter` protects login only. Other endpoints have no rate limiting. |

### 9.4 Test Coverage

25 test files, 3,923 lines total. Coverage is concentrated in:
- `test_api.py` (676 lines) — main endpoint tests
- `test_convert_returns.py` (462 lines) — returns data conversion
- `test_club_ladder_api.py` (363 lines) — ladder API
- `test_rbac.py` (301 lines) — authorization tests
- `test_convert_target.py` (305 lines) — target conversion

**Gaps:**
- `test_customer_metrics.py` (44 lines) — minimal for 13 metrics
- `test_product_metrics.py` (42 lines) — minimal
- No frontend integration tests (Playwright E2E)
- No load/performance tests
- Agent module has only basic test (72 lines)

---

## 10. Architectural Recommendations

### 10.1 High Priority

#### R1: Decompose Large Frontend Components (Compound Components + Local Context)

**Problem:** 6 JSX files exceed 1,000 lines, making maintenance and code review difficult.

**Recommendation (Goldfish Resolved):** Use the **Compound Components with Local React Context** pattern (avoiding external state library bloat):
- Create a dedicated feature context (e.g. `OverviewContext.jsx`) holding filter states (`core`, `branch`, `dateRange`) and `useApi` results.
- Extract sub-components following feature boundaries:
  - `SalesOverview.jsx` → `OverviewKPIGrid`, `OverviewCharts`, `OverviewFilters`
  - `AdminPage.jsx` → `UserManagement`, `RoleManagement`, `SessionAudit`
  - `ExecutiveDashboard.jsx` → `ExecKPIRow`, `ExecCharts`, `ExecAnimations`
- Sub-components consume data directly via `useOverviewContext()`, completely eliminating prop-drilling.

Target: No component file exceeds 350 lines.

#### R2: Add API Rate Limiting

**Problem:** Only login has brute-force protection. All analytics endpoints are unprotected.

**Recommendation:** Add a FastAPI middleware or dependency for per-user rate limiting. DuckDB queries are inherently expensive; a user flooding `/api/breakdown` with many dimension combinations could degrade service for everyone.

#### R3: Align Documentation with Code

**Problem:** Drift report shows multiple doc-code divergences, including a spec still in "draft" status for shipped code.

**Recommendation:**
- Update ladder spec status from "draft" to "implemented"
- Fix path references in the ladder plan document
- Align grade band documentation with actual form implementation
- Remove or annotate invented data fallbacks flagged in the drift report

### 10.2 Medium Priority

#### R4: Introduce TypeScript for Frontend

**Problem:** 22,000 lines of untyped JSX. API response shapes are implicit, making refactoring risky.

**Recommendation:** Incremental migration. Start with:
1. `api.js` → `api.ts` with response type definitions
2. `format.js` → `format.ts`
3. Shared component props (new components only)

#### R5: Centralize SQL Queries

**Problem:** SQL is scattered across `api.py`, `returns.py`, `target.py`, `club.py`, `analytics_metrics.py`, `target_sales.py`. Similar patterns are repeated.

**Recommendation:** Create a `queries/` module with named query builders. This would:
- Make SQL auditable in one place
- Enable query plan caching
- Reduce duplication of join/filter patterns

#### R6: Expand Test Coverage for Customer & Product Metrics

**Problem:** `test_customer_metrics.py` (44 lines) covers 13 metrics minimally. `test_product_metrics.py` (42 lines) is similarly thin.

**Recommendation:** Add parameterized tests covering:
- Each of the 13 customer metrics individually
- Edge cases: empty data, single-day ranges, scope boundary conditions
- Lookback mode transitions (prev_1m → prev_2m → ytd)

#### R7: Consider Read Replicas for Scaling

**Problem:** Single DuckDB file serves all read traffic. As user count grows, read contention will increase.

**Recommendation:** Evaluate DuckDB read-only file copies or periodic snapshots that separate analytics reads from sync writes. DuckDB supports concurrent reads from the same file when opened in read-only mode, which the API already does, but the sync writer holds an exclusive lock during refresh.

### 10.3 Lower Priority

#### R8: Add API Versioning

**Recommendation:** Prefix endpoints with `/api/v1/`. This allows future breaking changes without requiring synchronized deploys.

#### R9: Evaluate Agent Module Direction

**Problem:** The LangGraph agent exists but is experimental with minimal tests.

**Recommendation (Goldfish Resolved):** Keep the code in the codebase for future exploratory development, but guard the route `/api/agent/ask` behind an environment variable `ENABLE_EXPERIMENTAL_AGENT=false` and enforce Superadmin-only access. Production deployments will not mount or expose this endpoint until formal test coverage (≥80%) and offline LLM evaluation metrics are established.

#### R10: Add Structured Logging

**Problem:** No structured logging framework. Debugging production issues requires SSH and manual log inspection.

**Recommendation:** Add structured JSON logging with request IDs. This enables:
- Centralized log aggregation
- Performance monitoring per endpoint
- Error rate alerting

---

## Appendix A: File Map

> Line counts are a point-in-time snapshot and drift as the code changes (`api.py` is ~2,150 lines today). Treat them as orientation, not as a budget — read the file when its size matters.

### Backend (`backend/app/`)

| File | Lines | Responsibility |
|---|---|---|
| `api.py` | ~800 | Main router: auth, overview, monthly, trend, breakdown, pareto, visitors, growth |
| `rbac.py` | 511 | Authorization: pages, scopes, session management, single-device enforcement |
| `returns.py` | 260 | Returns router: summary, by-customer/visitor/product/branch, detail |
| `target.py` | 227 | Target router: report, working-day pacing, status thresholds |
| `club_ladder_report.py` | 201 | Leaderboard and scorecard generation |
| `auth.py` | 188 | Authentication: scrypt, HMAC tokens, login limiter, device labels |
| `tickets.py` | 170 | Support tickets: CRUD, 7-day retention purge |
| `club_ladder.py` | 148 | Pure scoring: ladder_score, month_score, grade_for, dense_ranks |
| `club_ladder_data.py` | 117 | VisitorMonth loading, KPI inputs, basket groups |
| `admin.py` | ~120 | Admin API: user/role CRUD with safety invariants |
| `analytics_metrics.py` | ~100 | Customer metrics router: 13 metrics, 3 lookback modes |
| `club.py` | ~200 | Club router: plans, members, points, linear + ladder plan types |
| `bi_sync_service.py` | ~150 | Live BI sync: SQL Server → DuckDB via 3 stored procedures |
| `query_helpers.py` | 72 | Shared: DIMS, _dims(), _range(), BREAKDOWN_BY, CARTON_JOIN |
| `club_store.py` | 58 | Club DuckDB: DDL, write_lock, additive migration |
| `schema.py` | 53 | Column maps, numeric casts, limitations |
| `target_sales.py` | 44 | Shared: month_sales, visitor code resolution |
| `jalali.py` | 44 | Jalali calendar: conversion, formatting, weekday |
| `config.py` | 13 | ROOT, DATA_DIR, CORES, DEFAULT_CORE, PROMO_KALA_SOURCES, HOLIDAYS |
| `ingest.py` | ~100 | DDL, TSV ingestion, SHA-256 dedup |
| `sql_source.py` | ~60 | SQL Server TSV extraction |
| `agent/graph.py` | ~100 | Experimental LangGraph agent |

### Frontend (`frontend/src/`)

29 page/component files listed in §8.3-8.4. Total ~22,000 lines.

### Tests (`backend/tests/`)

25 test files, 3,923 lines total. See §9.4 for coverage analysis.

---

## Appendix B: Jalali Calendar Support

`jalali.py` provides full Jalali ↔ Gregorian conversion:

| Function | Purpose |
|---|---|
| `jalali_to_gregorian(jy, jm, jd)` | Convert Jalali date to Gregorian |
| `gregorian_to_jalali(gy, gm, gd)` | Convert Gregorian date to Jalali |
| `is_leap(jy)` | Check if Jalali year is leap |
| `days_in_month(jy, jm)` | Days in given Jalali month |
| `parse_jdate(s)` | Parse `1405/07/18` string to tuple |
| `format_jdate(jy, jm, jd)` | Format tuple to `1405/07/18` string |
| `jalali_weekday(jy, jm, jd)` | Day of week (0=Saturday, 4=Wednesday, 5=Thursday, 6=Friday) |

`JALALI_MONTHS`: فروردین through اسفند (12 months)
`JALALI_WEEKDAYS`: شنبه through جمعه (7 days)

---

## Appendix C: Security Model Summary

| Layer | Mechanism |
|---|---|
| **Transport** | nginx TLS termination (production) |
| **Authentication** | scrypt password hash + HMAC-signed session cookie (12h TTL) |
| **Brute-force** | LoginLimiter: 5 attempts → 15-min lockout, 50K key cap |
| **Authorization** | Fail-closed RBAC: 26 pages, scope modes, ContextVar propagation |
| **Session** | Single-device enforcement, device audit labels |
| **Query safety** | Dimension allow-list (`DIMS`), parameterized SQL bindings |
| **Data isolation** | Core-scoped queries, scope_clause() applied to every read |
| **Secrets** | Env-only (`SR_AUTH_SECRET`, `SR_AUTH_PASS_HASH`), never in code |

---

*End of Technical Design Spec — EGM Phase 1*

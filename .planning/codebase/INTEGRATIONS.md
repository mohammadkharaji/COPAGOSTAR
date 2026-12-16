---
last_mapped_commit: 34db8ab6d85647747799dca0bd56e0ea73bad864
last_mapped_at: 2026-12-16
---
# External Integrations

**Analysis Date:** 2026-12-16

## APIs & External Services

**BI Data Warehouses (Microsoft SQL Server):**
- Koopa Gostar BI SQL Server (`kg` core) - Direct SELECT-only extraction of sales (`SRSalesProcedure<YYYY>`), promotions (`SRPromotionsProcedure<YYYY>`), returns (`SRDatedSalesReturnProcedurewithVAT<YYYY>`), and warehouse inventory (`dbo.Remain`)
  - SDK/Client: `sqlalchemy >=2.1.8` + `pyodbc >=5.3.0` (`ODBC Driver 18 for SQL Server`, fallback 17/13) in `backend/app/bi_sync_service.py`, `backend/app/sql_source.py`, and `backend/app/inventory_sync.py`
  - Auth: `BI_DB_HOST`, `BI_DB_PORT`, `BI_DB_NAME`, `BI_DB_USER`, `BI_DB_PASSWORD` (or `BI_DB_PASS`), `BI_DB_TRUST_CERT`
- Chain BI SQL Server (`ch` core, optional) - Direct extraction of chain sales/promotions/returns (excluding `branch = 'داخلی'`) and chain inventory (`dbo.TotalRemain`) when `CHAIN_BI_DB_HOST` is configured
  - SDK/Client: `sqlalchemy` + `pyodbc` in `backend/app/bi_sync_service.py` and `backend/app/inventory_sync.py`
  - Auth: `CHAIN_BI_DB_HOST`, `CHAIN_BI_DB_PORT`, `CHAIN_BI_DB_NAME`, `CHAIN_BI_DB_USER`, `CHAIN_BI_DB_PASSWORD`, `CHAIN_BI_DB_TRUST_CERT`

**LLM / AI Agent Provider (Experimental, Optional):**
- OpenAI-compatible LLM endpoint (default model presets: `deepseek-v4-pro`, `claude-haiku-5-5`) - Powers conversational sales Q&A agent when `ENABLE_EXPERIMENTAL_AGENT=true`
  - SDK/Client: `langchain-openai` (`ChatOpenAI`) + `langgraph` in `backend/app/agent/llm.py` and `backend/app/agent/graph.py`
  - Auth: `AGENT_LLM_API_KEY`, `AGENT_LLM_BASE_URL`, `AGENT_LLM_MODEL` (overridable at runtime via `data/agent_config.json` from `/api/admin/agent/config`)

**Email Delivery (Admin Login Alerts & Self-Service Password Reset):**
- Standard SMTP (STARTTLS / SSL / plain) - Sends admin security login alerts and 30-minute one-time password reset emails
  - SDK/Client: Python stdlib `smtplib` in `backend/app/login_alerts.py` (reused by `backend/app/password_reset.py`)
  - Auth: `SR_SMTP_HOST`, `SR_SMTP_PORT`, `SR_SMTP_SECURITY`, `SR_SMTP_USER`, `SR_SMTP_PASSWORD`, `SR_SMTP_FROM` (or `data/login_alerts_config.json`)
- Microsoft Exchange Web Services (EWS over HTTPS/443 with NTLM) - Alternative enterprise mail transport when `email_transport="exchange_ews"`
  - SDK/Client: `curl --ntlm` invoked via `subprocess` with temporary `.curlcfg` credentials file in `backend/app/login_alerts.py`
  - Auth: `SR_EMAIL_TRANSPORT=exchange_ews` + `SR_SMTP_HOST` / `SR_SMTP_USER` / `SR_SMTP_PASSWORD` (or `data/login_alerts_config.json`)

**Native Mobile Client Integration:**
- Android Home-Screen Sales Widget (`com.copagostar.widget` in `android-app/`) - Polls read-only endpoint `GET /api/mobile/widget-pulse` using a scoped Bearer token (`backend/app/widget.py`, `backend/app/widget_tokens.py`)

## Data Storage

**Databases:**
- DuckDB (`data/sr.duckdb`) - Primary OLAP sales, returns, targets, dimensions, and inventory store
  - Connection: `SR_DB_PATH` (default `<SR_DATA_DIR>/sr.duckdb`); opened `read_only=True` by API workers (`backend/app/db.py`), updated via atomic staging copy (`staged_connect` + `sync.lock` + `os.replace`)
  - Client: `duckdb >=1.5.6` + `pyarrow`
  - Archiving: Closed fiscal years stored as ZSTD-compressed `data/archive/fact_sales_*.parquet` and transparently unioned via `CREATE VIEW fact_sales ... UNION ALL BY NAME` (`backend/app/db.py`, `backend/app/ingest.py`)
- PostgreSQL 16 (`sr_auth`) with SQLite fallback (`data/accounts.sqlite`) - Users, roles, sessions, audit logs (180-day retention via `SR_AUDIT_RETENTION_DAYS`), blocklists, WebAuthn credentials, face embeddings, password reset tokens, widget tokens, and tickets
  - Connection: `SR_AUTH_PG_DSN` (when unset, falls back to local `accounts.sqlite`)
  - Client: `psycopg` / `psycopg-pool` or Python stdlib `sqlite3` (`backend/app/rbac.py`)
- PostgreSQL 16 (`sr_club`) with DuckDB fallback (`data/club.duckdb`) - B2B & Visitor loyalty club plans, EGM rules/events/ledger, monthly snapshots, and grade overrides
  - Connection: `SR_CLUB_PG_DSN` (when unset, falls back to local `club.duckdb`)
  - Client: `psycopg` / `psycopg-pool` or `duckdb` (`backend/app/club_store.py`)
- SQLite (`data/agent_memory.sqlite`) - Persistent keyword-matched insights for the experimental AI agent
  - Connection: `SR_AGENT_DB` (default `<SR_DATA_DIR>/agent_memory.sqlite`)
  - Client: `sqlalchemy` ORM (`backend/app/agent/db.py`)

**File Storage:**
- Local filesystem only (`SR_DATA_DIR`, default `data/`):
  - `data/raw/` (`SR_RAW_DIR`) - Incoming `sr_*.tsv`, `target_*.tsv`, and manual `.xlsx` uploads (`backend/app/excel_uploads.py`, `scripts/sync.py`)
  - `data/archive/` - Archived fiscal-year Parquet files
  - `data/models/` (`SR_FACE_MODELS_DIR`) - Local OpenCV ONNX models (`face_detection_yunet_2023mar.onnx`, `face_recognition_sface_2021dec.onnx`)
  - `data/*.json` & `data/*.lock` - Runtime configs, sync status, and cross-process advisory locks (`sync.lock`, `scheduler.lock`)

**Caching:**
- Redis (shared L2 across 4 Uvicorn workers) + in-process `OrderedDict` LRU (L1, max 4096 entries)
  - Connection: `SR_REDIS_URL` (optional; falls back to L1 in-memory cache when unset)
  - Client: `redis >=5.0` (`backend/app/query_helpers.py` for zlib-compressed JSON report cache with 6-hour TTL and `db_version` + `scope_signature` keys; `backend/app/passkey.py` for multi-worker WebAuthn challenges)

## Authentication & Identity

**Auth Provider:**
- Custom in-house authentication & RBAC (`backend/app/auth.py`, `backend/app/rbac.py`)
  - Implementation:
    - Password hashing with `hashlib.scrypt` (`N=2^15, r=8, p=3`), constant-time verification, and brute-force lockout (`LoginLimiter`)
    - HMAC-SHA256 signed `HttpOnly` session cookie (`sr_session`, 12-hour TTL, revocable via `sessions` table `sid` and user `version`)
    - Superadmin bootstrap via environment (`SR_AUTH_USER`, `SR_AUTH_PASS_HASH`, `SR_AUTH_SECRET`); fails closed if unset
    - WebAuthn / FIDO2 Passkeys (`backend/app/passkey.py`, `@simplewebauthn/browser`) with QR phone enrollment and emergency Admin OTP
    - Local camera Face Recognition + geometric head-turn liveness (`backend/app/face_auth.py` using OpenCV YuNet + SFace ONNX models)
    - Read-only Bearer widget tokens restricted exclusively to `GET /api/mobile/widget-pulse` (`backend/app/widget_tokens.py`)
    - Dual-core RBAC (`kg` / `ch`) with per-user row-level scoping (`all`, `branch`, `office`, `supervisor`, `business_managers`) enforced via `ContextVar`

## Monitoring & Observability

**Error Tracking:**
- None (no external Sentry/Datadog/APM SaaS; strict CSP `connect-src 'self'` in `deploy/nginx/copadash.amadehlaziz.com-ssl.conf`)

**Logs:**
- Python `logging` (`sr.api`, `sr.db`, `sr.cache`, `bi_sync`, `sr.login_alerts`, `sr.password_reset`) captured by `systemd` / `journald` (`journalctl -u sr-api`, `journalctl -u sr-sync`)
- Request correlation via `X-Request-ID` header in `backend/app/api.py`
- Persistent security & admin `audit_log` table in `sr_auth` / `accounts.sqlite` (180-day retention) plus in-app admin login alert feed (`/api/admin/login-alerts*`)
- Health probes: `GET /health/live`, `GET /health/ready`, `GET /api/health` (per-core `last_data_date_by_core`), and `GET /api/bi-sync/status` (with heartbeat & stale-lock detection)

## CI/CD & Deployment

**Hosting:**
- Self-hosted Ubuntu Linux server (`/opt/sr/`, `https://copadash.amadehlaziz.com/`) running Nginx + `systemd` (`sr-api.service`, `sr-sync.service`) + local PostgreSQL 16 + Redis
- Automated daily PostgreSQL backups stored on server (`/opt/sr/backups/pg/`) and optional transfer via `scripts/backup_server.ps1` / `scripts/transfer_backup.ps1`

**CI Pipeline:**
- GitHub Actions (`.github/workflows/ci.yml`) on push/PR to `main`:
  - `backend`: Ubuntu + `unixodbc-dev` + `uv sync --frozen` + `pytest -q tests` (Python 3.11)
  - `frontend`: Node 22 + `npm ci` + `npm test` (Vitest) + `npm run build` (Vite)
  - `hygiene`: Blocks commits containing `*.duckdb`, `*.sqlite`, `*.xlsx`, or `*.tsv`
- Production deployment: Guarded PowerShell script `scripts/deploy.ps1` (enforces clean `main` branch synced with `origin/main`, runs tests/build, uploads via SSH/SCP port 2222 to `sr-prod` / `$SR_DEPLOY_HOST`, restarts `sr-api`) and initial server bootstrap via `install.sh`

## Environment Configuration

**Required env vars:**
- Authentication (fail-closed): `SR_AUTH_USER`, `SR_AUTH_PASS_HASH`, `SR_AUTH_SECRET`
- Production multi-worker data stores: `SR_AUTH_PG_DSN`, `SR_CLUB_PG_DSN`, `SR_REDIS_URL`
- Primary BI sync: `BI_DB_HOST`, `BI_DB_PORT`, `BI_DB_NAME`, `BI_DB_USER`, `BI_DB_PASSWORD`, `BI_DB_TRUST_CERT`
- Optional Chain BI sync: `CHAIN_BI_DB_HOST`, `CHAIN_BI_DB_PORT`, `CHAIN_BI_DB_NAME`, `CHAIN_BI_DB_USER`, `CHAIN_BI_DB_PASSWORD`, `CHAIN_BI_DB_TRUST_CERT`
- Optional WebAuthn / Face / Agent / Mail / Calendar: `SR_WEBAUTHN_RP_ID`, `SR_WEBAUTHN_RP_NAME`, `SR_WEBAUTHN_ORIGINS`, `SR_FACE_MODELS_DIR`, `SR_FACE_THRESHOLD`, `ENABLE_EXPERIMENTAL_AGENT`, `AGENT_LLM_API_KEY`, `AGENT_LLM_BASE_URL`, `AGENT_LLM_MODEL`, `SR_EMAIL_TRANSPORT`, `SR_SMTP_HOST`, `SR_SMTP_PORT`, `SR_SMTP_SECURITY`, `SR_SMTP_USER`, `SR_SMTP_PASSWORD`, `SR_SMTP_FROM`, `SR_BI_YEAR`, `SR_HOLIDAYS`, `SR_SYNC_HEARTBEAT_SECONDS`, `SR_SYNC_STALE_TIMEOUT_SECONDS`, `SR_AUDIT_RETENTION_DAYS`, `SR_COOKIE_SECURE`

**Secrets location:**
- Production server: root-owned `0640` (`root:sr`) systemd `EnvironmentFile`s at `/etc/sr/auth.env`, `/etc/sr/bi.env`, `/etc/sr/bi_chain.env` (referenced in `deploy/sr-api.service` and `install.sh`), plus `0600` runtime files `data/login_alerts_config.json` and `data/agent_config.json`
- Local development: gitignored `.env` / `backend/.env` and `auth.local.bat`
- Android release signing: local `android-app/widget.keystore`

## Webhooks & Callbacks

**Incoming:**
- None (all external data ingestion is pull-based via scheduled BI SQL Server sync in `backend/app/bi_scheduler.py`, filesystem watcher `scripts/sync.py`, or authenticated admin Excel uploads at `POST /api/admin/uploads/{kind}`)

**Outgoing:**
- None (notifications are delivered via in-app polling and SMTP/Exchange EWS email rather than HTTP webhooks)

---

*Integration audit: 2026-12-16*

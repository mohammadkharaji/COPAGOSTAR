# Phase 4: Passwordless Passkey / WebAuthn Face Authentication — Research

**Researched:** 2026-12-15
**Domain:** WebAuthn / FIDO2 Passkeys (Cross-Device Hybrid QR + Platform Biometrics) on FastAPI + PostgreSQL 16 / SQLite + Redis + React 19
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
1. **Authentication Standard:** WebAuthn / Passkey (FIDO2) leveraging native phone biometrics (Face ID / Android Face / Biometric) via **Cross-Device Hybrid QR code** when logging in on a PC without a webcam (and native platform authenticator when logging in directly on mobile or biometric-capable laptops).
2. **Authentication Mode:** **Passwordless** — username + Face ID / biometric Passkey verification (no password required once enrolled).
3. **Target Scope:** Manager and supervisor roles (e.g., `مدیرعامل`, `معاونت فروش`, `مدیر ناحیه`, `مدیر شعبه`, `سرپرست شعبه`, `مدیر بیزینس`, `مدیر VIP`, `سرپرست VIP`, and configurable per-role / per-user in Admin).
4. **Cross-Device PC-to-Phone Flow:**
   - PC without webcam triggers WebAuthn with `userVerification: "required"` and cross-device/hybrid support so the browser displays a QR code for phone Face ID approval (note: standard CTAP2 Hybrid requires Bluetooth on PC & phone; plan must also address clear UX guidance and enrollment QR code for registering a phone passkey from a PC session).
5. **Production Stack Constraints (from `NOTEBOOK_MEMORY.md` & `GEMINI.md`):**
   - Backend: FastAPI (`uvicorn --workers 4`) on `https://copadash.amadehlaziz.com/`.
   - Multi-worker Challenge Store: WebAuthn challenges MUST live in **Redis** (`SR_REDIS_URL`) with short TTL (60–120s) and single-use deletion on verify, with safe in-memory/DB fallback for local dev/tests when Redis is unset.
   - Credential Persistence: Dual-backend support matching `rbac.py` — **PostgreSQL 16** (`SR_AUTH_PG_DSN`) in production and **SQLite** (`accounts.sqlite`) in local/test mode, via clean schema migration.
   - Security & Audit: Reuse existing `sr_session` cookie issuance (`auth.make_token`), rate-limiting, `audit_log` events, and `login_alerts.py` admin notifications.
   - Controlled Recovery / Fallback: Admin-controlled passkey reset/revocation and temporary password fallback (or one-time enrollment link) so managers/supervisors are never permanently locked out if they lose a phone or use a PC without Bluetooth.
   - Frontend: React 19 + Vite + Tailwind CSS 4 + `DESIGN.md` tokens (no hardcoded dark hex colors, no `transition-all`, no `tracking-tight` on Persian text, no `backdrop-blur` on content cards).
   - Git/Deploy Invariants: Work directly on `main`, no new branches/worktrees, explicit `git add`, post-task `graphify update .` + `CLAUDE.md` + `GEMINI.md`.

### Requirements IDs
- `AUTH-01`: Backend WebAuthn/Passkey registration & authentication APIs (`webauthn` Python library, Redis challenge store, PG+SQLite `user_passkeys` table, `userVerification: "required"`, RP ID `copadash.amadehlaziz.com` / configurable env).
- `AUTH-02`: Role/user policy & Admin management (enable/require passkey for manager/supervisor roles, view/revoke user passkeys, generate one-time QR enrollment token for onboarding a manager's phone from PC or admin panel).
- `AUTH-03`: Passwordless Passkey login UI in `LoginPage.jsx` + phone enrollment page/modal (QR code handoff for enrollment, WebAuthn hybrid QR trigger for PC login without webcam, clear Persian UX states & fallback to password when allowed).
- `AUTH-04`: Security, observability & verification (`audit_log` + `login_alerts` integration, Nginx rate-limiting compatibility, backend pytest suite covering registration/login/replay/revocation/scope + frontend Vitest tests).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| `AUTH-01` | Backend WebAuthn/Passkey registration & authentication APIs (`webauthn`, Redis challenge store, PG+SQLite `user_passkeys`, `userVerification: "required"`, RP ID config) | Verified `webauthn` 3.0.1 (`py_webauthn`), `_redis_client()` in `query_helpers.py:27-37`, dual-DB migration v7 in `rbac.py:201-519`, shared session-issuance helper extracted from `api.py:259-303`. |
| `AUTH-02` | Role/user policy & Admin management (role `passkey_policy`, view/revoke user passkeys, one-time QR enrollment token) | Verified `DEFAULT_ROLES` & `CHAIN_DEFAULT_ROLES` in `admin.py:396-415`, `AdminPage.jsx` tabs (`VALID_ADMIN_TABS` at line 849), `UsersTab` / `RolesTab`, `rbac.py` `SHELL` endpoints for self-service passkey management. |
| `AUTH-03` | Passwordless Passkey login UI in `LoginPage.jsx` + phone enrollment page/modal (QR handoff, hybrid QR login trigger, Persian UX & controlled fallback) | Verified `main.jsx:40-90` (`Gate`), `api.py:1058-1081` (SPA hash/query routing under `StaticFiles`), `@simplewebauthn/browser` 14.2.0, `qrcode` 1.5.4 (CSP `img-src 'self' data: blob:` compatible), `DesignSystemGuard.test.jsx` rules. |
| `AUTH-04` | Security, observability & verification (`audit_log`, `login_alerts`, Nginx rate-limit, pytest + Vitest suites) | Verified `login_alerts.py` `ALERT_ACTIONS` & `audit_log` schema, `auth.LoginLimiter(store=rbac)`, `copadash.amadehlaziz.com-ssl.conf` CSP & `sr_login` rate-limit zone, `test_rbac.py` patterns. |
</phase_requirements>

## Project Constraints (from GEMINI.md & AGENTS.md)

- **Work directly on `main`:** No separate branches or `git worktree`; explicit `git add <file1> <file2>` only; no `git add .` / `-A`.
- **One concern per commit:** Separate backend auth/schema work from UI work if appropriate.
- **No data files in git:** Never commit `*.duckdb`, `*.sqlite`, `*.xlsx`, `*.tsv`.
- **Windows PowerShell:** Use `;` instead of `&&`; SSH `-p 2222`, SCP `-P 2222`.
- **Mandatory Post-Task Updates:** After completing implementation, run `graphify update .` and update `CLAUDE.md` and `GEMINI.md`.
- **Design System Guardrails (`DesignSystemGuard.test.jsx`):** Zero `#0F1412`/`#090C0B`/`#0B100E`, zero `transition-all`, zero bare `outline-none` without `focus:ring`/`focus-visible:ring`/`sr-focus-ring`, zero `tracking-(tight|wide|wider|widest)` in JSX/JS, zero `backdrop-filter: blur` on content cards.

---

## Summary

The SR Sales Dashboard already has a clean, self-contained authentication and RBAC stack (`auth.py`, `rbac.py`, `api.py`, `admin.py`, `login_alerts.py`, `network_security.py`) with dual PostgreSQL 16 / SQLite persistence and an existing Redis client (`query_helpers._redis_client()`). Adding FIDO2/WebAuthn passwordless Face ID login fits naturally into this architecture without disrupting existing password logins or multi-worker deployments.

Key codebase discoveries that directly shape the plan:
1. **Dual-DB binary column trap:** `rbac._translate_sql()` (`backend/app/rbac.py:217-245`) translates `INTEGER PRIMARY KEY AUTOINCREMENT` → `SERIAL PRIMARY KEY`, `COLLATE NOCASE` → `""`, and `?` → `%s`, **but does NOT translate `BLOB` → `BYTEA`**. Therefore, `credential_id` and `public_key` in `user_passkeys` MUST be stored as **base64url-encoded `TEXT`** (never `BLOB`), and any new autoincrement table MUST be registered in both `rbac._SERIAL_TABLES` (`rbac.py:201-204`) and `rbac.migrate_sqlite_to_pg()` (`rbac.py:1076-1081`).
2. **SPA unauthenticated enrollment route:** `backend/app/api.py:1058-1081` mounts `frontend/dist` via `StaticFiles(directory=DIST, html=True)` with hash routing (`#overview`, `#admin`). A path like `/enroll-passkey` would 404 on refresh unless explicitly routed in FastAPI. Using a **query parameter on root** (`https://copadash.amadehlaziz.com/?passkey_enroll=<token>`) handled at the top of `Gate()` in `frontend/src/main.jsx:40-90` works immediately with zero Nginx changes and lets a webcam-less manager scan a QR code on their phone and enroll Face ID without typing a password.
3. **Session & Alert Reuse:** Extracting the post-authentication session issuance block in `backend/app/api.py:222-303` into a shared `_complete_login(principal, request, response, background_tasks, *, auth_method="password", extra_detail=None)` helper guarantees that Passkey logins automatically enforce IP/device allowlists, single-session-per-user (`rbac.start_session`), `sr_session` + `sr_device` `HttpOnly; SameSite=Strict` cookies, `audit_log` entries, and `login_alerts.maybe_send_email_alert` notifications identically to password logins.

**Primary recommendation:** Install `webauthn>=2.5,<4` (verified `3.0.1` on PyPI, Python `>=3.10`) on the backend and `@simplewebauthn/browser` (`14.2.0`) + `qrcode` (`1.5.4`) on the frontend; store credentials as base64url `TEXT` in a new `user_passkeys` table (migration v7); store WebAuthn challenges and one-time enrollment tokens in Redis (`SR_REDIS_URL`) with a thread-safe in-memory fallback when Redis is unset.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| WebAuthn challenge generation, cryptographic assertion/attestation verification, sign_count check | API / Backend (`backend/app/passkey.py`) | Redis (`SR_REDIS_URL`) | Private verification logic and single-use short-TTL challenges must live server-side and be shared across all 4 `uvicorn` workers. |
| Passkey credential storage, role/user policy (`off`/`optional`/`required`), one-time enrollment tokens | Database / Storage (PostgreSQL 16 / SQLite via `rbac.py`) | Redis (ephemeral tokens/challenges) | Credentials and policies require durable ACID persistence across restarts and both DB backends. |
| Session cookie issuance (`sr_session`, `sr_device`), IP/device allowlist, brute-force limiting, audit & email alerts | API / Backend (`api.py`, `auth.py`, `login_alerts.py`) | — | Single source of truth for session lifecycle; prevents auth-bypass or audit-gap drift between password and passkey logins. |
| WebAuthn browser ceremony (`startRegistration` / `startAuthentication`), QR rendering, Persian UX | Browser / Client (`LoginPage.jsx`, `PasskeyEnrollPage.jsx`, `AdminPage.jsx`) | — | `navigator.credentials` is a browser-only secure-context API; QR data URLs render client-side under existing CSP (`img-src 'self' data: blob:`). |

---

## Codebase Audit (Verified Findings)

### 1. Auth & Session Layer
- **Session cookie & signing** (`[VERIFIED: backend/app/auth.py:20-23, 89-117]`):
  - `COOKIE = "sr_session"`, `SESSION_SECONDS = 12 * 3600`, `MIN_SECRET = 32`.
  - `make_token(user, now=None, version=None, sid="")` builds base64url `user|exp|version|sid` signed with HMAC-SHA256 (`SR_AUTH_SECRET`).
  - `verify_signed(token)` returns `(user, version, sid) | None`.
- **Login endpoint & cookie attributes** (`[VERIFIED: backend/app/api.py:52-53, 66-124, 142-304]`):
  - `PUBLIC_API = {"/api/auth/login"}` — middleware (`require_login`) bypasses cookie auth ONLY for paths in `PUBLIC_API`. All new public passkey endpoints (login options/verify, pre-login auth-mode lookup, and token-based phone enrollment options/verify) MUST be added to `PUBLIC_API` (or a `PUBLIC_API_PREFIXES` tuple).
  - Pre-auth blocklist check runs on every `/api/` request except `/api/health` (`api.py:76-83`).
  - Brute-force limiter: `limiter = auth.LoginLimiter(store=rbac)` (`limit=5`, `lock=900s`, persisted in `login_failures` table across all 4 workers).
  - Cookie attributes set at `api.py:294-302`:
    - `sr_session`: `max_age=43200`, `httponly=True`, `samesite="strict"`, `secure=(os.environ.get("SR_COOKIE_SECURE", "1") != "0")`, `path="/"`.
    - `sr_device` (`network_security.DEVICE_COOKIE`): `max_age=10*365*86400`, `httponly=True`, `samesite="strict"`, `secure=secure_cookie`, `path="/"`.
  - One session per user: `rbac.start_session()` (`rbac.py:748-778`) deletes prior `sessions` rows for `user` before inserting the new `sid`.
- **IP & Device extraction** (`[VERIFIED: backend/app/network_security.py:24-36, 102-117]` & `[VERIFIED: backend/app/auth.py:120-149]`):
  - `network_security.client_ip(request)` trusts `X-Real-IP` / `X-Forwarded-For` when peer is loopback/testclient.
  - `auth.device_of(ua, ch_platform=..., ch_mobile=...)` returns Persian device labels (`اندروید`, `آیفون`, `آیپد`, `ویندوز`, `مک`, `لینوکس`, etc.).
- **Audit log & Login alerts** (`[VERIFIED: backend/app/login_alerts.py:29-49, 309-379]`):
  - `ALERT_ACTIONS = ("login", "login.blocked", "login.locked")`.
  - `PRIVILEGED_ROLES = frozenset({"مدیرعامل", "معاونت فروش", "مدیر سامانه"})`.
  - Logging passkey logins with `action="login"` and `detail={..., "auth_method": "passkey", "passkey_id": cred_row_id, "passkey_label": label}` automatically integrates with `check_login_novelty()`, `classify_event()`, the admin header bell (`AdminLoginAlerts.jsx`), and async email alerts (`maybe_send_email_alert`) with zero breakage!
  - Additional passkey audit actions (e.g. `passkey.register`, `passkey.revoke`, `passkey.enroll_token`, `passkey.login.failed`) appear in the Admin `گزارش رویدادها` (`AuditTab`).

### 2. RBAC & Dual-DB Layer (PostgreSQL 16 + SQLite)
- **Dual-DB adapter** (`[VERIFIED: backend/app/rbac.py:186-359]`):
  - `SR_AUTH_PG_DSN` switches `rbac.connect()` from `accounts.sqlite` to `_PGAuthConnection` backed by `psycopg_pool.ConnectionPool`.
  - `_translate_sql()` (`rbac.py:217-245`) handles:
    - `BEGIN IMMEDIATE` → `BEGIN`
    - `COLLATE NOCASE` → `""`
    - `INTEGER PRIMARY KEY AUTOINCREMENT` → `SERIAL PRIMARY KEY`
    - `?` → `%s` (outside single-quoted strings)
  - `_PGAuthConnection.execute()` (`rbac.py:296-320`) auto-appends `RETURNING id` ONLY for tables in `_SERIAL_TABLES` (`rbac.py:201-204`).
  - `migrate_sqlite_to_pg()` (`rbac.py:1061-1105`) enumerates all tables explicitly in `tables = (...)`.
  - **CRITICAL:** Add any new autoincrement tables (e.g. `user_passkeys`, `passkey_enroll_tokens`) to `_SERIAL_TABLES` AND `migrate_sqlite_to_pg()`. Use `TEXT` (base64url) for `credential_id` and `public_key` — never `BLOB`.
- **Schema migrations** (`[VERIFIED: backend/app/rbac.py:361-519]`):
  - Column additions use `if "<col>" not in _columns(con, "<table>"): con.execute("ALTER TABLE ...")` (idempotent on both SQLite and PG).
  - Data migrations use `schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT)` — currently up to **version 6** (`مدیر ناحیه`, lines 495-513). Phase 4 will add **migration v7**.
  - On any migration error, `_migrate()` logs and re-raises (fail closed).
- **Exact Manager & Supervisor Role Names** (`[VERIFIED: backend/app/admin.py:396-415]`):
  - In `DEFAULT_ROLES` (`kg` / shared):
    - `"مدیرعامل"`, `"معاونت فروش"`, `"مدیر ناحیه"`, `"مدیر شعبه"`, `"سرپرست شعبه"`, `"مدیر VIP"`, `"سرپرست VIP"`, `"مدیر بیزینس"`, `"مدیر برنامه‌ریزی کوپا"` (non-manager roles: `"CustomerClub"`, `"Sales Power Club"`, `"دستیار VIP"`).
  - In `CHAIN_DEFAULT_ROLES` (`ch`):
    - `"مدیر فروش زنجیره‌ای"`, `"مدیر واحد زنجیره‌ای"`, `"سرپرست زنجیره‌ای"`, `"مدیر برنامه‌ریزی زنجیره‌ای"`.
  - **Policy recommendation:** Add `passkey_policy TEXT NOT NULL DEFAULT 'off'` to `roles` (`'off' | 'optional' | 'required'`) and `passkey_bypass_until TEXT` (nullable ISO timestamp for temporary admin-granted password fallback on lost phone / Bluetooth-less PC) to `users`. Migration v7 can set `passkey_policy = 'optional'` for the manager/supervisor roles above so admins can flip any role to `'required'` without locking out existing managers before they enroll their phones!
- **Shell vs Admin endpoints** (`[VERIFIED: backend/app/rbac.py:1006-1058]`):
  - `SHELL` lists endpoints open to every logged-in user (e.g. `/api/auth/me`, `/api/admin/me/password`).
  - Self-service passkey endpoints for logged-in users (`/api/auth/passkey/me`, `/api/auth/passkey/register/options`, `/api/auth/passkey/register/verify`, `/api/auth/passkey/enroll-link`, `/api/auth/passkey/me/{id}`) MUST be added to `SHELL` (or handled via a `SHELL_PREFIXES` check for `/api/auth/passkey/me/`), while `/api/admin/passkeys/*` is automatically admin-only because `access_for()` treats `/api/admin/*` as `"admin"`.
- **Hard delete cascade** (`[VERIFIED: backend/app/admin.py:557-566]`):
  - `DELETE /api/admin/users/{user_id}` explicitly cleans up `sessions` and `widget_tokens` before deleting from `users`. If `user_passkeys` and `passkey_enroll_tokens` declare `user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE`, SQLite (`PRAGMA foreign_keys=ON` at `rbac.py:571`) and PostgreSQL both cascade automatically; also add explicit `DELETE` in `delete_user()` for safety.

### 3. Redis & Multi-Worker State
- **Existing Redis pattern** (`[VERIFIED: backend/app/query_helpers.py:22-37]`):
  - `_redis_client()` reads `SR_REDIS_URL` from env, caches a thread-safe `redis.Redis.from_url(url, decode_responses=False, socket_connect_timeout=1.0, socket_timeout=1.0)` client, and returns `None` when `SR_REDIS_URL` is unset.
  - Already reused by `backend/app/club_egm.py:21`.
  - **Pattern for WebAuthn challenges:**
    - Key: `sr:webauthn:chal:<challenge_id>` (opaque random `secrets.token_urlsafe(24)` returned alongside WebAuthn options, or keyed by the base64url challenge itself).
    - Value: JSON `{"challenge": "<b64url>", "kind": "reg"|"auth", "user_id": int, "username": str, "enroll_token_id": str|None}` with `ex=120` (120s TTL).
    - **Atomic single-use consumption:** Use `r.getdel(key)` (Redis 6.2+ atomic GET+DEL, supported by `redis>=5.0` in `pyproject.toml:15`; with `get` + `delete` pipeline fallback if needed) so two concurrent workers can NEVER verify the same challenge twice!
    - **Local/test fallback (when `SR_REDIS_URL` is unset):** Thread-safe in-memory `dict` with TTL pruning under `threading.Lock()` (single-process dev/pytest).

### 4. Admin, Profile & Login UI / Routing
- **Unauthenticated routing gate** (`[VERIFIED: frontend/src/main.jsx:40-90]`):
  - `Gate()` fetches `/api/auth/me`. If `!r.ok`, renders `<LoginPage />`.
  - **Enrollment QR handoff:** When a manager's phone scans `https://copadash.amadehlaziz.com/?passkey_enroll=<token>`, `Gate()` detects `new URLSearchParams(window.location.search).get('passkey_enroll')` BEFORE/OUTSIDE the logged-in check and renders lazy-loaded `<PasskeyEnrollPage token={enrollToken} onDone={...} />`. This works whether the phone is logged out or logged in, requires zero password entry on the phone, and requires zero Nginx/StaticFiles path changes (`backend/app/api.py:1069-1081`).
- **Logged-in user security modal** (`[VERIFIED: frontend/src/exec/ExecWidgets.jsx:4-44]`, `AppShell.jsx:518`, `RailSidebar.jsx:609`, `MobileMenuSheet.jsx:417`):
  - Users currently open `PasswordDialog` from the sidebar/header ("تغییر رمز"). Adding a sibling entry or tab inside a user security modal ("کلید عبور / تشخیص چهره") lets any eligible logged-in manager/supervisor enroll their phone via QR code or register the current device directly.
- **Admin panel** (`[VERIFIED: frontend/src/AdminPage.jsx:849-926]`):
  - `VALID_ADMIN_TABS = new Set(['users', 'online', 'security', 'widgets', 'roles', 'chain', 'audit', 'alerts', 'tour'])`.
  - Add a Passkey policy selector (`غیرفعال` / `اختیاری` / `الزامی`) to `RolesTab` (and `ChainAccessTab`), plus per-user Passkey badge + actions (view credentials, revoke, generate one-time QR enrollment link, grant temporary password bypass) in `UsersTab` (or a dedicated lazy-loaded `PasskeysTab` in `AdminPage.jsx`).
- **LoginPage.jsx** (`[VERIFIED: frontend/src/LoginPage.jsx:115-556]`):
  - Currently a single username + password form calling `login(cleanUser, password)` from `frontend/src/api.js:116-126`.
  - Notice `LoginPage.jsx` uses `isDark` from `useAppearance()`, `SpatialTiltCard`, and `lucide-react` icons (`ScanFace`, `QrCode`, `Fingerprint`, `KeyRound` are all available in `lucide-react@^1.55.0`).
  - Note: `api.js:27-31` dispatches `UNAUTHORIZED` on 401 from `get()`/`send()`. Public login/passkey calls should use direct `fetch('/api/auth/passkey/...')` (like `login()` in `api.js:116-126`) so a failed passkey attempt does not trigger a spurious global logout event.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `webauthn` (`py_webauthn`) | `3.0.1` (`>=2.5,<4`) | Server-side WebAuthn/FIDO2 options generation & cryptographic verification | Official Duo Labs Python library; `requires-python >=3.10` (compatible with prod 3.11+ and local 3.14.0), supports WebAuthn L3 `PublicKeyCredentialHint.HYBRID`, strict CBOR validation, zero C-extension headaches beyond `cryptography` `[VERIFIED: PyPI JSON API]`. |
| `@simplewebauthn/browser` | `14.2.0` | Browser WebAuthn ceremony (`startRegistration`, `startAuthentication`) | De facto standard JS WebAuthn wrapper; handles base64url ↔ `ArrayBuffer` conversions, WebAuthn L3 `hints`, and `browserSupportsWebAuthn()` detection `[VERIFIED: npm registry]`. |
| `qrcode` | `1.5.4` | Client-side QR code generation (`QRCode.toDataURL` / `toString` SVG) | Battle-tested (since 2010), zero external network calls, outputs `data:image/png;base64,...` or inline SVG compatible with the strict Nginx CSP `img-src 'self' data: blob:` `[VERIFIED: npm registry]`. |

### Supporting (Already Installed)
| Library | Version | Purpose |
|---------|---------|---------|
| `redis` | `>=5.0` (`pyproject.toml:15`) | Multi-worker challenge & ephemeral state store via `SR_REDIS_URL` |
| `psycopg[binary]` + `psycopg-pool` | `>=3.2` (`pyproject.toml:12-13`) | Production PostgreSQL 16 auth store (`SR_AUTH_PG_DSN`) |
| `lucide-react` | `^1.55.0` (`package.json:17`) | Icons (`ScanFace`, `QrCode`, `ShieldCheck`, `Smartphone`, `KeyRound`) |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `webauthn` (`py_webauthn`) | `fido2` (Yubico `python-fido2`) | `py_webauthn` has a far simpler JSON-first API (`options_to_json`, `verify_*_response` accepting raw JSON dict/str) and built-in `PublicKeyCredentialHint`. |
| `@simplewebauthn/browser` | Raw `navigator.credentials` + hand-rolled base64url | Hand-rolling `PublicKeyCredentialCreationOptions` / `RequestOptions` recursive `ArrayBuffer` decoding is error-prone across Safari/iOS/Android; `@simplewebauthn/browser` is tiny and handles browser quirks. |
| `qrcode` | `qrcode.react` | `qrcode` has zero React peer-dep issues with React 19 (`react@^19.3.0`) and generates crisp SVG or data-URL images directly. |

**Installation:**
```powershell
# Backend (D:\SR\backend)
uv add "webauthn>=2.5,<4"

# Frontend (D:\SR\frontend)
npm install @simplewebauthn/browser qrcode
```

## Package Legitimacy Audit

| Package | Registry | Age | Source Repo | Postinstall | Verdict | Disposition |
|---------|----------|-----|-------------|-------------|---------|-------------|
| `webauthn` (3.0.1) | PyPI | Established (Duo Labs) | `github.com/duo-labs/py_webauthn` | N/A (wheel) | `[OK]` | Approved `[VERIFIED: PyPI JSON API]` |
| `@simplewebauthn/browser` (14.2.0) | npm | 6 yrs (2020-05-26) | `github.com/MasterKale/SimpleWebAuthn` | none | `[OK]` | Approved `[VERIFIED: npm registry]` |
| `qrcode` (1.5.4) | npm | 16 yrs (2010-12-21) | `github.com/soldair/node-qrcode` | none | `[OK]` | Approved `[VERIFIED: npm registry]` |

**Packages removed due to `[SLOP]` verdict:** none  
**Packages flagged as suspicious `[SUS]`:** none

---

## Architecture Patterns

### System Architecture Diagram

```mermaid
flowchart TD
    subgraph PC["Manager PC (No Webcam)"]
        LP["LoginPage.jsx"]
        PC_API["POST /api/auth/passkey/login/options<br/>(username)"]
        PC_WA["startAuthentication(optionsJSON)<br/>hints: ['hybrid']"]
        PC_VER["POST /api/auth/passkey/login/verify"]
    end

    subgraph Phone["Manager Phone (Face ID / Biometric)"]
        CAM["Camera scans Browser QR<br/>(CTAP2 Hybrid / caBLE)"]
        BIO["Native Face ID / Android Biometric<br/>(UV=required)"]
        ENROLL["PasskeyEnrollPage.jsx<br/>/?passkey_enroll=TOKEN"]
    end

    subgraph Backend["FastAPI (4 uvicorn workers)"]
        PK["passkey.py Router"]
        REDIS["Redis (SR_REDIS_URL)<br/>120s TTL single-use challenges<br/>+ memory fallback"]
        DB["PostgreSQL 16 / SQLite<br/>user_passkeys, roles.passkey_policy,<br/>passkey_enroll_tokens, users.passkey_bypass_until"]
        AUTH["Shared _complete_login()<br/>sr_session + sr_device + audit_log + login_alerts"]
    end

    LP --> PC_API --> PK
    PK -->|SETEX 120s| REDIS
    PK -->|Lookup allowCredentials| DB
    PK -->|optionsJSON + challenge_id| PC_WA
    PC_WA -.->|Native Browser QR + BLE proximity| CAM --> BIO
    BIO -.->|Signed Assertion via tunnel| PC_WA --> PC_VER --> PK
    PK -->|GETDEL single-use| REDIS
    PK -->|verify_authentication_response + sign_count| DB
    PK --> AUTH -->|Set-Cookie sr_session| LP

    ENROLL -->|POST /api/auth/passkey/enroll/options| PK
    ENROLL -->|startRegistration UV=required| BIO
    ENROLL -->|POST /api/auth/passkey/enroll/verify| PK
```

### Flow 1: Cross-Device PC Login (No Webcam)
1. Manager enters `username` on `LoginPage.jsx` and clicks **«ورود با تشخیص چهره / کلید عبور»** (or frontend checks `POST /api/auth/passkey/status` / calls `/api/auth/passkey/login/options` directly).
2. Backend looks up user + active `user_passkeys` rows.
   - Calls `generate_authentication_options(rp_id=RP_ID, allow_credentials=[...], user_verification=UserVerificationRequirement.REQUIRED, hints=[PublicKeyCredentialHint.HYBRID])` (note: on mobile UA, omit `HYBRID` or use `[CLIENT_DEVICE, HYBRID]` so mobile goes straight to Face ID!).
   - **Important:** Do NOT restrict `transports` to `["internal"]` only in `allow_credentials` when authenticating from desktop, or browsers may refuse cross-device hybrid QR; include `"hybrid"` (or omit `transports`) on desktop requests so Chrome/Edge/Safari immediately offer the Cross-Device QR code.
   - Stores `{challenge, user_id, username}` in Redis (`sr:webauthn:chal:<id>`, TTL 120s).
3. Frontend calls `startAuthentication({ optionsJSON })`. Chrome/Edge/Safari on PC displays the native OS/browser QR code ("Use a phone or tablet").
4. Manager scans the QR code with their phone camera → approves with Face ID / Android Biometric (`userVerification: "required"`).
5. Frontend posts `{challenge_id, credential}` to `POST /api/auth/passkey/login/verify`.
6. Backend atomically consumes challenge (`GETDEL`), verifies signature + `require_user_verification=True` + `sign_count` check, updates `sign_count` & `last_used_at`, and calls `_complete_login()` to issue `sr_session` + `sr_device` cookies and fire `audit_log` + `login_alerts`.

### Flow 2: One-Time QR Enrollment (PC → Phone Without Password on Phone)
Because a manager sitting at a webcam-less PC wants to register their phone's Face ID without typing a password on the phone (and without needing Bluetooth during enrollment!):
1. Either:
   - An **Admin** clicks «لینک ثبت چهره (QR)» on a user row in `AdminPage.jsx` (`POST /api/admin/passkeys/users/{user_id}/enroll-token`), OR
   - A **logged-in manager** opens their account security modal on PC and clicks «افزودن گوشی با QR» (`POST /api/auth/passkey/enroll-token`).
2. Backend generates a high-entropy single-use token (`secrets.token_urlsafe(32)`), stores its SHA-256 hash in `passkey_enroll_tokens` (TTL 10 minutes, `used_at IS NULL`), and returns `{enroll_url: "https://copadash.amadehlaziz.com/?passkey_enroll=<raw_token>", expires_at, expires_in_seconds: 600}`.
3. PC renders the URL as a QR code using `qrcode.toDataURL(enroll_url)` (plus a copy-link button for WhatsApp/SMS fallback).
4. Manager scans the QR with their phone camera → phone opens `/?passkey_enroll=<raw_token>` → `main.jsx` `Gate()` renders `<PasskeyEnrollPage />` directly (no password login required).
5. Phone calls `POST /api/auth/passkey/enroll/options` with `{token}` → receives `generate_registration_options(..., authenticator_selection=AuthenticatorSelectionCriteria(resident_key=ResidentKeyRequirement.PREFERRED, user_verification=UserVerificationRequirement.REQUIRED), hints=[PublicKeyCredentialHint.CLIENT_DEVICE])` (note: omitting `authenticator_attachment` or leaving it `None` ensures compatibility across iOS/Android/macOS/Windows).
6. Phone calls `startRegistration({ optionsJSON })` → native Face ID / Biometric prompt → posts attestation to `POST /api/auth/passkey/enroll/verify` → backend verifies, inserts into `user_passkeys`, marks `passkey_enroll_tokens.used_at = now_iso()`, and logs `passkey.register` in `audit_log`.

### Recommended Database Schema (Migration v7 in `rbac.py`)

Add to `SCHEMA` in `backend/app/rbac.py` (and `_SERIAL_TABLES` + `migrate_sqlite_to_pg()`):

```sql
CREATE TABLE IF NOT EXISTS user_passkeys(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    credential_id TEXT NOT NULL UNIQUE,      -- base64url-encoded raw credential ID
    public_key TEXT NOT NULL,                -- base64url-encoded COSE public key bytes
    sign_count INTEGER NOT NULL DEFAULT 0,
    transports TEXT NOT NULL DEFAULT '[]',   -- JSON list e.g. ["internal","hybrid"]
    device_label TEXT NOT NULL DEFAULT '',   -- e.g. "آیفون — Face ID"
    aaguid TEXT NOT NULL DEFAULT '',
    backed_up INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    last_used_at TEXT);
CREATE INDEX IF NOT EXISTS user_passkeys_user ON user_passkeys(user_id);

CREATE TABLE IF NOT EXISTS passkey_enroll_tokens(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash TEXT NOT NULL UNIQUE,         -- SHA-256 hex of raw token
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_by TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS passkey_enroll_user ON passkey_enroll_tokens(user_id);
```

Column additions (idempotent in `_migrate()`):
- `roles.passkey_policy TEXT NOT NULL DEFAULT 'off'` (`'off' | 'optional' | 'required'`)
- `users.passkey_bypass_until TEXT` (nullable ISO timestamp; when `now < passkey_bypass_until`, password login is temporarily allowed even if the user's role has `passkey_policy = 'required'`).

### API Contract Sketch (`backend/app/passkey.py`)

**Public endpoints** (added to `PUBLIC_API` in `api.py`):
- `POST /api/auth/passkey/login/options` — `{username}` → returns `{challenge_id, options}` (or 404/400 with safe message if no passkey enrolled; rate-limited via `limiter`).
- `POST /api/auth/passkey/login/verify` — `{challenge_id, credential, domain?}` → verifies assertion, calls `_complete_login()`, sets `sr_session` + `sr_device` cookies, returns `{ok: true, ...principal.me()}`.
- `POST /api/auth/passkey/enroll/options` — `{token, device_label?}` → validates unused, unexpired `passkey_enroll_tokens` row, returns `{challenge_id, options, username, display_name}`.
- `POST /api/auth/passkey/enroll/verify` — `{token, challenge_id, credential, device_label?}` → verifies attestation, stores in `user_passkeys`, marks token used, audits `passkey.register`, returns `{ok: true, passkey: {...}}`.

**Authenticated self-service endpoints** (added to `rbac.SHELL` / `SHELL_PREFIXES`):
- `GET /api/auth/passkey/me` — returns `{policy, has_passkey, passkeys: [...]}` for current user.
- `POST /api/auth/passkey/register/options` — direct registration on current device (e.g. phone or biometric laptop).
- `POST /api/auth/passkey/register/verify` — verifies and saves passkey for current user.
- `POST /api/auth/passkey/enroll-token` — generates a 10-minute QR enrollment link for current user's own account (for PC → phone handoff).
- `DELETE /api/auth/passkey/me/{passkey_id}` — revokes one of the user's own passkeys (blocked if role is `required` and it's their last passkey, unless admin revokes).

**Admin endpoints** (under `/api/admin/passkeys/*`, automatically admin-only):
- `GET /api/admin/passkeys` — list all users' passkeys + summary counts.
- `POST /api/admin/passkeys/users/{user_id}/enroll-token` — generate 10-min one-time QR enrollment link for any user.
- `DELETE /api/admin/passkeys/{passkey_id}` — revoke a specific passkey (audits `passkey.revoke`).
- `POST /api/admin/passkeys/users/{user_id}/bypass` — `{hours: int}` (0 clears bypass, 1–168 sets `passkey_bypass_until`) for controlled recovery when a phone is lost or PC lacks Bluetooth.

**Password login enforcement in `POST /api/auth/login`:**
- Env superadmin (`_is_env_user`) is NEVER blocked by passkey policy (fail-safe recovery invariant from `rbac.py:4-5`).
- For DB users: if `role.passkey_policy == "required"` AND user has `>= 1` enrolled passkey AND `(not user.passkey_bypass_until or now >= bypass_until)` → return `403` with clear Persian message: `"ورود برای این نقش فقط با کلید عبور (تشخیص چهره) مجاز است. از دکمهٔ «ورود با تشخیص چهره» استفاده کنید."`
- If `role.passkey_policy == "required"` and user has `0` passkeys yet → either allow first-time password login to enroll (with a banner prompting QR enrollment) or require admin QR enrollment link (recommended: allow login ONLY if `passkey_bypass_until` is active OR if user has 0 passkeys and prompt immediate enrollment; make this explicit in the plan!).

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| CBOR / COSE / Attestation / Assertion verification | Custom `cryptography` ECDSA/EdDSA parser | `webauthn` (`py_webauthn` 3.0.1) | WebAuthn verification has dozens of subtle spec checks (clientDataJSON type/challenge/origin, rpIdHash, UP/UV flags, CBOR duplicate-key rejection, COSE key parsing). |
| Base64URL ↔ `ArrayBuffer` WebAuthn browser glue | Manual recursive `Uint8Array` converters | `@simplewebauthn/browser` 14.2.0 | Handles iOS Safari / Android Chrome / Edge quirks and WebAuthn Level 3 `hints` cleanly. |
| QR Code matrix encoding | Custom canvas/SVG QR encoder | `qrcode` 1.5.4 | Handles Reed-Solomon error correction, UTF-8/byte mode, and outputs CSP-safe data URLs or SVG. |
| Custom session cookies for passkey login | Separate JWT or cookie scheme | Existing `auth.make_token` + `rbac.start_session` | Preserves single-session-per-user, admin session revocation, `sr_device` tracking, and `login_alerts`. |

---

## Common Pitfalls

### Pitfall 1: `BLOB` Columns Breaking PostgreSQL 16
- **What goes wrong:** Using `BLOB` in `SCHEMA` works in SQLite tests but fails with `type "blob" does not exist` on PostgreSQL 16 because `rbac._translate_sql()` does not rewrite `BLOB` to `BYTEA`.
- **How to avoid:** Store `credential_id` and `public_key` as base64url `TEXT` strings (`webauthn.helpers.bytes_to_base64url` / `base64url_to_bytes`).

### Pitfall 2: Missing `_SERIAL_TABLES` Entry Breaking `cur.lastrowid` on PostgreSQL
- **What goes wrong:** Inserting into a new `INTEGER PRIMARY KEY AUTOINCREMENT` table returns `cur.lastrowid = None` on PostgreSQL unless the table name is in `rbac._SERIAL_TABLES` (`rbac.py:201-204`).
- **How to avoid:** Add `"user_passkeys"` and `"passkey_enroll_tokens"` to `_SERIAL_TABLES` AND `migrate_sqlite_to_pg()`.

### Pitfall 3: `sign_count == 0` False Positive on Synced Passkeys (iCloud Keychain / Google Password Manager)
- **What goes wrong:** Modern synced passkeys (Apple Face ID via iCloud Keychain, Google Password Manager) intentionally keep `sign_count = 0` on every authentication. Rejecting `new_sign_count == 0` breaks iPhone/Android passkeys!
- **How to avoid:** Follow WebAuthn spec §7.2: ONLY flag cloning when `(stored_sign_count > 0 or new_sign_count > 0) and new_sign_count <= stored_sign_count`. `py_webauthn`'s `verify_authentication_response(..., credential_current_sign_count=stored)` implements this check accurately — still log a high-severity security audit event (`passkey.clone_suspected`) if verification raises `InvalidAuthenticationResponse` due to sign_count.

### Pitfall 4: RP ID & Origin Mismatch Between Prod and Localhost
- **What goes wrong:** Hardcoding `copadash.amadehlaziz.com` breaks local dev (`http://localhost:5173` / `http://127.0.0.1:5173`), while trusting `request.headers["origin"]` blindly opens cross-origin phishing.
- **How to avoid:** Read `SR_WEBAUTHN_RP_ID` (default `"copadash.amadehlaziz.com"`) and `SR_WEBAUTHN_ORIGINS` (comma-separated, default `"https://copadash.amadehlaziz.com"`; in local dev set `SR_WEBAUTHN_RP_ID=localhost` and `SR_WEBAUTHN_ORIGINS=http://localhost:5173,http://127.0.0.1:5173`). Note: WebAuthn works on `http://localhost` (treated as secure context by browsers), NOT on plain `http://<LAN-IP>`.

### Pitfall 5: Bluetooth-less PCs & CTAP2 Hybrid Requirement
- **What goes wrong:** Standard WebAuthn Cross-Device Hybrid (scanning browser's QR code with phone Face ID) uses **Bluetooth Low Energy (BLE)** for proximity verification (anti-phishing). Older office desktop PCs without a Bluetooth adapter will show a browser warning or fail to complete the QR handshake.
- **How to avoid:**
  1. Show a clear, concise Persian helper note next to the Passkey button explaining that PC-to-Phone QR login requires Bluetooth enabled on both PC and phone.
  2. Provide Admin-controlled `passkey_bypass_until` (temporary password fallback) so a manager on a Bluetooth-less office PC or with a lost phone is never locked out.
  3. On mobile browsers or laptops with Windows Hello / Touch ID, passkeys work natively without Bluetooth.

### Pitfall 6: `DesignSystemGuard.test.jsx` Violations in New UI
- **What goes wrong:** Using `transition-all`, `tracking-tight`, hardcoded `#0F1412`/`#090C0B`/`#0B100E`, bare `outline-none`, or `backdrop-filter: blur` on content cards fails `DesignSystemGuard.test.jsx`.
- **How to avoid:** Use `transition-colors`, `var(--sr-bg-surface)`, `sr-focus-ring` (or `focus-visible:ring-2`), and opaque cards.

---

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|------------------|
| V2 Authentication | Yes | FIDO2/WebAuthn with `UserVerificationRequirement.REQUIRED`, `py_webauthn` 3.0.1, `sign_count` clone detection, `auth.LoginLimiter(store=rbac)` rate limiting |
| V3 Session Management | Yes | Reuse `auth.make_token` (`HttpOnly`, `SameSite=Strict`, `Secure`), single active session per user via `rbac.start_session()` |
| V4 Access Control | Yes | Role-level `passkey_policy`, admin-only `/api/admin/passkeys/*`, self-only `/api/auth/passkey/me/*`, env superadmin fail-safe |
| V5 Input Validation | Yes | Pydantic models with strict length limits + `py_webauthn` strict CBOR/JSON parsing |
| V6 Cryptography | Yes | `py_webauthn` + `cryptography`, `secrets.token_urlsafe(32)` + SHA-256 hashed enrollment tokens at rest |

### Known Threat Patterns & Mitigations
| Pattern | STRIDE | Mitigation |
|---------|--------|------------|
| Challenge Replay across 4 workers | Spoofing | Store challenges in Redis (`SR_REDIS_URL`) with 120s TTL; consume atomically with `GETDEL` on verify |
| Enrollment QR Token Interception / Reuse | Elevation of Privilege | 10-min TTL, single-use (`used_at` set atomically inside `_Tx()`), stored as SHA-256 hash only (never plaintext in DB or audit logs) |
| Cloned Authenticator | Spoofing | Verify `sign_count` via `py_webauthn`; reject & audit `passkey.clone_suspected` |
| Username Enumeration on Login Options | Info Disclosure | Rate-limit `/api/auth/passkey/login/options` by IP (`limiter`); return uniform Persian error when user has no passkey or doesn't exist |
| Lockout / DoS on Required Policy | Denial of Service | Env superadmin bypasses passkey policy; admin can set `passkey_bypass_until` or revoke/re-enroll via one-time QR |
| Nginx Rate Limiting | DoS / Brute Force | Update `deploy/nginx/copadash.amadehlaziz.com-ssl.conf` to apply `sr_login` (or appropriate burst) to `/api/auth/passkey/login/` while keeping `auth.LoginLimiter` in backend |

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Backend Framework | `pytest>=9.1.1` + `httpx>=0.28.1` (`D:\SR\backend\.venv\Scripts\python.exe -m pytest`) |
| Frontend Framework | `vitest@5.1.0` + `@testing-library/react@16.3.3` + `axe-core@4.14.1` (`npm test` in `D:\SR\frontend`) |
| Quick Backend Command | `D:\SR\backend\.venv\Scripts\python.exe -m pytest tests/test_passkey.py tests/test_rbac.py -q` |
| Quick Frontend Command | `npm test -- --run src/DesignSystemGuard.test.jsx src/PasskeyAuth.test.jsx` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|--------------|
| `AUTH-01` | Registration options/verify, authentication options/verify, single-use challenge replay rejection, `userVerification=required`, sign_count check, migration v7 | unit + integration | `pytest tests/test_passkey.py -q` | ❌ Wave 0 (`backend/tests/test_passkey.py`) |
| `AUTH-02` | Role `passkey_policy` (`off`/`optional`/`required`), admin passkey list/revoke, one-time QR enroll token (expiry + single-use), `passkey_bypass_until` recovery, env superadmin immunity | integration | `pytest tests/test_passkey.py tests/test_rbac.py -q` | ❌ Wave 0 |
| `AUTH-03` | `LoginPage.jsx` passwordless passkey flow, `PasskeyEnrollPage.jsx` (`?passkey_enroll=...`) QR handoff, `AdminPage.jsx` passkey controls, `DesignSystemGuard.test.jsx` | component + guardrail | `npm test -- --run src/PasskeyAuth.test.jsx src/DesignSystemGuard.test.jsx` | ❌ Wave 0 (`frontend/src/PasskeyAuth.test.jsx`) |
| `AUTH-04` | `audit_log` events (`login` with `auth_method=passkey`, `passkey.register`, `passkey.revoke`), `login_alerts` classification, rate limiter lockout | integration | `pytest tests/test_passkey.py -q` | ❌ Wave 0 |

---

## Open Questions / Risks

1. **First-time login for `required` role with 0 enrolled passkeys:**
   - *Recommendation:* If a role has `passkey_policy = 'required'` and a user has 0 passkeys, block password login unless the admin has either (a) generated a one-time QR enrollment link (`/?passkey_enroll=...`) OR (b) granted a temporary `passkey_bypass_until`. Additionally, default all manager/supervisor roles to `'optional'` in migration v7 so production rollout is zero-disruption and admins flip roles to `'required'` after managers scan their enrollment QR.
2. **Production server Python & package install:**
   - Local venv is Python `3.14.0`; production server uses Python `3.11+`. `webauthn==3.0.1` declares `requires-python = ">=3.10"` (`[VERIFIED: PyPI JSON API]`), so it is compatible with both. During deploy, `uv sync` / `pip install` on `/opt/sr/backend` must install `webauthn` before restarting `sr-api`.

---

## Sources

### Primary (HIGH confidence)
- Repository source files read directly this session: `backend/app/auth.py`, `backend/app/rbac.py`, `backend/app/api.py`, `backend/app/admin.py`, `backend/app/login_alerts.py`, `backend/app/network_security.py`, `backend/app/query_helpers.py`, `deploy/nginx/copadash.amadehlaziz.com-ssl.conf`, `frontend/src/main.jsx`, `frontend/src/LoginPage.jsx`, `frontend/src/api.js`, `frontend/src/App.jsx`, `frontend/src/AdminPage.jsx`, `frontend/src/exec/ExecWidgets.jsx`, `frontend/src/DesignSystemGuard.test.jsx`, `backend/tests/test_rbac.py`.
- PyPI JSON API (`https://pypi.org/pypi/webauthn/json`) — verified `webauthn` `3.0.1`, `requires_python: >=3.10`, `duo-labs/py_webauthn`.
- npm registry (`npm view`) — verified `@simplewebauthn/browser` `14.2.0` and `qrcode` `1.5.4` (no `postinstall` scripts).

### Secondary (MEDIUM confidence)
- Web search on `duo-labs/py_webauthn` v3.0 changelog & `PublicKeyCredentialHint.HYBRID` API.
- Web search on `@simplewebauthn/browser` v14 `startRegistration` / `startAuthentication` hints support.

## Metadata
**Confidence breakdown:**
- Standard stack: HIGH — verified exact versions on PyPI & npm registry, zero postinstall risks.
- Architecture: HIGH — all integration points verified directly against SR source files with line numbers.
- Pitfalls: HIGH — dual-DB `BLOB` trap, `_SERIAL_TABLES`, SPA `StaticFiles` routing, and synced-passkey `sign_count == 0` verified.

**Research date:** 2026-12-15
**Valid until:** 2027-01-15

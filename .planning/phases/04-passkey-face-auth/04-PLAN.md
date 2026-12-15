---
phase: 04-passkey-face-auth
plan: 01
slug: 04-passkey-face-auth
title: "احراز هویت بدون رمز مبتنی بر چهره (Passkey / WebAuthn) برای مدیران و سرپرستان با پشتیبانی QR کد موبایل"
type: execute
wave: 1
depends_on: []
autonomous: true
requirements: [AUTH-01, AUTH-02, AUTH-03, AUTH-04]
mode: tracer-first
reversibility: reversible
status: planned
created: 2026-12-15
files_modified:
  - backend/pyproject.toml
  - backend/app/rbac.py
  - backend/app/passkey.py
  - backend/app/api_passkey.py
  - backend/app/api.py
  - backend/app/admin.py
  - backend/app/login_alerts.py
  - backend/tests/test_passkey.py
  - deploy/nginx/copadash.amadehlaziz.com-ssl.conf
  - frontend/package.json
  - frontend/src/api.js
  - frontend/src/main.jsx
  - frontend/src/LoginPage.jsx
  - frontend/src/PasskeyEnrollPage.jsx
  - frontend/src/passkey/PasskeySettingsPanel.jsx
  - frontend/src/exec/ExecWidgets.jsx
  - frontend/src/AdminPage.jsx
  - frontend/src/admin/AdminLoginAlerts.jsx
  - frontend/src/admin/ChainAccessTab.jsx
  - frontend/src/PasskeyAuth.test.jsx
  - CLAUDE.md
  - GEMINI.md
  - .planning/ROADMAP.md
  - .planning/STATE.md

must_haves:
  truths:
    - "A manager or supervisor on a webcam-less PC can enter their username on LoginPage, click «ورود با چهره / کلید عبور», scan the browser's Cross-Device Hybrid QR code with their phone, approve via Face ID / Android Biometric (UV=required), and receive a valid sr_session + sr_device cookie without entering a password."
    - "A manager can enroll their phone's Face ID from a PC session (self-service account modal) or via an Admin-generated one-time QR link (/?passkey_enroll=<token>) without typing a password on the phone and without requiring Nginx path changes."
    - "WebAuthn challenges are stored in Redis (SR_REDIS_URL) with 120s TTL and consumed atomically via GETDEL (single-use across all 4 uvicorn workers), with a thread-safe in-memory fallback when Redis is unset."
    - "Passkey credentials and enrollment tokens persist across both PostgreSQL 16 (SR_AUTH_PG_DSN) and SQLite (accounts.sqlite) via migration v7 using base64url TEXT columns (never BLOB) and full _SERIAL_TABLES + migrate_sqlite_to_pg() registration."
    - "Admins can configure roles.passkey_policy ('off' | 'optional' | 'required'), inspect/revoke any user's passkeys, generate one-time enrollment QR links, and grant temporary passkey_bypass_until recovery windows; env superadmin is always immune from lockout and existing managers are not locked out before enrolling."
    - "When QR/Passkey scan fails or cannot connect during urgent times, a manager can submit an emergency access request from LoginPage (bound by an opaque in-memory request_token); Admins receive an immediate header bell/Toast alert and can issue a single-use 6-digit OTP (10-min TTL, max 5 attempts, SHA-256 hashed), directly approve the requesting PC session (2-min TTL auto-login on poll), or reject it."
    - "Every passkey, admin_otp, and admin_direct_approve login flows through the shared complete_login() helper in api.py so IP/device checks, single-session-per-user, users.last_login_at, audit_log, and login_alerts.py email/bell notifications behave identically to password logins."
    - "All new UI strictly passes DesignSystemGuard.test.jsx (zero hardcoded dark hex colors, zero transition-all, zero tracking-tight on Persian text, zero backdrop-blur on content cards) and full pytest + Vitest + vite build pass green."
  artifacts:
    - path: backend/app/passkey.py
      provides: "WebAuthn RP config, Redis/memory single-use challenge store, py_webauthn options & verification, sign_count check, enrollment token lifecycle"
    - path: backend/app/api_passkey.py
      provides: "Modular FastAPI router for public passkey login/enroll, self-service /api/profile/passkeys*, and admin /api/admin/passkeys* routes"
    - path: backend/tests/test_passkey.py
      provides: "Comprehensive pytest suite covering migration v7, SQL translation, registration, authentication, replay protection, sign_count rollback, policy/bypass/superadmin, audit & alerts"
    - path: frontend/src/PasskeyEnrollPage.jsx
      provides: "Mobile-first lazy-loaded enrollment page rendered by Gate() on ?passkey_enroll=<token>"
    - path: frontend/src/passkey/PasskeySettingsPanel.jsx
      provides: "Self-service Passkey management & PC->Phone QR enrollment panel embedded in user security modal"
    - path: frontend/src/PasskeyAuth.test.jsx
      provides: "Vitest suite covering LoginPage passwordless flow, PasskeyEnrollPage QR token flow, and error/fallback states"
  key_links:
    - from: frontend/src/LoginPage.jsx
      to: backend/app/api_passkey.py
      via: "POST /api/auth/passkey/login/options -> startAuthentication() -> POST /api/auth/passkey/login/verify"
    - from: frontend/src/main.jsx
      to: frontend/src/PasskeyEnrollPage.jsx
      via: "URLSearchParams('?passkey_enroll=<token>') check in Gate() -> lazy load PasskeyEnrollPage"
    - from: backend/app/api_passkey.py
      to: backend/app/api.py
      via: "_complete_login() shared session cookie + audit_log + login_alerts issuance"
    - from: backend/app/passkey.py
      to: backend/app/query_helpers.py
      via: "_redis_client() for multi-worker 120s TTL GETDEL challenge store"
    - from: backend/app/rbac.py
      to: backend/app/api_passkey.py
      via: "Migration v7 tables (user_passkeys, passkey_enroll_tokens), PUBLIC_API, SHELL/SHELL_PREFIXES"
---

# Phase 4 Plan — Passwordless Passkey / WebAuthn Face Authentication (Managers & Supervisors)

<objective>
Deliver production-grade, passwordless FIDO2/WebAuthn Face ID & biometric authentication for SR Sales Dashboard managers and supervisors, supporting Cross-Device Hybrid QR login on webcam-less PCs, native biometric login on mobile/laptops, one-time QR phone enrollment, dual-DB (PostgreSQL 16 + SQLite) persistence, Redis multi-worker challenge isolation, and Admin policy/recovery controls.

Purpose: Eliminate password friction and phishing risk for managers/supervisors while guaranteeing zero lockout (safe migration defaults, temporary admin bypass, env superadmin immunity) and 100% parity with existing session security, audit logging, and login alerts.
Output: `backend/app/passkey.py`, `backend/app/api_passkey.py`, migration v7 in `backend/app/rbac.py`, shared `_complete_login()` in `backend/app/api.py`, updated `LoginPage.jsx`, `PasskeyEnrollPage.jsx`, `PasskeySettingsPanel.jsx`, `AdminPage.jsx` controls, and full pytest + Vitest suites.
</objective>

<context>
@.planning/phases/04-passkey-face-auth/04-CONTEXT.md
@.planning/phases/04-passkey-face-auth/04-RESEARCH.md
@.planning/ROADMAP.md
@NOTEBOOK_MEMORY.md
@backend/app/rbac.py
@backend/app/api.py
@backend/app/admin.py
@backend/app/auth.py
@backend/app/login_alerts.py
@backend/app/query_helpers.py
@frontend/src/main.jsx
@frontend/src/LoginPage.jsx
@frontend/src/exec/ExecWidgets.jsx
@frontend/src/AdminPage.jsx
@frontend/src/DesignSystemGuard.test.jsx
@deploy/nginx/copadash.amadehlaziz.com-ssl.conf
</context>

---

## Requirements Coverage Matrix

| Req ID | Wave | Description | Primary Verification |
|--------|------|-------------|----------------------|
| `AUTH-01` | Wave 1 | Backend WebAuthn/Passkey core (`webauthn>=2.5,<4`), migration v7 (`user_passkeys` + `passkey_enroll_tokens` using base64url `TEXT`), Redis `GETDEL` 120s challenge store + memory fallback, `_complete_login()` helper, modular `api_passkey.py` router | `pytest tests/test_passkey.py -k "migration or register or login or replay or sign_count"` |
| `AUTH-02` | Wave 2 | Role `passkey_policy` (`off`/`optional`/`required`), `users.passkey_bypass_until` emergency recovery, Admin list/revoke/enroll-token/bypass endpoints, `/api/auth/login` policy enforcement with `superadmin` immunity & zero pre-enrollment lockout, RBAC `PUBLIC_API` + `SHELL`/`SHELL_PREFIXES` sync | `pytest tests/test_passkey.py tests/test_rbac.py -q` |
| `AUTH-03` | Wave 3 | `@simplewebauthn/browser` + `qrcode`, `LoginPage.jsx` passwordless Face ID / Hybrid QR flow, lazy `PasskeyEnrollPage.jsx` on `/?passkey_enroll=<token>`, self-service `PasskeySettingsPanel.jsx` in user security modal, Admin UI policy/QR/bypass controls, `DesignSystemGuard` compliance | `npm --prefix D:/SR/frontend test -- --run src/PasskeyAuth.test.jsx src/DesignSystemGuard.test.jsx` |
| `AUTH-04` | Wave 4 | Full backend security & observability tests (`audit_log`, `login_alerts`, rate-limiter, Nginx rate-limit config), full frontend Vitest + `vite build`, mandatory post-task sync (`graphify update .`, `CLAUDE.md`, `GEMINI.md`, `ROADMAP.md`, `STATE.md`) & deploy checklist | Full `pytest` + full `vitest` + `vite build` + `graphify update .` |

---

## Package Legitimacy Gate Check (from `04-RESEARCH.md`)

All 3 new dependencies were audited and verified `[OK]` (zero `[ASSUMED]` / `[SUS]` / `[SLOP]`):
- `webauthn>=2.5,<4` (PyPI `3.0.1`, Duo Labs `duo-labs/py_webauthn`, `requires-python >=3.10`) — `[OK]`
- `@simplewebauthn/browser` (npm `14.2.0`, `MasterKale/SimpleWebAuthn`, no postinstall) — `[OK]`
- `qrcode` (npm `1.5.4`, `soldair/node-qrcode`, no postinstall) — `[OK]`

---

<tasks>

## Wave 1 (Tracer Slice — `AUTH-01`): Core Backend WebAuthn, Dual-DB Migration v7 & Shared Login Issuance

<task type="tracer">
  <name>Task 1.1: Install `webauthn`, Add Dual-DB Migration v7 & Core Passkey Service (`AUTH-01`)</name>
  <files>
    backend/pyproject.toml,
    backend/app/rbac.py,
    backend/app/passkey.py,
    backend/app/api_passkey.py,
    backend/app/api.py,
    backend/app/login_alerts.py
  </files>
  <reversibility rating="reversible">New additive tables/columns (migration v7) and additive router; existing password login remains 100% intact.</reversibility>
  <action>
    Implement the end-to-end backend vertical slice for WebAuthn/Passkey authentication per Locked Decisions #1, #2, #4, #5 in `04-CONTEXT.md`:

    1. **Dependency (`backend/pyproject.toml`):** Add `"webauthn>=2.5,<4"` to `dependencies` and install it into `D:\SR\backend\.venv` via `uv sync` or `D:\SR\backend\.venv\Scripts\python.exe -m pip install "webauthn>=2.5,<4"`.

    2. **Dual-DB Schema & Migration v7 (`backend/app/rbac.py`):**
       - Add three tables to `SCHEMA` using `TEXT` (NEVER `BLOB`, because `_translate_sql()` does not convert `BLOB` to `BYTEA` for PostgreSQL 16):
         - `user_passkeys(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, credential_id TEXT NOT NULL UNIQUE, public_key TEXT NOT NULL, sign_count INTEGER NOT NULL DEFAULT 0, transports_json TEXT NOT NULL DEFAULT '[]', label TEXT NOT NULL DEFAULT '', aaguid TEXT NOT NULL DEFAULT '', backed_up INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, last_used_at TEXT)` + `CREATE INDEX IF NOT EXISTS user_passkeys_user ON user_passkeys(user_id)`.
         - `passkey_enroll_tokens(id INTEGER PRIMARY KEY AUTOINCREMENT, token_hash TEXT NOT NULL UNIQUE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_by TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL)` + `CREATE INDEX IF NOT EXISTS passkey_enroll_user ON passkey_enroll_tokens(user_id)`.
         - `passkey_otp_requests(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, username TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT '', device TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', request_token_hash TEXT NOT NULL UNIQUE, otp_hash TEXT, attempts INTEGER NOT NULL DEFAULT 0, approved_by TEXT, created_at TEXT NOT NULL, approved_at TEXT, expires_at TEXT NOT NULL, used_at TEXT)` + `CREATE INDEX IF NOT EXISTS passkey_otp_user ON passkey_otp_requests(user_id)` + `CREATE INDEX IF NOT EXISTS passkey_otp_status ON passkey_otp_requests(status, expires_at)`.
       - In `_migrate(con)`:
         - Idempotently add column `passkey_policy TEXT NOT NULL DEFAULT 'off'` to `roles` if missing (`ALTER TABLE roles ADD COLUMN passkey_policy TEXT NOT NULL DEFAULT 'off'`).
         - Idempotently add column `passkey_bypass_until TEXT` to `users` if missing (`ALTER TABLE users ADD COLUMN passkey_bypass_until TEXT`).
         - Add migration `version=7` in `schema_migrations`: set `passkey_policy = 'optional'` ONLY on manager & supervisor roles (`مدیرعامل`, `مدیر عامل`, `معاونت فروش`, `مدیر ناحیه`, `مدیر شعبه`, `سرپرست شعبه`, `مدیر VIP`, `سرپرست VIP`, `مدیر بیزینس`, `مدیر برنامه‌ریزی کوپا`, `مدیر برنامه‌ریزی زنجیره‌ای`, `مدیر فروش زنجیره‌ای`, `مدیر واحد زنجیره‌ای`, `سرپرست زنجیره‌ای`) so NO existing manager/supervisor is locked out prior to enrollment while non-manager roles (`CustomerClub`, `Sales Power Club`, `دستیار VIP`, etc.) remain `'off'`. Insert `version=7` into `schema_migrations`.
       - Register `"user_passkeys"`, `"passkey_enroll_tokens"`, and `"passkey_otp_requests"` in BOTH `_SERIAL_TABLES` (so PostgreSQL `RETURNING id` populates `cur.lastrowid`) AND `migrate_sqlite_to_pg()` `tables` tuple.
       - Update `Principal` and `_load_principal()` / `principal_from_token()` to expose `passkey_policy` (and `passkey_count`) in `Principal.me()` (`/api/auth/me`) so the frontend can hide/disable Passkey registration when `passkey_policy == 'off'`, keeping `Principal.me()` 100% backward-compatible.
       - Add `SHELL_PREFIXES = ("/api/profile/passkeys/",)` and add `"/api/auth/passkey/enroll-token"`, `"/api/profile/passkeys"`, `"/api/profile/passkeys/register/options"`, `"/api/profile/passkeys/register/verify"` to `SHELL`. Update `access_for()` so `path in SHELL or any(path.startswith(p) for p in SHELL_PREFIXES)` returns `("shell", ())` BEFORE checking `PREFIX` (preventing collision with the analytics `profile` page prefix `/api/profile`).

    3. **Passkey Service (`backend/app/passkey.py`):**
       - RP configuration from environment with safe defaults:
         - `SR_WEBAUTHN_RP_ID` (default `"copadash.amadehlaziz.com"`)
         - `SR_WEBAUTHN_RP_NAME` (default `"سامانه نبض فروش کوپا گستر"`)
         - `SR_WEBAUTHN_ORIGINS` (comma-separated, default `"https://copadash.amadehlaziz.com"`, automatically normalizing whitespace; in dev can be set to `"http://localhost:5173,http://127.0.0.1:5173"`).
       - **Multi-worker Challenge Store:** Reuse `query_helpers._redis_client()` (`SR_REDIS_URL`). Store JSON payload `{"challenge": b64url, "kind": "reg"|"auth", "user_id": int, "username": str, "enroll_token_id": int|None}` under `sr:webauthn:chal:<challenge_id>` with `ex=120`. Consume atomically via `r.getdel(key)` (with pipeline `get`+`delete` fallback if older Redis). When Redis is `None` (local dev/tests), use a thread-safe `dict` protected by `threading.Lock()` with TTL pruning and atomic `.pop()`.
       - **Registration & Enrollment:**
         - `create_enroll_token(user_id, created_by, ttl_seconds=300)` verifies target user exists, `user["is_active"] == 1`, and `role["passkey_policy"] != "off"` (raising 403 if `'off'` or inactive), generates `secrets.token_urlsafe(32)`, persists only `hashlib.sha256(raw.encode()).hexdigest()` in `passkey_enroll_tokens`, and returns `{token, enroll_url, expires_at, expires_in_seconds}`.
         - `validate_enroll_token(raw_token)` looks up by SHA-256 hash, verifies `used_at IS NULL`, `expires_at > now_iso()`, `user["is_active"] == 1`, and `role["passkey_policy"] != "off"`, returning user metadata `{token_id, user_id, username, display_name, expires_at}` or raising 400/403/410.
         - `begin_registration(user_id, username, display_name, *, enroll_token_id=None)` verifies `user["is_active"] == 1` and `role["passkey_policy"] != "off"` (raising 403 otherwise), calls `webauthn.generate_registration_options(...)` with `user_verification=UserVerificationRequirement.REQUIRED`, `resident_key=ResidentKeyRequirement.PREFERRED`, `exclude_credentials` from existing `user_passkeys` rows, and `hints=[PublicKeyCredentialHint.CLIENT_DEVICE]` (do NOT hard-pin `authenticator_attachment` so iOS/Android/Windows Hello/macOS Touch ID all work).
         - `finish_registration(challenge_id, credential_json, *, label="", enroll_token_id=None)` atomically consumes challenge, re-verifies `user["is_active"] == 1` and `role["passkey_policy"] != "off"` (catching mid-flow deactivation or policy downgrade between `begin` and `finish`), calls `webauthn.verify_registration_response(..., expected_rp_id=..., expected_origin=..., require_user_verification=True)`, converts `credential_id` and `credential_public_key` via `bytes_to_base64url()`, inserts into `user_passkeys`, marks `passkey_enroll_tokens.used_at` atomically inside `rbac._Tx()` if `enroll_token_id` is set, and audits `passkey.register`.
       - **Authentication (Cross-Device Hybrid QR + Platform):**
         - `begin_authentication(username, *, is_mobile=False)` resolves user, role `passkey_policy`, and active `user_passkeys` rows. If user does not exist, `user["is_active"] != 1`, `role["passkey_policy"] == "off"`, or user has 0 passkeys, raise the SAME uniform 400 Persian error (`"کلید عبوری برای این حساب ثبت نشده است یا نام کاربری معتبر نیست"`) to prevent user enumeration. Calls `webauthn.generate_authentication_options(...)` with `user_verification=UserVerificationRequirement.REQUIRED`, `allow_credentials` (for desktop PC requests, include `AuthenticatorTransport.HYBRID` or omit restrictive `"internal"`-only transport so Chrome/Edge/Safari immediately display the Cross-Device QR code; set `hints=[PublicKeyCredentialHint.HYBRID]` on desktop and `[PublicKeyCredentialHint.CLIENT_DEVICE, PublicKeyCredentialHint.HYBRID]` on mobile).
         - `finish_authentication(challenge_id, credential_json)` atomically consumes challenge, re-verifies `user["is_active"] == 1` and `role["passkey_policy"] != "off"` (catching mid-flow deactivation or policy change between `begin` and `finish`), looks up credential in `user_passkeys` by base64url `credential_id` belonging to `challenge.user_id`, calls `webauthn.verify_authentication_response(..., credential_current_sign_count=stored_sign_count, require_user_verification=True)`. Respect WebAuthn §7.2 for synced passkeys (`sign_count == 0` on both stored and new is valid for iCloud/Google Passkeys; rollback/replay when `(stored > 0 or new > 0) and new <= stored` fails verification and logs `passkey.clone_suspected` audit event). Updates `user_passkeys.sign_count`, `user_passkeys.last_used_at`, and `users.last_login_at = rbac.now_iso()`, and returns `(principal, passkey_row)`.

    4. **Shared `complete_login()` Helper (`backend/app/api.py`):**
       - Extract the post-authentication block in `login()` (lines 222–303: `check_network_access`, `limiter.ok(pair)`, `check_login_novelty`, `classify_event`, `rbac.start_session`, `rbac.audit("login", ...)`, `login_alerts.maybe_send_email_alert`, `response.set_cookie(auth.COOKIE, ...)` and `DEVICE_COOKIE`) into a reusable function `complete_login(principal, request, response, background_tasks, *, domain="", auth_method="password", extra_detail=None, limiter_pair=None)`. For DB users (`not rbac._is_env_user(principal.user)`), ensure `users.last_login_at = rbac.now_iso()` is updated so Admin user lists accurately reflect Passkey logins as well as password logins.
       - Include `"auth_method": auth_method` (and merged `extra_detail`, e.g. `passkey_id`, `passkey_label`) in `audit_detail`.
       - Add the 8 public passkey endpoints to `PUBLIC_API`:
         - `"/api/auth/passkey/login/options"`
         - `"/api/auth/passkey/login/verify"`
         - `"/api/auth/passkey/enroll/status"`
         - `"/api/auth/passkey/enroll/options"`
         - `"/api/auth/passkey/enroll/verify"`
         - `"/api/auth/passkey/otp/request"`
         - `"/api/auth/passkey/otp/verify"`
         - `"/api/auth/passkey/otp/poll"`
       - Mount `api_passkey.router` on `app` via `app.include_router(api_passkey.router)` (matching `api_quantity.py`, `api_visitors.py`, `api_profile.py`).

    5. **Modular Router (`backend/app/api_passkey.py`) & Alert Hook (`backend/app/login_alerts.py`):**
       - In `backend/app/login_alerts.py`, include `"passkey.otp.request"` in `ALERT_ACTIONS` and classify `passkey.otp.request` as high/warning severity (`passkey_otp_request` reason) so emergency OTP requests immediately surface in the Admin header bell/Toast and optional email alerts.
       - Implement public endpoints (ALL 8 guarded by `api.limiter` per-IP rate limiting + blocklist check):
         - `POST /api/auth/passkey/login/options` (rate-limited via `api.limiter` + blocklist check; detects mobile UA via `auth.device_of()`).
         - `POST /api/auth/passkey/login/verify` (rate-limited, verifies assertion, calls `api.complete_login(..., auth_method="passkey", extra_detail={"passkey_id": ..., "passkey_label": ...})`).
         - `POST /api/auth/passkey/enroll/status` (JSON body `{"token": "..."}` — NEVER GET query string so raw tokens never appear in Nginx/access logs; rate-limited per-IP via `api.limiter`, returns `{valid, username, display_name, expires_at}`).
         - `POST /api/auth/passkey/enroll/options` (JSON body `{"token": "..."}`, rate-limited per-IP via `api.limiter`, returns WebAuthn registration options + user info).
         - `POST /api/auth/passkey/enroll/verify` (JSON body `{token, challenge_id, credential, label?}`, rate-limited per-IP via `api.limiter`, registers credential & consumes enroll token).
         - `POST /api/auth/passkey/otp/request` (JSON body `{"username": "...", "reason": "..."}` + `deviceHeaders()`): fully rate-limited per-IP via `api.limiter`; checks user exists, `is_active == 1`, and `passkey_policy != 'off'`. On invalid/inactive/`off` user, returns a uniform generic response (`{"ok": true, "request_token": "<ephemeral_dummy>", "expires_in": 900, "message": "درخواست شما برای مدیر سامانه ارسال شد"}`) WITHOUT creating any DB row (zero user enumeration). For valid users: inserts a `pending` row in `passkey_otp_requests` (15-min TTL, stores SHA-256 `request_token_hash` of opaque 32-byte `secrets.token_urlsafe(32)`), logs `passkey.otp.request` in `audit_log`, fires `login_alerts.maybe_send_email_alert` via `BackgroundTasks`, and returns `{"ok": true, "request_token": "<opaque>", "expires_in": 900}`.
         - `POST /api/auth/passkey/otp/verify` (JSON body `{"request_token": "...", "otp": "123456"}` + `deviceHeaders()`): fully rate-limited per-IP via `api.limiter`; looks up by `request_token_hash`, checks `status == 'otp_issued'`, `expires_at > now_iso()`, `user.is_active == 1`, `passkey_policy != 'off'`, and `attempts < 5`. On mismatch, executes atomic `UPDATE passkey_otp_requests SET attempts = attempts + 1, status = CASE WHEN attempts + 1 >= 5 THEN 'expired' ELSE status END WHERE id=? AND status='otp_issued'`, calls `api.limiter.fail(ip)`, and returns 401. On constant-time `hmac.compare_digest(sha256(otp), row["otp_hash"])` match: executes atomic `UPDATE passkey_otp_requests SET status='used', used_at=? WHERE id=? AND status='otp_issued' AND expires_at > ?` inside `rbac._Tx()` and proceeds to update `users.last_login_at` and call `api.complete_login(..., auth_method="admin_otp", extra_detail={"otp_request_id": row["id"], "approved_by": row["approved_by"]})` ONLY if `cur.rowcount == 1` (preventing concurrent double-spend across 4 uvicorn workers under PG `READ COMMITTED`).
         - `POST /api/auth/passkey/otp/poll` (JSON body `{"request_token": "..."}` + `deviceHeaders()`): checks `api.limiter.blocked(ip)` ONLY and NEVER calls `api.limiter.fail()` on normal `pending` responses (so 3-second polling never triggers lockout). Looks up by `request_token_hash`; if not found in DB, returns `{"status": "pending"}` so synthetic dummy tokens for invalid/inactive/`off` users are indistinguishable from real pending requests until the client's 15-min local timer expires. Auto-expires if `expires_at <= now_iso()`. Returns `{"status": "pending" | "otp_issued" | "rejected" | "expired"}`. If `status == 'direct_approved'` within its 2-min TTL AND `user.is_active == 1` AND `passkey_policy != 'off'`: executes atomic `UPDATE passkey_otp_requests SET status='used', used_at=? WHERE id=? AND status='direct_approved' AND expires_at > ?` inside `rbac._Tx()` and issues session (updating `users.last_login_at` + calling `api.complete_login(..., auth_method="admin_direct_approve", extra_detail={"otp_request_id": row["id"], "approved_by": row["approved_by"]})`) ONLY if `cur.rowcount == 1`, returning `{"status": "approved", "ok": true, **principal.me()}` + setting `sr_session` & `sr_device` cookies!
       - Implement authenticated self-service endpoints:
         - `POST /api/auth/passkey/enroll-token` (logged-in user creates a 5-min single-use QR token for their own account; admins may optionally pass `user_id` or use the Wave 2 admin endpoint).
         - `GET /api/profile/passkeys` (returns `{policy, bypass_until, passkeys: [...]}` for current user).
         - `POST /api/profile/passkeys/register/options` & `POST /api/profile/passkeys/register/verify` (direct registration on current device).
         - `DELETE /api/profile/passkeys/{passkey_id}` (revokes user's own passkey; rejects if role `passkey_policy == 'required'` and it is the user's last remaining passkey, guiding them to contact Admin).
  </action>
  <verify>
    <automated>D:\SR\backend\.venv\Scripts\python.exe -m pytest tests/test_rbac.py -q</automated>
  </verify>
  <done>
    - `webauthn` imports cleanly in `backend/.venv`.
    - Migration v7 creates `user_passkeys`, `passkey_enroll_tokens`, `roles.passkey_policy`, and `users.passkey_bypass_until` cleanly on fresh and existing DBs without breaking `test_rbac.py`.
    - `api_passkey.router` is mounted on `app`, `PUBLIC_API` and `SHELL`/`SHELL_PREFIXES` are synced, and `_complete_login()` powers both password and passkey logins identically.
  </done>
</task>

---

## Wave 2 (`AUTH-02`): Admin Policy Controls, Emergency Recovery Bypass & Password Policy Enforcement

<task type="auto">
  <name>Task 2.1: Admin Passkey Endpoints, Role `passkey_policy` CRUD & Hard-Delete Cascade (`AUTH-02`)</name>
  <files>
    backend/app/api_passkey.py,
    backend/app/admin.py,
    backend/app/api.py
  </files>
  <reversibility rating="reversible">Additive admin API endpoints and opt-in role policy; default policy is 'optional' and env superadmin is always exempt.</reversibility>
  <action>
    Wire Admin governance, role policy CRUD, emergency bypass recovery, and password-login enforcement per Locked Decisions #3 and #5 in `04-CONTEXT.md`:

    1. **Admin Passkey Endpoints (`backend/app/api_passkey.py` under `/api/admin/passkeys*`, automatically admin-only via `rbac.access_for()`):**
       - `GET /api/admin/passkeys` — returns all users' passkey summaries (grouped or flat list with `id`, `user_id`, `username`, `display_name`, `role_name`, `passkey_policy`, `label`, `created_at`, `last_used_at`, `backed_up`, `transports`, plus `passkey_bypass_until`).
       - `GET /api/admin/passkeys/users/{user_id}` — returns passkeys and `passkey_bypass_until` for a specific user.
       - `POST /api/admin/passkeys/users/{user_id}/enroll-token` — generates a single-use 5-min (configurable up to 15 min) QR enrollment link for any DB user, audits `passkey.enroll_token` (NEVER logging the raw token).
       - `DELETE /api/admin/passkeys/{passkey_id}` — revokes any user's passkey (even if it is their last passkey), audits `passkey.revoke`.
       - `POST /api/admin/passkeys/users/{user_id}/bypass` — body `{hours: int}` (`0` clears `passkey_bypass_until`, `1..168` sets ISO timestamp `now + hours`), audits `passkey.bypass` with `hours` and target username.
       - **Emergency Admin OTP & Direct-Approval Endpoints:**
         - `GET /api/admin/passkeys/otp-requests` — auto-expires stale rows (`expires_at <= now_iso()`), returns recent/pending requests with `id`, `user_id`, `username`, `display_name`, `role_name`, `reason`, `ip`, `device`, `status`, `attempts`, `approved_by`, `created_at`, `approved_at`, `expires_at` (NEVER exposes `request_token_hash` or `otp_hash`).
         - `POST /api/admin/passkeys/otp-requests/{id}/approve-otp` — generates cryptographic 6-digit OTP (`f"{secrets.randbelow(1_000_000):06d}"`), executes atomic `UPDATE passkey_otp_requests SET otp_hash=?, status='otp_issued', approved_by=?, approved_at=?, expires_at=? WHERE id=? AND status='pending' AND expires_at > ?` (10-min TTL) and returns `409 Conflict` unless `cur.rowcount == 1`; logs `passkey.otp.approve_otp` in `audit_log` (NEVER logging the plaintext OTP), and returns `{"ok": true, "otp": "<6-digits>", "expires_at": ...}` **once** to the Admin UI.
         - `POST /api/admin/passkeys/otp-requests/{id}/approve-direct` — executes atomic `UPDATE passkey_otp_requests SET status='direct_approved', approved_by=?, approved_at=?, expires_at=? WHERE id=? AND status='pending' AND expires_at > ?` (2-min TTL) and returns `409 Conflict` unless `cur.rowcount == 1`; logs `passkey.otp.approve_direct` in `audit_log` (allowing the requesting PC to auto-login on its next poll).
         - `POST /api/admin/passkeys/otp-requests/{id}/reject` — executes atomic `UPDATE passkey_otp_requests SET status='rejected', approved_by=?, approved_at=? WHERE id=? AND status='pending' AND expires_at > ?` and returns `409 Conflict` unless `cur.rowcount == 1`; logs `passkey.otp.reject` in `audit_log`.

    2. **Role & User Admin Integration (`backend/app/admin.py`):**
       - Update role creation (`POST /api/admin/roles`) and update (`PUT /api/admin/roles/{role_id}`) Pydantic models and SQL statements to accept and persist `passkey_policy: Literal["off", "optional", "required"] = "off"`.
       - Update `create_default_roles()` (`DEFAULT_ROLES` and `CHAIN_DEFAULT_ROLES`) so default manager & supervisor roles (`مدیرعامل`, `مدیر عامل`, `معاونت فروش`, `مدیر ناحیه`, `مدیر شعبه`, `سرپرست شعبه`, `مدیر VIP`, `سرپرست VIP`, `مدیر بیزینس`, `مدیر برنامه‌ریزی کوپا`, `مدیر برنامه‌ریزی زنجیره‌ای`, `مدیر فروش زنجیره‌ای`, `مدیر واحد زنجیره‌ای`, `سرپرست زنجیره‌ای`) are seeded with `passkey_policy = "optional"` and non-manager roles with `"off"`.
       - Include `passkey_policy` in `GET /api/admin/roles` output.
       - Include `passkey_count` (count from `user_passkeys`) and `passkey_bypass_until` in `GET /api/admin/users` output so Admin UI can display passkey badges and bypass status without extra N+1 calls.
       - In `delete_user()` (`DELETE /api/admin/users/{user_id}`), explicitly `DELETE FROM user_passkeys WHERE user_id=?`, `DELETE FROM passkey_enroll_tokens WHERE user_id=?`, and `DELETE FROM passkey_otp_requests WHERE user_id=?` alongside `sessions` and `widget_tokens` (defense-in-depth alongside `ON DELETE CASCADE`).

    3. **Password Login Policy Enforcement (`backend/app/api.py` in `POST /api/auth/login`):**
       - After `principal = rbac.authenticate(body.username, body.password)` succeeds:
         - **Fail-safe immunity:** If `rbac._is_env_user(principal.user)` (env `superadmin`), NEVER block password login.
         - Otherwise, check the user's role `passkey_policy`, active `passkey_count`, and `passkey_bypass_until`:
           - If `passkey_policy == "required"` AND `passkey_count >= 1` AND NOT `(passkey_bypass_until and passkey_bypass_until > rbac.now_iso())`:
             - Audit `login.passkey_required` and return `JSONResponse({"detail": "ورود برای این نقش فقط با تشخیص چهره / کلید عبور (Passkey) مجاز است. لطفاً از دکمهٔ «ورود با چهره» استفاده کنید.", "code": "PASSKEY_REQUIRED"}, status_code=403)` (top-level `code` in the JSON body — NEVER nested inside `HTTPException.detail`) so `LoginPage.jsx` can reliably detect `code === "PASSKEY_REQUIRED"` and switch to the Passkey flow!
           - Note: If `passkey_policy == "required"` and `passkey_count == 0`, allow password login (returning `passkey_enrollment_recommended: true` in the login payload) so existing managers are NEVER locked out before scanning their first enrollment QR!
  </action>
  <verify>
    <automated>D:\SR\backend\.venv\Scripts\python.exe -m pytest tests/test_rbac.py -q</automated>
  </verify>
  <done>
    - Admin can update `roles.passkey_policy`, list/revoke user passkeys, issue one-time enrollment QR tokens, and set/clear `passkey_bypass_until`.
    - `/api/auth/login` enforces `passkey_policy == 'required'` only for enrolled non-bypassed non-superadmin users and returns structured `code: "PASSKEY_REQUIRED"`.
    - `delete_user()` cleans up `user_passkeys` and `passkey_enroll_tokens`.
  </done>
</task>

---

## Wave 3 (`AUTH-03`): Frontend Passwordless Login, Mobile QR Enrollment & Admin/Profile UI

<task type="auto">
  <name>Task 3.1: Install Frontend Packages, Add `PasskeyEnrollPage.jsx` & Upgrade `LoginPage.jsx` (`AUTH-03`)</name>
  <files>
    frontend/package.json,
    frontend/src/api.js,
    frontend/src/main.jsx,
    frontend/src/LoginPage.jsx,
    frontend/src/PasskeyEnrollPage.jsx
  </files>
  <reversibility rating="reversible">Additive UI flow and lazy-loaded enrollment page; password login remains accessible when allowed by policy.</reversibility>
  <action>
    Implement the customer-facing passwordless Face ID login and mobile QR enrollment experience per Locked Decisions #1, #2, #4, #5 in `04-CONTEXT.md` and `DESIGN.md` guardrails:

    1. **Dependencies (`frontend/package.json`):** Install `@simplewebauthn/browser` and `qrcode` via `npm --prefix D:/SR/frontend install @simplewebauthn/browser qrcode`.

    2. **Public Passkey API Helpers (`frontend/src/api.js`):**
       - Update existing `login(username, password)` so that when the server returns a non-OK JSON body containing `code` (e.g., `code: "PASSKEY_REQUIRED"`), `code` is preserved on the thrown error (`err.code = body.code`) without breaking existing callers in `LoginPage.jsx` or existing tests.
       - Add dedicated fetch helpers using direct `fetch()` (NOT `get()`/`send()`, so failed unauthenticated passkey calls never dispatch global `UNAUTHORIZED` logout events):
         - `passkeyLoginOptions(username)` -> `POST /api/auth/passkey/login/options`
         - `passkeyLoginVerify(payload)` -> `POST /api/auth/passkey/login/verify` (MUST send `...deviceHeaders()` in request headers identically to `login()` so `auth.device_of()` and `network_security` receive consistent client metadata!)
         - `passkeyEnrollStatus(token)` -> `POST /api/auth/passkey/enroll/status` with JSON body `{ token }` (NEVER GET query string)
         - `passkeyEnrollOptions(token)` -> `POST /api/auth/passkey/enroll/options`
         - `passkeyEnrollVerify(payload)` -> `POST /api/auth/passkey/enroll/verify`
         - `passkeyOtpRequest(username, reason)` -> `POST /api/auth/passkey/otp/request` (sending `...deviceHeaders()`)
         - `passkeyOtpVerify(requestToken, otp)` -> `POST /api/auth/passkey/otp/verify` (sending `...deviceHeaders()`)
         - `passkeyOtpPoll(requestToken)` -> `POST /api/auth/passkey/otp/poll` (sending `...deviceHeaders()`)
       - Also add authenticated helpers using `get()`/`postJson()`/`send()`:
         - `getMyPasskeys()`, `createMyEnrollToken()`, `deleteMyPasskey(id)`, `registerMyPasskeyOptions()`, `registerMyPasskeyVerify(payload)`
         - `adminGetPasskeys()`, `adminCreateEnrollToken(userId)`, `adminDeletePasskey(id)`, `adminSetPasskeyBypass(userId, hours)`
         - `adminGetOtpRequests()`, `adminApproveOtp(id)`, `adminApproveDirect(id)`, `adminRejectOtp(id)`

    3. **Unauthenticated QR Enrollment Gate (`frontend/src/main.jsx` & `frontend/src/PasskeyEnrollPage.jsx`):**
       - In `frontend/src/main.jsx`: Lazy-load `PasskeyEnrollPage` via `lazyWithRetry(() => import('./PasskeyEnrollPage.jsx'))`. At the top of `Gate()`, check `new URLSearchParams(window.location.search).get('passkey_enroll')`. When present, render `<Suspense fallback={bootFallback}><PasskeyEnrollPage token={enrollToken} onDone={() => { history.replaceState(null, '', '/'); window.location.reload() }} /></Suspense>` BEFORE the `/api/auth/me` redirect — works immediately with zero Nginx path changes.
       - Create `frontend/src/PasskeyEnrollPage.jsx`:
         - Mobile-first Persian RTL card using `var(--sr-bg-canvas)`, `var(--sr-bg-surface)`, `var(--sr-text-primary)`, `var(--sr-border-subtle)` tokens.
         - On mount, IMMEDIATELY strip `?passkey_enroll=...` from the browser URL via `window.history.replaceState(null, '', '/')` (keeping the token only in React state) so the raw single-use token never lingers in browser history or Referer headers, then call `passkeyEnrollStatus(token)` (`POST` JSON) to validate token and show user's `display_name` + `username` + remaining expiry.
         - Shows clear Persian button «ثبت تشخیص چهره / اثر انگشت» with optional device label input (pre-filled sensibly, e.g. «گوشی موبایل»).
         - On click: calls `passkeyEnrollOptions(token)` -> `startRegistration({ optionsJSON })` from `@simplewebauthn/browser` -> `passkeyEnrollVerify({ token, challenge_id, credential, label })`.
         - Handles `browserSupportsWebAuthn() === false`, cancelled prompts (`NotAllowedError`), expired/used tokens, and success state with a button to proceed to login.

    4. **Passwordless Login Flow (`frontend/src/LoginPage.jsx`):**
       - Add a clean, prominent Persian RTL **«ورود با چهره / کلید عبور (Passkey)»** mode/button alongside the existing password login form (using `ScanFace` / `QrCode` / `KeyRound` from `lucide-react`):
         - User enters `username` and clicks «ورود با چهره / کلید عبور».
         - Calls `passkeyLoginOptions(cleanUser)` -> `startAuthentication({ optionsJSON })` -> `passkeyLoginVerify({ challenge_id, credential, domain })` -> calls `onSuccess()`.
         - Include a concise, helpful Persian guidance box explaining: on a desktop PC without a webcam, scan the browser's QR code with your phone camera (requires Bluetooth enabled on both PC and phone) and approve with Face ID / fingerprint; on mobile, Face ID triggers directly.
         - If password login returns `403` with `code === "PASSKEY_REQUIRED"`, display the Persian message clearly and automatically highlight/focus the Passkey login button.
         - Graceful Persian error mapping for `NotAllowedError` (cancelled/timed out), `SecurityError` (non-HTTPS/origin), and non-enrolled account.
         - **Emergency Admin OTP / Direct-Approval Fallback:** When Passkey scan fails/times out OR user clicks «اسکن وصل نشد؟ درخواست OTP / تأیید از ادمین», open a clean Persian emergency request drawer/form (optional short reason + send button):
           - On submit: calls `passkeyOtpRequest(cleanUser, reason)` and stores `request_token` in React state ONLY (NEVER in URL, `localStorage`, or `sessionStorage`).
           - Polls `passkeyOtpPoll(requestToken)` every 3 seconds (with strict `clearInterval` cleanup on unmount/expiry/completion):
             - `pending`: displays «در انتظار بررسی مدیر سامانه...» with a cancel button.
             - `approved` (from `direct_approved`): immediately triggers `onSuccess()` for seamless auto-login into the dashboard!
             - `otp_issued`: stops polling and reveals a 6-digit numeric OTP input (`inputMode="numeric"`, `dir="ltr"`, `maxLength={6}`) to submit to `passkeyOtpVerify(requestToken, otp)` -> `onSuccess()`.
             - `rejected` / `expired`: stops polling and displays clear Persian status message.
       - **Strict `DESIGN.md` / `DesignSystemGuard.test.jsx` compliance:** Zero `#0F1412`/`#090C0B`/`#0B100E` hex literals, zero `transition-all` (use `transition-colors`/`transition-opacity`), zero `tracking-tight`/`tracking-wide*` on Persian text, zero bare `outline-none` without `sr-focus-ring`/`focus-visible:ring-2`, zero `backdrop-blur` on content cards.
  </action>
  <verify>
    <automated>npm --prefix D:/SR/frontend test -- --run src/DesignSystemGuard.test.jsx</automated>
  </verify>
  <done>
    - `@simplewebauthn/browser` and `qrcode` installed in `frontend/package.json`.
    - `Gate()` routes `/?passkey_enroll=<token>` directly to lazy `PasskeyEnrollPage.jsx`.
    - `LoginPage.jsx` supports passwordless Face ID / Cross-Device Hybrid QR login with clear Persian UX and graceful fallback.
    - `DesignSystemGuard.test.jsx` passes with zero violations.
  </done>
</task>

<task type="auto">
  <name>Task 3.2: Self-Service Passkey Modal & Admin Role/User Passkey Controls (`AUTH-02`, `AUTH-03`)</name>
  <files>
    frontend/src/passkey/PasskeySettingsPanel.jsx,
    frontend/src/exec/ExecWidgets.jsx,
    frontend/src/AdminPage.jsx,
    frontend/src/admin/AdminLoginAlerts.jsx,
    frontend/src/admin/ChainAccessTab.jsx
  </files>
  <reversibility rating="reversible">Additive UI panel inside existing PasswordDialog modal and additive controls in Admin Users/Roles tabs; zero new RBAC pages required.</reversibility>
  <action>
    Provide self-service phone QR enrollment for logged-in managers and full Admin management controls per Locked Decisions #3 and #5 in `04-CONTEXT.md`:

    1. **Self-Service Passkey Panel (`frontend/src/passkey/PasskeySettingsPanel.jsx`):**
       - Loads `getMyPasskeys()` (`policy`, `bypass_until`, `passkeys`). When `policy === 'off'`, hides/disables registration & QR enrollment controls and shows a clean Persian notice («ورود با چهره برای نقش شما فعال نشده است»).
       - When `policy !== 'off'`, displays user's current `passkey_policy` badge and list of enrolled passkeys (`label`, `created_at`, `last_used_at`, revoke button).
       - **PC → Phone QR Enrollment:** Button «افزودن گوشی با QR کد» calls `createMyEnrollToken()`, renders `QRCode.toDataURL(enroll_url, { width: 220, margin: 2 })` in a crisp light-backed QR container (CSP `img-src 'self' data: blob:` compatible) with a 5-minute countdown and a «کپی لینک ثبت» button for WhatsApp/SMS handoff.
       - **Direct Device Registration:** Button «ثبت همین دستگاه» (when `browserSupportsWebAuthn()` is true) calls `registerMyPasskeyOptions()` -> `startRegistration()` -> `registerMyPasskeyVerify()`.
       - Revoke button calls `deleteMyPasskey(id)` with confirmation and clear Persian feedback if blocked as last passkey under `required` policy.

    2. **Integrate into User Security Modal (`frontend/src/exec/ExecWidgets.jsx`):**
       - Upgrade `PasswordDialog` (preserving its exact export name and `onClose` prop so `AppShell.jsx`, `RailSidebar.jsx`, and `MobileMenuSheet.jsx` need zero breaking changes) with two clean tabs: «تغییر رمز عبور» (existing form) and «ورود با چهره (Passkey)» (rendering `<PasskeySettingsPanel />`, hidden/disabled if the user's `passkey_policy === 'off'` from `/api/auth/me` or `/api/profile/passkeys`).

    3. **Admin Policy, QR Enrollment & Recovery Controls (`frontend/src/AdminPage.jsx` & `frontend/src/admin/ChainAccessTab.jsx`):**
       - **Roles Tab (both `AdminPage.jsx` and `ChainAccessTab.jsx`):** Add a «سیاست ورود با چهره (Passkey)» selector (`off`: غیرفعال / `optional`: اختیاری / `required`: الزامی) in role create/edit forms and show a compact badge on each role card/row.
       - **Users Tab (both `AdminPage.jsx` and `ChainAccessTab.jsx`):**
         - Display passkey count badge (`passkey_count`) and active bypass indicator (`passkey_bypass_until`) on user rows.
         - Add a compact Passkey management modal/drawer per user allowing Admin to:
           1. Generate & display a 5-minute **QR code** (`QRCode.toDataURL`) + copyable link for onboarding the manager's phone (`POST /api/admin/passkeys/users/{id}/enroll-token`).
           2. View and **revoke** any registered passkey (`DELETE /api/admin/passkeys/{passkey_id}`).
           3. Grant or clear a **temporary password bypass** (e.g., 24h / 72h / clear) for lost phone or Bluetooth-less PC recovery (`POST /api/admin/passkeys/users/{id}/bypass`).
       - **Emergency OTP Requests Panel & Header Bell (`frontend/src/admin/AdminLoginAlerts.jsx` & `frontend/src/AdminPage.jsx`):**
         - In `AdminLoginAlerts.jsx`, surface incoming `passkey.otp.request` alerts prominently in the Admin header bell/Toast with a quick link to the «درخواست‌های OTP اضطراری» panel (or inline quick actions).
         - In `AdminPage.jsx`, add a dedicated «درخواست‌های OTP اضطراری» panel displaying pending/recent requests (user, role, reason, IP, device, time) with one-click buttons:
           - «ارسال کد OTP ۶ رقمی» (`adminApproveOtp`) — displays the generated 6-digit code **once** in a copyable monospace badge for the Admin to send via phone/WhatsApp/SMS.
           - «تأیید ورود مستقیم» (`adminApproveDirect`) — lets the requesting PC log in automatically on its next 3s poll.
           - «رد درخواست» (`adminRejectOtp`).
       - Strictly obey all `DesignSystemGuard.test.jsx` rules (CSS tokens only, `transition-colors`, `sr-focus-ring`, no `tracking-tight`, no `backdrop-blur` on content cards).
  </action>
  <verify>
    <automated>npm --prefix D:/SR/frontend test -- --run src/DesignSystemGuard.test.jsx src/ChainSeparation.test.jsx</automated>
  </verify>
  <done>
    - Logged-in managers can open their security modal («تغییر رمز») and enroll a phone via QR code or register the current device directly.
    - Admins can configure `roles.passkey_policy`, generate per-user QR enrollment links, revoke passkeys, and grant/clear temporary password bypasses in both `kg` and `ch` admin tabs.
    - `DesignSystemGuard.test.jsx` and `ChainSeparation.test.jsx` pass 100%.
  </done>
</task>

---

## Wave 4 (`AUTH-04`): Security Tests, Nginx Rate-Limit Hardening, Verification & Post-Task Sync

<task type="auto" tdd="true">
  <name>Task 4.1: Backend Security & Integration Test Suite (`backend/tests/test_passkey.py`) + Nginx Rate-Limit (`AUTH-04`)</name>
  <files>
    backend/tests/test_passkey.py,
    deploy/nginx/copadash.amadehlaziz.com-ssl.conf
  </files>
  <behavior>
    - Migration v7 creates `user_passkeys`, `passkey_enroll_tokens`, `passkey_otp_requests`, `roles.passkey_policy` (`DEFAULT 'off'`), `users.passkey_bypass_until` idempotently; sets `passkey_policy = 'optional'` ONLY on manager/supervisor roles while leaving non-manager roles at `'off'`; `_translate_sql()` produces valid PG SQL with zero `BLOB` types; all three new tables (`user_passkeys`, `passkey_enroll_tokens`, `passkey_otp_requests`) are in `_SERIAL_TABLES`.
    - Inactive user (`users.is_active == 0`) is rejected in `begin_authentication` (uniform generic error), `finish_authentication` (mid-flow deactivation between `begin` and `finish`), `validate_enroll_token`, and `finish_registration`.
    - Role with `passkey_policy == 'off'` is rejected in `begin_authentication`, `finish_authentication`, `begin_registration`, and `create_enroll_token`.
    - Registration flow (direct & QR enroll-token via `POST /api/auth/passkey/enroll/status` JSON body) generates options with `userVerification: "required"`, stores base64url `TEXT` credential, marks enroll token single-use (`used_at` set), and rejects reused or expired enroll tokens.
    - Authentication flow generates options with `userVerification: "required"` and `hybrid` hint on desktop, verifies assertion, updates `users.last_login_at`, issues `sr_session` + `sr_device` `HttpOnly; SameSite=Strict` cookies, and rejects replayed challenges (single-use consumption).
    - `sign_count` rollback (`stored=5, new=3`) is rejected and logs `passkey.clone_suspected`, while synced passkey (`stored=0, new=0`) succeeds.
    - Role `passkey_policy == "required"` blocks password login with `403` and top-level JSON `code == "PASSKEY_REQUIRED"` when user has `>= 1` passkey, allows password login when user has `0` passkeys, allows password login during active `passkey_bypass_until`, and NEVER blocks env `superadmin`.
    - Passkey login emits `audit_log` row with `action="login"` and `detail.auth_method == "passkey"` and triggers `login_alerts.classify_event` / `maybe_send_email_alert`.
    - Rate limiter (`limiter`) locks repeated failed passkey login, enroll, AND otp attempts with `429`.
    - Emergency OTP & Direct-Approval flow: `POST /api/auth/passkey/otp/request` creates pending request + emits `passkey.otp.request` admin alert (while inactive/`off`/unknown users get generic response with zero row created); `approve-otp` returns 6-digit code once + `otp/verify` logs in with `auth_method="admin_otp"`, updates `users.last_login_at`, rejects replay, locks after 5 wrong attempts, and rejects expired codes; `approve-direct` + `otp/poll` auto-logs in with `auth_method="admin_direct_approve"`, rejects wrong `request_token`, and consumes single-use; `reject` transitions to `rejected`; `delete_user()` cleans up `passkey_otp_requests`.
    - Non-admin user cannot call `/api/admin/passkeys*` (`403`), and cannot revoke another user's passkey (`404`/`403`).
  </behavior>
  <reversibility rating="reversible">Additive test file and additive Nginx location blocks for passkey login, enroll & otp rate limiting.</reversibility>
  <action>
    1. **Create `backend/tests/test_passkey.py`:**
       - Follow `backend/tests/test_rbac.py` isolated temp-DB fixture conventions (clean `SR_ACCOUNTS_DB`, `SR_AUTH_SECRET`, `SR_REDIS_URL=""` for in-memory fallback + dedicated test verifying Redis `set`/`getdel` interaction via a lightweight fake Redis client).
       - Test WebAuthn registration & authentication verification using mocked/patched `webauthn.verify_registration_response` / `webauthn.verify_authentication_response` AND real `generate_registration_options` / `generate_authentication_options` JSON structure assertions (verifying `userVerification == "required"`, `hints`, `rp.id`, `allowCredentials`).
       - Cover every behavior listed in `<behavior>` above.
    2. **Update `deploy/nginx/copadash.amadehlaziz.com-ssl.conf`:**
       - Add `location ^~ /api/auth/passkey/login/`, `location ^~ /api/auth/passkey/enroll/`, `location = /api/auth/passkey/otp/request`, AND `location = /api/auth/passkey/otp/verify` blocks applying `limit_req zone=sr_login burst=10 nodelay; limit_req_status 429;` (matching `/api/auth/login` proxy headers). Intentionally leave `/api/auth/passkey/otp/poll` under `location /api/` (`sr_analytics` `15r/s`) so 3-second client polling never hits `429`.
  </action>
  <verify>
    <automated>D:\SR\backend\.venv\Scripts\python.exe -m pytest tests/test_passkey.py tests/test_rbac.py -q</automated>
  </verify>
  <done>
    - `backend/tests/test_passkey.py` and `backend/tests/test_rbac.py` pass 100% green.
    - Nginx config protects `/api/auth/passkey/login/` with `sr_login` rate-limit zone.
  </done>
</task>

<task type="auto" tdd="true">
  <name>Task 4.2: Frontend Vitest Suite (`PasskeyAuth.test.jsx`), Full Build & Mandatory Post-Task Sync (`AUTH-03`, `AUTH-04`)</name>
  <files>
    frontend/src/PasskeyAuth.test.jsx,
    CLAUDE.md,
    GEMINI.md,
    .planning/ROADMAP.md,
    .planning/STATE.md,
    .planning/phases/04-passkey-face-auth/04-SUMMARY.md
  </files>
  <behavior>
    - `LoginPage`: entering username and clicking «ورود با چهره / کلید عبور» calls `/api/auth/passkey/login/options`, invokes mocked `startAuthentication`, posts assertion to `/api/auth/passkey/login/verify`, and triggers `onSuccess()`.
    - `LoginPage`: when password login returns `403` with `code: "PASSKEY_REQUIRED"`, displays Persian guidance and switches/highlights Passkey mode.
    - `LoginPage`: when `startAuthentication` throws `NotAllowedError`, displays clear Persian cancellation/timeout message without crashing.
    - `LoginPage`: emergency OTP fallback — clicking «اسکن وصل نشد؟ درخواست OTP / تأیید از ادمین» posts `/api/auth/passkey/otp/request`, polls `/api/auth/passkey/otp/poll`, reveals 6-digit OTP input when `status === 'otp_issued'` and submits `/api/auth/passkey/otp/verify` -> `onSuccess()`, AND auto-logs in via `onSuccess()` when poll returns `status === 'approved'` (direct approval).
    - `PasskeyEnrollPage`: immediately strips `?passkey_enroll=...` via `window.history.replaceState(null, '', '/')`, validates token via `POST /api/auth/passkey/enroll/status` JSON body, invokes mocked `startRegistration`, posts attestation to `/api/auth/passkey/enroll/verify`, and renders success state; expired/invalid token renders clear Persian error state.
  </behavior>
  <reversibility rating="reversible">Additive test file and documentation/graph sync.</reversibility>
  <action>
    1. **Create `frontend/src/PasskeyAuth.test.jsx`:**
       - Mock `@simplewebauthn/browser` (`startAuthentication`, `startRegistration`, `browserSupportsWebAuthn`) and `qrcode` (`toDataURL`).
       - Test all 4 scenarios in `<behavior>` above cleanly with zero React `act(...)` warnings.
    2. **Run Full Verification Suite:**
       - Backend: `D:\SR\backend\.venv\Scripts\python.exe -m pytest tests/test_passkey.py tests/test_rbac.py -q`
       - Frontend tests: `npm --prefix D:/SR/frontend test -- --run` (expect 100% pass including `PasskeyAuth.test.jsx`, `DesignSystemGuard.test.jsx`, `ChainSeparation.test.jsx`, and `Accessibility.test.jsx`)
       - Frontend production build: `npm --prefix D:/SR/frontend run build` (verify `PasskeyEnrollPage-*.js` is a separate lazy chunk and initial `index-*.js` remains slim).
    3. **Mandatory Post-Task Updates (per `AGENTS.md` / `GEMINI.md` Rule 5):**
       - Run `graphify update .` from `D:\SR` so `graphify-out/` stays current.
       - Update `CLAUDE.md` and `GEMINI.md` with the new Passkey/WebAuthn subsystem (`passkey.py`, `api_passkey.py`, migration v7, `SR_WEBAUTHN_RP_ID`/`SR_WEBAUTHN_ORIGINS`, `PasskeyEnrollPage.jsx`, `PasskeySettingsPanel.jsx`).
       - Update `.planning/ROADMAP.md` (Phase 4 status → Completed), `.planning/STATE.md`, and write `.planning/phases/04-passkey-face-auth/04-SUMMARY.md` including the production deploy checklist:
         - Ensure `/etc/sr/auth.env` on `178.252.136.184` has `SR_WEBAUTHN_RP_ID=copadash.amadehlaziz.com` and `SR_WEBAUTHN_ORIGINS=https://copadash.amadehlaziz.com` (defaults already match prod).
         - Install `webauthn>=2.5,<4` in `/opt/sr/backend/.venv` before restarting `sr-api`.
         - Deploy via `scripts/deploy.ps1` after explicit `git add <files>` (NEVER `git add .`), `git pull --rebase origin main`, and `git push origin main`.
  </action>
  <verify>
    <automated>npm --prefix D:/SR/frontend test -- --run; npm --prefix D:/SR/frontend run build</automated>
  </verify>
  <done>
    - Full backend pytest (`test_passkey.py`, `test_rbac.py`) and full frontend Vitest + `vite build` pass 100% green.
    - `graphify update .` completed; `CLAUDE.md`, `GEMINI.md`, `ROADMAP.md`, `STATE.md`, and `04-SUMMARY.md` updated.
  </done>
</task>

</tasks>

---

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Browser → Public Passkey API (`/api/auth/passkey/login/*`, `/api/auth/passkey/enroll/*`) | Unauthenticated untrusted JSON & WebAuthn CBOR/clientDataJSON assertions cross from internet into FastAPI |
| FastAPI (4 uvicorn workers) ↔ Redis (`SR_REDIS_URL`) | Ephemeral single-use WebAuthn challenges shared across worker processes |
| FastAPI ↔ Auth DB (PostgreSQL 16 / SQLite) | Durable credential public keys, sign_counts, role policies, hashed enroll tokens, and bypass timestamps |
| Admin UI → `/api/admin/passkeys/*` | Privileged operations (revoking passkeys, issuing enrollment QR tokens, granting password bypass) |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-04-01 | Spoofing | `/api/auth/passkey/login/verify` | high | mitigate | Store 120s TTL challenges in Redis (`SR_REDIS_URL`) and consume atomically via `GETDEL` so replayed assertions fail across all 4 uvicorn workers; verify `expected_rp_id`, `expected_origin`, and `require_user_verification=True` via `py_webauthn`. |
| T-04-02 | Elevation of Privilege | `passkey_enroll_tokens` / `?passkey_enroll=<token>` | high | mitigate | Generate 256-bit `secrets.token_urlsafe(32)` tokens, store only SHA-256 hex hash in DB (never log raw token), validate via `POST /api/auth/passkey/enroll/status` JSON body (no GET query token), strip `?passkey_enroll=` immediately via `history.replaceState`, rate-limit `/api/auth/passkey/enroll/*` in both `api.limiter` and Nginx `sr_login`, enforce 5-min TTL, and mark `used_at` atomically inside `rbac._Tx()` on registration completion. |
| T-04-03 | Spoofing | `user_passkeys.sign_count` | medium | mitigate | Pass `credential_current_sign_count` to `py_webauthn`; reject non-increasing counters when `(stored > 0 or new > 0) and new <= stored` and record `passkey.clone_suspected` in `audit_log` (while permitting `0 -> 0` for synced iCloud/Google passkeys). |
| T-04-04 | Information Disclosure | `/api/auth/passkey/login/options` | medium | mitigate | Rate-limit by IP via `auth.LoginLimiter(store=rbac)` + Nginx `sr_login` zone; enforce `users.is_active == 1` and `roles.passkey_policy != 'off'` returning uniform Persian error when username does not exist, is inactive, has policy `'off'`, or has no passkeys. |
| T-04-05 | Denial of Service | `roles.passkey_policy = 'required'` | high | mitigate | Default schema `passkey_policy` to `'off'` and seed `'optional'` only on manager/supervisor roles in migration v7; only enforce `'required'` when user has `>= 1` passkey; keep env `superadmin` permanently exempt; provide Admin `passkey_bypass_until` recovery window for lost phones or Bluetooth-less PCs. |
| T-04-06 | Repudiation | Passkey login & management events | medium | mitigate | Route passkey logins through shared `complete_login()` in `api.py` emitting `audit_log` (`action="login"`, `auth_method="passkey"`) + `login_alerts.maybe_send_email_alert`, plus dedicated audit events (`passkey.register`, `passkey.revoke`, `passkey.enroll_token`, `passkey.bypass`). |
| T-04-07 | Tampering | Dual-DB schema & PostgreSQL compatibility | medium | mitigate | Store `credential_id` and `public_key` as base64url `TEXT` (never `BLOB`), register `user_passkeys`, `passkey_enroll_tokens`, and `passkey_otp_requests` in `_SERIAL_TABLES` and `migrate_sqlite_to_pg()`, and verify `_translate_sql()` output in `test_passkey.py`. |
| T-04-08 | Spoofing / Elevation of Privilege | Emergency Admin OTP & Direct-Approval (`/api/auth/passkey/otp/*`) | high | mitigate | Bind every request to a 256-bit opaque `request_token` (SHA-256 hashed in DB, held only in requesting browser's React state — never URL/localStorage; `otp/poll` returns `{"status": "pending"}` for unknown hashes to match synthetic dummy tokens); hash 6-digit OTP with SHA-256 and compare via `hmac.compare_digest`; enforce atomic `cur.rowcount == 1` SQL state transitions (PG 16 `READ COMMITTED` safe across 4 workers), atomic 5-attempt lockout, short TTLs (15m pending, 10m OTP, 2m direct-approve), `is_active == 1` & `passkey_policy != 'off'` re-checks, Nginx `sr_login` exact matches on `otp/request` & `otp/verify` (leaving `otp/poll` on `sr_analytics` + `limiter.blocked(ip)` only), and full `audit_log` + `login_alerts` visibility. |
| T-04-SC | Tampering | npm / PyPI package installs | high | mitigate | Package legitimacy gate completed in `04-RESEARCH.md`: `webauthn` (3.0.1), `@simplewebauthn/browser` (14.2.0), and `qrcode` (1.5.4) all verified `[OK]` with zero postinstall scripts. |
</threat_model>

---

<verification>
1. **Backend tests:** `D:\SR\backend\.venv\Scripts\python.exe -m pytest tests/test_passkey.py tests/test_rbac.py -q` — 100% pass.
2. **Frontend tests:** `npm --prefix D:/SR/frontend test -- --run` — 100% pass including `PasskeyAuth.test.jsx`, `DesignSystemGuard.test.jsx`, `ChainSeparation.test.jsx`, and `Accessibility.test.jsx`.
3. **Frontend build:** `npm --prefix D:/SR/frontend run build` — succeeds with `PasskeyEnrollPage` split into its own lazy chunk.
4. **Post-task sync:** `graphify update .` succeeds; `CLAUDE.md`, `GEMINI.md`, `ROADMAP.md`, `STATE.md`, and `04-SUMMARY.md` updated.
</verification>

<success_criteria>
- [ ] `AUTH-01`: `webauthn>=2.5,<4` installed, migration v7 applied cleanly (base64url `TEXT`, `_SERIAL_TABLES`, `migrate_sqlite_to_pg`), Redis `GETDEL` 120s challenge store + memory fallback active, `_complete_login()` shared, `api_passkey.py` mounted.
- [ ] `AUTH-02`: `roles.passkey_policy`, `users.passkey_bypass_until`, Admin list/revoke/enroll-token/bypass endpoints, `/api/auth/login` policy enforcement (with `superadmin` immunity and zero pre-enrollment lockout), and RBAC `PUBLIC_API`/`SHELL`/`SHELL_PREFIXES` sync complete.
- [ ] `AUTH-03`: `LoginPage.jsx` passwordless Face ID / Cross-Device Hybrid QR flow, lazy `PasskeyEnrollPage.jsx` on `/?passkey_enroll=<token>`, self-service `PasskeySettingsPanel.jsx`, and Admin UI controls complete and passing `DesignSystemGuard.test.jsx`.
- [ ] `AUTH-04`: `backend/tests/test_passkey.py`, `frontend/src/PasskeyAuth.test.jsx`, Nginx `sr_login` rate-limit config, full test/build verification, and `graphify update .` + `CLAUDE.md` + `GEMINI.md` sync complete.
</success_criteria>

<output>
Create `.planning/phases/04-passkey-face-auth/04-SUMMARY.md` when execution completes.
</output>

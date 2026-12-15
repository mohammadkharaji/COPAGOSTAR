# Phase 4 Summary — Passwordless Passkey / WebAuthn Face Auth & Emergency Admin OTP

> **Completed:** 2026-12-15  
> **Plan:** [04-PLAN.md](file:///D:/SR/.planning/phases/04-passkey-face-auth/04-PLAN.md) · **Research:** [04-RESEARCH.md](file:///D:/SR/.planning/phases/04-passkey-face-auth/04-RESEARCH.md)

## Delivered Scope (`AUTH-01` – `AUTH-04`)

1. **Backend WebAuthn Core & Dual-DB Migration `v7` (`AUTH-01`):**
   - Added `webauthn>=2.5,<4` (`webauthn==3.0.1`) in `backend/pyproject.toml`.
   - Implemented migration `version=7` in `backend/app/rbac.py`: `user_passkeys`, `passkey_enroll_tokens`, `passkey_otp_requests` (all binary/hash columns as `TEXT`, zero `BLOB`, registered in `_SERIAL_TABLES`, `migrate_sqlite_to_pg()`, and `delete_user()`), `roles.passkey_policy` (`DEFAULT 'off'`, seeded `'optional'` for manager/supervisor roles), `users.passkey_bypass_until`, and `SHELL_PREFIXES = ("/api/profile/passkeys/",)` ahead of `PREFIX`.
   - Created `backend/app/passkey.py` and `backend/app/api_passkey.py` (22 routes) with Redis single-use challenge storage (`GETDEL`, 120s TTL + thread-safe in-memory fallback), `userVerification=REQUIRED`, Cross-Device Hybrid QR hints, `sign_count` rollback protection (allowing synced `0 -> 0`), and `users.is_active == 1` + `passkey_policy != 'off'` enforcement on every begin/finish step.
   - Extracted shared `complete_login()` in `backend/app/api.py` so password, Passkey, Admin OTP, and Direct-Approval logins share `sr_session`/`sr_device` cookies, IP/device verification, `users.last_login_at`, `audit_log`, and `login_alerts.py`.

2. **Admin Policy, Recovery & Emergency Admin OTP (`AUTH-02`):**
   - Added `PASSKEY_REQUIRED` enforcement on `/api/auth/login` (403 with top-level `code`, `superadmin` and unenrolled users exempt) + temporary `passkey_bypass_until` override.
   - Implemented Emergency Admin OTP / Direct-Approval fallback: manager submits request from `LoginPage` → instant `passkey.otp.request` admin bell/Toast alert → admin either issues single-use 6-digit OTP (10m TTL, max 5 attempts, SHA-256 hashed) or clicks Direct-Approve (2m TTL, auto-login on poll) or rejects; all transitions are atomic (`cur.rowcount == 1`).

3. **Frontend Passwordless Login, Mobile QR Enrollment & Admin UI (`AUTH-03`):**
   - Added `@simplewebauthn/browser` and `qrcode` in `frontend/package.json`.
   - Updated `LoginPage.jsx` with passwordless Passkey/Hybrid QR login, auto-switch on `PASSKEY_REQUIRED`, and Emergency Admin OTP / Direct-Approval panel (`request_token` in React state only, 3s polling).
   - Created lazy-loaded `PasskeyEnrollPage.jsx` wired in `main.jsx` `Gate()` for `/?passkey_enroll=<token>` (immediate `history.replaceState` token stripping, zero Nginx rewrite needed).
   - Added `PasskeySettingsPanel.jsx` in `ExecWidgets.jsx` (`PasswordDialog`) and `AdminPasskeyTools.jsx` + `AdminLoginAlerts.jsx` + `AdminPage.jsx` + `ChainAccessTab.jsx` controls, 100% compliant with `DesignSystemGuard.test.jsx`.

4. **Security Tests, Nginx Rate Limiting & Post-Task Sync (`AUTH-04`):**
   - Updated `deploy/nginx/copadash.amadehlaziz.com-ssl.conf` with `sr_login` on `passkey/login/`, `passkey/enroll/`, `otp/request`, `otp/verify` while keeping `otp/poll` on `sr_analytics`.
   - **Backend pytest (`test_passkey.py` + `test_rbac.py`):** `38/38 passed` (including DB admin `is_admin=1` default `'optional'` policy + `passkey_bypass_active` in `/api/auth/me`).
   - **Frontend Vitest (`npm test -- --run`):** `29 files / 164/164 passed` (including `PasskeyAuth.test.jsx` `12/12` with `PasskeyOnboardingModal` and `DesignSystemGuard.test.jsx` `8/8`).
   - **Frontend Build (`npm run build`):** Passed in `2.84s` (`PasskeyEnrollPage` `9.02 kB` / `3.18 kB` gz, `PasskeyOnboardingModal` `9.60 kB` / `3.52 kB` gz).
   - Updated `graphify-out/`, `CLAUDE.md`, `GEMINI.md`, `ROADMAP.md`, and `STATE.md`.

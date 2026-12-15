# Phase 4 Context — Passwordless Passkey / WebAuthn Face Authentication (Managers & Supervisors)

> **Created:** 2026-12-15  
> **Status:** Locked from user decisions  
> **Phase Directory:** `.planning/phases/04-passkey-face-auth/`

## Locked Decisions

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
   - Controlled Recovery / Fallback: Admin-controlled passkey reset/revocation, temporary password fallback, AND an **Emergency Admin OTP / Direct-Approval Fallback** when QR/Passkey scan cannot connect during sensitive/urgent times:
     - On `LoginPage.jsx`, if Passkey/QR scan fails or cannot connect, the manager/supervisor can submit an emergency access request (`username` + optional short reason).
     - The admin receives an immediate alert (reusing `login_alerts` / header bell notification) and sees the request details (user, role, reason, IP, device, timestamp).
     - The admin can either **(a) issue a single-use 6-digit OTP** (short TTL, max 5 attempts, SHA-256 hashed at rest, displayed once to admin to send to the manager) OR **(b) directly approve the requesting PC session** (bound via an opaque `request_token` held only in the requesting browser's memory so it cannot be hijacked) OR **(c) reject** the request.
     - Upon valid OTP entry or direct approval exchange, the requesting PC receives a normal `sr_session` via `complete_login()` with `auth_method: "admin_otp"` / `"admin_direct_approve"` recorded in `audit_log` and `login_alerts`.
   - Frontend: React 19 + Vite + Tailwind CSS 4 + `DESIGN.md` tokens (no hardcoded dark hex colors, no `transition-all`, no `tracking-tight` on Persian text, no `backdrop-blur` on content cards).
   - Git/Deploy Invariants: Work directly on `main`, no new branches/worktrees, explicit `git add`, post-task `graphify update .` + `CLAUDE.md` + `GEMINI.md`.

## Requirements IDs

- `AUTH-01`: Backend WebAuthn/Passkey registration & authentication APIs (`webauthn` Python library, Redis challenge store, PG+SQLite `user_passkeys` table, `userVerification: "required"`, RP ID `copadash.amadehlaziz.com` / configurable env).
- `AUTH-02`: Role/user policy & Admin management (enable/require passkey for manager/supervisor roles, view/revoke user passkeys, generate one-time QR enrollment token for onboarding a manager's phone from PC or admin panel).
- `AUTH-03`: Passwordless Passkey login UI in `LoginPage.jsx` + phone enrollment page/modal (QR code handoff for enrollment, WebAuthn hybrid QR trigger for PC login without webcam, clear Persian UX states & fallback to password when allowed).
- `AUTH-04`: Security, observability & verification (`audit_log` + `login_alerts` integration, Nginx rate-limiting compatibility, backend pytest suite covering registration/login/replay/revocation/scope + frontend Vitest tests).

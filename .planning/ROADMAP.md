# ROADMAP — SR Frontend Audit, Performance & UI/UX Craft (v2.0)

> **Created:** 2026-12-14  
> **Scope:** Comprehensive frontend audit, bundle optimization, test hygiene, and Apple HIG / `DESIGN.md` UI/UX craft.

## Phases

### Phase 1: ممیزی فرانت‌اند، رفع رگرسیون تست‌ها و بهینه‌سازی باندل پایه (Frontend Audit, Test Hygiene & Entry/CSS/Chunk Optimization)
- **Status:** Completed (2026-12-14)
- **Requirements:** `FE-01`, `FE-02`, `FE-03`, `FE-04`
- **Goal:** Establish a 100% green, warning-free frontend test baseline, slim the initial JS/CSS/font payload, remove dead dependencies (`motion`), and split monolithic shell/club/admin chunks without altering any RBAC or API contracts.
- **Plan:** [.planning/phases/01-frontend-audit-perf-ux/01-PLAN.md](file:///D:/SR/.planning/phases/01-frontend-audit-perf-ux/01-PLAN.md) · **Summary:** [01-SUMMARY.md](file:///D:/SR/.planning/phases/01-frontend-audit-perf-ux/01-SUMMARY.md)

### Phase 2: یکپارچه‌سازی سیستم طراحی، تایپوگرافی فارسی و انطباق Apple HIG (Design System, Motion & HIG Craft)
- **Status:** Completed (2026-12-14)
- **Requirements:** `FE-05`, `FE-06`
- **Goal:** Eliminate `DESIGN.md` drift (`transition-all`, hardcoded `#0F1412`/`#090C0B`/`#0B100E`, negative `letter-spacing` on Persian text, `backdrop-blur` on content cards), reduce `!important` overrides in `styles.css`, and verify Dark/Light WCAG AA+ contrast and `360px` mobile ergonomics with automated tests.
- **Plan:** [.planning/phases/02-design-system-hig-craft/02-PLAN.md](file:///D:/SR/.planning/phases/02-design-system-hig-craft/02-PLAN.md) · **Summary:** [02-SUMMARY.md](file:///D:/SR/.planning/phases/02-design-system-hig-craft/02-SUMMARY.md)

### Phase 3: ممیزی عمیق صفحات تحلیلی سنگین و پایداری بصری (Heavy Page Decomposition & Visual QA)
- **Status:** Completed (2026-12-14)
- **Requirements:** `FE-02`, `FE-06`, follow-on maintainability & visual polish
- **Goal:** Decompose remaining >1,000-line pages (`ExecutiveDashboard`, `HealthPage`, `TargetPage`, `ReturnsPage`), lazy-load `AgentHealthSection`, silence `SalesOverviewLayout.test.jsx` SVG warnings, and confirm clean production deploy via `scripts/deploy.ps1`.
- **Plan:** [.planning/phases/03-heavy-page-decomposition-qa/03-PLAN.md](file:///D:/SR/.planning/phases/03-heavy-page-decomposition-qa/03-PLAN.md) · **Summary:** [03-SUMMARY.md](file:///D:/SR/.planning/phases/03-heavy-page-decomposition-qa/03-SUMMARY.md)

### Phase 4: احراز هویت بدون رمز مبتنی بر چهره (Passkey / WebAuthn) برای مدیران و سرپرستان با پشتیبانی QR کد موبایل
- **Status:** Completed (2026-12-15)
- **Requirements:** `AUTH-01`, `AUTH-02`, `AUTH-03`, `AUTH-04`
- **Goal:** Implement passwordless WebAuthn / Passkey authentication (native Face ID / biometric via Cross-Device Hybrid QR code on PC without webcam, plus direct mobile/platform biometric login) scoped to manager & supervisor roles, backed by Redis multi-worker challenge storage, PostgreSQL/SQLite credential storage, QR-based phone enrollment, controlled admin recovery fallback (including Emergency Admin OTP & Direct-Approval), and `audit_log` / `login_alerts` integration.
- **Context:** [.planning/phases/04-passkey-face-auth/04-CONTEXT.md](file:///D:/SR/.planning/phases/04-passkey-face-auth/04-CONTEXT.md) · **Research:** [04-RESEARCH.md](file:///D:/SR/.planning/phases/04-passkey-face-auth/04-RESEARCH.md) · **Plan:** [04-PLAN.md](file:///D:/SR/.planning/phases/04-passkey-face-auth/04-PLAN.md) · **Summary:** [04-SUMMARY.md](file:///D:/SR/.planning/phases/04-passkey-face-auth/04-SUMMARY.md)

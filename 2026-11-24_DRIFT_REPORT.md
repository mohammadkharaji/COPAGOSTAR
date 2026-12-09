# Drift report: D:\SR\docs (2026-11-24) — Status: Reconciled (2026-12-09)

> **Resolution Summary (2026-12-09):**
> - `docs/mobile-widget.md` updated to reflect `WIDGET_ENABLED = False` (HTTP 503), `/#widget` redirect, and per-device token issuance (`widget_tokens.py`).
> - Historical planning specs under `docs/superpowers/` (`ubuntu-server/` paths and `draft` status) are retained as historical implementation records; active architecture and deployment live in `CLAUDE.md`, `GEMINI.md`, and `scripts/deploy.ps1`.

Scope: the four design documents in `docs/`, checked against `backend/app`, `frontend/src`, `android-app/` and `frontend/public`. Only divergences are listed.

## visitor-club.md

- **Scorecard month-end rule:** the doc says a month is completed when sales exist after its last day. Verify the implementation in `club_ladder_report.py` (`leaderboard`) uses `last_sales_key` the same way. The doc's current-month and completed-month wording is otherwise consistent with the code.
- **Grade bands:** the doc says "C from 0, B and A thresholds entered by the admin". `LadderPlanForm.jsx` sets three bands, but the spec's grade-band input is two rial thresholds. Confirm the form emits `grade_bands` with C at 0.

## mobile-widget.md

- **Token replacement:** the doc says creating a token "replaces the previous token for the same account" and "One active widget credential is supported per account, shared across devices." `widget_tokens.py:47-49` issues per device: it replaces only the tokens bound to the same device, and tokens for other devices stay valid. The doc is out of date.
- **Token storage:** the doc says the token "is not persisted in browser storage" and storage holds a digest. The code stores a SHA-256 digest (`widget_tokens.py:62`). Consistent.
- **Expiry:** the doc says 90 days. `TOKEN_TTL = 90 * 86400` (`widget_tokens.py:29`). Consistent.
- **Widget endpoint:** `/api/mobile/widget-pulse` exists (`widget.py:89`), returns `Cache-Control: no-store` (`api.py:62,77`), and its 15-minute refresh (`refresh_after_seconds: 900`, `widget.py:72`) matches the doc.
- **Start URL and widget route:** `manifest.webmanifest` sets `start_url: /#overview` and the widget shortcut is `/#widget`. Consistent.
- **Install card:** `PwaInstallCard.jsx` and `usePwaInstall.js` capture `beforeinstallprompt` and show «نصب برنامه روی این گوشی». Consistent.
- **Android widget:** `android-app/` contains `build.ps1`, `CopaWidgetProvider.java`, `widget_info.xml` and `build/CopaSalesWidget.apk`. The doc says the APK is "published at `/CopaSalesWidget.apk`". The APK is in the build folder, but I did not find the route that serves it, so that claim is unverified.
- **Widget pause:** `App.jsx:136` says `'widget' is paused: a direct #widget link falls back to the user's landing page`. This conflicts with the doc's statement that the widget page "stays reachable at `/#widget`" and with the manifest shortcut to `/#widget`. Either the doc or the code is wrong.
- **Verification:** the doc lists backend pytest, Vitest, production build and `git diff --check`. Not checked here.

## superpowers/specs/2026-11-16-visitor-achievement-ladder-design.md (status: draft)

- **Status:** the spec is still marked "draft for approval", but the code is largely built. Update the status.
- **Built:** `club_ladder.py`, `club_ladder_data.py`, `club_ladder_report.py`, `target_sales.py`, `ladder` branches in `club.py`, `plan_type`/`config` migration in `club_store.py`, `target_coverage` in `schema.py` and `ingest.py`, and the frontend files `LadderPlanForm.jsx`, `LadderLeaderboard.jsx`, `ReportCard.jsx`, `ladder.js`.
- **Ladder defaults:** the spec's default ladder and basket ladder are the values the plan asks for. Confirm `club_ladder.py` uses them unchanged.
- **Member ring change:** the spec says the invented values `sales × 1.15` and `collection_rate = 0.94` must go. `ActivityRingsWidget.jsx:35` still reads `data.collection_rate || 0.92`, a fallback that is still invented. The spec says for linear plans to remove the collection ring entirely. Confirm `linearRings` in `ReportCard.jsx` is the only path used on `MyVisitorClub`, or the fallback at line 35 can still show an invented value.
- **Tests:** the spec lists 10 backend test groups. `test_club_ladder.py` (11 matches) and `test_club_ladder_api.py` (26 matches) exist. Frontend `ladder.test.jsx`, `ReportCard.test.jsx` and `MyVisitorClub.test.jsx` exist. Not run in this check.

## superpowers/plans/2026-11-16-visitor-achievement-ladder.md

- **Target paths:** the plan says all code changes go to `ubuntu-server/`. That folder contains only `frontend/`. The backend lives in `D:\SR\backend`. The plan's file paths and copy commands are wrong for the current layout.
- **Scripts:** the plan's `cp ubuntu-server/...` and `git -C ubuntu-server commit` steps do not match the repo state. `D:\SR` is a git repo (`git log` shows commits on it). Update or retire these steps.
- **Task 9:** the plan asks for `.claude/completions/...` and says not to push. That rule is still in place; no push was made in this check.
- **Plan vs. code:** the plan's `ubuntu-server/frontend/src/club/` files exist as `D:\SR\frontend\src\club\`. Consistent apart from the root path.

## Not verified

- No tests were run and no browser checks were done.
- `D:\SR\SR-1405.xlsx` and `data/` were not opened, per CLAUDE.md.

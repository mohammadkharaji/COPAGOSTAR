# REQUIREMENTS — Frontend Audit, Performance, Bundle & UI/UX Craft

> **Milestone:** v2.0 — Frontend Excellence  
> **Derived From:** Live codebase audit (2026-12-14), `DESIGN.md`, Apple HIG (`apple-hig-design`), and user scope selection.

## Requirement IDs

| ID | Category | Requirement | Acceptance Metric |
|---|---|---|---|
| **FE-01** | Test Reliability | Resolve active frontend test regression in `ChainSeparation.test.jsx` and eliminate React `act(...)` warnings in `ChainSeparation.test.jsx` & `AdminPage.test.jsx`. | `vitest run` exits `0` (`93/93+` green) with zero `act(...)` stderr warnings. |
| **FE-02** | Bundle & Entry Split | Lazy-load `LoginPage` vs `App` in `main.jsx`, extract lightweight `AppShell` + `navConfig` from `ExecutiveDashboard.jsx` (1,501L), and remove dead `motion` dependency from `package.json`/`vite.config.js`. | Entry `index-*.js` reduced by ≥ 30% (`< 130 kB` raw); unauthenticated users do not download dashboard shell; zero dead dependencies. |
| **FE-03** | Route Chunk Splitting | Split monolithic `ClubPages.jsx` (`118.38 kB`) into role-specific lazy chunks (`ClubAdminPage`, `B2BClubPage`, `VisitorClubPage`) and lazy-load heavy tabs in `AdminPage.jsx` (`103.30 kB`). | Each club role chunk `< 45 kB` raw; `AdminPage` base chunk `< 45 kB` raw. |
| **FE-04** | CSS & Font Slimming | Trim `index-*.css` (`320.47 kB`, `286` `!important`) by removing legacy/dead rules from `styles.css`, consolidating onto `styles/tokens.css`, and restricting Vazirmatn font imports to needed `arabic`+`latin` `.woff2` subsets. | `index-*.css` `< 160 kB` raw (≥ 50% reduction); `!important` count reduced by ≥ 70%; unused `latin-ext`/legacy `.woff` removed from entry CSS. |
| **FE-05** | Design System & HIG Craft | Audit and remediate `DESIGN.md` & Apple HIG violations: replace `transition-all` (`217`), remove negative `letter-spacing`/`tracking-tight` on Persian text (`80` audited), remove hardcoded `#0F1412`/`#090C0B` (`27`), and restrict `backdrop-blur` (`56` audited) strictly to floating functional chrome. | `0` hardcoded `#0F1412`/`#090C0B` in JSX/CSS; `0` `transition-all` in core shell/overview/shared components; `0` negative `letter-spacing` on Persian copy; `backdrop-blur` only on floating chrome. |
| **FE-06** | Accessibility & Mobile UX | Verify keyboard navigation, focus rings, RTL logical properties, `44×44px` touch targets, Light/Dark WCAG AA+ contrast (`≥ 4.5:1`), and zero horizontal overflow at `360px` width across shell, workspace sub-tabs, and overview. | `Accessibility.test.jsx` (`axe-core`) passes for both Dark & Light modes; new tests cover 2-level workspace nav & mobile drawer/tabs. |

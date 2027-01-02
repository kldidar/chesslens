# ChessLens — Project State

_Last updated: 2027-01-02 · after **Day 19** of the 54-day roadmap · `main` on GitHub at `aab067a`
(Days 01–18 merged: PR #5 to #20). Day 19 is on `roadmap/day-19`._

This is the single current status source. The plan and per-day status are in
[IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md), the daily history is in [DAY_LOG.md](DAY_LOG.md), and
the starting point is recorded in [docs/audits/BASELINE_AUDIT.md](docs/audits/BASELINE_AUDIT.md).

## Current position

* **Roadmap:** Days 01–19 are **DONE**. **Next: Day 20**, evaluation normalization.
* **Engine limits (Day 19):** ADR-0023. `ENGINE_MAX_PROCESSES` (2) is the one number for analysis workers and engines;
  `scripts/dev.sh` has a worker of its own for analysis, tagged `engine`.
* **Engine (Day 18):** ADR-0022. Stockfish 16 or later; 17.1 in development and in the image, 16 in CI. When analysis
  fails, `cd backend && uv run python manage.py check_engine` says why.
* **Commits (owner, 2027-01-02):** one or two per roadmap day, three at most without explicit approval; rules in
  `docs/development.md`, "Commits and pull requests". The most a day had before was five (Day 12).
* **PGN moves (Day 17):** a word among the moves that is not a move makes the game impossible to import
  (`invalid_notation`). Before, `Кf3` was saved as the pawn move `f3` (F-17-1; ADR-0019, decision 8).
* **Game library (Day 16):** ADR-0021. Search, filters and page live in the address. A partly known PGN date matches any
  day it can stand for. `Game.title` is the owner's own name for a game and is never shared.
* **Development tooling (2027-01-02):** the Claude Code plugins for this repository, when to use which, and what was
  left out are in `docs/TOOLING_REGISTRY.md`, `docs/TOOLING_USAGE_POLICY.md` and `docs/DEFERRED_TOOLING.md`.
* **Import page (Day 15):** paste, choose or drop a file anywhere on the page; a failure that is not about the PGN
  can be retried with the same file (`RETRYABLE` in `ImportPage.tsx`). The 1 MB and 50-game limits in its texts
  are the server's defaults (F-15-9).
* **Distribution intent (owner, 2026-12-23):** a portfolio project published as open source. ChessLens's
  own code is MIT; third-party licences and open legal questions are in `docs/licensing.md` (ADR-0008).
* **Audience and languages (owner, 2026-12-26):** coaches are a primary audience next to players;
  release 1 ships in English and Russian (ADR-0009). Product facts for design work are in `PRODUCT.md`.
* **Interface languages (Days 09, 11):** the whole interface is in English and Russian (ADR-0015). The
  `EN | RU` switch is on every screen; signed in, the choice is saved on the account (`User.language`) and
  applies on every device; otherwise the browser decides (ADR-0017). Field messages from the server follow
  the page's language (`Accept-Language`). How to add a string: `docs/frontend/FOUNDATION.md` §7.
* **Development setup (Day 12):** `scripts/setup.sh` once, `scripts/dev.sh` daily, `scripts/check.sh`
  before pushing; CI runs the same script and starts the whole Docker stack until every service is healthy
  (ADR-0018, `docs/development.md`). PostgreSQL and Redis come from Docker or, where it already holds data,
  the rootless runtime.
* **PGN parsing (Day 13):** ADR-0019. Games are split before python-chess reads them, side lines are skipped
  unparsed, and moves and comments are counted while reading, so any 1 MB file parses in at most 0.2 s.
  Each problem is an issue with a code, values and a message in the request's language (API contract §3.3).
  The expected outcome of 37 fixture games is in `backend/tests/test_pgn_fixtures.py`.
* **Game persistence (Day 14):** ADR-0020. A user has each game once: a fingerprint of the starting
  position, the moves and the identifying tags is unique per owner, so importing again returns the saved
  game and the preview marks it. Tag columns have one form (`apps/games/normalise.py`); `Game.headers`
  keeps the tags as written. Comments and NAGs are stored with the moves and never shared; `Game.pgn` is
  written from the stored rows (`pgn.export_pgn`).
* **Application shell (Day 11):** ADR-0017. A top bar from 768 px, a bottom tab bar below, a studio bar on
  phones in the two studios; an account menu; a public bar and footer; notices, page titles, focus after
  navigation and breadcrumbs. Screens follow `docs/design/SCREEN_MAP.md` §2.
* **Visual direction (Day 04):** `docs/design/DESIGN_DIRECTION.md` and ADR-0010.
* **Design system (Day 10):** `docs/design/DESIGN_SYSTEM.md` and ADR-0016. Every value comes from
  `docs/design/tokens.json`; `npm run tokens` in `frontend/` regenerates the CSS, the TypeScript values, the
  favicon set and the video renderer's palette. Graphite and Paper themes with an Appearance setting
  (Graphite, Paper, System) stored on the device. The living reference is `/design` in the app.
* **Screen layouts and behaviour (Day 05):** `docs/design/SCREEN_MAP.md`, `docs/design/INTERACTION_SPEC.md`
  and ADR-0011, with 21 prototype captures in `docs/design/prototypes/screens/`. Every screen built from
  Day 10 on follows them.
* The roadmap is executed against existing code that already implements most features. Each day verifies
  its acceptance criteria against that code and closes the gaps (see IMPLEMENTATION_PLAN.md, "Executing the
  roadmap against the existing codebase").

## Completed under the roadmap

| Day | Result | Evidence |
|---|---|---|
| 01 | Baseline recorded: environment, structure, checks, UI, findings, gaps per day | `docs/audits/BASELINE_AUDIT.md`, `docs/audits/BASELINE_TEST_REPORT.md` |
| 19 | Engine work bounded. Engines on a machine are counted by the kernel, through locked files they hold; each has a memory limit and is killed with its worker, where a frozen one used to stay (F-19-1). A time limit in the middle of a search ends the engine, which used to go on with a full core (F-19-2). A process that forgets to stop its engine exits (R-12). A worker started without `-c` no longer gets one process per core. Backend tests 572 → 587. | ADR-0023, `backend/tests/test_engine_limits.py` |
| 18 | The engine runner made strict. Stockfish comes from distribution packages, the version held in the image. An engine is used only after it answered as a supported Stockfish and took the configured threads and hash; each refusal has its own reason in the log. A frozen engine is killed and collected, where it used to stay (F-18-1); settings it refuses no longer fall back to its defaults unnoticed (F-18-2); readiness asks the engine and not only the file (F-18-3). Engine tests cannot be skipped in CI. Backend tests 547 → 572. | ADR-0022, `backend/tests/test_engine_runner.py`, `manage.py check_engine` |
| 17 | The import followed from the file to the saved game. A PGN with pieces in Russian or German letters or as figurines was saved as a different game (F-17-1); it is refused now, with the move named. Castling, en passant, promotion, checkmate, stalemate and three kinds of illegal move checked through the API and the database; the browser test signs in, uploads that same file, chooses games, checks the pieces on the board and imports the file again. Backend tests 537 → 547. | ADR-0019 (decision 8), `backend/tests/test_import_regressions.py`, `backend/tests/fixtures/pgn/`, `frontend/e2e/import.spec.ts` |
| 16 | The game library as the table of SCREEN_MAP §5: filters by result and date (a partly known date matches any day it can be), the search and filters in the address, errors found per row with accuracy when the side is known, Analyse from the list, a name of the owner's own (migration 0007), and a dialog before deleting. Backend tests 518 → 537; a new E2E spec. | ADR-0021, `backend/tests/test_game_library.py`, `frontend/src/components/library/`, `frontend/e2e/library.spec.ts` |
| 15 | The import page made resilient. A file dropped anywhere is read, where one that missed the box used to make the browser leave the page; several files at once are refused by name of the rule. Try again and Read it again resend the same PGN. Select all new games; a notice when nothing is importable; the way back keeps the pasted text. Focus moves to the result and back. On phones the import bar sat behind the tab bar; it now clears it. A failed automatic analysis is reported in a notice. Frontend tests 1,921 → 1,952; a new E2E spec for unreadable files, a mixed file and the phone layout. | `frontend/src/pages/ImportPage.tsx`, `frontend/src/lib/useFileDrop.ts`, `frontend/e2e/import.spec.ts` |
| 14 | Imported games stored once and reopened unchanged (ADR-0020). A fingerprint (starting FEN, UCI moves, players, event, site, round, date, result) unique per owner: the same file or game imported again returns the saved game, reported as `created: false` and marked `in_library` in the preview, where it starts unselected with a link (F-14-1); a lost race returns the first game; other users' games are never compared. Tags in one form, checked by the database (F-14-2). Comments, NAGs and the opening comment stored, returned to the owner, left out of share links (F-14-3); `pgn` written from the rows. Migrations 0004–0006 convert stored games, keeping older twins with no fingerprint. The account E2E spec waited for nothing after a lazy page link (F-14-5, fixed). Backend tests 477 → 518; frontend 1,908 → 1,921; both E2E specs passed, also on a fresh server. | ADR-0020, `backend/apps/games/normalise.py`, `backend/apps/games/services.py`, `backend/apps/games/migrations/0004`–`0006`, `backend/tests/test_game_persistence.py`, `docs/api/API_CONTRACT.md` §3.3, `docs/database/SCHEMA.md` |
| 13 | The PGN parser rebuilt (ADR-0019). `split_games` delimits games itself, following comments, so a comment never closed spoils only its own game (F-13-1) and games are neither joined nor split (F-13-2). A python-chess visitor skips side lines unparsed, stops at 600 plies and 2,000 comments; worst 1 MB inputs went from up to 130 s to at most 0.2 s (F-13-4, R-22). 22 issue codes with values and translated messages (I18N-1, parser part; F-13-5): other variants refused by name, invalid FEN and illegal positions apart, null moves, unreadable tags, a file cut short, results contradicting the tag, the moves or the final position, side lines counted. Comments and annotation symbols read per move without other engines' evals; tags trimmed in the stored PGN (F-13-6). Seven fixture files, 37 games with hand-worked outcomes; an audit hook and a syntax-tree check prove no code runs. Tests reset the language around each test (it leaked from requests). Backend tests 421 → 477; E2E journey passed. | ADR-0019, `backend/apps/games/pgn.py`, `backend/tests/fixtures/pgn/`, `backend/tests/test_pgn_fixtures.py`, `docs/api/API_CONTRACT.md` §3.3 |
| 12 | Reproducible development and CI (ADR-0018). `scripts/check.sh` holds every check and CI runs it; `scripts/setup.sh` (dependencies, `.env` with a key of its own, services, migrations) and `scripts/dev.sh` (Django, two workers with beat, Vite in one terminal). `docker-compose.dev.yml`: PostgreSQL and Redis with the stack's images and health checks on 127.0.0.1:5433/6380; `scripts/dev-services.sh` picks Docker or the rootless runtime. Health checks for the three workers (`inspect ping` to their own node) and beat (a heartbeat file from `HeartbeatScheduler`); CI starts the whole stack with `--wait`. Every image names its registry (ECR Public mirror). Python and Node pinned in `.python-version` and `.nvmrc`. Backend licence gate (R-13). pytest fails on any warning (T-1 fixed at its cause). Found and fixed: beat never ran in development (F-12-1), the template's placeholder key ran production (F-12-2), an aborted render left FFmpeg's pipe open (F-12-3). Backend tests 360 → 420. A clean copy of the tree set itself up, passed the backend checks against the Docker services, ran `scripts/dev.sh`, and started the stack healthy. | ADR-0018, `docs/development.md`, `scripts/`, `docker-compose.dev.yml`, `.github/workflows/ci.yml`, `backend/tools/license_gate.py`, `backend/tests/test_infrastructure.py`, `backend/tests/test_license_gate.py` |
| 11 | The application shell built from SCREEN_MAP §2 (ADR-0017). `AppShell`: a top bar from 768 px (sections with `aria-current`, `EN \| RU`, the account menu with Settings, Appearance and Sign out), a bottom tab bar below it, and a studio bar below 640 px on the two studios with the replay controls at the bottom edge; CSS chooses the bar, so nothing jumps. `PublicShell`: one bar and a footer for the landing, sign-in, share pages and the gallery. The account keeps the interface language (`User.language`, migration 0003) and sign-up starts in the page's language. Field messages from the server follow the page's language: `LocaleMiddleware`, Django's and DRF's translations, ten of ChessLens's own in `backend/locale/ru` compiled by a tool of our own; `message` stays English. Notices with two live regions, page titles in the interface language, focus to the content after navigation, a delayed route loader, breadcrumbs. A sweep of 196 page, width and language combinations found 19 overflows (F-11-1), now 0; UI-1 and UI-1b closed. Sign-up now shows refused-password reasons (F-11-2). Frontend tests 1,800 → 1,908; backend 329 → 360; both E2E specs passed. | ADR-0017, `frontend/src/components/layout/`, `frontend/src/state/notifications.ts`, `frontend/src/components/ui/Toaster.tsx`, `frontend/src/components/ui/Breadcrumbs.tsx`, `backend/apps/users/migrations/0003_account_language.py`, `backend/locale/ru/LC_MESSAGES/django.po`, `backend/tools/compile_messages.py`, `backend/tests/test_translations.py` |
| 10 | The design system built from the tokens. A generator of our own writes Tailwind 4 theme variables for Graphite, Paper and System, the values JavaScript needs, the favicon set from one drawing of mark B, and the video renderer's palette; a test fails when a committed output drifts. Tailwind's default palette, type scale, radii and shadows are removed, and a guard test fails on any default or pre-Day-10 class, gradient, looping animation, eyebrow or hard-coded colour. Appearance (Graphite, Paper, System) per device, applied before the first paint; share pages follow the system. Geologica and Literata replace Inter and Fraunces. New primitives: fields, menu, tooltip, tabs, dialog, panel, layout, reticle, appearance switch, board theme preview; badge tones with fixed meanings. Every screen migrated; board decorations and charts drawn from board and chart roles (F-10-1: the Paper chart baseline was 2.67:1 on the dark fill, now 4.93:1). The video renderer reads the same palette (DUP-1). Header overflow at 768–1024 px removed (UI-1) and at 320–390 px on signed-in pages (UI-1b). Gallery at `/design` in both languages. Frontend tests 1,543 → 1,800; backend 325 → 329; E2E passed. | ADR-0016, `docs/design/DESIGN_SYSTEM.md`, `docs/design/tokens.json`, `frontend/tooling/tokens.ts`, `frontend/tooling/design-system.test.ts`, `frontend/src/components/ui/`, `frontend/src/lib/appearance.ts`, `frontend/src/pages/DesignSystemPage.tsx`, `backend/apps/video_rendering/palette.py` |
| 09 | The frontend foundation verified (Vite 8, strict TypeScript, lazy routes, route error element, API client, TanStack Query rules, one zustand store) and its gaps closed. Prettier formats the code and CI checks it. A typed message catalogue of our own (664 messages, no new dependency): a misspelt key, a missing value or a missing Russian plural form fails the typecheck, and `chesslens/no-ui-literals` fails a hard-coded string. Every screen moved to it, so the app works fully in Russian; Russian loads as its own 16.8 kB (gzip) chunk before the first paint. Numbers and dates through `Intl` in the reader's locale, evaluations keep the point. API errors are shown by code, never the server's English. Insights sentences are rebuilt from the numbers in the reader's language. The shell shows what part of the server is down, from `/api/health/ready/`. The build fails on an exposed `VITE_*` variable or a secret value in the bundle. Frontend tests 76 → 1,543 (1,329 per-message catalogue checks); the E2E journey passed. | ADR-0015, `docs/frontend/FOUNDATION.md`, `frontend/src/i18n/`, `frontend/tooling/eslint-plugin-chesslens.js`, `frontend/tooling/client-env-guard.ts`, `frontend/src/components/layout/ServiceStatus.tsx`, `frontend/.prettierrc.json` |
| 08 | The schema documented and tightened. `docs/database/SCHEMA.md` has a diagram generated from the models (a test fails on drift), ownership, deletion and retention, constraints, indexes, copied values with their reasons, measured sizes and the migration rules. BF-2 fixed: a video file is removed when its row goes, by any cascade, once the delete commits; the hourly purge removes older orphans. 25 check constraints, among them the evaluation invariants and "engine-checked only on finished text", which found a real bug on its first run: a re-queued explanation kept presenting its old text as checked. Indexes 63 → 45, tested so every foreign key leads an index and none repeats another. Seven cross-table ownership rules, with `manage.py check_ownership`. Migrations round-tripped in a throwaway database. PGN imports stored at 31% of their size. 39 new backend tests; E2E passed. | ADR-0014, `docs/database/SCHEMA.md`, `backend/tests/test_schema.py`, `backend/tools/schema_diagram.py`, `backend/apps/video_rendering/signals.py`, `backend/apps/common/integrity.py` |
| 07 | User access made real and tested. Password reset by email, optional (`EMAIL_URL`; 503 without it): a link valid once for one hour, token in the URL fragment, the same answer for every address, at most 3 emails an hour per address, plain-text EN/RU. Password change in Settings; a reset or change ends the other sessions. Rate limits no longer trust a client-chosen `X-Forwarded-For` (R-19), and 10 failures pause sign-in for an address for 15 minutes (R-20). A CSRF failure is JSON `csrf_failed` everywhere (API-4) and the SPA retries once with a fresh token. `__Host-sessionid` with Secure cookies; lower-case email as a DB constraint; a concurrent duplicate sign-up is a 400, not a 500. Every view fetches private objects with `owned_or_404`, and an access matrix checks every route in the contract: anonymous → 401, another user's identifiers → 404 with nothing changed. 117 new backend and 14 frontend tests; the recovery E2E passed against a real worker. | ADR-0013, `backend/apps/users/services.py`, `backend/apps/common/permissions.py`, `backend/tests/test_auth.py`, `backend/tests/test_access_control.py`, `frontend/src/pages/ForgotPasswordPage.tsx`, `frontend/src/pages/ResetPasswordPage.tsx`, `frontend/e2e/account.spec.ts` |
| 06 | The backend foundation verified (settings from the environment, health probes, error envelope, request-ID logging with secret redaction, CSRF/CORS, owner-scoped views) and its gaps closed: 401 with a challenge for "not signed in" everywhere (API-3), one shape for validation `details` (API-5), every list paginated with the SPA following pages (API-2), no API version in release 1 by decision (API-6). Production settings now refuse to load without `DJANGO_ALLOWED_HOSTS`. 18 new backend tests and 2 frontend tests; the E2E journey passed against a local stack. | ADR-0012, `backend/apps/common/authentication.py`, `backend/apps/common/api.py`, `backend/tests/test_api_conventions.py`, `backend/tests/test_settings_validation.py`, `frontend/src/lib/api.ts`, `docs/api/API_CONTRACT.md` |
| 05 | The four core screens (landing, game library, Analysis Studio in replay, a critical blunder) prototyped as CSS from the tokens with real Stockfish analyses, captured at 1440, 834 and 390 px in English and Russian, plus Paper at 1280 × 720 for projectors. The renderer fails on sideways scrolling at every breakpoint edge. The navigation model, the three-column Studio and the bottom sheets decided. Nine findings, among them the Paper timeline contrast (1.06:1) and the F shortcut that fails with a Russian keyboard layout. | `docs/design/SCREEN_MAP.md`, `docs/design/INTERACTION_SPEC.md`, ADR-0011, `docs/design/prototypes/`, `docs/design/tools/render-screens.mjs`, `docs/design/tools/export_analysis.py` |
| 04 | Visual direction "The Chess Observatory": signal-mint accent chosen on colour-vision margins; Graphite and Paper themes; Geologica, Literata and JetBrains Mono with Latin and Cyrillic checked in the font files; the lens reticle as the signature and the new mark; board, icon, chart and motion language. A tested tokens draft (57 stored checks). A reference board with five plates rendered from a real analysis. The piece licence traced to the author's own BSD-3 revisions. | `docs/design/DESIGN_DIRECTION.md`, `docs/design/REFERENCE_BOARD.md`, `docs/design/tokens.json` (then `tokens.draft.json`), `frontend/tooling/design-tokens.test.ts`, `PRODUCT.md`, ADR-0009, ADR-0010 |
| 03 | Product scope written from the code: 11 screens and 12 flows with purpose, data source, permissions and states; R1 versus later; an initial acceptance checklist. API contract for all 31 routes with resource shapes and an error catalogue, kept in sync by a test. Found API-1…API-6 and BF-2. | `docs/product/USER_FLOWS.md`, `docs/api/API_CONTRACT.md`, `backend/tests/test_api_contract.py` |
| 02 | Architecture documented (queues, storage abstraction, deployment assumptions, module map). Licensing decided (MIT plus a full third-party inventory). Risk register created. Browser licence notices and a copyleft build gate added. The pip-audit failure handled by a self-expiring exception. | `ARCHITECTURE.md`, `docs/licensing.md`, `docs/adr/0008-licensing-and-distribution.md`, `docs/RISK_REGISTER.md`, `LICENSE`, `frontend/tooling/third-party-licenses.ts`, `backend/tools/pip_audit_gate.py` |

## Existing implementation (before the roadmap; to be verified day by day)

* **Import:** PGN paste or upload, multi-game preview → select → commit, size, game and ply limits.
* **Analysis:**
  * Stockfish on the Celery `analysis` queue;
  * White-relative evaluations with separate mate scores;
  * classification and tactical motifs;
  * global position cache, real progress, cancellation, resume after a crash, stalled-job recovery.
* **Workspace:**
  * board, eval bar, synced evaluation graph, move list, engine lines;
  * key moments and a moment panel (played, best and reply views);
  * keyboard shortcuts, autoplay, exploration with live engine probes.
* **AI coach:**
  * engine-fact context, Pydantic schema, python-chess and engine validator, regeneration feedback;
  * deterministic fallback;
  * Anthropic and OpenAI-compatible providers with keys from the environment only;
  * the `ai` queue and three reader levels.
* **Video:**
  * deterministic scene planner, Pillow compositor, FFmpeg libx264 in 16:9, 9:16 and 1:1;
  * the `video` queue with real frame progress, cancellation, deduplication, per-user limits and a
    retention purge;
  * owner-only downloads with Range support.
* **Insights:** observations, patterns and trends behind statistical gates
  (see `docs/analytics-methodology.md`).
* **Sharing:** explicit, revocable `/s/<token>` links (144-bit tokens) with an allow-listed payload,
  name hiding, expiry and an optional video (see `docs/sharing.md`).
* **Operations:** environment guide (`docs/environment.md`), Docker Compose stack, CI covering backend,
  frontend and the Docker image build with a smoke test.

## In progress

Nothing. Day 16 is closed; Day 17 has not started.

## Blocked / decisions needed from the owner

* Q1 (distribution intent) and Q2 (BF-1) were answered on 2026-12-23. The answers are recorded in
  ADR-0008 and R-03.
* **Q3, publishing:** each day's commits are pushed to a `roadmap/…` branch and opened as a pull request, so CI runs on
  GitHub. A red check is fixed first; nothing is merged red. **The owner approves each merge (2027-01-02).** PR #6
  to #16 were merged without asking each time, under a standing approval the owner confirmed on 2026-12-30. They asked
  to approve #17 and #18 themselves and merged both; later pull requests are treated the same way until they say
  otherwise. The connection to GitHub from this machine is unreliable (refused or TLS resets at times), so pushes and API calls are retried. On 2026-12-31 GitHub was blocked for several hours (its
  names resolved to 127.0.0.1); Days 11 and 12 were pushed and merged once it could be reached again. When
  ECR Public refuses CI's image pulls with "Data limit exceeded" (a monthly quota per address), the failed
  job is run again.
* **Q4 and the design questions were decided on 2026-12-27** (the owner delegated them): mark B; the
  projector or shared screen is a supported setting, with a Paper pass at 1280×720 in the Day 49 audit;
  share pages follow the viewer's system theme. Reasons in `DESIGN_DIRECTION.md` §14.
* **Legal review (not blocking development):** LR-1…LR-5 in `docs/licensing.md`. The most visible is
  LR-2: which licence applies to the cburnett pieces, and what it means for exported videos. Day 04 found
  a clean source: the author's own 2007 revisions on Commons, under BSD-3-Clause (R-02).

## Bugs and known issues

| ID | Issue | Planned |
|---|---|---|
| BF-1 | Pillow 13.0.0 CVE-2026-137940 (ImageMath; not reachable in ChessLens; no fix released). **Handled on Day 02:** CI runs `tools/pip_audit_gate.py`, which accepts only this finding and fails once a fix ships (R-03). | Closes when Pillow ships a fix |
| UI-1 | **Closed on Day 11.** Day 10 removed the header overflow (268, 202 and 20 px at 768, 834 and 1024 px); Day 11 rebuilt the shell (ADR-0017). 0 px on 14 routes at 320–1440 px in English and Russian. | — |
| UI-1b | **Closed on Day 11:** the English landing header no longer overflows at 320 px (the public bar shows the mark alone below 640 px). The same sweep found 19 other overflows, mostly in Russian (F-11-1), all fixed. | Day 49 (audit) |
| UI-2 | At 1440×900, opening a key moment scrolls the board out of view. The Day 05 layout (ADR-0011) removes the cause: the moment panel has its own column | Day 34 / 36 |
| UI-3 | The F (flip) shortcut tests `event.key`, so it does nothing with a Russian keyboard layout. Found on Day 05 (F-05-2) | Day 28 |
| D-1/D-2 | **Partly fixed on Day 02:** `ARCHITECTURE.md` corrected, `docs/licensing.md` written, and the dangling `docs/testing.md` reference removed. Still missing: a consolidated `docs/security.md`. | Day 51 / 53 |
| BF-2 | **Fixed on Day 08 (ADR-0014).** Deleting a game used to leave its MP4 files in storage. Files now follow their rows on every cascade, and the hourly purge removes files orphaned before the fix (the local database had one, from 2026-12-16). | — |
| DUP-1 | **Colours resolved on Day 10:** the video renderer reads `palette.json`, generated from the tokens. Still different in videos: the fonts (Inter and Fraunces, no Cyrillic), the old ring mark in the frame, and the composition. | Day 44 |
| I18N-1 | **Partly fixed on Days 11 and 13:** field messages from the server (password rules, "email already in use", DRF's field messages) follow the page's language (ADR-0017), and so do PGN parser issues in the import preview and the commit's details (ADR-0019). Still English in a Russian interface: coach explanations and their difficulty reason, motif descriptions in a moment, featured-moment kinds in the video studio and the text inside a rendered video (ADR-0015). | Days 38–39 / 44 |
| F-14-x | **Fixed on Day 14** (ADR-0020): the same game imported again became a copy (F-14-1); tag columns in several forms, dates only from `Date`, invalid ECO codes stored (F-14-2); comments and NAGs dropped on save and the stored PGN unrelated to the move rows (F-14-3); the account E2E spec typed into the sign-in page while the reset page loaded, on every fresh server (F-14-5). | — |
| F-15-9 | The import page's texts and its check before sending use 1 MB and 50 games. A server configured with other limits still enforces its own and answers with a clear error, but the page names the defaults. | Day 53, with deployment |
| F-14-4 | An unknown player is stored as the English word "White" or "Black", so a Russian interface shows it in English. About fifteen places read the stored names (library, workspace, sharing, videos). | With I18N-1 (Days 38–39 / 44) |
| F-13-x | **Fixed on Day 13** (ADR-0019): an unclosed comment swallowed the following games (F-13-1); games joined or split by blank lines (F-13-2); side-line errors rejected games, unknown variants misreported, unreadable tags and cut files unreported (F-13-3); unbounded parse time, up to 130 s per 1 MB (F-13-4, R-22); English-only issues with an exception text (F-13-5); comments and symbols discarded (F-13-6). | — |
| R-21 | The shared engine cache (`PositionEvaluation`) never expires; about 730 bytes per distinct position (Day 08). | Day 25 |
| API-1 | Contract issue found on Day 03 (details in `docs/api/API_CONTRACT.md` §5): GET probes bypass the probe throttle (R-17). API-2, 3, 5 and 6 were resolved on Day 06 (ADR-0012), API-4 on Day 07 (ADR-0013). | Day 25 |
| R-16 | A job that is still *queued* when Redis restarts is never recovered (Redis runs without persistence; the reaper only handles *running* jobs). Found on Day 02. | Day 24 |
| T-1 | **Fixed on Day 12:** the 141 "No directory at backend/staticfiles/" warnings came from WhiteNoise indexing a folder tests never build; test settings now look files up per request. pytest now fails on any warning, which exposed F-12-3 (fixed). | — |
| F-12-x | **Fixed on Day 12** (ADR-0018): beat never ran in local development, so stuck jobs and expired files stayed (F-12-1); a `.env` copied from the template ran production with its public placeholder key (F-12-2); an aborted render left the worker's pipe to FFmpeg open (F-12-3). | — |
| — | Stockfish differs by environment: local 17.1, CI 16, Docker 15.1. Analysis works everywhere but classifications can differ slightly. | Day 18 |
| — | No live LLM call has been made (no API key in this environment); providers are tested with mocked clients | Day 37 / 38 |

## Test status (2026-12-31, Day 14 working tree)

`scripts/check.sh` runs all of the checks below except E2E; CI runs the same script.

* **Backend:**
  * 587/587 pytest (real PostgreSQL, Stockfish 17.1 and FFmpeg), and any warning fails the suite. It includes:
    * 36 persistence tests (Day 14): every importable fixture game stored through the API and reopened
      unchanged (moves, positions, clocks, comments, NAGs; `pgn` equal to the rows and read back to the
      same game); what does and does not make two games the same; the same file imported again; an
      identical pair in one file; the database refusing a copy and a lost race returning the first game
      (checked against removing the handling); other users' games neither found nor shown; the date table;
      the data migration on old games and old twins. Plus a sharing test (the owner's notes stay private)
      and four refused tag values in the schema tests;
    * 31 fixture tests for the PGN parser (Day 13): 37 games from seven files, each with its expected
      outcome, alone and inside its file; replay of every importable game; comments, clocks and dropped
      evals; every limit; side lines never parsed (python-chess's SAN calls counted); all 22 issue codes
      produced; messages in both languages; an audit hook that sees no code run, file opened or process
      started while parsing hostile content; the parser module's imports and calls; plus 14 older parser
      tests and 2 API tests for issues in both languages;
    * 31 tests for the configuration (Day 12): every long-running service has a health check, each worker
      pings its own node, beat's limit allows two missed passes, every image names its registry, the
      development services equal the stack's and listen on 127.0.0.1 only, the template, CI and services agree
      on addresses, CI runs the check script and nothing directly, no check is dropped from it, one Python
      and one Node version everywhere, the scripts parse, and beat's heartbeat; checked against two
      deliberate breakages (a worker pinging another node, an image without a registry);
    * 25 tests for the licence gate (Day 12), and one for the encoder's pipe (it fails without the fix);
    * 50 tests for the server's translations (27 from Day 11, one per new message from Day 13): field messages in Russian for `Accept-Language: ru`
      and English for any other language, an English `message` even for DRF's own errors, the compiled
      catalogue up to date, every marked message translated with the same placeholders and no unused
      entry, and the compiler's output read by Python's `gettext`; 4 for the account language;
    * 4 tests for the video palette (Day 10): `render.py` has no colour values, its colours are the
      Graphite tokens, a rendered frame uses them, and a missing or malformed colour is refused;
    * a render-twice SHA-256 determinism check of a real MP4;
    * 7 tests for the pip-audit gate;
    * 3 API-contract tests, checked against deliberate mutations of the contract;
    * 11 tests of the API conventions (401 on eight protected routes, CSRF stays 403, one `details`
      shape, every list paginated) and the production settings checks, one of them against the
      Dockerfile's build step (Day 06);
    * 34 authentication tests (CSRF answers, the sign-in pause, forged `X-Forwarded-For`, password reset
      and change, sessions ending) and an access matrix over every route in the contract's index
      (Day 07). Two of them were checked against deliberate breakage: a forgeable client address and an
      ownership helper that ignores the owner (16 failures);
    * 39 schema tests (Day 08): migrations applied, reversed and applied again in a throwaway database;
      foreign-key and repeated-index rules on the live schema; 25 refused values; cascades and files;
      the seven ownership rules; PGN compression; the diagram against the models. Checked against
      breakage: without the file-cleanup receiver 3 fail; an added repeated index and a dropped
      foreign-key index are each caught;
  * ruff and mypy (strict, 101 files) clean, migrations up to date, bandit (`apps config tools`) clean;
  * the licence gate: 56 runtime packages, 50 permissive and 6 reviewed (R-13);
  * the dependency audit gate passes, with one accepted finding (R-03).
* **Frontend:**
  * 1,921/1,921 vitest in 35 files. From Day 14: the import page with a game already in the library
    (unselected, badge, link, notices) and 12 catalogue checks for its messages. From Day 11: 21 for the shells (sections and `aria-current`, the frame
    before the session check, the account menu by pointer and keyboard, the studio bar, the public bar's
    buttons per page), the language switch and account language, page titles and focus; 7 for grouped menus,
    breadcrumbs and notices; 2 for sign-up; 1 for the request language. Most of the rest are per-message
    catalogue checks (same keys, placeholders and
    tags in both languages, `{count}` in every Russian plural form, nothing left untranslated). From
    Day 10: 10 for the token generator's outputs and icons, 17 for the design-system guard, 13 for the
    Appearance setting and its boot script, 15 for the keyboard and ARIA behaviour of the primitives, 4 for
    the gallery. The rest include 5 for the licence-notice tooling, 8 for the design tokens' contrast
    rules, 2 for `api.getAll` (Day 06), 14 for
    the CSRF retry, the reset-link parsing and the account screens (Day 07), and from Day 09: the
    translator, formatters, error mapping, language choice and provider, 21 for the lint rule, 8 for the
    client environment guard (three of them real builds), 10 for the health check and banner, and Russian
    renderings of the workspace captions, evaluations and Insights;
  * typecheck, lint, `format:check` and build clean;
  * `npm audit` (production, high) clean;
  * the build writes `third-party-licenses.txt` (35 packages, all permissive). Entry chunk 467.9 kB
    (148.1 kB gzip), CSS 60.2 kB (14.4 kB gzip), Russian 79.8 kB, the gallery 24.7 kB.
* **Clean environment (Day 12):** a copy of the tree without `.env`, `.runtime`, `node_modules` or `.venv`
  ran `scripts/setup.sh` (PostgreSQL and Redis from Docker, every migration, a new `.env`; run twice, the
  second run left `.env` alone), passed all 9 backend checks against the Docker services, ran `scripts/dev.sh`
  (everything up in about 6 s; Ctrl+C stopped the whole group in 3 s), and started the full stack with
  `--wait` in 15 s, every service healthy. With Redis stopped, the three workers turned unhealthy in about
  120 s and healthy again 30 s after it returned. The image could not be built here (ghcr.io and, at times,
  ECR unreachable), so that run used the image from 2026-12-23 (same runtime packages) with today's code
  mounted; CI builds the image.
* **E2E:** on Days 17 to 19 all four specs passed (`account`, `import`, `journey`, `library`). On Day 14 both specs passed (about 28 s), also right after a fresh start of the development
  server, where `account.spec.ts` had failed every time: it typed into the sign-in page while the lazily
  loaded reset page arrived (F-14-5); it now waits for that page. On Day 13 the journey passed (20.5 s) after its section links were taken from the main navigation
  (a race let "Games" match the breadcrumb too). On Day 11 both specs passed (25.8 s) on a local stack with email written to a folder; sign-out
  now goes through the account menu. On Day 10 the journey passed (19.8 s) and `account.spec.ts` was skipped (no `E2E_MAIL_DIR`);
  a 53 s MP4 rendered through the API used the new palette. On Day 09 the journey passed in 22.9 s.
  Both specs passed on Day 08 (27.8 s; on Day 07 in 32.1 s) against a local stack: Django, both Celery workers and the
  Vite dev server, because Docker's WSL integration was off. `account.spec.ts` (Day 07) reads the reset
  email the real worker wrote to a folder (`E2E_MAIL_DIR`), and is skipped, saying why, without one. On Day 02 it also passed against the Docker stack,
  which served `/third-party-licenses.txt` and the piece licence files. The journey:
  1. register, import, analyse;
  2. synced navigation;
  3. key moment, coach and level switch;
  4. live probe;
  5. MP4 render and download;
  6. claim a side, Insights;
  7. public share opened signed-out, then revoked.
* **CI:** PR #5 (Days 01–02) to PR #14 (Day 12) passed backend, frontend and docker, and were merged as
  `9597f12`, `5fb7eb5`, `1fcf19b`, `79c7409`, `9960201`, `ab57f34`, `91dbeef`, `4b5bd96`, `1e1229d` and
  `0e4a78a`. From PR #14 the docker job also starts the whole stack and waits until it is healthy.

## Environment

* WSL2 Ubuntu 26.04.1, Python 3.12.14 (uv 0.13.9), Node 22.22.1 (npm 9.2.0). jsdom 31.3 and
  `frontend/package.json` ask for Node 22.22.2 or later; npm warns, and the tests pass.
* **Docker 29.8.1 and Compose v5.5.1** (Docker Desktop). When the `docker` command is missing from WSL,
  Docker Desktop is not running, or its WSL integration is off (Settings → Resources → WSL integration).
  Its own DNS lost `public.ecr.aws` at times on Day 12, and Docker Hub could not be reached at all.
* Rootless local runtime in `.runtime/` (ADR-0007): PostgreSQL 18.3 on :5433, Redis 8.0.5 on :6380,
  Stockfish 17.1. FFmpeg n9.0.2 comes from `imageio-ffmpeg`.
* Playwright Chromium needs `LD_LIBRARY_PATH=$PWD/.runtime/root/usr/lib/x86_64-linux-gnu`
  (libnspr4, libnss3, libasound).

## Running locally

Full guide: [docs/development.md](docs/development.md).

1. Once: `scripts/setup.sh`.
2. Every day: `scripts/dev.sh` (services, new migrations, Django, the workers with beat, Vite), then open
   http://127.0.0.1:5173. The `EN | RU` switch is in the bar; the design system's gallery is at `/design`.
   In debug, reset emails are printed to the `main` worker's log. For the account E2E, run with
   `EMAIL_URL=filemail:////absolute/folder` and run Playwright with `E2E_MAIL_DIR=/absolute/folder`.
3. Before pushing: `scripts/check.sh`.
4. The full stack: `docker compose up --build --wait`, then
   `E2E_BASE_URL=http://127.0.0.1:8000 npx playwright test` in `frontend/`.
5. After changing `docs/design/tokens.json`, run `npm run tokens` in `frontend/` and commit the generated
   files.

## Next task

**Day 20 — Evaluation normalization.** Goal: eliminate side-perspective mistakes.
* Tasks: one canonical stored perspective (White's, for the graph); conversions for the side to move and the mover;
  centipawn and mate scores kept apart; tests with known positions.
* Known inputs: `apps/chess_analysis/domain/evaluation.py` already stores White's view; check that against every place
  that reads an evaluation, in the backend, the browser and the video renderer.
* Acceptance: White's and Black's moves are converted consistently; no code treats a mate as an ordinary number.

# ChessLens — Implementation Plan (54-day roadmap)

**Product:** ChessLens — *See beyond the moves.*
**Plan type:** 54 focused development days, executed sequentially.
**Target:** a polished, reliable, performant AI-powered chess analysis platform, not a collection of
mock screens.

This file holds the roadmap itself (§0–§8 below, as adopted on 2026-12-23) and its live status.
The previous 10-phase plan is in git history (`git show 85075a1:IMPLEMENTATION_PLAN.md`).
The current position is always in [PROJECT_STATE.md](PROJECT_STATE.md), and what happened each day is
in [DAY_LOG.md](DAY_LOG.md).

## Status

Status: **DONE** means the acceptance criteria are verified, tests pass, docs are updated and the commit
exists. **PARTIAL** means work started but the criteria are not met. **TODO** means not started under this
roadmap.

Baseline coverage, from the [Day 01 audit](docs/audits/BASELINE_AUDIT.md), describes how much of the day
the existing code already covers. It is a starting point, not a verdict:
* **E (existing):** an implementation exists; verify the acceptance criteria on the day.
* **P (partial):** an implementation exists with known gaps (listed).
* **G (gap):** little or nothing exists.

| Day | Title | Status | Baseline | Known gaps / notes from the audit |
|---|---|---|---|---|
| 01 | Repository and environment audit | **DONE** | — | Baseline recorded; BF-1 (Pillow advisory) open |
| 02 | Architecture, risk register, licensing gate | **DONE** | — | MIT `LICENSE`; `docs/licensing.md` (every component with source and licence; LR-1…LR-5 open for review); ADR-0008; `docs/RISK_REGISTER.md` (R-01…R-16); `ARCHITECTURE.md` corrected and extended; browser licence notices with a copyleft build gate; BF-1 handled by a self-expiring pip-audit gate |
| 03 | Product scope, flows and API contract | **DONE** | — | `docs/product/USER_FLOWS.md` (11 screens, 12 flows, permissions, R1 vs later, acceptance checklist); `docs/api/API_CONTRACT.md` (31 routes, error catalogue) kept in sync by `tests/test_api_contract.py`; found API-1…API-6 and BF-2 |
| 04 | Design research and visual direction | **DONE** | — | `docs/design/DESIGN_DIRECTION.md` (the Chess Observatory: mint accent, Graphite and Paper themes, Geologica / Literata / JetBrains Mono with Cyrillic checked in the font files, the lens reticle); `REFERENCE_BOARD.md` with 5 plates rendered from real analysis data; `tokens.draft.json` (now `tokens.json`) with 57 stored checks enforced by `frontend/tooling/design-tokens.test.ts`; `PRODUCT.md`; ADR-0009 (EN + RU) and ADR-0010. Owner decisions: coaches are a primary audience; EN + RU in R1; a new logo |
| 05 | Wireframes and high-fidelity design gate | **DONE** | — | `docs/design/SCREEN_MAP.md`, `docs/design/INTERACTION_SPEC.md`, ADR-0011: the four core screens as CSS prototypes from the tokens with real analyses, 21 captures (EN and RU, 1440 / 834 / 390, Paper at 1280 × 720), an overflow guard at every breakpoint edge; navigation model, three-column Studio, bottom sheets; findings F-05-1…9 |
| 06 | Backend foundation | **DONE** | — | Foundation verified (settings from the environment, health probes, error envelope, request-ID logging with redaction, CSRF/CORS, owner scoping). ADR-0012: 401 with a challenge everywhere (API-3), one `details` shape (API-5), every list paginated (API-2), no path version in R1 (API-6). Production settings require `DJANGO_ALLOWED_HOSTS`. 18 backend and 2 frontend tests; E2E passed |
| 07 | User identity and authentication | **DONE** | — | ADR-0013: password reset by email (optional `EMAIL_URL`, one-hour single-use link in the fragment, one answer for every address), password change, a per-account sign-in pause, rate limits no longer keyed on a forgeable `X-Forwarded-For` (R-19), `csrf_failed` as JSON everywhere (API-4) with one SPA retry, `__Host-sessionid`, lower-case email as a DB constraint. `owned_or_404` in every view; an access matrix over every contract route. 117 backend and 14 frontend tests; recovery E2E on the real stack |
| 08 | Core database schema | **DONE** | — | `docs/database/SCHEMA.md` with a diagram generated from the models (drift-tested); ADR-0014. BF-2 fixed: files follow rows on every cascade, after commit, and the purge removes older orphans. 25 check constraints (statuses, enums, evaluation invariants, "engine-checked" only on finished text: it found a real bug), indexes 63 → 45 with FK-coverage and no-repeat rules tested, `check_ownership` for 7 cross-table rules, migrations round-tripped in a throwaway database, PGN compression measured. 39 backend tests; E2E passed |
| 09 | Frontend foundation | **DONE** | — | `docs/frontend/FOUNDATION.md`; ADR-0015. Prettier enforced in CI. Typed EN/RU catalogue of our own (664 messages, no new dependency): a missing key or Russian plural form fails the typecheck, `chesslens/no-ui-literals` fails a hard-coded string, Russian loads as its own chunk. Every screen migrated; numbers and dates through `Intl` (evaluations keep the point); API errors shown by code; Insights sentences rebuilt in the reader's language. Shell banner from `/api/health/ready/`. The build refuses exposed `VITE_*` variables and scans the bundle for secret values. Frontend tests 76 → 1,543 (1,329 per-message checks); E2E passed |
| 10 | Design system implementation | **DONE** | — | `docs/design/DESIGN_SYSTEM.md`; ADR-0016; gallery at `/design`. `docs/design/tokens.json` (renamed from the draft) generates Tailwind theme variables for Graphite, Paper and System, JS values, the favicon set from mark B and the video palette (DUP-1), with a drift test. Tailwind defaults removed and a guard test against old classes. Appearance setting per device; Geologica and Literata; `.eyebrow` and glyph icons gone; `type.lead`, `type.wordmark`, `layout.studio-moves`. New primitives (fields, menu, tooltip, tabs, dialog, panel, layout, reticle, board theme preview), every screen migrated, board and chart roles (F-10-1). UI-1 removed. Frontend tests 1,543 → 1,800, backend 325 → 329; E2E passed |
| 11 | Application shell and navigation | **DONE** | — | ADR-0017. `AppShell` (top bar ≥ 768 px, bottom tab bar below, studio bar below 640 px on the studios, chosen by CSS) and `PublicShell` (public bar and footer). Account menu with Appearance; `EN \| RU` on every screen, saved on the account (`User.language`, migration 0003); field messages from the server in the page's language (`Accept-Language`, `backend/locale/ru`, own `.mo` compiler). Notices, route titles and focus, delayed route loader, breadcrumbs, containers. UI-1 and UI-1b closed: 0 of 196 overflow measurements (F-11-1). Sign-up password rules shown at the field (F-11-2). Frontend tests 1,800 → 1,908, backend 329 → 360; both E2E specs passed |
| 12 | Local infrastructure and CI | **DONE** | — | ADR-0018, `docs/development.md`. `scripts/check.sh` holds every check and CI runs it; `scripts/setup.sh` and `scripts/dev.sh` (the app in one terminal, beat in the main worker: F-12-1). `docker-compose.dev.yml` (PostgreSQL and Redis, Docker or the rootless runtime through `scripts/dev-services.sh`); CI's backend job starts them the same way. Health checks for every worker and beat; CI starts the stack with `--wait`. Images from a named registry. Python and Node pinned. Licence gate (R-13). Warnings fail pytest (T-1). Placeholder keys refused in production (F-12-2); encoder pipe closed on abort (F-12-3). Backend tests 360 → 420; a clean copy set itself up and passed |
| 13 | PGN parser service | **DONE** | — | ADR-0019. Games split before python-chess reads them (an unclosed comment spoils only its game; games never joined or split: F-13-1, F-13-2). Side lines skipped unparsed; 600 plies and 2,000 comments read at most; worst 1 MB input 130 s → 0.2 s (F-13-4, R-22). 22 issue codes with values and messages in the request's language (I18N-1 parser part). Other variants refused by name, results checked against the moves and the final position, comments and annotation symbols read. 37 fixture games with hand-worked outcomes; no code runs (audit hook, syntax-tree check). Backend tests 421 → 477 |
| 14 | Game persistence and import API | **DONE** | — | ADR-0020. Each game once per user: a fingerprint of the starting position, moves and identifying tags, unique per owner, so a file imported again returns the saved games (`results[].created`) and the preview marks them `in_library` (F-14-1); a lost race returns the first game. Tags in one form (`normalise.game_tags`: "unknown" as `""`, `YYYY.MM.DD` dates, valid ECO only; F-14-2), checked by the database. Comments and NAGs stored with the moves, private to the owner (F-14-3); `pgn` written from the stored rows. Migrations 0004–0006 convert existing games without deleting any. Import page: "In your library" badge and notices. Account E2E race fixed (F-14-5). Backend tests 477 → 518; frontend 1,908 → 1,921 |
| 15 | Import experience | **DONE** | E | A file dropped anywhere on the page is read, one at a time (F-15-2); the file being read is named; Try again and Read it again resend the same PGN (F-15-6); select all new games; a notice when nothing is importable; focus follows the result (F-15-5); the import bar clears the phone's tab bar (F-15-1); a failed automatic analysis is reported (F-15-4). One panel of rows instead of cards. New `e2e/import.spec.ts`. Frontend tests 1,921 → 1,952. Also: development tooling registry and policy |
| 16 | Game library and history | **DONE** | P | ADR-0021. Filters by result and date, where a partly known date matches any day it can be; search also by the game's own name; the address keeps them all. `Game.title` (migration 0007) is the rename rule: the PGN tags and fingerprint stay. The table of SCREEN_MAP §5 at every width, errors per row, Analyse from the list, a dialog before deleting. Rename did not exist before, contrary to the audit. Backend tests 518 → 537. New `e2e/library.spec.ts` |
| 17 | PGN end-to-end quality gate | **DONE** | P | F-17-1: a move python-chess could not read was skipped or misread (`Кf3` became the pawn move `f3`) and the wrong game was saved; now `invalid_notation` (ADR-0019, updated). Castling, en passant, promotion, checkmate, stalemate and invalid moves are followed from the upload to the saved game in `tests/test_import_regressions.py`. E2E: sign in, upload, choose games, open them, import the file again. Backend tests 537 → 547 |
| 18 | Stockfish integration decision and engine runner | **DONE** | P | ADR-0022. Distribution packages; 17.1 in development and in the image (moved to Debian 13, version held), 16 in CI as the oldest supported. The runner refuses a missing, silent, foreign or too old engine and a resource setting it cannot take, each with its own reason; a frozen engine no longer outlives `close()` (F-18-1). Readiness starts the engine, at most once an hour while it works. `manage.py check_engine`. Backend tests 547 → 572 |
| 19 | UCI protocol and bounded execution | **DONE** | P | ADR-0023. `ENGINE_MAX_PROCESSES` sizes the analysis worker and limits the engines themselves, each holding a locked slot while it exists. On Linux an engine has a memory limit and the kernel ends it with its worker, even when frozen (F-19-1); a search cut off by a time limit stops at once (F-19-2); a process that forgets its engine still exits (R-12 closed). Tested with real Celery workers that are restarted, killed and timed out. Backend tests 572 → 587 |
| 20 | Evaluation normalization | TODO | E | |
| 21 | Terminal positions and edge cases | TODO | E | |
| 22 | Per-move analysis and principal variations | TODO | E | |
| 23 | Mistake classification methodology | TODO | E | Methodology at `docs/chess-evaluation-methodology.md` |
| 24 | Async analysis jobs | TODO | P | No correlation IDs in tasks |
| 25 | Cache, deduplication and resource protection | TODO | P | No per-user cap on concurrent analyses; no timing metrics; probe throttle bypassed via GET (API-1, R-17) |
| 26 | Chess analysis regression suite | TODO | P | Many tests; no analysis test report |
| 27 | Chessboard foundation | TODO | P | react-chessboard and cburnett. Decided on Day 04: replace the Lichess-provenance pieces with the author's 2007 Commons revisions under BSD-3-Clause (or an original set) and close LR-2; coordinate rails outside the board; board tokens; the reticle (DESIGN_DIRECTION §6–7) |
| 28 | Move navigation and keyboard support | TODO | E | Shortcuts per INTERACTION_SPEC §2; letter keys must use `event.code`, F fails with a Russian layout today (UI-3, F-05-2); live region (§12) |
| 29 | Playback and speed controls | TODO | E | |
| 30 | Move list and notation detail | TODO | E | |
| 31 | Evaluation timeline | TODO | E | Rework to DESIGN_DIRECTION §9: error marks only, reticle cursor, ply ruler, phase band, table view; Paper colours (F-05-1); "#" for mate on the board (F-05-4) |
| 32 | Board/timeline synchronization | TODO | E | |
| 33 | Engine variations | TODO | E | |
| 34 | Responsive Analysis Studio | TODO | P | The board is not a persistent anchor at 1440×900 (UI-2); tablet overflow. Build SCREEN_MAP §6 and ADR-0011: three columns ≥ 1280 px, tabbed rail below, bottom sheet on phones (INTERACTION_SPEC §7) |
| 35 | Tactical annotation foundation | TODO | E | |
| 36 | Mistake investigation interface | TODO | P | Moment panel exists; verify against the Played / Best move / Consequence specification. Target: SCREEN_MAP §7 and INTERACTION_SPEC §9 (Esc, Enter, focus, the one authored motion) |
| 37 | LLM provider abstraction | TODO | E | No live provider call yet (no key) |
| 38 | Grounded AI explanation pipeline | TODO | E | Explanations and fallback templates in the user's language (ADR-0009) |
| 39 | AI Coach user experience | TODO | E | Literata for prose; Russian copy (ADR-0009) |
| 40 | Analytics definitions and aggregation | TODO | E | Methodology at `docs/analytics-methodology.md` |
| 41 | Player improvement dashboard | TODO | E | Chart rules in DESIGN_DIRECTION §9 |
| 42 | Public sharing and access controls | TODO | E | Merged 2026-12-20 |
| 43 | Rendering technology proof of concept | TODO | P | ADR-0004 exists; no benchmark notes; Remotion not evaluated |
| 44 | Video composition system | TODO | E | The renderer reads the token colours since Day 10 (DUP-1); fonts with Cyrillic replace Inter and Fraunces; the new mark in the frame; new pieces (ADR-0009, ADR-0010) |
| 45 | Animated chessboard scenes | TODO | E | |
| 46 | Timeline, evaluation and explanations in video | TODO | E | |
| 47 | Background video rendering jobs | TODO | E | |
| 48 | Export presets and downloads | TODO | E | Narration not implemented (optional) |
| 49 | Full visual and responsive audit | TODO | G | Both themes and both languages; a Paper pass at 1280×720 for projection (`DESIGN_DIRECTION.md` §14) |
| 50 | Frontend and backend performance audit | TODO | G | Entry chunk 444.3 kB (141.0 kB gzip) after Day 10 (431.2 kB after Day 09, 383.8 kB before); CSS 57.6 kB; Russian is a separate 75.8 kB chunk; no Web Vitals measured |
| 51 | Security and privacy review | TODO | P | Audits run in CI; no review document; BF-1 |
| 52 | Complete user-journey E2E | TODO | P | Journey E2E covers most of it; no QA report. Run the journey in English and Russian |
| 53 | Documentation, deployment and operations | TODO | P | Missing security, testing, licensing, API and deployment documents |
| 54 | Release candidate and final project state | TODO | G | |

## Executing the roadmap against the existing codebase

* **The existing code is the source of truth (roadmap §0).** A day whose deliverable already exists means:
  1. read the code and tests;
  2. verify every acceptance criterion with evidence (tests, screenshots, measurements);
  3. close the gaps;
  4. document;
  5. commit.

  Working code is not rewritten without a measured reason and an ADR.
* **Document locations.** Where the roadmap names a file that already exists under another name, the
  existing file is kept and the mapping is recorded here:

  | Roadmap name | Existing file |
  |---|---|
  | `docs/adr/ADR-NNN-*.md` | `docs/adr/NNNN-*.md`; numbering continues from the highest existing number (0010 after Day 04) |
  | `docs/analysis/CLASSIFICATION_METHODOLOGY.md` | `docs/chess-evaluation-methodology.md` |
  | `docs/analysis/PLAYER_METRICS.md` | `docs/analytics-methodology.md` |
  | ADR-001 architecture | ADR-0001 (dated update 2026-12-23) plus `ARCHITECTURE.md` |
  | ADR-002 licensing and distribution | ADR-0008 |
  | ADR-003 Stockfish runtime | ADR-0022 |
  | ADR-004 video rendering engine | ADR-0004 |
* **Commits.** Every day's commits use the convention `day-NN: type(scope): summary`, for example
  `day-01: chore: audit repository and record baseline`. A day has one or two commits, three at most
  (owner, 2027-01-02; `docs/development.md`, "Commits and pull requests").

---

## 0. How to use this plan

- A "day" means one focused engineering work unit, not a calendar promise. If a day's acceptance criteria are not met, continue that day; do not silently move on or mark it complete.
- The plan is intentionally staged. The chess rules and engine pipeline must be trustworthy before AI explanations and video production are layered on top.
- Use the existing repository and its actual architecture as the source of truth. Do not recreate a working project merely to match this document.
- Keep the implementation as a modular Django application plus a React/TypeScript frontend unless an evidence-based ADR justifies a change. Avoid premature microservices.
- "Complete" means tested, usable, documented and visually inspected. A button connected to a placeholder is not a completed feature.

## 1. Product outcome

A user should be able to:

1. Sign up and sign in.
2. Import a real PGN file or paste PGN text, including a file containing multiple games.
3. Select a game and run a real Stockfish analysis asynchronously.
4. Replay the game on an interactive chessboard.
5. Navigate between moves, variations, the evaluation graph and critical moments without losing synchronization.
6. Open a mistake, compare the played move with the engine recommendation and explore legal continuations.
7. Read an AI coaching explanation grounded in validated engine output, with a deterministic fallback when the LLM is unavailable.
8. View honest personal analytics based on stored games.
9. Generate and download a real MP4 analysis video.
10. Share a game only through an explicit public share action.

## 2. Product and visual identity

### Creative direction: "The Chess Observatory"

Build ChessLens as a premium analysis studio: part chess broadcast control room, part editorial data instrument. It should feel precise, quiet, intelligent and unmistakably chess-focused—not like a generic admin dashboard or a clone of a popular chess site.

### Visual principles

- Main interface: deep graphite / ink surfaces, warm paper-like light surfaces where useful, restrained off-white typography.
- One signature accent (muted electric-lime or cool mint) for active analysis and engine recommendations. Use amber for warnings and restrained coral for blunders; do not make every metric a different bright color.
- Board: custom, carefully tuned light/dark square pair with distinctive but highly readable pieces. Board coordinates and move highlights must remain legible.
- Typography: a confident contemporary sans for interface text, a compact monospaced face for evaluations/FEN/move metadata, and an optional restrained editorial display face for marketing headings. Verify font licenses and full Latin/Cyrillic coverage before adoption.
- Brand mark: a minimal "lens + board coordinate" concept, not a generic AI sparkle or random knight silhouette. Keep the wordmark and mark usable at favicon size.
- Surfaces: fine separators, restrained depth, purposeful spacing, limited radii. Avoid piles of glass cards, excessive gradients, noisy particles and decorative 3D.

### Signature layout

- Landing page: editorial hero with a real interactive sample position, a short product promise and an elegant "inspect a mistake" interaction. Do not rely on a giant gradient headline alone.
- Dashboard: recent games and clear next actions, with a compact improvement snapshot—not a wall of generic metric cards.
- Analysis Studio: the chessboard is the visual anchor; the move rail, engine panel and coach panel are subordinate but easy to reach. The evaluation timeline runs as a synchronized instrument, not a decorative chart.
- Mistake investigation: a clear "Played / Best move / Consequence" comparison with legal continuation playback.
- Video workspace: a preview-led composition editor with real render progress and truthful export states.

### Motion language

- Piece movement: short, smooth and precise; the move itself must stay readable.
- Timeline: an active-position cursor and subtle transitions when the selected move changes.
- Mistake event: one restrained emphasis, not continuous shaking or pulsing.
- Panels: short opacity/position transitions; avoid animating large layout regions on every state update.
- Respect prefers-reduced-motion. Never let animation delay navigation, drag, selection or playback controls.

### Visual quality gate

Before implementing all screens, approve these four high-fidelity views: landing page, dashboard, analysis workspace, mistake investigation. Capture screenshots at desktop, tablet and mobile widths. Do not use visual polish as an excuse to postpone functional chess logic.

## 3. Architecture baseline

### Backend

- Django + Django REST Framework.
- PostgreSQL as persistent source of truth.
- Redis for Celery broker/cache where appropriate.
- Celery workers separated by queue: analysis and video; configure bounded concurrency.
- python-chess for PGN, board state and UCI integration only after documenting its GPL licensing implications.
- Stockfish as an isolated UCI engine process, never executed inside a normal HTTP request.
- Pydantic (or equivalent strict schema validation) for structured AI output.
- Object storage abstraction for exported videos; local filesystem for development only.

### Frontend

- React + TypeScript + Vite.
- Strict TypeScript; route-level code splitting.
- A maintained React chessboard component or a custom board only if a documented limitation requires it.
- A charting approach that supports a fast, interactive evaluation timeline. Lazy-load heavier visualization code.
- A single state strategy: server state (for example, TanStack Query) separated from transient replay/UI state (for example, Zustand or local state). Do not add state libraries without need.
- Motion library only for meaningful interactions; CSS transitions for simple states.

### High-level modules

- apps/users
- apps/games
- apps/chess_analysis
- apps/ai_coach
- apps/video_rendering
- apps/sharing
- apps/common

Adapt names to the real repository rather than forcing a rewrite.

### Core entities to consider

- User
- Game
- GameMove (or reconstructible move data)
- AnalysisRun
- PositionEvaluation
- MoveAnalysis
- PrincipalVariation
- TacticalAnnotation
- CoachExplanation
- VideoRender
- ShareLink

Do not persist redundant copies of derivable data without a reason. Store engine version, analysis settings and prompt/schema versions so results can be explained and reproduced.

## 4. Performance and reliability rules

1. Never run Stockfish analysis or video rendering in the request-response path.
2. Use bounded worker concurrency, per-user quotas, timeouts, process cleanup and cancellation.
3. Cache analysis by normalized position + engine version + relevant analysis configuration. Do not reuse a result when settings that affect the result differ.
4. Deduplicate equivalent queued work and make Celery tasks idempotent.
5. Keep the UI responsive while jobs run. Show real queue/progress/status values; do not invent percentages.
6. Use route-level lazy loading and split video/charts from the initial app bundle.
7. Avoid re-rendering the entire move list or board on every evaluation update. Profile before adding memoization everywhere.
8. Virtualize very long move lists only if measurements show it is needed.
9. Keep chart updates and playback controls smooth; throttle high-frequency pointer updates.
10. Use pagination for game history and bounded PGN/file/ply limits.
11. Add structured logs and request/task correlation IDs. Never log secrets or private PGN content unnecessarily.
12. Measure performance in a repeatable environment. Proposed web targets: LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1 on a representative mobile test profile; normal non-analysis API endpoints should be measured separately from expensive jobs. Revise budgets only with evidence and an ADR.

## 5. Git and documentation workflow — CAIPO-style

### Repository safety

- Inspect Git before any change. If the repo already has history, preserve it. Never run git init over an existing repository, rewrite history, reset hard, or delete existing branches.
- Keep main as the stable integration branch for a solo workflow. Use short feature branches only when a task is large enough to benefit from isolation.
- Do not push to a remote unless one is configured and the user has asked for or approved pushing.
- Never commit .env, API keys, passwords, tokens, local databases, private PGNs, uploaded user files, generated videos, model weights, node_modules, virtual environments or unlicensed engine binaries.
- Stage explicit files. Do not blindly git add ..

### Required project documents

Maintain these documents as living project artifacts:

- README.md — setup and user-facing project overview.
- PROJECT_STATE.md — the single current status source: completed, in progress, blocked, bugs, test status and next task.
- IMPLEMENTATION_PLAN.md — this roadmap, updated when scope or sequence changes.
- DAY_LOG.md or docs/progress/DAY-XX.md — what changed each day, tests, screenshots and remaining work.
- ARCHITECTURE.md — system boundaries and data flow.
- CHANGELOG.md — meaningful product changes.
- docs/adr/ADR-NNN-*.md — significant technical decisions with context, alternatives, decision and consequences.
- docs/quality/ — test strategy, performance baselines, accessibility and release checklists.
- If using a generated project_dump.txt for Claude context, regenerate it at defined checkpoints and label its timestamp/commit. It is a snapshot, not a substitute for reading the actual repository.

### Daily execution protocol

At the beginning of every day:

1. Read PROJECT_STATE.md, the current day log and relevant ADRs.
2. Run git status --short and inspect the latest commits.
3. Confirm the previous day's acceptance criteria and test state.
4. State the objective and a small task checklist.

During the day:

5. Inspect before editing. Make the smallest coherent changes.
6. Do not silently change architectural choices; record meaningful changes in an ADR.
7. Run focused tests after each relevant change.
8. Keep UI work visually inspected with screenshots where browser tooling works.

At the end of every day:

9. Run all relevant tests, formatting, linting, type checks and build checks.
10. Inspect the diff and check for secrets, accidental files and unrelated edits.
11. Update PROJECT_STATE.md, DAY_LOG.md, CHANGELOG.md when appropriate and the roadmap checkboxes.
12. Commit only the completed, tested increment, as one commit where possible and three at most for the day.
13. Verify the commit with git status --short and git log -1 --oneline.
14. Report the commit hash, files changed, tests run, known gaps and next day.

### Commit convention

Make one or two commits per day, and never more than three without the owner's explicit approval. Each is a finished unit with its code, tests and documentation; the full rules are in `docs/development.md`, "Commits and pull requests". Include the day number in every project implementation commit:

- day-01: chore: audit repository and record baseline
- day-02: docs: define architecture and licensing decisions
- day-13: feat(pgn): parse and validate uploaded games
- day-20: feat(engine): normalize evaluations by side to move
- day-31: feat(replay): synchronize board and evaluation timeline
- day-46: feat(video): render animated chessboard scenes
- day-54: test(release): verify complete analysis-to-video workflow

Use Conventional Commit types (feat, fix, test, docs, refactor, perf, chore, build, security). Do not create an empty commit just to satisfy a date. If the day is incomplete, mark it PARTIAL and continue; do not claim success. Never amend an earlier day's commit merely to hide history; make a corrective commit.

### Completion rule

A day is DONE only when its acceptance criteria are met, relevant tests pass, documentation is updated and the commit exists. A test failure must be reported honestly; do not lower coverage thresholds or weaken tests just to obtain a green result.

## 6. Daily roadmap

### PHASE 0 — Discovery, architecture and product definition

#### Day 01 — Repository and environment audit
- **Goal:** Establish the real starting point.
- **Tasks:** inspect repository tree, Git history/status, Python/Node versions, dependency manifests, current Django/React structure, tests, Docker, Redis/Celery, Stockfish availability, existing UI, Claude instructions and MCP connections. Run baseline checks without changing behavior. Identify missing and duplicated code/configuration.
- **Deliverables:** PROJECT_STATE.md, docs/audits/BASELINE_AUDIT.md, baseline test/build report.
- **Acceptance:** the current app can be described accurately; no existing user work was overwritten; baseline failures are listed with evidence.
- **Commit:** day-01: chore: audit repository and record baseline.

#### Day 02 — Architecture, risk register and licensing gate
- **Goal:** Decide the major boundaries before coding.
- **Tasks:** document Django monolith + React frontend + PostgreSQL + Redis/Celery; define analysis/video queues; decide file storage abstraction; map domain modules; record deployment assumptions. Review licenses for Stockfish, python-chess, chessboard packages, fonts, charting/animation dependencies, FFmpeg build options and Remotion. Flag GPL obligations before distributing binaries or a closed-source product. Confirm whether the product is portfolio-only, open-source or intended for commercial distribution.
- **Deliverables:** ARCHITECTURE.md, docs/RISK_REGISTER.md, ADR-001-architecture.md, ADR-002-licensing-and-distribution.md.
- **Acceptance:** every major dependency has a source and license recorded; unresolved legal questions are explicitly marked for review, not guessed.
- **Commit:** day-02: docs: define architecture and licensing decisions.

#### Day 03 — Product scope, flows and API contract
- **Goal:** Turn the vision into implementable workflows.
- **Tasks:** map sign-up, import, multiple-game selection, analysis, replay, mistake investigation, coach, history, analytics, sharing and video export. Define user stories, permissions, loading/error/empty states and core API resource shapes. Mark Phase 1 features versus later enhancements.
- **Deliverables:** docs/product/USER_FLOWS.md, docs/api/API_CONTRACT.md, initial acceptance checklist.
- **Acceptance:** no core screen exists without a defined user purpose and data source; all external credentials are explicitly optional/configurable.
- **Commit:** day-03: docs: define product flows and API contracts.

#### Day 04 — Design research and visual direction
- **Goal:** Establish the unique ChessLens identity before building screens.
- **Tasks:** research a small number of high-quality chess, editorial data-viz and professional SaaS references; extract patterns, do not copy layouts. Define "The Chess Observatory" art direction, color roles, typography candidates, grid, spacing, density, board palette, piece style, icon language, chart language and motion principles. Check font licensing and script coverage.
- **Deliverables:** docs/design/DESIGN_DIRECTION.md, reference board, first tokens draft.
- **Acceptance:** the visual concept is specific enough to distinguish ChessLens from generic dashboards; colors and typography have semantic roles.
- **Commit:** day-04: docs(design): establish ChessLens visual direction.

#### Day 05 — Wireframes and high-fidelity design gate
- **Goal:** Validate the four most important screens.
- **Tasks:** produce desktop/tablet/mobile layouts for landing, dashboard, analysis workspace and mistake investigation. Define exact hierarchy and panel behavior. Prototype a game replay state and a critical blunder state. Review keyboard and reduced-motion behavior.
- **Deliverables:** docs/design/SCREEN_MAP.md, approved reference screenshots/prototypes, docs/design/INTERACTION_SPEC.md.
- **Acceptance:** the board is the analysis screen's visual anchor; no generic grid of oversized cards; mobile navigation and panel collapse are defined.
- **Commit:** day-05: docs(design): approve core ChessLens screen layouts.

### PHASE 1 — Project foundation and application shell

#### Day 06 — Backend foundation
- **Goal:** Establish a clean Django foundation.
- **Tasks:** configure settings by environment, app boundaries, API versioning, health endpoints, logging, exception handling, CORS/CSRF policy, environment validation and database configuration. Add type hints and a consistent service layer pattern.
- **Deliverables:** runnable backend, health endpoint, initial backend tests.
- **Acceptance:** backend starts from documented instructions; secrets are not hardcoded; health checks do not expose sensitive information.
- **Commit:** day-06: feat(backend): establish Django API foundation.

#### Day 07 — User identity and authentication
- **Goal:** Implement real user access control.
- **Tasks:** user model strategy, registration, login/logout, password reset flow, profile basics, permission helpers, secure cookie/token decision, rate limits and tests. Avoid building social auth until a provider is selected and credentials exist.
- **Deliverables:** working auth API and tests.
- **Acceptance:** anonymous users cannot access private games; user A cannot read or mutate user B's resources; auth failures are handled safely.
- **Commit:** day-07: feat(auth): implement secure user authentication.

#### Day 08 — Core database schema
- **Goal:** Create stable domain persistence.
- **Tasks:** model users, games, moves or move snapshots, analysis runs, position evaluations, variations, coach explanations, annotations, video renders and share links. Add constraints, indexes, ownership rules and migration strategy. Do not over-normalize or duplicate values without a documented need.
- **Deliverables:** migrations, model tests, schema diagram.
- **Acceptance:** migrations apply cleanly from an empty database; relationships and ownership are tested; large PGN data is stored efficiently.
- **Commit:** day-08: feat(db): add ChessLens domain models.

#### Day 09 — Frontend foundation
- **Goal:** Establish a maintainable React/TypeScript app.
- **Tasks:** Vite, strict TypeScript, routing, API client, environment config, error boundary, query/cache strategy, transient UI state strategy, testing and lint/format configuration. Add route-level lazy loading from the start.
- **Deliverables:** working frontend shell connected to backend health endpoint.
- **Acceptance:** typecheck, tests and production build pass; no secrets are exposed in client variables.
- **Commit:** day-09: feat(frontend): establish React TypeScript foundation.

#### Day 10 — Design system implementation
- **Goal:** Turn the visual direction into reusable UI foundations.
- **Tasks:** implement tokens, typography, buttons, fields, menus, tooltips, tabs, panels, dialogs, badges, skeletons, empty/error states and responsive layout primitives. Build a custom board theme preview and chart styling. Add accessible focus states and reduced-motion policy.
- **Deliverables:** DESIGN_SYSTEM.md, UI component gallery/story page.
- **Acceptance:** components use shared tokens; keyboard focus and contrast are checked; design system looks cohesive at all three viewport sizes.
- **Commit:** day-10: feat(ui): implement ChessLens design system.

#### Day 11 — Application shell and navigation
- **Goal:** Build the usable product frame.
- **Tasks:** responsive navigation, account menu, sidebar/topbar strategy, page containers, breadcrumbs where helpful, global notifications and route-level loading states. Avoid an admin-template look.
- **Deliverables:** shell for dashboard, analysis, video and settings routes.
- **Acceptance:** navigation works with keyboard and touch; layout does not jump or overflow on mobile.
- **Commit:** day-11: feat(ui): build responsive application shell.

#### Day 12 — Local infrastructure and CI
- **Goal:** Make development reproducible.
- **Tasks:** Docker Compose for PostgreSQL and Redis, Celery worker/beat only if needed, health checks, local storage, test database, CI workflow for backend tests, frontend tests, typecheck, lint and build. Document local setup.
- **Deliverables:** compose.yaml (or existing equivalent), CI config, developer setup docs.
- **Acceptance:** a clean environment can start the required services; CI runs the same quality checks; no production secrets are needed for local development.
- **Commit:** day-12: build(infra): add reproducible local services and CI.

### PHASE 2 — PGN import and game management

#### Day 13 — PGN parser service
- **Goal:** Parse games safely and deterministically.
- **Tasks:** implement PGN parsing service using the selected chess library; parse headers, moves, comments and results; support multiple games; reject unsupported variants explicitly; validate malformed and incomplete input. Set file-size and ply limits.
- **Deliverables:** parser service and fixture-based tests.
- **Acceptance:** valid, incomplete, malformed and multi-game PGNs produce predictable structured outcomes; parser cannot execute uploaded content.
- **Commit:** day-13: feat(pgn): parse and validate PGN games.

#### Day 14 — Game persistence and import API
- **Goal:** Save and retrieve imported games.
- **Tasks:** import endpoint, paste-text endpoint, multi-game preview/select flow, normalized headers, move data persistence/reconstruction, duplicate detection strategy and ownership checks.
- **Deliverables:** documented import/list/detail endpoints.
- **Acceptance:** a selected game can be stored and reopened; one PGN containing multiple games does not silently discard the others.
- **Commit:** day-14: feat(games): persist imported PGN games.

#### Day 15 — Import experience
- **Goal:** Make import intuitive and resilient.
- **Tasks:** drag/drop upload, paste PGN, progress, game preview, choose game, validation errors, retry and sample PGN. Add clear format/size limits and accessible controls.
- **Deliverables:** complete import page.
- **Acceptance:** user can import a real PGN through the UI; invalid files produce helpful errors without a page crash.
- **Commit:** day-15: feat(import): build PGN import experience.

#### Day 16 — Game library and history
- **Goal:** Manage stored games.
- **Tasks:** paginated game history, search/filter by player/date/result, game detail, rename/delete rules, empty state and permission tests.
- **Deliverables:** game library screen and endpoints.
- **Acceptance:** users only see their own private games; pagination prevents large history queries from loading everything.
- **Commit:** day-16: feat(games): add searchable game library.

#### Day 17 — PGN end-to-end quality gate
- **Goal:** Prove the import workflow works as a real user journey.
- **Tasks:** Playwright test for sign-in → upload/paste → multi-game selection → saved game detail; backend regression fixtures for castling, en passant, promotion, checkmate, stalemate and invalid SAN.
- **Deliverables:** repeatable import E2E suite and test fixtures.
- **Acceptance:** complete workflow passes against real backend/database; no mocked import endpoint.
- **Commit:** day-17: test(pgn): cover complete import workflow.

### PHASE 3 — Chess engine and trustworthy analysis

#### Day 18 — Stockfish integration decision and engine runner
- **Goal:** Make engine execution safe and configurable.
- **Tasks:** document the exact Stockfish distribution/build strategy, platform support, source/version tracking, licensing and binary handling. Implement an engine runner abstraction with configurable path, startup checks, timeout and clean shutdown. Never commit an unreviewed binary.
- **Deliverables:** ADR-003-stockfish-runtime.md, engine health check and runner tests.
- **Acceptance:** missing engine is reported clearly; engine processes can be started/stopped safely; resource settings are configurable.
- **Commit:** day-18: feat(engine): add configurable Stockfish runner.

#### Day 19 — UCI protocol and bounded execution
- **Goal:** Integrate engine analysis without blocking HTTP.
- **Tasks:** implement UCI calls through the selected chess integration; isolate processes from web workers; establish worker concurrency caps, CPU/thread limits, memory/time limits and process cleanup after failures.
- **Deliverables:** engine service interface and integration tests.
- **Acceptance:** concurrent analysis cannot spawn unlimited engine processes; worker restarts do not leave orphaned processes.
- **Commit:** day-19: feat(engine): implement bounded UCI analysis.

#### Day 20 — Evaluation normalization
- **Goal:** Eliminate side-perspective mistakes.
- **Tasks:** define one canonical stored perspective (recommend White-relative for graph display); implement conversions for side-to-move and mover perspective; preserve centipawn versus mate score types; add known-position tests.
- **Deliverables:** documented evaluation domain type and unit tests.
- **Acceptance:** White and Black move evaluations are converted consistently; no code treats mate as an ordinary centipawn number.
- **Commit:** day-20: feat(analysis): normalize evaluation perspectives.

#### Day 21 — Terminal positions and edge cases
- **Goal:** Correctly represent non-standard evaluation outcomes.
- **Tasks:** checkmate, stalemate, draws, repetition, insufficient material, forced mate, terminal positions and missing engine scores. Define serialization for mate-in-N and "no evaluation" states.
- **Deliverables:** terminal-position handling and regression tests.
- **Acceptance:** mate values never create misleading giant centipawn spikes; terminal positions render consistently.
- **Commit:** day-21: fix(analysis): handle mate and terminal positions.

#### Day 22 — Per-move analysis and principal variations
- **Goal:** Produce structured evidence for every analyzed move.
- **Tasks:** analyze relevant positions, store best move, played move, evaluation before/after, principal variations, depth/time, engine version and analysis config. Ensure correct mover perspective for loss calculations.
- **Deliverables:** MoveAnalysis service/API and fixtures.
- **Acceptance:** each stored recommendation can be traced to the engine output and exact position/configuration.
- **Commit:** day-22: feat(analysis): store move evaluations and variations.

#### Day 23 — Mistake classification methodology
- **Goal:** Categorize inaccuracies transparently.
- **Tasks:** define configurable thresholds and classification methodology; handle forced lines, tactical positions, mate scores and evaluation volatility; distinguish engine centipawn loss from product labels. Do not claim universal definitions.
- **Deliverables:** docs/analysis/CLASSIFICATION_METHODOLOGY.md, classifier and unit tests.
- **Acceptance:** classification is deterministic, configurable and explained in documentation; tests cover both colors and mate cases.
- **Commit:** day-23: feat(analysis): classify move quality transparently.

#### Day 24 — Async analysis jobs
- **Goal:** Run analysis through Celery.
- **Tasks:** enqueue analysis, statuses, retries, idempotency keys, cancellation policy, progress events, task failure storage and API status endpoint. Do not invent progress; only expose measured stages/positions completed.
- **Deliverables:** working async analysis pipeline.
- **Acceptance:** HTTP requests return quickly; analysis continues in worker; user can refresh and still see job state.
- **Commit:** day-24: feat(tasks): run chess analysis asynchronously.

#### Day 25 — Cache, deduplication and resource protection
- **Goal:** Keep analysis responsive and protect the server.
- **Tasks:** cache position results by FEN + engine version + relevant limits; deduplicate equivalent tasks; per-user quotas, file/ply caps, timeouts, worker queue limits and cancellation cleanup. Add timing metrics.
- **Deliverables:** cache/dedup services and load-oriented tests.
- **Acceptance:** repeat analysis reuses only compatible cached data; resource limits are enforced; cancellation stops active work safely.
- **Commit:** day-25: perf(engine): cache analysis and enforce quotas.

#### Day 26 — Chess analysis regression suite
- **Goal:** Lock down correctness before UI complexity.
- **Tasks:** create known-position and test-game fixtures; validate move legality, evaluation perspective, centipawn loss, principal variations, mate handling, cancellation, worker restart and cache invalidation.
- **Deliverables:** engine regression suite and analysis test report.
- **Acceptance:** all chess-critical tests pass on deterministic settings; every known bug becomes a regression test.
- **Commit:** day-26: test(engine): add chess analysis regression suite.

### PHASE 4 — Interactive replay and analysis studio

#### Day 27 — Chessboard foundation
- **Goal:** Implement the central interactive surface.
- **Tasks:** integrate the selected maintained chessboard component; style board, coordinates, pieces, last move, selection, check and legal highlights; keep board position derived from authoritative game state.
- **Deliverables:** reusable board component and visual test page.
- **Acceptance:** board renders all standard positions and resizes without distortion; board visuals match the design system.
- **Commit:** day-27: feat(replay): implement ChessLens chessboard.

#### Day 28 — Move navigation and keyboard support
- **Goal:** Make game navigation precise.
- **Tasks:** previous/next, first/last, jump to move, keyboard shortcuts, focus behavior and move-number handling.
- **Deliverables:** move navigation controller and accessible controls.
- **Acceptance:** all navigation paths select the correct FEN and move; shortcuts do not hijack text inputs.
- **Commit:** day-28: feat(replay): add move navigation controls.

#### Day 29 — Playback and speed controls
- **Goal:** Add reliable automatic replay.
- **Tasks:** play/pause, configurable speeds, stop/reset, tab visibility behavior and reduced-motion fallback. Use a single playback controller, not competing timers.
- **Deliverables:** automatic replay controls.
- **Acceptance:** playback cannot drift, skip or double-advance; manual selection pauses or deliberately resets playback according to the interaction spec.
- **Commit:** day-29: feat(replay): add controlled game playback.

#### Day 30 — Move list and notation detail
- **Goal:** Make notation easy to inspect.
- **Tasks:** SAN move list, active move, move quality markers, scroll-to-selected behavior, optional comments and a virtualized approach only if long-game profiling requires it.
- **Deliverables:** move history rail.
- **Acceptance:** board and move list remain synchronized; long games do not cause unnecessary full-list rerenders.
- **Commit:** day-30: feat(replay): add synchronized move history.

#### Day 31 — Evaluation timeline
- **Goal:** Build a technically accurate evaluation graph.
- **Tasks:** White-relative values, separate mate markers, bounded scaling, move-quality markers, tooltip details, active cursor and mobile handling. Lazy-load chart code.
- **Deliverables:** evaluation timeline component.
- **Acceptance:** chart values match stored backend results; mate states are distinct; graph works without blocking the board.
- **Commit:** day-31: feat(visualization): add evaluation timeline.

#### Day 32 — Board/timeline synchronization
- **Goal:** Make replay feel like one integrated instrument.
- **Tasks:** selecting chart points jumps to a move; board navigation updates the cursor; move list updates both; handle keyboard, touch and rapid selection without stale state.
- **Deliverables:** unified replay state controller.
- **Acceptance:** no desynchronization across board, move list, graph and engine panel during automated interaction tests.
- **Commit:** day-32: feat(replay): synchronize board and evaluation timeline.

#### Day 33 — Engine variations
- **Goal:** Let users explore alternatives on the board.
- **Tasks:** display principal variations; select a variation; play legal alternative lines; return to the main game; show arrows/squares for a selected line; maintain original game state.
- **Deliverables:** variation explorer.
- **Acceptance:** every displayed move is legal from its exact position; exploring a variation never mutates the stored original game.
- **Commit:** day-33: feat(analysis): add interactive variation explorer.

#### Day 34 — Responsive Analysis Studio
- **Goal:** Complete the main desktop workspace and adapt it to smaller screens.
- **Tasks:** final board/side panel composition, collapsible engine/coach panels, responsive move rail, compact timeline, touch-friendly controls and persisted panel preferences where appropriate.
- **Deliverables:** complete Analysis Studio screen.
- **Acceptance:** desktop is visually balanced; tablet/mobile remain usable; no horizontal overflow at agreed test viewports.
- **Commit:** day-34: feat(ui): complete responsive Analysis Studio.

### PHASE 5 — Mistake visualization and AI coach

#### Day 35 — Tactical annotation foundation
- **Goal:** Add explainable visual evidence.
- **Tasks:** implement only reliably detectable first-pass motifs (for example, hanging piece or material loss where supported by engine comparison); define confidence/source fields; separate engine facts from heuristic annotations.
- **Deliverables:** annotation schema and high-confidence detectors.
- **Acceptance:** uncertain motifs are not presented as certain; every annotation links to a position and evidence.
- **Commit:** day-35: feat(tactics): add evidence-based annotations.

#### Day 36 — Mistake investigation interface
- **Goal:** Explain a critical move visually.
- **Tasks:** create Played / Best move / Consequence comparison; show before/after evaluation, best continuation, tactical arrows and direct board exploration. Add clear explanation of classification.
- **Deliverables:** mistake investigation panel/page.
- **Acceptance:** the user can compare the actual move with an engine line on the board; no decorative text-only variation.
- **Commit:** day-36: feat(visualizer): build mistake investigation.

#### Day 37 — LLM provider abstraction
- **Goal:** Support optional AI explanations without coupling the app to one provider.
- **Tasks:** define provider interface, environment configuration, timeout/retry policy, token/cost limits, structured logging and provider-unavailable behavior. Never assume a Claude Code subscription provides runtime API credentials.
- **Deliverables:** provider interface and fake/deterministic test adapter.
- **Acceptance:** app works with no LLM key; provider secrets remain server-side; provider can be switched via configuration.
- **Commit:** day-37: feat(ai): add pluggable LLM provider interface.

#### Day 38 — Grounded AI explanation pipeline
- **Goal:** Make AI explanations evidence-based.
- **Tasks:** compose structured context with FEN, move, evaluation, PV, material and verified annotations; version prompts/schemas; validate returned structure; verify all suggested moves against the exact position; reject unsupported lines; add deterministic fallback explanations.
- **Deliverables:** coach generation service and validation tests.
- **Acceptance:** AI cannot become the source of truth for legal moves; invalid outputs are rejected; fallback works without provider credentials.
- **Commit:** day-38: feat(ai): validate engine-grounded coach explanations.

#### Day 39 — AI Coach user experience
- **Goal:** Make explanations clear at different skill levels.
- **Tasks:** beginner/intermediate/advanced modes; "what happened / why / best move / overlooked idea / lesson"; loading, retry, provider-disabled and failure states; cache by position + engine config + prompt version where appropriate.
- **Deliverables:** AI Coach panel integrated into mistake exploration.
- **Acceptance:** explanation can be traced to engine evidence; UI never shows a fabricated completed state.
- **Commit:** day-39: feat(ai): integrate ChessLens AI Coach.

### PHASE 6 — Player analytics and sharing

#### Day 40 — Analytics definitions and aggregation
- **Goal:** Define honest player insights.
- **Tasks:** define metrics and minimum sample sizes; distinguish single-game observations from longitudinal trends; aggregate mistake categories, openings/endgames and time-related fields only when PGN clock data exists.
- **Deliverables:** docs/analysis/PLAYER_METRICS.md, aggregation service and tests.
- **Acceptance:** no invented statistics; every metric has a documented formula and required data.
- **Commit:** day-40: feat(analytics): define and aggregate player metrics.

#### Day 41 — Player improvement dashboard
- **Goal:** Turn stored analysis into useful insight.
- **Tasks:** build accuracy/mistake trends with transparent methodology, recurring patterns, game history links and suggested training priorities with confidence labels.
- **Deliverables:** analytics dashboard.
- **Acceptance:** empty/small-sample states are honest; metrics link back to actual analyzed games.
- **Commit:** day-41: feat(analytics): build player improvement dashboard.

#### Day 42 — Public sharing and access controls
- **Goal:** Share selected games safely.
- **Tasks:** explicit share-link generation/revocation, unguessable tokens, visibility settings, public read-only analysis route, private-by-default rules and access tests.
- **Deliverables:** sharing API and public game page.
- **Acceptance:** private games remain inaccessible without authorization; revoking a link blocks further public access.
- **Commit:** day-42: feat(sharing): add controlled public game links.

### PHASE 7 — Cinematic MP4 generator

#### Day 43 — Rendering technology proof of concept
- **Goal:** Choose a real video pipeline based on evidence.
- **Tasks:** compare FFmpeg-based composition and Remotion for exact ChessLens scenes, render time, memory, deployment and licensing. Verify FFmpeg build options (LGPL/GPL implications) and Remotion's current license model, especially automated end-user rendering. Build one short proof video from a real game fixture.
- **Deliverables:** ADR-004-video-rendering-engine.md, benchmark notes and playable sample MP4.
- **Acceptance:** select only after a video can actually be rendered and licenses/costs are documented; if an option is unsuitable, record the reason.
- **Commit:** day-43: docs(video): select rendering architecture.

#### Day 44 — Video composition system
- **Goal:** Create the visual language for exported videos.
- **Tasks:** title card, player metadata, board frame, move caption, evaluation strip, colors, typography, safe margins and branding. Design 16:9 first, with reusable layout constraints for other ratios.
- **Deliverables:** composition components and design spec.
- **Acceptance:** sample composition is readable at export resolution and consistent with product identity.
- **Commit:** day-44: feat(video): build ChessLens video composition system.

#### Day 45 — Animated chessboard scenes
- **Goal:** Render actual move sequences.
- **Tasks:** render FEN positions, piece movement, last-move highlights, arrows and critical-moment pauses; use deterministic timing and test fixtures.
- **Deliverables:** animated board scene renderer.
- **Acceptance:** rendered board matches legal game positions and does not skip/duplicate moves.
- **Commit:** day-45: feat(video): render animated chessboard scenes.

#### Day 46 — Timeline, evaluation and explanations in video
- **Goal:** Add the explanatory layer.
- **Tasks:** evaluation graph animation, mistake callouts, best-move demonstrations, AI explanation captions (only when validated), title/summary scenes and transitions.
- **Deliverables:** complete sample analysis-video composition.
- **Acceptance:** every on-screen evaluation and variation matches stored analysis; no fake AI statements.
- **Commit:** day-46: feat(video): add analysis overlays and explanations.

#### Day 47 — Background video rendering jobs
- **Goal:** Make rendering robust under load.
- **Tasks:** dedicated video queue/worker, bounded concurrency, render status, cancellation, retries, temp-file cleanup, memory/time caps and failure reasons. Keep rendering separate from Stockfish concurrency.
- **Deliverables:** asynchronous render pipeline.
- **Acceptance:** web requests return quickly; failed/cancelled jobs clean up temporary assets; progress reflects actual pipeline stages.
- **Commit:** day-47: feat(video): run MP4 rendering asynchronously.

#### Day 48 — Export presets and downloads
- **Goal:** Complete the user-facing export workflow.
- **Tasks:** 16:9, 9:16 and 1:1 presets; title/theme/selected moments/playback controls where supported; real MP4 storage, expiring or permission-checked download links and render history. Add narration only if it is reliable and optional.
- **Deliverables:** video workspace and download flow.
- **Acceptance:** real generated MP4 plays outside the application; permissions are enforced; errors are recoverable.
- **Commit:** day-48: feat(video): add export presets and secure downloads.

### PHASE 8 — Quality, performance, security and release

#### Day 49 — Full visual and responsive audit
- **Goal:** Bring every screen to one coherent premium standard.
- **Tasks:** capture screenshots for landing, dashboard, import, analysis, mistake, coach, analytics, sharing and video at desktop/tablet/mobile widths. Fix typography, density, hierarchy, overflow, empty/loading/error states, focus, contrast and reduced motion.
- **Deliverables:** docs/quality/VISUAL_AUDIT.md with before/after evidence.
- **Acceptance:** no critical visual defects; no fake controls; main flows remain usable on narrow screens.
- **Commit:** day-49: fix(ui): complete visual and responsive audit.

#### Day 50 — Frontend and backend performance audit
- **Goal:** Remove measured bottlenecks.
- **Tasks:** profile bundle, route chunks, chart/board renders, API query count, database query plans, Redis cache behavior, Celery queues, Stockfish concurrency and video resource usage. Optimize only where measurements justify changes.
- **Deliverables:** docs/quality/PERFORMANCE_REPORT.md, measured improvements and regression budgets.
- **Acceptance:** expensive jobs remain asynchronous; no unbounded engine/render concurrency; agreed performance targets are measured on a repeatable profile.
- **Commit:** day-50: perf: optimize measured ChessLens bottlenecks.

#### Day 51 — Security and privacy review
- **Goal:** Review the system as a real service.
- **Tasks:** auth/authorization, CSRF/CORS, rate limiting, upload validation, PGN parser limits, task abuse, file access, public sharing, secret handling, logging, dependency audit, engine isolation and storage configuration. Revisit software licenses and third-party assets.
- **Deliverables:** docs/quality/SECURITY_REVIEW.md, remediation commits for findings.
- **Acceptance:** no known critical/high issue remains unresolved; any accepted residual risk is documented.
- **Commit:** day-51: security: complete application security review.

#### Day 52 — Complete user-journey E2E
- **Goal:** Verify the Definition of Done end to end.
- **Tasks:** test sign up → import real PGN → select game → run Stockfish → replay → open blunder → explore legal variation → view AI explanation/fallback → analytics → create share link → generate/download MP4. Use deterministic fixtures and real backend services, not a full-system mock.
- **Deliverables:** Playwright E2E suite and QA report.
- **Acceptance:** critical journey passes repeatedly; failures have reproducible logs/screenshots; no silent skip of a core feature.
- **Commit:** day-52: test(e2e): verify complete ChessLens workflow.

#### Day 53 — Documentation, deployment and operations
- **Goal:** Make the project reproducible and maintainable.
- **Tasks:** install guide, environment variable reference (names only, no values), Docker instructions, migrations, worker setup, Stockfish configuration, storage setup, API docs, analysis methodology, AI methodology, video architecture, backups, logs, monitoring and deployment guide.
- **Deliverables:** complete technical documentation and deployment checklist.
- **Acceptance:** a new developer can run the project from the README without undocumented manual steps.
- **Commit:** day-53: docs: finalize setup and deployment documentation.

#### Day 54 — Release candidate and final project state
- **Goal:** Create a truthful, reproducible release candidate.
- **Tasks:** run full backend/frontend/type/lint/build/security/E2E checks; inspect Git diff and repository hygiene; verify no secrets, private PGNs, temporary videos or unlicensed binaries are committed; update project state and changelog; tag the milestone if all gates pass.
- **Deliverables:** release-candidate tag, final QA report, final PROJECT_STATE.md, updated roadmap.
- **Acceptance:** every Definition of Done item is either verified complete or explicitly listed as incomplete with a reason. No feature is called production-ready solely because its UI exists.
- **Commit:** day-54: test(release): verify ChessLens release candidate.

## 7. Definition of Done

ChessLens is not complete until this workflow succeeds with a real PGN and real engine analysis.
Boxes are ticked only when the item is verified under this roadmap, with the day and evidence
named next to it.

- [ ] User can register and authenticate.
- [ ] User can upload/paste a PGN and select a game from a multi-game file.
- [ ] Backend validates the PGN and stores a reconstructible game.
- [ ] Stockfish analysis runs asynchronously with bounded resources.
- [ ] Evaluation perspective and mate scores are correct.
- [ ] Mistake labels follow a documented configurable methodology.
- [ ] Board, move list, variations and evaluation graph stay synchronized.
- [ ] User can inspect a mistake and explore a legal alternative line.
- [ ] AI coach uses structured engine evidence and validates legal moves.
- [ ] Application remains usable without an LLM API key.
- [ ] Analytics use real stored data and communicate uncertainty.
- [ ] Private games remain private; sharing is explicit and revocable.
- [ ] Video generator produces a real playable MP4.
- [ ] Video jobs are asynchronous, bounded and recoverable.
- [ ] Desktop/tablet/mobile layouts are visually inspected.
- [ ] Accessibility basics and reduced-motion behavior are checked.
- [ ] Unit, integration and end-to-end tests cover critical behavior.
- [ ] Documentation matches the actual implementation.
- [ ] Git history contains day-numbered, meaningful commits.

## 8. Hard rules for Claude Code

1. Do not implement the entire product in one uncontrolled generation pass.
2. Do not skip a day's acceptance criteria.
3. Do not pretend mock data, static screens or fake progress are real functionality.
4. Do not invent chess evaluations, legal variations, statistics or AI evidence.
5. Do not put Stockfish or video rendering inside normal HTTP requests.
6. Do not create unbounded Celery workers or engine processes.
7. Do not add a library without checking maintenance, compatibility and license.
8. Do not use Remotion or an FFmpeg build in production until the licensing choice is documented.
9. Do not ignore GPL obligations associated with Stockfish or python-chess; get an appropriate legal review before distributing a closed-source product or bundled binaries.
10. Do not sacrifice performance for decorative effects or unnecessary 3D.
11. Do not weaken tests or coverage gates to make the build green.
12. Do not rewrite working architecture without a measured reason and an ADR.
13. Do not mark a day DONE until tests, documentation, visual checks where relevant and its Git commit are verified.
14. Always report what actually passed, what failed, the exact commit hash and what remains.

**Final principle:** build a chess product whose accuracy earns trust, whose interface makes analysis understandable, and whose performance remains smooth under real workloads.

# Baseline audit — Day 01

_Snapshot: 2026-12-23 · commit `1750421` on `main` (clean, in sync with `origin/main`) ·
evidence: [BASELINE_TEST_REPORT.md](BASELINE_TEST_REPORT.md)_

This audit records where ChessLens actually stands before the 54-day roadmap
([IMPLEMENTATION_PLAN.md](../../IMPLEMENTATION_PLAN.md)) starts being executed. The only changes made on
Day 01 are documentation.

## 1. Summary

* **This is not a greenfield project.** 12 commits and 4 merged pull requests (2026-12-14 → 2026-12-20)
  already implement most of the product: PGN import, asynchronous Stockfish analysis, the replay
  workspace, mistake investigation, the AI coach with validation and fallback, MP4 video, player
  analytics and public sharing. Following roadmap §0 ("use the existing repository and its actual
  architecture as the source of truth"), each roadmap day becomes "verify the acceptance criteria
  against the existing code, close the gaps". It does not mean "rebuild".
* **Quality gates:** every local gate passes except `pip-audit`, which fails on a Pillow advisory
  published after the last green CI run (**BF-1**).
* **One real responsive defect:** every signed-in page overflows by 254 px at 768 px wide (**UI-1**).
* **Documentation drift:** wrong paths and one wrong security figure in `ARCHITECTURE.md`, and three
  referenced documents that do not exist (**D-1…D-4**).
* **The largest gaps against the roadmap:**
  * Licensing and distribution: the repository is public, has no LICENSE, and depends on GPL software.
  * The "Chess Observatory" visual direction: the current accent is amber, the pieces are the Lichess
    default set, the display font has no Cyrillic, and the landing board is static.
  * Password reset.
  * API versioning.
  * A per-user cap on concurrent analysis.
  * Correlation IDs in Celery tasks.
  * Most of the roadmap's document set: product flows, API contract, design documents, risk register,
    quality documents and the changelog.

## 2. Environment

| Component | Local (WSL2) | Docker stack | CI (GitHub Actions) |
|---|---|---|---|
| OS | Ubuntu 26.04.1 LTS, WSL2 | Debian 12 (bookworm) slim | ubuntu-24.04 |
| Python | 3.12.14 via uv 0.13.9 | 3.12 (`python:3.12-slim-bookworm`) | 3.12 via `setup-uv` |
| Node | 22.22.1 (npm 9.2.0†) | 22 (`node:22-bookworm-slim`, build stage only) | 22 via `setup-node` |
| PostgreSQL | 18.3, rootless on :5433 | `postgres:18-alpine` | `postgres:18-alpine` (ECR Public mirror) |
| Redis | 8.0.5, rootless on :6380 | `redis:8-alpine` | `redis:8-alpine` (ECR Public mirror) |
| Stockfish | **17.1** (`.runtime/`) | **15.1** (Debian package) | **16** (Ubuntu package) |
| FFmpeg | n9.0.2 from `imageio-ffmpeg` 0.8.2 (all environments) | same | same |
| Docker / Compose | 29.8.1 / v5.5.1 (now available; earlier sessions had none) | n/a | buildx |

† Node 22 bundles npm 10. npm 9.2.0 here suggests the distribution's npm package shadows the bundled one.
`package-lock.json` is lockfile v3 and `npm ci` works, so the risk is low. It is noted for Day 12.

Three different Stockfish versions give slightly different classifications for the same game; for
example, 15…Nxd7 is a mistake under 16 and 17.1 but not under 15.1. Tests already avoid hard-coding
engine-dependent labels. Choosing one engine version for every environment is a Day 18 decision.

## 3. Repository and Git

* `main` only. `origin` is `github.com/kldidar/chesslens`, which is **public**. There are no tags. The four
  `remotes/origin/feat|fix/*` refs are stale tracking refs: the remote has only `main`.
* History uses Conventional Commits without day numbers. Day-numbered commits start with Day 01.
* `.gitignore` covers `.env`, `.env.*` (keeps `.env.example`), `.runtime/`, `var/`, virtualenvs,
  `node_modules`, build output and tool caches. It was verified that **no** `.env`, runtime, media or log
  file is tracked.
* Ignored but present locally:
  * `.env` (mode 600; its variable names match `.env.example` exactly; values not inspected);
  * `.runtime/` (rootless PostgreSQL, Redis and Stockfish, plus Chromium libraries);
  * `var/` (logs and 4 generated MP4s);
  * `backend/.venv` and `frontend/node_modules`.
* **No `LICENSE` file**, although the repository is public. See §8.5 and Day 02.
* Tracked size: 132 backend files, 88 frontend files and 13 docs. Roughly 8.4k lines of backend Python
  plus 2.4k of tests, 6.5k lines of frontend TypeScript plus 1.0k of tests, and 1.2k lines of Markdown.

## 4. Structure as implemented

| Roadmap module | Exists as | Responsibility |
|---|---|---|
| apps/users | `backend/apps/users` | custom User (email login), register/login/logout/me, profile settings |
| apps/games | `backend/apps/games` | PGN preview → commit import, Game and GameMove, library list/detail/rename/delete |
| apps/chess_analysis | `backend/apps/chess_analysis` | `domain/` (evaluation, classification, material, tactics; pure Python), `engine.py` (UCI adapter), runs, probes, report |
| apps/ai_coach | `backend/apps/ai_coach` | context, prompts, providers (Anthropic, OpenAI-compatible), schema, validator, deterministic fallback |
| apps/video_rendering | `backend/apps/video_rendering` | scene planner, Pillow frame renderer, FFmpeg encoder, render jobs, file streaming |
| apps/sharing | `backend/apps/sharing` | revocable public links and the public payload |
| apps/common | `backend/apps/common` | health, error envelope, request IDs, redacting logs, base models, SPA fallback |
| (not in roadmap) | `backend/apps/analytics` | player-improvement report (observations, patterns, trends) |

Core entities mapped against roadmap §3:
* Present: `User`, `Game`, `GameMove`, `AnalysisRun`, `PositionEvaluation` (a global cache keyed by EPD and
  config hash) plus `PositionAnalysis`, `MoveAnalysis`, `PrincipalVariation`, `TacticalAnnotation`,
  `VideoRender` and `ShareLink`.
* `CoachExplanation` exists as `AIExplanation`.
* `PgnImport` holds a preview before commit.

The engine version, analysis config hash and prompt/schema versions are stored with the results.

The frontend is React 19, TypeScript 6 (strict), Vite 8 and Tailwind 4. It uses TanStack Query for server
state and Zustand for replay state. There are 9 lazy route chunks across 13 routes:
* Public: `/`, `/login`, `/register`, `/s/:token`.
* Signed-in: `/dashboard`, `/import`, `/games/:id`, `/games/:id/video`, `/videos`, `/insights`, `/settings`.
* A 404 page catches everything else.

The board is react-chessboard with cburnett pieces. The evaluation graph is custom SVG with d3-scale and
d3-shape. `motion` is used on the landing page and for board animation. Both respect reduced motion through
`useReducedMotion`, and a global CSS rule handles the rest.

**API surface** (all under `/api/`, not versioned):
* health: `live`, `ready`;
* `auth/`: `csrf`, `register`, `login`, `logout`, `me`;
* `imports/`: `preview`, `<id>/commit`;
* `games/` and `games/<id>`;
* `analysis/presets`, `games/<id>/analyses`;
* `analyses/<id>`: run, `cancel`, `report`, `moves/<ply>/explanation`, `explanations`, `videos`,
  `videos/plan`;
* `engine/evaluate` (exploration probes);
* `coach/status`;
* `videos/`: list, detail, `cancel`, `file`;
* `analytics/report`;
* `shares/` and `shares/<id>`;
* `public/shares/<token>` and `public/shares/<token>/video`.

## 5. Runtime topology

The Docker Compose stack was verified running and healthy:

| Service | Role | Concurrency / limits | Health check |
|---|---|---|---|
| `migrate` | runs migrations once, then exits | n/a | n/a |
| `web` | gunicorn (3 workers), serves the API and the built SPA | n/a | `/api/health/live/` |
| `worker-analysis` | queues `analysis` and `default` | `-c 2`, 2 CPUs, 1 GB | disabled |
| `worker-ai` | queue `ai` | `-c 4` | disabled |
| `worker-video` | queue `video` | `-c 1`, 2 CPUs, 2 GB | disabled |
| `beat` | periodic jobs (stalled-job recovery, retention purge) | n/a | disabled |
| `postgres` | PostgreSQL 18 | n/a | `pg_isready` |
| `redis` | broker, cache and throttles, no persistence | n/a | `redis-cli ping` |

Celery uses `acks_late`, `reject_on_worker_lost`, prefetch 1 and `max_tasks_per_child` 100. Job state is
stored in PostgreSQL, so Celery needs no result backend.

Local development without Docker runs a single combined worker for `analysis,default,ai` and a separate
`video` worker; see the README. The engine is never started in the request path. Exploration probes go
through the `analysis` queue.

## 6. Baseline checks

All checks pass except BF-1:
* Backend: ruff, mypy (strict), migrations, pytest 141/141 and bandit pass; pip-audit **fails**.
* Frontend: typecheck, eslint, vitest 47/47, build and `npm audit` pass.
* End to end: the full journey passes against Docker in 19.7 s.

Commands and output are in [BASELINE_TEST_REPORT.md](BASELINE_TEST_REPORT.md).

## 7. UI baseline

Thirty screens were captured at 1440, 768 and 390 px; the overflow figures are in the test report.
Observations:
* **Identity today:**
  * dark "ink" surfaces with an amber "lens" accent on the logo, primary buttons, eyebrows and focus ring;
  * Fraunces display, Inter body and JetBrains Mono for figures;
  * 1 rem card radius, soft shadows and two radial gradients on the page background;
  * a walnut board with cburnett pieces.
  It looks polished and calm, but it is closer to a premium dark SaaS than to the roadmap's
  "Chess Observatory" (§8.5).
* **Landing:** an editorial hero with a static final position (Opera Game, 17. Rd8#) shown with an
  arrow. The board does not respond to input, and there is no "inspect a mistake" interaction.
* **Analysis workspace (1440×900):**
  * the board, eval bar and controls sit at top-left, with the move list and engine lines on the right;
  * the evaluation graph and game summary sit below the board;
  * opening a key moment scrolls the page, so the board leaves the viewport (**UI-2**): the board is not
    a persistent anchor at a common laptop height.
* **Mobile (390):** the workspace stacks: header, side picker, actions, board, controls, then the graph.
  It is usable, and the board is full width.
* **Tablet (768):** the header is wider than the page on every signed-in screen (**UI-1**).

## 8. Findings

### 8.1 Baseline failures

| ID | Finding | Evidence | Impact | Proposed handling |
|---|---|---|---|---|
| **BF-1** | `pip-audit` fails on **Pillow 13.0.0, CVE-2026-137940**: an `INT32_MIN / -1` overflow in ImageMath can crash the process with SIGFPE. No fixed version exists yet (`uv lock --upgrade-package pillow` finds nothing newer). | `pip-audit` exit 1; the advisory text is in the test report | CI's backend job will fail on its next run. **Not reachable in ChessLens:** `ImageMath` is never used (grep), and Pillow only opens images ChessLens produced itself (PNG rasterised from bundled SVG pieces and generated frames). It never decodes user-supplied images. | Day 02: record it in the risk register. Then either accept a scoped exception (`pip-audit --ignore-vuln CVE-2026-137940` with the reachability note, removed as soon as a fixed Pillow ships) or keep CI red until then. The owner decides; see §10. |

### 8.2 Defects

| ID | Finding | Evidence | Roadmap day |
|---|---|---|---|
| **UI-1** | At 768 px every signed-in page scrolls horizontally by 254 px. The `AppShell` header shows full text labels from the `sm` breakpoint (640 px), but they only fit from about 1020 px. | overflow table; dashboard-tablet screenshot | 11 (shell), re-checked on 34 and 49 |
| UI-1b | A residual 1 px overflow on signed-in pages at 390 px, and 4 px on the landing page. | overflow table | 11 / 49 |
| **UI-2** | At 1440×900 the board, graph and summary need more than one viewport. Selecting a key moment scrolls the board out of view. | moment-desktop screenshot | 34 / 36 |
| T-1 | 33 test warnings: "No directory at: backend/staticfiles/" (WhiteNoise in test settings). This is noise, but it can hide real warnings. | pytest output | 12 |

### 8.3 Documentation drift

| ID | Finding |
|---|---|
| **D-1** | `ARCHITECTURE.md` is wrong in five places: <ul><li>it lists `e2e/` at the repository root (it is `frontend/e2e/`);</li><li>it lists a `docker/` directory (the Dockerfile is `backend/Dockerfile`);</li><li>it promises an "API reference" that does not exist;</li><li>it says share tokens are "random **256-bit**" (they are `secrets.token_urlsafe(18)`, which is **144-bit**; `docs/sharing.md` is correct);</li><li>it links `docs/security.md`, which is missing.</li></ul> |
| **D-2** | Three referenced documents are missing: `docs/security.md` (from `ARCHITECTURE.md`), `docs/testing.md` (from `frontend/playwright.config.ts`) and `docs/licensing.md` (from ADR-0004). |
| D-3 | `PROJECT_STATE.md` said "no Docker integration". Docker works now. Fixed today. |
| D-4 | The old `IMPLEMENTATION_PLAN.md` was the earlier 10-phase plan. Today it was replaced by the 54-day roadmap; the old plan stays in git history at `85075a1`. The old `PROJECT_STATE.md` never listed "Phase 5" because the mistake visualizer shipped inside Phase 3; it has been clarified. |
| D-5 | Paths differ from the roadmap's: methodology documents live in `docs/*.md` rather than `docs/analysis/…`, and ADRs are named `docs/adr/NNNN-*.md` rather than `ADR-NNN-*.md`. **Decision:** keep the existing names and continue numbering at 0008. Renaming would break links and history for no benefit. Roadmap deliverables are mapped to the existing files in `IMPLEMENTATION_PLAN.md`. |

### 8.4 Duplicated code and configuration

| ID | Finding | Assessment |
|---|---|---|
| DUP-1 | Ten colour literals (board themes, classification colours, amber accent, text colour) are defined both in the frontend (`src/styles/index.css`, `src/lib/theme.ts`) and in the video renderer (`apps/video_rendering/render.py`). | Intentional, because videos must match the product, but nothing keeps the copies in step. Pick one source of truth on Day 10 and use it on Day 44. |
| DUP-2 | The cburnett piece SVGs exist in both `frontend/public/pieces/` and `backend/apps/video_rendering/assets/pieces/`. | Two runtimes need them. Keep both, but record the licence once (Day 02). If Day 04 replaces the piece set, both copies change. |
| DUP-3 | The logo mark is drawn twice: `public/favicon.svg` and `Logo.tsx`. | Minor; revisit with the brand mark on Day 04. |
| DUP-4 | The README's local worker layout (one worker for `analysis,default,ai` with `-c 4`, plus `video`) differs from Compose (separate analysis `-c 2`, ai `-c 4` and video `-c 1`). | Intentional for development, but undocumented as such. Document on Day 12. |

No duplicated settings modules (`settings_test.py` extends `settings.py`), no copy-pasted services, and no
`TODO`, `FIXME` or placeholder markers in `backend/apps`, `backend/config` or `frontend/src`.

### 8.5 Gaps against the roadmap (handled on the day named)

| Day | Gap |
|---|---|
| 02 | **Licensing and distribution gate.** The public repository has no LICENSE and depends on:<ul><li>python-chess (GPL-3.0-or-later; imported in-process);</li><li>Stockfish (GPL-3.0; separate process; Debian's package in Docker);</li><li>a GPL FFmpeg build bundled by `imageio-ffmpeg`;</li><li>cburnett pieces (GPLv2+/BSD/CC BY-SA 3.0);</li><li>fonts under the SIL OFL.</li></ul>The distribution intent (portfolio, open source or commercial) is not recorded. There is no risk register. |
| 03 | No user-flow document and no API contract document. |
| 04 | The visual direction differs from "The Chess Observatory":<ul><li>the accent is **amber**, but the roadmap wants muted electric-lime or cool-mint, with amber kept for warnings. Amber `#e2a63b` also sits close to the inaccuracy colour `#e9c252`;</li><li>the pieces are **cburnett**, Lichess's default set, which risks reading as a copy of a popular site;</li><li>**Fraunces has no Cyrillic** subset, and the roadmap requires Latin and Cyrillic;</li><li>the body has radial-gradient backgrounds and 1 rem card radii, against "limited radii, no excessive gradients".</li></ul>There is no `DESIGN_DIRECTION.md`. |
| 05 | No screen map or interaction spec; the landing board is static. |
| 06 | No API versioning (`/api/…`, not `/api/v1/…`). |
| 07 | **No password-reset flow.** |
| 08 | No schema diagram. |
| 09 / 12 | Format check not enforced (44 Python files unformatted; no Prettier or formatter config for the frontend). Worker containers have no health checks. |
| 10 | No `DESIGN_SYSTEM.md` and no component gallery. UI primitives (`Button`, `Badge`, `Segmented`, `Feedback`) exist. |
| 16 | The library supports text search (`?q=`), pagination (20 per page), rename and delete. It **cannot filter by date or result**. |
| 17 | The E2E imports a single pasted sample. Upload and multi-game selection are not covered end to end. |
| 18 | No Stockfish runtime ADR; three engine versions across environments. |
| 23 / 40 | The methodology documents exist under different names (D-5). |
| 24 | **Celery tasks carry no correlation ID.** Request IDs exist for HTTP only. |
| 25 | **No per-user cap on concurrent analyses.** There is a throttle (60 per hour) and per-game deduplication; videos do have a cap (`VIDEO_MAX_ACTIVE_PER_USER`). No timing metrics. |
| 26 / 52 | No analysis test report or QA report. |
| 43 | ADR-0004 exists, but there are no benchmark notes, and Remotion was not evaluated. |
| 49–51 | No `docs/quality/`. Web Vitals have never been measured. The entry chunk is 383.8 kB (121.1 kB gzip). There is no security review document. |
| 53 | Missing documents: security, testing, licensing, API, deployment and operations. |

Features that are already present and only need verification on their days:
* the analysis pipeline (perspective, mate handling, terminal positions, cache, deduplication,
  cancellation, crash restart);
* replay (navigation, playback, move list, graph synchronisation, variation explorer);
* tactics;
* the coach (provider abstraction, validation, fallback, levels);
* analytics;
* sharing;
* the video pipeline (presets, progress, cancellation, downloads).

The status of every day is in `IMPLEMENTATION_PLAN.md`.

### 8.6 Claude instructions and MCP connections

* The repository contains no `CLAUDE.md` and no `.mcp.json`. `.claude/` is an empty, untracked directory.
  Project conventions exist only in these documents. A short `CLAUDE.md` pointing at
  `PROJECT_STATE.md`, `IMPLEMENTATION_PLAN.md`, `DAY_LOG.md` and the daily protocol would help future
  sessions; it is proposed for Day 02.
* The project depends on **no** MCP server. This audit used the GitHub CLI (authenticated) and the
  project's own Playwright install. Browser and design MCP servers exist only in the developer's personal
  Claude Code setup, outside the repository.

## 9. Risks carried into Day 02

1. The legal position on GPL components in a public repository with no licence (§8.5, Day 02).
2. BF-1 keeps CI red until it is decided.
3. Visual-direction rework (accent, pieces, display font) touches every screen and the video renderer
   (DUP-1). Sequencing it on Days 04, 05 and 10 before Day 49 avoids doing the polish twice.
4. Engine-version drift between environments (Day 18).

## 10. Decisions needed from the owner

* **Q1, distribution intent:** portfolio only, open source (under which licence?) or commercial? This
  determines the Day 02 licensing decision for python-chess (GPL, imported in-process) and the bundled
  binaries.
* **Q2, BF-1:** accept a scoped, documented `pip-audit` exception for CVE-2026-137940 until Pillow ships a
  fix (recommended: unreachable code path, no fix exists), or keep CI failing until then?
* **Q3, publishing day commits:** push each day's commits to `origin/main` directly, or through a pull
  request per day?

## 11. Reproducing this audit

```bash
scripts/dev-services.sh start
cd backend && uv run ruff check . && uv run mypy . && uv run pytest && uv run bandit -q -ll -r apps config && uv run pip-audit
cd ../frontend && npm run typecheck && npm run lint && npm test && npm run build && npm audit --audit-level=high --omit=dev
docker compose up -d --build
E2E_BASE_URL=http://127.0.0.1:8000 npx playwright test   # LD_LIBRARY_PATH as in the test report on this machine
```

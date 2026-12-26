# ChessLens — Project State

_Last updated: 2026-12-26 · after **Day 03** of the 54-day roadmap · `main` at `9597f12` (Days 01–02 merged, PR #5)_

This is the single current status source. The plan and per-day status are in
[IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md), the daily history is in [DAY_LOG.md](DAY_LOG.md), and
the starting point is recorded in [docs/audits/BASELINE_AUDIT.md](docs/audits/BASELINE_AUDIT.md).

## Current position

* **Roadmap:** Days 01–03 are **DONE**. **Next: Day 04**, design research and visual direction.
* **Distribution intent (owner, 2026-12-23):** a portfolio project published as open source. ChessLens's
  own code is MIT; third-party licences and open legal questions are in `docs/licensing.md` (ADR-0008).
* The roadmap is executed against existing code that already implements most features. Each day verifies
  its acceptance criteria against that code and closes the gaps (see IMPLEMENTATION_PLAN.md, "Executing the
  roadmap against the existing codebase").

## Completed under the roadmap

| Day | Result | Evidence |
|---|---|---|
| 01 | Baseline recorded: environment, structure, checks, UI, findings, gaps per day | `docs/audits/BASELINE_AUDIT.md`, `docs/audits/BASELINE_TEST_REPORT.md` |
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

Nothing. Day 03 is closed; Day 04 has not started.

## Blocked / decisions needed from the owner

* Q1 (distribution intent) and Q2 (BF-1) were answered on 2026-12-23. The answers are recorded in
  ADR-0008 and R-03.
* **Q3, publishing:** each day's commits are pushed to a `roadmap/…` branch and opened as a pull request,
  so CI runs on GitHub. Merging into `main` waits for the owner's go-ahead.
* **Legal review (not blocking development):** LR-1…LR-5 in `docs/licensing.md`. The most visible is
  LR-2: which licence applies to the cburnett pieces, and what it means for exported videos.

## Bugs and known issues

| ID | Issue | Planned |
|---|---|---|
| BF-1 | Pillow 13.0.0 CVE-2026-137940 (ImageMath; not reachable in ChessLens; no fix released). **Handled on Day 02:** CI runs `tools/pip_audit_gate.py`, which accepts only this finding and fails once a fix ships (R-03). | Closes when Pillow ships a fix |
| UI-1 | Every signed-in page overflows by 254 px at 768 px (app header) | Day 11 |
| UI-1b | 1 px overflow at 390 px on signed-in pages, 4 px on the landing page | Day 11 / 49 |
| UI-2 | At 1440×900, opening a key moment scrolls the board out of view | Day 34 / 36 |
| D-1/D-2 | **Partly fixed on Day 02:** `ARCHITECTURE.md` corrected, `docs/licensing.md` written, and the dangling `docs/testing.md` reference removed. Still missing: a consolidated `docs/security.md`. | Day 51 / 53 |
| BF-2 | **Privacy:** deleting a game deletes its render rows by cascade but leaves the MP4 files in storage, and the retention purge never finds them. Verified on Day 03 with a throwaway test. | Day 08, or sooner if the owner asks |
| API-1…6 | Contract issues found on Day 03 (details in `docs/api/API_CONTRACT.md` §5): GET probes bypass the probe throttle (R-17); only the game list is paginated; 401 versus 403 for "not signed in"; CSRF failures on login and register return HTML; two shapes of validation `details`; no API version. | Days 06, 07, 25 |
| R-16 | A job that is still *queued* when Redis restarts is never recovered (Redis runs without persistence; the reaper only handles *running* jobs). Found on Day 02. | Day 24 |
| T-1 | 33 "No directory at backend/staticfiles/" warnings in pytest | Day 12 |
| — | Stockfish differs by environment: local 17.1, CI 16, Docker 15.1. Analysis works everywhere but classifications can differ slightly. | Day 18 |
| — | No live LLM call has been made (no API key in this environment); providers are tested with mocked clients | Day 37 / 38 |
| — | python-chess's engine thread is non-daemon. Scripts using the engine must call `shutdown_engine()`; Celery does this on worker shutdown, and pytest uses a session fixture. | — |

## Test status (2026-12-26, Day 03 working tree)

* **Backend:**
  * 151/151 pytest (real PostgreSQL, Stockfish 17.1 and FFmpeg). The suite includes:
    * a render-twice SHA-256 determinism check of a real MP4;
    * 7 tests for the pip-audit gate;
    * 3 API-contract tests, checked against deliberate mutations of the contract;
  * ruff and mypy (strict, 84 files) clean, migrations up to date, bandit (`apps config tools`) clean;
  * the dependency audit gate passes, with one accepted finding (R-03).
* **Frontend:**
  * 52/52 vitest, including 5 for the licence-notice tooling;
  * typecheck, lint and build clean;
  * `npm audit` (production, high) clean;
  * the build writes `third-party-licenses.txt` (35 packages, all permissive).
* **E2E:** last run on Day 02. Day 03 changed no runtime code, and Docker was not available on
  2026-12-26 (see Environment). On Day 02 the full journey passed against the rebuilt Docker stack in
  22.7 s, and the stack served
  `/third-party-licenses.txt` and the piece licence files. The journey:
  1. register, import, analyse;
  2. synced navigation;
  3. key moment, coach and level switch;
  4. live probe;
  5. MP4 render and download;
  6. claim a side, Insights;
  7. public share opened signed-out, then revoked.
* **CI:** PR #5 (Days 01–02) passed backend, frontend and docker, and was merged as `9597f12`.

## Environment

* WSL2 Ubuntu 26.04.1, Python 3.12.14 (uv 0.13.9), Node 22.22.1 (npm 9.2.0).
* **Docker 29.8.1 and Compose v5.5.1** were available on Day 02. On 2026-12-26 the `docker` command was
  missing from WSL, which means Docker Desktop's WSL integration is switched off. To re-enable it: Docker
  Desktop → Settings → Resources → WSL integration.
* Rootless local runtime in `.runtime/` (ADR-0007): PostgreSQL 18.3 on :5433, Redis 8.0.5 on :6380,
  Stockfish 17.1. FFmpeg n9.0.2 comes from `imageio-ffmpeg`.
* Playwright Chromium needs `LD_LIBRARY_PATH=$PWD/.runtime/root/usr/lib/x86_64-linux-gnu`
  (libnspr4, libnss3, libasound).

## Running locally

**With Docker:** `docker compose up -d --build`, then
`E2E_BASE_URL=http://127.0.0.1:8000 npx playwright test` in `frontend/`.

**Without Docker:**
1. Run `scripts/dev-services.sh start`.
2. In `backend/`, with `DJANGO_DEBUG=true`, start:
   * `manage.py runserver`;
   * `celery -A config worker -Q analysis,default,ai -c 4 -n main@%h`;
   * `celery -A config worker -Q video -c 1 -n video@%h`.
3. In `frontend/`, run `npx vite`.

## Next task

**Day 04 — Design research and visual direction.** The goal is to turn "The Chess Observatory" into a
specific, documented direction.
* Research a small number of chess, editorial data-viz and professional SaaS references. Extract
  patterns; copy no layouts.
* Define colour roles, typography (licence and Latin/Cyrillic coverage), grid, spacing, density, board
  palette, piece style, icons, chart language and motion.
* Resolve the gaps from the audit: amber versus the roadmap's lime/mint accent; Fraunces has no Cyrillic;
  the piece set (R-02, LR-2).
* Deliverables: `docs/design/DESIGN_DIRECTION.md`, a reference board, and a first draft of the tokens.

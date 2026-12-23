# ChessLens — Project State

_Last updated: 2026-12-23 · after **Day 02** of the 54-day roadmap · Day 01 commit `c20825f`_

This is the single current status source. The plan and per-day status are in
[IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md), the daily history is in [DAY_LOG.md](DAY_LOG.md), and
the starting point is recorded in [docs/audits/BASELINE_AUDIT.md](docs/audits/BASELINE_AUDIT.md).

## Current position

* **Roadmap:** Days 01–02 are **DONE**. **Next: Day 03**, product scope, user flows and the API contract.
* **Distribution intent (owner, 2026-12-23):** a portfolio project published as open source. ChessLens's
  own code is MIT; third-party licences and open legal questions are in `docs/licensing.md` (ADR-0008).
* The roadmap is executed against existing code that already implements most features. Each day verifies
  its acceptance criteria against that code and closes the gaps (see IMPLEMENTATION_PLAN.md, "Executing the
  roadmap against the existing codebase").

## Completed under the roadmap

| Day | Result | Evidence |
|---|---|---|
| 01 | Baseline recorded: environment, structure, checks, UI, findings, gaps per day | `docs/audits/BASELINE_AUDIT.md`, `docs/audits/BASELINE_TEST_REPORT.md` |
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

Nothing. Day 02 is closed; Day 03 has not started.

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
| R-16 | A job that is still *queued* when Redis restarts is never recovered (Redis runs without persistence; the reaper only handles *running* jobs). Found on Day 02. | Day 24 |
| T-1 | 33 "No directory at backend/staticfiles/" warnings in pytest | Day 12 |
| — | Stockfish differs by environment: local 17.1, CI 16, Docker 15.1. Analysis works everywhere but classifications can differ slightly. | Day 18 |
| — | No live LLM call has been made (no API key in this environment); providers are tested with mocked clients | Day 37 / 38 |
| — | python-chess's engine thread is non-daemon. Scripts using the engine must call `shutdown_engine()`; Celery does this on worker shutdown, and pytest uses a session fixture. | — |

## Test status (2026-12-23, Day 02 working tree)

* **Backend:**
  * 148/148 pytest (real PostgreSQL, Stockfish 17.1 and FFmpeg; includes a render-twice SHA-256
    determinism check of a real MP4, and 7 tests for the pip-audit gate);
  * ruff and mypy (strict, 84 files) clean, migrations up to date, bandit (`apps config tools`) clean;
  * the dependency audit gate passes, with one accepted finding (R-03).
* **Frontend:**
  * 52/52 vitest, including 5 for the licence-notice tooling;
  * typecheck, lint and build clean;
  * `npm audit` (production, high) clean;
  * the build writes `third-party-licenses.txt` (35 packages, all permissive).
* **E2E:** the full journey passes against the rebuilt Docker stack in 22.7 s. The stack serves
  `/third-party-licenses.txt` and the piece licence files. The journey:
  1. register, import, analyse;
  2. synced navigation;
  3. key moment, coach and level switch;
  4. live probe;
  5. MP4 render and download;
  6. claim a side, Insights;
  7. public share opened signed-out, then revoked.
* **CI:** the last run on `main` (2026-12-20) passed. The Day 01–02 branch is verified on GitHub before it is merged.

## Environment

* WSL2 Ubuntu 26.04.1, Python 3.12.14 (uv 0.13.9), Node 22.22.1 (npm 9.2.0).
* **Docker 29.8.1 and Compose v5.5.1 are available.** The full stack runs and is healthy at
  http://localhost:8000.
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

**Day 03 — Product scope, flows and API contract.** Write `docs/product/USER_FLOWS.md` covering:
* sign-up, import, multi-game selection, analysis, replay and mistake investigation;
* coach, history, analytics, sharing and video export.

For each flow, record:
* permissions;
* loading, error and empty states;
* the data source of every core screen;
* whether it is Phase 1 or later.

Write `docs/api/API_CONTRACT.md` from the real DRF endpoints, including the error envelope and
pagination. Start an acceptance checklist. Confirm that every external credential is optional and
configurable.

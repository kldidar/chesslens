# ChessLens — Project State

_Last updated: 2026-12-23 · after **Day 01** of the 54-day roadmap · baseline commit `1750421`_

This is the single current status source. The plan and per-day status are in
[IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md), the daily history is in [DAY_LOG.md](DAY_LOG.md), and
the starting point is recorded in [docs/audits/BASELINE_AUDIT.md](docs/audits/BASELINE_AUDIT.md).

## Current position

* **Roadmap:** Day 01 (repository and environment audit) is **DONE**. **Next: Day 02**, the architecture,
  risk register and licensing gate.
* The roadmap is executed against existing code that already implements most features. Each day verifies
  its acceptance criteria against that code and closes the gaps (see IMPLEMENTATION_PLAN.md, "Executing the
  roadmap against the existing codebase").

## Completed under the roadmap

| Day | Result | Evidence |
|---|---|---|
| 01 | Baseline recorded: environment, structure, checks, UI, findings, gaps per day | `docs/audits/BASELINE_AUDIT.md`, `docs/audits/BASELINE_TEST_REPORT.md` |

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

Nothing. Day 01 is closed; Day 02 has not started.

## Blocked / decisions needed from the owner

* **Q1, distribution intent:** portfolio, open source (under which licence) or commercial? This is needed
  for the Day 02 licensing ADR. The repository is public and has no LICENSE.
* **Q2, BF-1:** a scoped `pip-audit` exception for CVE-2026-137940 (recommended) or keep CI failing until
  Pillow releases a fix?
* **Q3, publishing:** push each day's commits to `origin/main` directly, or through a PR per day? The
  Day 01 commit is local until this is answered.

## Bugs and known issues

| ID | Issue | Planned |
|---|---|---|
| BF-1 | `pip-audit` fails on Pillow 13.0.0 CVE-2026-137940 (ImageMath; not reachable in ChessLens; no fix released). The next CI run on `main` will fail in the backend job. | Day 02 decision |
| UI-1 | Every signed-in page overflows by 254 px at 768 px (app header) | Day 11 |
| UI-1b | 1 px overflow at 390 px on signed-in pages, 4 px on the landing page | Day 11 / 49 |
| UI-2 | At 1440×900, opening a key moment scrolls the board out of view | Day 34 / 36 |
| D-1/D-2 | `ARCHITECTURE.md` drift (paths; share tokens are 144-bit, not 256-bit); missing `docs/security.md`, `docs/testing.md`, `docs/licensing.md` | Day 02 / 53 |
| T-1 | 33 "No directory at backend/staticfiles/" warnings in pytest | Day 12 |
| — | Stockfish differs by environment: local 17.1, CI 16, Docker 15.1. Analysis works everywhere but classifications can differ slightly. | Day 18 |
| — | No live LLM call has been made (no API key in this environment); providers are tested with mocked clients | Day 37 / 38 |
| — | python-chess's engine thread is non-daemon. Scripts using the engine must call `shutdown_engine()`; Celery does this on worker shutdown, and pytest uses a session fixture. | — |

## Test status (2026-12-23, commit `1750421`)

* **Backend:**
  * 141/141 pytest (real PostgreSQL, Stockfish 17.1 and FFmpeg; includes a render-twice SHA-256
    determinism check of a real MP4);
  * ruff and mypy (strict) clean, migrations up to date, bandit clean;
  * **pip-audit fails (BF-1)**.
* **Frontend:** 47/47 vitest; typecheck, lint and build clean; `npm audit` (production, high) clean.
* **E2E:** the full journey passes against the Docker stack in 19.7 s:
  1. register, import, analyse;
  2. synced navigation;
  3. key moment, coach and level switch;
  4. live probe;
  5. MP4 render and download;
  6. claim a side, Insights;
  7. public share opened signed-out, then revoked.
* **CI:** the last run on `main` (2026-12-20) passed; the next run will fail on BF-1.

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

**Day 02 — Architecture, risk register and licensing gate.** Correct `ARCHITECTURE.md` (D-1), write
`docs/RISK_REGISTER.md` (including BF-1 and the GPL items), map ADR-0001…0007 to the roadmap's ADR list,
write the licensing and distribution ADR (it needs Q1), and record the source and licence of every major
dependency.

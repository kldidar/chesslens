# ChessLens — Project State

_Last updated: 2026-12-30 · after **Day 06** of the 54-day roadmap · `main` on GitHub at `1fcf19b`
(Days 01–05 merged: PR #5, #6 and #7); Day 06 is on the branch `roadmap/day-06`_

This is the single current status source. The plan and per-day status are in
[IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md), the daily history is in [DAY_LOG.md](DAY_LOG.md), and
the starting point is recorded in [docs/audits/BASELINE_AUDIT.md](docs/audits/BASELINE_AUDIT.md).

## Current position

* **Roadmap:** Days 01–06 are **DONE**. **Next: Day 07**, user identity and authentication.
* **Distribution intent (owner, 2026-12-23):** a portfolio project published as open source. ChessLens's
  own code is MIT; third-party licences and open legal questions are in `docs/licensing.md` (ADR-0008).
* **Audience and languages (owner, 2026-12-26):** coaches are a primary audience next to players;
  release 1 ships in English and Russian (ADR-0009). Product facts for design work are in `PRODUCT.md`.
* **Visual direction (Day 04):** `docs/design/DESIGN_DIRECTION.md` and ADR-0010. The token values in
  `docs/design/tokens.draft.json` are a tested draft until Day 10 implements them.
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
| 06 | The backend foundation verified (settings from the environment, health probes, error envelope, request-ID logging with secret redaction, CSRF/CORS, owner-scoped views) and its gaps closed: 401 with a challenge for "not signed in" everywhere (API-3), one shape for validation `details` (API-5), every list paginated with the SPA following pages (API-2), no API version in release 1 by decision (API-6). Production settings now refuse to load without `DJANGO_ALLOWED_HOSTS`. 18 new backend tests and 2 frontend tests; the E2E journey passed against a local stack. | ADR-0012, `backend/apps/common/authentication.py`, `backend/apps/common/api.py`, `backend/tests/test_api_conventions.py`, `backend/tests/test_settings_validation.py`, `frontend/src/lib/api.ts`, `docs/api/API_CONTRACT.md` |
| 05 | The four core screens (landing, game library, Analysis Studio in replay, a critical blunder) prototyped as CSS from the tokens with real Stockfish analyses, captured at 1440, 834 and 390 px in English and Russian, plus Paper at 1280 × 720 for projectors. The renderer fails on sideways scrolling at every breakpoint edge. The navigation model, the three-column Studio and the bottom sheets decided. Nine findings, among them the Paper timeline contrast (1.06:1) and the F shortcut that fails with a Russian keyboard layout. | `docs/design/SCREEN_MAP.md`, `docs/design/INTERACTION_SPEC.md`, ADR-0011, `docs/design/prototypes/`, `docs/design/tools/render-screens.mjs`, `docs/design/tools/export_analysis.py` |
| 04 | Visual direction "The Chess Observatory": signal-mint accent chosen on colour-vision margins; Graphite and Paper themes; Geologica, Literata and JetBrains Mono with Latin and Cyrillic checked in the font files; the lens reticle as the signature and the new mark; board, icon, chart and motion language. A tested tokens draft (57 stored checks). A reference board with five plates rendered from a real analysis. The piece licence traced to the author's own BSD-3 revisions. | `docs/design/DESIGN_DIRECTION.md`, `docs/design/REFERENCE_BOARD.md`, `docs/design/tokens.draft.json`, `frontend/tooling/design-tokens.test.ts`, `PRODUCT.md`, ADR-0009, ADR-0010 |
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

Nothing. Day 06 is closed; Day 07 has not started.

## Blocked / decisions needed from the owner

* Q1 (distribution intent) and Q2 (BF-1) were answered on 2026-12-23. The answers are recorded in
  ADR-0008 and R-03.
* **Q3, publishing:** each day's commits are pushed to a `roadmap/…` branch and opened as a pull request,
  so CI runs on GitHub. **Standing approval (owner, 2026-12-30):** once every CI check of a day's pull
  request is green, it is merged without asking again (a merge commit; the branch is kept). A red check is
  fixed first; nothing is merged red. PR #6 (Days 03–04) and PR #7 (Day 05) were merged this way, as
  `5fb7eb5` and `1fcf19b`. The connection to GitHub from this machine is unreliable (refused or TLS resets
  at times), so pushes and API calls are retried.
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
| UI-1 | Every signed-in page overflows by 254 px at 768 px (app header) | Day 11 |
| UI-1b | 1 px overflow at 390 px on signed-in pages, 4 px on the landing page | Day 11 / 49 |
| UI-2 | At 1440×900, opening a key moment scrolls the board out of view. The Day 05 layout (ADR-0011) removes the cause: the moment panel has its own column | Day 34 / 36 |
| UI-3 | The F (flip) shortcut tests `event.key`, so it does nothing with a Russian keyboard layout. Found on Day 05 (F-05-2) | Day 28 |
| D-1/D-2 | **Partly fixed on Day 02:** `ARCHITECTURE.md` corrected, `docs/licensing.md` written, and the dangling `docs/testing.md` reference removed. Still missing: a consolidated `docs/security.md`. | Day 51 / 53 |
| BF-2 | **Privacy:** deleting a game deletes its render rows by cascade but leaves the MP4 files in storage, and the retention purge never finds them. Verified on Day 03 with a throwaway test. | Day 08, or sooner if the owner asks |
| API-1, API-4 | Contract issues found on Day 03 (details in `docs/api/API_CONTRACT.md` §5): GET probes bypass the probe throttle (R-17); CSRF failures on login and register return HTML. API-2, 3, 5 and 6 were resolved on Day 06 (ADR-0012). | Days 07, 25 |
| R-16 | A job that is still *queued* when Redis restarts is never recovered (Redis runs without persistence; the reaper only handles *running* jobs). Found on Day 02. | Day 24 |
| T-1 | 33 "No directory at backend/staticfiles/" warnings in pytest | Day 12 |
| — | Stockfish differs by environment: local 17.1, CI 16, Docker 15.1. Analysis works everywhere but classifications can differ slightly. | Day 18 |
| — | No live LLM call has been made (no API key in this environment); providers are tested with mocked clients | Day 37 / 38 |
| — | python-chess's engine thread is non-daemon. Scripts using the engine must call `shutdown_engine()`; Celery does this on worker shutdown, and pytest uses a session fixture. | — |

## Test status (2026-12-30, Day 06 working tree)

* **Backend:**
  * 169/169 pytest (real PostgreSQL, Stockfish 17.1 and FFmpeg). The suite includes:
    * a render-twice SHA-256 determinism check of a real MP4;
    * 7 tests for the pip-audit gate;
    * 3 API-contract tests, checked against deliberate mutations of the contract;
    * 11 tests of the API conventions (401 on eight protected routes, CSRF stays 403, one `details`
      shape, every list paginated) and 7 of the production settings checks, one of them against the
      Dockerfile's build step (Day 06);
  * ruff and mypy (strict, 85 files) clean, migrations up to date, bandit (`apps config tools`) clean;
  * the dependency audit gate passes, with one accepted finding (R-03).
* **Frontend:**
  * 62/62 vitest, including 5 for the licence-notice tooling, 8 for the design tokens (colour maths,
    alias resolution, all 57 stored checks, a mutation that must fail, the mint-versus-lime margin) and 2
    for `api.getAll` (Day 06);
  * typecheck, lint and build clean;
  * `npm audit` (production, high) clean;
  * the build writes `third-party-licenses.txt` (35 packages, all permissive).
* **E2E:** passed on Day 06 (20.7 s) against a local stack: Django, both Celery workers and the Vite dev
  server, because Docker's WSL integration was off. On Day 02 it also passed against the Docker stack,
  which served `/third-party-licenses.txt` and the piece licence files. The journey:
  1. register, import, analyse;
  2. synced navigation;
  3. key moment, coach and level switch;
  4. live probe;
  5. MP4 render and download;
  6. claim a side, Insights;
  7. public share opened signed-out, then revoked.
* **CI:** PR #5 (Days 01–02), PR #6 (Days 03–04) and PR #7 (Day 05) passed backend, frontend and docker,
  and were merged as `9597f12`, `5fb7eb5` and `1fcf19b`.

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
2. In `backend/`, run `uv run python manage.py migrate` (after every pull that adds a migration; on Day 06
   the local database was missing `sharing.0001_initial`, and only the E2E journey noticed).
3. In `backend/`, with `DJANGO_DEBUG=true`, start:
   * `manage.py runserver`;
   * `celery -A config worker -Q analysis,default,ai -c 4 -n main@%h`;
   * `celery -A config worker -Q video -c 1 -n video@%h`.
4. In `frontend/`, run `npx vite`.

## Next task

**Day 07 — User identity and authentication.** Goal: real user access control, verified against the
existing auth code (custom email user model, session auth, CSRF, the `auth` rate limit).
* User model strategy, registration, login and logout, password reset, profile basics, permission
  helpers, the secure cookie decision, rate limits and tests. No social sign-in until a provider is
  chosen and credentials exist.
* Known gaps: no password reset (it needs an email provider, which must stay optional; F-01 in
  `docs/product/USER_FLOWS.md`); a CSRF failure on login or register returns Django's HTML page instead
  of the JSON envelope (API-4).
* Deliverables: a working auth API and tests.
* Acceptance: anonymous users cannot reach private games; user A cannot read or change user B's
  resources; auth failures are handled safely.

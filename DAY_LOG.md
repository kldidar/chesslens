# ChessLens — Day log

One entry per roadmap day ([IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)), newest first.
Each entry records the objective, what changed, the checks that ran and their results, and what remains.
A commit cannot contain its own hash, so each day's hash is recorded at the top of the next day's entry.

---

## Day 03 — Product scope, flows and API contract

* **Date:** 2026-12-26
* **Status:** DONE
* **Previous day's commits:** Day 02 = `7b27aa4`, `fe0ba6a`, `5521312`. Days 01–02 were merged through
  PR #5 as `9597f12` after CI passed (backend, frontend, docker).
* **Commits:**
  * `day-03: docs: define product flows and API contracts`;
  * `day-03: test(api): keep the API contract in sync with the URL routes`.

### Objective
Turn the vision into implementable workflows:
* map every flow, with user stories, permissions, and loading, error and empty states;
* define the core API resource shapes;
* separate release-1 features from later enhancements;
* make sure that every external credential is optional.

### Tasks
- [x] Flows F-01…F-12, written from the code (routes, hooks, views, serializers, services), not from
  memory: sign-up, import, multi-game selection, library and history, analysis, replay, mistake
  investigation, coach, analytics, sharing, video export, settings.
- [x] A screen inventory (11 routes). Each screen has a purpose, a data source, an access rule, and
  loading, error and empty states.
- [x] A permissions matrix: anonymous, owner, another user, share-link holder.
- [x] R1 versus later (product labels, kept separate from the roadmap's engineering phases), plus a list
  of later enhancements.
- [x] External credentials: only the AI provider keys. They are optional (`AI_PROVIDER=none` is the
  default) and covered by an existing test. Email is not used.
- [x] API contract:
  * conventions, status codes, pagination and throttles;
  * an endpoint index of all 31 routes;
  * resource shapes;
  * an error catalogue of every code the backend can return;
  * known issues.
- [x] An initial acceptance checklist, with an owner day for every item.

### What changed
* `docs/product/USER_FLOWS.md` and `docs/api/API_CONTRACT.md` (new).
* `backend/tests/test_api_contract.py` (new). It checks:
  * every `/api/` route and its methods against the contract's endpoint index, in both directions;
  * every error code in the backend (`code=`, `error_body(`, `default_code`, the DRF mapping,
    `mark_failed(`) against the error catalogue.
* `IMPLEMENTATION_PLAN.md`: Day 03 marked DONE; the new findings added to the gap notes of Days 06, 07, 08
  and 25.
* `docs/RISK_REGISTER.md`: R-17.
* Links added from `README.md`, `ARCHITECTURE.md` and `CLAUDE.md`. `CLAUDE.md` gained a new rule: an API
  change updates the contract.

### How claims were verified
* **Routes and methods:** collected from Django's URL resolver, not from reading `urls.py`.
* **Unauthenticated responses:** observed with the test client.
  * DRF endpoints answer 403 `not_authenticated`; the video file view answers 401 (API-3).
  * A CSRF failure on login returns Django's HTML 403 page (API-4).
* **BF-2:** a throwaway test rendered a real MP4, deleted the game through the API, and listed the media
  folder.
  * The render rows were gone (0), but the MP4 file was still there.
  * The test was deleted afterwards and is not committed.
* **The contract test was checked against four deliberate mutations of the contract**, and each one made
  it fail: a missing route, wrong methods, a missing error code, an invented route. The document was then
  restored byte for byte.
* **A flaky case was found and fixed before commit.** In the full suite DRF had added `head` to the
  ViewSet's shared `actions` dict during earlier requests, so the result depended on test order. HEAD and
  OPTIONS are now ignored, since GET implies them.

### Checks run (results)
| Check | Result |
|---|---|
| Backend ruff / mypy (strict) / bandit / dependency audit gate | pass / pass (84 files) / pass / pass (1 accepted finding, R-03) |
| Backend pytest | **151 passed** (148 + 3 contract tests) |
| Frontend typecheck / lint / vitest | pass / pass / **52 passed** (no frontend code changed) |
| E2E | not run: no runtime code changed, and Docker's WSL integration was off on this date |

### Findings during the day
* **BF-2:** deleting a game orphans its MP4 files. This is a privacy and data-retention bug. Owner: Day 08,
  unless the owner asks for it sooner.
* **API-1 / R-17:** GET probes enqueue engine work outside the probe throttle. Owner: Day 25.
* **API-2…API-6:** pagination, 401 versus 403, CSRF HTML response, two `details` shapes, no API version.
  Owners: Days 06 and 07.

### Remaining / handed on
* **Day 04:** design direction. It includes the accent colour, Cyrillic font coverage and the piece set
  (R-02).

---

## Day 02 — Architecture, risk register and licensing gate

* **Date:** 2026-12-23
* **Status:** DONE
* **Previous day's commit:** Day 01 = `c20825f` (`day-01: chore: audit repository and record baseline`)
* **Commits:**
  * `day-02: build(ci): gate pip-audit with documented, self-expiring exceptions`;
  * `day-02: chore(legal): license ChessLens under MIT and ship third-party notices`;
  * `day-02: docs: define architecture and licensing decisions`.

### Objective
Decide the major boundaries before more code is written. That covers the architecture, queues, storage
and deployment, and the licence of every dependency. Flag GPL obligations, and settle the distribution
intent.

### Owner decisions used
* **Q1:** "It is basically a portfolio project, but i want it to be also as an open-source project. Add
  license too any license that needed". Result: MIT for ChessLens, plus a full third-party inventory.
* **Q2:** "Do what you think will best suit this project". Result: a scoped pip-audit exception that
  expires on its own, instead of a red CI or an ignore flag.

### Tasks
- [x] Architecture: Django monolith, React SPA, PostgreSQL, Redis/Celery.
  * Four queues (`analysis`, `default`, `ai`, `video`), with concurrency and reasons.
  * Engine-probe flow; storage abstraction decision (R-07); deployment assumptions; module dependency map.
  * D-1 drift fixed in `ARCHITECTURE.md`.
- [x] Licence review, with sources recorded in `docs/licensing.md`:
  * Stockfish; python-chess; FFmpeg build options (`-buildconf`: GPL-3.0 with libx264).
  * The chessboard and rules packages (react-chessboard, chess.js; chessground rejected).
  * Charting and animation (d3, motion), icons, fonts (copyrights read from the TTF name tables).
  * Pieces (Wikimedia Commons and Lichess provenance), Remotion terms, PostgreSQL, Redis 8, Cairo, and
    every backend runtime package.
- [x] GPL obligations flagged: distributed combinations with python-chess (LR-1), and publishing images
  (LR-3). Unresolved questions LR-1…LR-5 are marked for review, not guessed.
- [x] Distribution intent confirmed: a portfolio project, published as open source.
- [x] Deliverables:
  * `ARCHITECTURE.md`, `docs/RISK_REGISTER.md`;
  * ADR-0008 (roadmap "ADR-002");
  * a dated update to ADR-0001 (roadmap "ADR-001");
  * update notes in ADR-0003 (piece licence) and ADR-0007 (Docker now available).

### What changed
* **Licence files:**
  * `LICENSE` (MIT);
  * `license` fields in `backend/pyproject.toml` and `frontend/package.json` (plus the lockfile root);
  * `OFL.txt` now names all three fonts (the Fraunces and JetBrains Mono notices were missing; Inter's
    year was wrong);
  * `LICENSE.md` and `COPYING` (GPL-2.0) beside both copies of the cburnett pieces.
* **Browser notices:** a Vite plugin (`frontend/tooling/third-party-licenses.ts`, with tests) writes
  `dist/third-party-licenses.txt`. It walks the bundle's module graph and each package's runtime
  dependency closure, since react-chessboard inlines @dnd-kit. The build fails on any licence outside
  MIT, ISC, BSD-2/3, 0BSD, Apache-2.0 and OFL-1.1. When the closure walk briefly included build-only
  packages, it caught `lightningcss` (MPL-2.0), which showed the gate works.
* **CI:**
  * backend: `tools/pip_audit_gate.py` replaces bare pip-audit, and bandit now also scans `tools/`;
  * frontend: checks the notices file is produced;
  * docker: checks the image contains it.
* **Documentation:**
  * `docs/licensing.md`, `docs/RISK_REGISTER.md`, ADR-0008 and a short `CLAUDE.md`;
  * README "License" section;
  * `playwright.config.ts` no longer points at the missing `docs/testing.md`;
  * the video methodology's piece-licence line is corrected.

### Checks run (results)
| Check | Result |
|---|---|
| Backend ruff / mypy (strict) / makemigrations --check / bandit (`apps config tools`) | pass / pass (84 files) / pass / pass |
| Backend pytest (real PostgreSQL, Stockfish 17.1, FFmpeg) | **148 passed** (141 + 7 gate tests) |
| Dependency audit gate | pass: 1 accepted finding (R-03), no others |
| Frontend typecheck / lint / vitest / build / npm audit | pass / pass / **52 passed** / pass / 0 vulnerabilities |
| Notices file | 35 packages (MIT, ISC, BSD-2-Clause, 0BSD, OFL-1.1) plus the piece licence; entry chunk unchanged at 383.82 kB |
| Docker stack rebuilt | readiness OK; `/third-party-licenses.txt`, `/pieces/cburnett/LICENSE.md` and `COPYING` all return 200 |
| E2E journey against Docker | **1 passed** (22.7 s) |

### Findings during the day
* R-16: a job still *queued* when Redis restarts is never recovered. Found while checking the reaper for
  `ARCHITECTURE.md`; handed to Day 24.
* ADR-0003 claimed the pieces were "used under BSD", but our copies came through Lichess (GPL-2.0+).
  Corrected by ADR-0008, with LR-2 open.
* An agent's `npm ci --dry-run` emptied `frontend/node_modules` (npm 9.2 behaviour). It was restored with
  `npm ci` from the unchanged lockfile. Avoid `npm ci --dry-run` on this machine.

### Remaining / handed on
* Legal review: LR-1…LR-5 (`docs/licensing.md`).
* Day 03: product flows and the API contract.
* Later days own: R-02 (Days 04/27/44), R-04 (Days 18/26), R-07 (Day 47), R-08 (Day 25), R-13 (Day 12)
  and R-16 (Day 24).

---

## Day 01 — Repository and environment audit

* **Date:** 2026-12-23
* **Status:** DONE
* **Baseline commit:** `1750421` (main)
* **Commit:** `day-01: chore: audit repository and record baseline`

### Objective
Establish the real starting point before the roadmap is executed. Inspect the repository, the environment,
the services, the tests and the UI; run every baseline check without changing behaviour; record failures
with evidence.

### Tasks
- [x] Git state, history, remotes and branches; tracked versus ignored files (no secrets or user data tracked)
- [x] Tool versions: Python, uv, Node, npm, Docker, Compose, Stockfish (local, Docker, CI) and FFmpeg
- [x] Dependency manifests (`backend/pyproject.toml` plus `uv.lock`; `frontend/package.json` plus lockfile)
- [x] Backend and frontend structure mapped to the roadmap modules and entities; API surface listed
- [x] Docker Compose topology, Celery queues and concurrency, health checks
- [x] Claude instructions and MCP configuration in the repository
- [x] Baseline checks:
  * backend: ruff, ruff format, mypy, migrations, pytest, `check --deploy`, bandit, pip-audit;
  * frontend: typecheck, lint, vitest, build, npm audit;
  * the E2E journey against Docker.
- [x] UI capture of 10 screens × 3 widths, with horizontal-overflow measurement
- [x] Missing and duplicated code and configuration; documentation drift; gaps against the roadmap
- [x] Documents written:
  * `docs/audits/BASELINE_AUDIT.md` and `docs/audits/BASELINE_TEST_REPORT.md`;
  * `IMPLEMENTATION_PLAN.md` replaced by the 54-day roadmap plus a status table;
  * `DAY_LOG.md` and `CHANGELOG.md` created;
  * `PROJECT_STATE.md` updated.

### What changed
Documentation only. No application code, configuration, tests or dependencies were modified.

### Checks run (results)
| Check | Result |
|---|---|
| Backend: ruff check / mypy (strict) / makemigrations --check / bandit | pass / pass (82 files) / pass / pass |
| Backend pytest (real PostgreSQL, Stockfish 17.1, FFmpeg) | **141 passed** |
| Backend pip-audit | **FAIL**: Pillow 13.0.0, CVE-2026-137940, no fix released (BF-1) |
| Backend ruff format --check | 44 files would be reformatted (not enforced by CI) |
| Frontend typecheck / lint / vitest / build / npm audit | pass / pass / **47 passed** / pass / 0 vulnerabilities |
| E2E journey against the Docker stack (Stockfish 15.1) | **1 passed** (19.7 s) |
| Overflow at 768 px | **254 px on every signed-in page** (UI-1) |

### Screenshots
Thirty captures were taken with a throwaway Playwright script outside the repository. They were reviewed,
not committed, because they contain a throwaway account and would add binary weight. The overflow figures
and the observations are in the audit. Committed before/after evidence is a Day 49 deliverable.

### Findings (details in the audit)
* BF-1: the pip-audit failure (Pillow advisory, unreachable in ChessLens, no fix yet).
* UI-1, UI-1b and UI-2: tablet header overflow; 1–4 px mobile overflow; the board leaves the viewport
  when a key moment opens at 1440×900.
* D-1…D-5: `ARCHITECTURE.md` drift (paths; "256-bit" share tokens are really 144-bit); missing
  `docs/security.md`, `docs/testing.md` and `docs/licensing.md`; roadmap-to-existing file mapping.
* DUP-1…DUP-4: colour tokens duplicated between the frontend and the video renderer; piece SVGs in two
  places; logo drawn twice; local and Compose worker layouts differ.
* Gaps by day: licensing (02), visual direction (04/05), API versioning (06), password reset (07), library
  filters (16), task correlation IDs (24), per-user analysis cap (25), quality documents (49–51), missing
  documentation (53).

### Remaining / handed to Day 02
* Decisions needed from the owner: distribution intent (Q1), how to handle BF-1 (Q2), and the publishing
  policy for day commits (Q3). See the audit, §10.
* Day 02: `ARCHITECTURE.md` (fix D-1), `docs/RISK_REGISTER.md`, a licensing and distribution ADR, and
  architecture ADR mapping.

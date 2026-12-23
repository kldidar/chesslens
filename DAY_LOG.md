# ChessLens — Day log

One entry per roadmap day ([IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)), newest first.
Each entry records the objective, what changed, the checks that ran and their results, and what remains.
A commit cannot contain its own hash, so each day's hash is recorded at the top of the next day's entry.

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

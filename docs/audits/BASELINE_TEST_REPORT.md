# Baseline test and build report — Day 01

_Recorded 2026-12-23 against commit `1750421` (main, clean working tree, in sync with `origin/main`)._

This is the evidence behind [BASELINE_AUDIT.md](BASELINE_AUDIT.md). Every result below was produced on
this date by the command shown; nothing was changed in the code before running them.

## Environment used

| Item | Value |
|---|---|
| OS | Ubuntu 26.04.1 LTS on WSL2 (kernel 6.18.58.1-microsoft-standard-WSL2) |
| Python | 3.12.14 (uv 0.13.9, `backend/.venv`) |
| Node / npm | v22.22.1 / 9.2.0 |
| Docker / Compose | 29.8.1 / v5.5.1 |
| PostgreSQL / Redis (local) | 18.3 on :5433 / 8.0.5 on :6380 (rootless runtime, `scripts/dev-services.sh start`) |
| Stockfish | local 17.1 (`.runtime/`); Docker image 15.1 (Debian bookworm package); CI 16 (Ubuntu 24.04 package, observed in earlier CI runs) |
| FFmpeg | n9.0.2 (bundled by `imageio-ffmpeg` 0.8.2) |
| Playwright Chromium | needs `LD_LIBRARY_PATH=$PWD/.runtime/root/usr/lib/x86_64-linux-gnu` on this machine |

## Backend (`cd backend`)

| Check | Command | Result |
|---|---|---|
| Lint | `uv run ruff check .` | **pass**: "All checks passed!" |
| Format | `uv run ruff format --check .` | **not enforced**: 44 files would be reformatted, 52 already formatted. CI does not run it. |
| Types | `uv run mypy .` | **pass**: "no issues found in 82 source files" (strict mode) |
| Migrations | `DJANGO_SETTINGS_MODULE=config.settings_test uv run python manage.py makemigrations --check --dry-run` | **pass**: "No changes detected" |
| Tests | `uv run pytest --durations=10` | **pass**: 141 collected, 141 passed. Real PostgreSQL, Stockfish 17.1 and FFmpeg. 33 warnings, all "No directory at: backend/staticfiles/" from WhiteNoise. |
| Deploy check | `DJANGO_DEBUG=false DJANGO_SECRET_KEY=<random> uv run python manage.py check --deploy` | 4 warnings: W004 HSTS, W008 SSL redirect, W012/W016 secure cookies. Expected for a plain-HTTP local run. All four are configurable through `SECURE_HSTS_SECONDS`, `SECURE_SSL_REDIRECT` and `SECURE_COOKIES`. |
| Static security | `uv run bandit -q -ll -r apps config` | **pass**: no medium or high findings |
| Dependency audit | `uv run pip-audit` | **FAIL (exit 1)**: `pillow 13.0.0 CVE-2026-137940`, no fixed version available. See BF-1 in the audit. |

The slowest tests were `test_real_mp4_is_deterministic` (2.30 s), the deterministic-explanation validation (1.63 s)
and `test_shared_video_streams_publicly_until_revoked` (1.53 s). The whole suite runs in under a minute on this
machine.

## Frontend (`cd frontend`)

| Check | Command | Result |
|---|---|---|
| Types | `npm run typecheck` | **pass** (strict, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`) |
| Lint | `npm run lint` | **pass** |
| Unit and component tests | `npx vitest run` | **pass**: 10 files, 47 tests, 2.95 s |
| Production build | `npm run build` | **pass**: built in 653 ms, 9 lazy route chunks |
| Dependency audit | `npm audit --audit-level=high --omit=dev` | **pass**: "found 0 vulnerabilities" |

### Bundle baseline (from `vite build`)

| Chunk | Size | gzip |
|---|---|---|
| `index` (entry: React, router, query client, shell) | 383.82 kB | 121.11 kB |
| `ChessBoard` (react-chessboard) | 110.60 kB | 34.15 kB |
| `Landing` (includes `motion`) | 100.70 kB | 37.79 kB |
| `workspaceControls` | 47.28 kB | 14.38 kB |
| `layout-fetched` | 36.60 kB | 11.67 kB |
| `InsightsPage` | 21.13 kB | 6.54 kB |
| `GameWorkspace` | 17.28 kB | 5.96 kB |
| CSS | 55.73 kB | 12.25 kB |

Fonts are split by subset. Fraunces ships only Latin, Latin Extended and Vietnamese. Inter and JetBrains Mono
also ship Cyrillic.

## End to end (real stack, nothing mocked)

| Check | Command | Result |
|---|---|---|
| Readiness | `curl http://127.0.0.1:8000/api/health/ready/` | `{"status":"ok","components":{"database":"ok","redis":"ok","engine":"ok","ffmpeg":"ok"},"ai_provider":"deterministic"}` |
| Journey | `E2E_BASE_URL=http://127.0.0.1:8000 npx playwright test` against the Docker stack | **pass**: 1 test in 19.7 s |

The journey covers these steps against the real stack:
1. Register.
2. Import the sample PGN.
3. Stockfish analysis on the Celery worker.
4. Synchronised keyboard, move list and graph navigation.
5. Key moment.
6. Engine-based coach explanation and level switch.
7. Exploration with a live engine probe.
8. MP4 render on the video worker and verified download.
9. Claim a side.
10. Insights with observations only.
11. Public share link opened signed-out, then revoked.

## UI capture

The throwaway script `baseline-shots.cjs` used Playwright. It is kept outside the repository because it is
evidence, not product code. It registered a fresh user on the Docker stack, imported and analysed the sample
game, captured 30 screens at 1440×900, 768×1024 and 390×844, and measured
`document.documentElement.scrollWidth − window.innerWidth`.

| Screen | 1440 | 768 | 390 |
|---|---|---|---|
| Landing | 0 | 0 | **4 px** |
| Sign up | 0 | 0 | 0 |
| 404 | 0 | 0 | 0 |
| Dashboard | 0 | **254 px** | 1 px |
| Import | 0 | **254 px** | 1 px |
| Analysis workspace | 0 | **254 px** | 1 px |
| Key moment open | 0 | **254 px** | 1 px |
| Insights | 0 | **254 px** | 1 px |
| Video studio | 0 | **254 px** | 1 px |
| Settings | 0 | **254 px** | 1 px |

The 254 px is identical on every signed-in page. The screenshot shows the app header (`AppShell`) rendering
wider than the viewport at 768 px; see UI-1 in the audit. Screenshots were reviewed but not committed: they
contain a throwaway account and would bloat the repository. Day 49 produces the committed before/after
visual audit.

## Continuous integration at baseline

The last three CI runs on `main` passed: 1750421 on 2026-12-20, c8cde38 on 2026-12-18 and a2545aa on 2026-12-18.
CI runs `pip-audit`, so after CVE-2026-137940 was published **the next CI run will fail** in the backend job
until BF-1 is resolved.

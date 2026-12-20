# ChessLens

**See beyond the moves.** ChessLens imports your chess games, analyses every move with Stockfish,
explains your mistakes and renders shareable MP4 videos of the key moments.

- **Import**: paste or upload PGN. It is parsed and validated with python-chess and never executed.
- **Engine analysis**: real Stockfish evaluations, move classification (best → blunder), tactical
  motifs and real progress reporting.
- **Analysis workspace**: board, eval bar, synced evaluation graph, move list, engine lines, key moments
  and free exploration with live engine probes.
- **AI coach**: explanations at three reader levels. Every move, line and number an LLM writes is checked
  against the engine output before it is shown. Without an API key, or when a draft fails the checks,
  ChessLens falls back to an engine-based explanation.
- **Sharing**: games are private; a game's Share button creates an explicit, revocable, read-only
  public link (optionally hiding player names, with expiry). Manage all links in Settings.
- **Insights**: statistics across your analysed games: accuracy over time, mistakes by phase,
  mistake categories, openings and training priorities. A single game is reported as observations only;
  "patterns" and "trends" are claimed only when the data supports them statistically.
- **Video generator**: real H.264 MP4 files in 16:9, 9:16 and 1:1. They show the game, its key moments,
  the engine's lines and a summary, with real render progress and a private download.

## Stack

Django 6 + DRF, PostgreSQL, Redis, Celery (queues `analysis`, `ai`, `video`), python-chess, Stockfish,
Pillow + FFmpeg (libx264), Pydantic · React 19 + TypeScript (strict) + Vite, TanStack Query · Playwright.

See [ARCHITECTURE.md](ARCHITECTURE.md) and the decision records in [docs/adr](docs/adr).

## Quick start with Docker

```bash
cp .env.example .env          # then set DJANGO_SECRET_KEY, see docs/environment.md
docker compose up --build
```

The app is served at http://localhost:8000. Compose starts the web server, a migration step, one worker
per queue, Celery beat, PostgreSQL and Redis.

## Local development without Docker

Requirements: Python 3.12 with [uv](https://docs.astral.sh/uv/), Node 22, Stockfish, and PostgreSQL +
Redis. If you cannot install system packages,
[`scripts/bootstrap-runtime.sh`](scripts/bootstrap-runtime.sh) sets up a rootless local runtime
([ADR-0007](docs/adr/0007-local-runtime-without-docker.md)).

```bash
cp .env.example .env                               # keeps DJANGO_DEBUG=true for local work
scripts/dev-services.sh start                      # PostgreSQL :5433 + Redis :6380 from .runtime/

cd backend && uv sync
uv run python manage.py migrate
uv run python manage.py runserver 127.0.0.1:8000
uv run celery -A config worker -Q analysis,default,ai -c 4 -n main@%h   # separate terminal
uv run celery -A config worker -Q video -c 1 -n video@%h                # separate terminal

cd frontend && npm ci && npm run dev               # http://127.0.0.1:5173 (proxies /api to :8000)
```

## Configuration

All settings come from environment variables or a git-ignored `.env` file. The full guide is
[docs/environment.md](docs/environment.md): every variable, file format rules, secrets handling and a
production checklist.
API keys are read **only** from the environment and are never logged or stored.

| Variable | Purpose |
|---|---|
| `AI_PROVIDER` | `anthropic`, `openai` (any OpenAI-compatible endpoint) or `none` |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` | Provider keys (optional; without them the coach is engine-based) |
| `STOCKFISH_PATH` | Path to the Stockfish binary |
| `VIDEO_FPS`, `VIDEO_MAX_DURATION_SECONDS`, `VIDEO_RETENTION_DAYS` | Video output and retention |

## Tests

```bash
cd backend && uv run pytest          # real PostgreSQL + Stockfish + FFmpeg (engine tests auto-skip without Stockfish)
cd frontend && npm test              # unit/component tests
cd frontend && npm run e2e           # full journey against the running stack, nothing mocked
```

CI (GitHub Actions) runs these checks on every push and pull request:
- backend: ruff, mypy, a migration check, pytest, bandit and pip-audit;
- frontend: typecheck, lint, tests, build and npm audit.

## Documentation

- [Chess evaluation methodology](docs/chess-evaluation-methodology.md): evaluations, winning chances,
  classification, accuracy.
- [AI explanation methodology](docs/ai-explanation-methodology.md): grounding, validation, fallback,
  providers.
- [Public sharing](docs/sharing.md): what a link exposes, hiding names, revocation.
- [Analytics methodology](docs/analytics-methodology.md): what counts, observation vs pattern vs
  trend, statistical tests.
- [Video rendering methodology](docs/video-rendering-methodology.md): scene planning, determinism,
  storage, privacy.
- [Environment configuration](docs/environment.md): `.env`, every variable, production settings.
- [Project state](PROJECT_STATE.md): what is done, what is next, known issues.

## Security and privacy

- Games, analyses and videos are private to their owner, and other users get 404.
- Uploaded PGN is parsed as data only.
- Files are stored under random names, and storage paths and internal errors are never sent to clients.
- Logging redacts secrets.

## Third-party components

- Stockfish (GPLv3) runs as a separate process through UCI and is not bundled in this repository.
- The cburnett chess pieces (Colin M.L. Burnett) are licensed GPLv2+, BSD or CC BY-SA 3.0.
- Inter, Fraunces and JetBrains Mono are under the SIL Open Font License.
- The FFmpeg build shipped by `imageio-ffmpeg` is GPL.

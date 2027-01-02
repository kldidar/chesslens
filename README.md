# ChessLens

**See beyond the moves.** ChessLens imports your chess games, analyses every move with Stockfish,
explains your mistakes and renders shareable MP4 videos of the key moments.

- **Accounts**: email and password with Django sessions; every game, analysis and video is private to its
  owner. Password reset by email (optional: it needs a mail server), password change, and sign-in limits
  per client and per account ([ADR-0013](docs/adr/0013-account-security.md)).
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
- **English and Russian**: the `EN | RU` switch is on every screen. Signed in, the choice is saved on the
  account; otherwise the interface follows the browser. Messages about form fields come from the server in
  the same language. Chess notation is the same in both
  ([ADR-0015](docs/adr/0015-frontend-foundation-and-i18n.md), [ADR-0017](docs/adr/0017-application-shell-and-navigation.md)).

## Stack

Django 6 + DRF, PostgreSQL, Redis, Celery (queues `analysis`, `ai`, `video`), python-chess, Stockfish,
Pillow + FFmpeg (libx264), Pydantic · React 19 + TypeScript (strict) + Vite, TanStack Query · Playwright.

See [ARCHITECTURE.md](ARCHITECTURE.md), the database schema in [docs/database/SCHEMA.md](docs/database/SCHEMA.md)
and the decision records in [docs/adr](docs/adr).

## Run it

Development needs [uv](https://docs.astral.sh/uv/), Node 22 and Docker (or, without Docker, the rootless
runtime of [ADR-0007](docs/adr/0007-local-runtime-without-docker.md)). No API key or other secret is needed.

```bash
scripts/setup.sh      # once: dependencies, .env, PostgreSQL and Redis, database tables
scripts/dev.sh        # Django, the Celery workers and Vite in one terminal: open http://127.0.0.1:5173
scripts/check.sh      # the checks CI runs
```

The full stack in Docker, as it would run in production (web, a migration step, one worker per queue,
beat, PostgreSQL and Redis, each with a health check), after `scripts/setup.sh` has written a secret key:

```bash
docker compose up --build --wait      # http://localhost:8000
```

[docs/development.md](docs/development.md) explains each step, the two ways to run PostgreSQL and Redis,
the test database, and what to do when something does not start.

## Configuration

All settings come from environment variables or a git-ignored `.env` file. The full guide is
[docs/environment.md](docs/environment.md): every variable, file format rules, secrets handling and a
production checklist.
API keys are read **only** from the environment and are never logged or stored.

| Variable | Purpose |
|---|---|
| `AI_PROVIDER` | `anthropic`, `openai` (any OpenAI-compatible endpoint) or `none` |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` | Provider keys (optional; without them the coach is engine-based) |
| `STOCKFISH_PATH` | Path to the Stockfish binary (16 or later) |
| `VIDEO_FPS`, `VIDEO_MAX_DURATION_SECONDS`, `VIDEO_RETENTION_DAYS` | Video output and retention |
| `EMAIL_URL`, `DEFAULT_FROM_EMAIL`, `PUBLIC_BASE_URL` | Mail server for password-reset links (optional; without it reset is switched off) |
| `TRUSTED_PROXY_COUNT` | Reverse proxies in front of Django, so rate limits see the real client address (default 0) |

## Tests

```bash
cd backend && uv run pytest          # real PostgreSQL + Stockfish + FFmpeg (engine tests are skipped without Stockfish, except in CI)
cd frontend && npm test              # unit/component tests
cd frontend && npm run e2e           # full journey against the running stack, nothing mocked
```

E2E runs against a started stack: either `docker compose up -d` (set `E2E_BASE_URL=http://127.0.0.1:8000`)
or `scripts/dev.sh`.
The account-recovery test (`e2e/account.spec.ts`) reads the reset email from a folder: start the `default`
queue worker with `EMAIL_URL=filemail:////absolute/folder` and run with `E2E_MAIL_DIR=/absolute/folder`.
Without `E2E_MAIL_DIR` it is skipped and says so.

`scripts/check.sh` runs every check, and CI (GitHub Actions) runs the same script on every push and pull
request ([ADR-0018](docs/adr/0018-reproducible-development-and-ci.md)):
- backend: the lockfile, ruff, mypy, a migration check, pytest (any warning fails), bandit, a licence gate
  for runtime packages (`tools/license_gate.py`) and a dependency audit (`tools/pip_audit_gate.py`:
  pip-audit with documented exceptions that expire on their own);
- frontend: typecheck, lint, a Prettier check, tests, build (which fails on a copyleft package in the
  browser bundle or on an exposed secret, and writes `third-party-licenses.txt`) and npm audit;
- docker: builds the image, checks that it contains the engine, FFmpeg, the SPA and the licence notices, then
  starts the whole stack and waits until every service reports healthy.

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
- [Development setup](docs/development.md): setup, daily commands, local services, checks, troubleshooting.
- [Environment configuration](docs/environment.md): `.env`, every variable, production settings.
- [Architecture](ARCHITECTURE.md): services, queues, storage, deployment assumptions.
- [Product context](PRODUCT.md): who ChessLens is for, where it is used, what it must never do.
- [Design direction](docs/design/DESIGN_DIRECTION.md): colour, type, board, charts and motion, with the
  [reference board](docs/design/REFERENCE_BOARD.md) and tested [design tokens](docs/design/tokens.json).
- [Design system](docs/design/DESIGN_SYSTEM.md): how the tokens become code, the Graphite and Paper themes,
  the components and their keyboard behaviour; the living gallery is `/design` in the app.
- [Screen map](docs/design/SCREEN_MAP.md) and [interaction specification](docs/design/INTERACTION_SPEC.md):
  layouts at every width, keyboard, panels and motion, with prototype captures in English and Russian.
- [User flows](docs/product/USER_FLOWS.md): every screen and flow, permissions, release-1 scope.
- [Frontend foundation](docs/frontend/FOUNDATION.md): routing, API client, query and UI state, interface
  text in two languages, environment guard, tests.
- [API contract](docs/api/API_CONTRACT.md): endpoints, resource shapes, error codes (checked by a test).
- [Licensing](docs/licensing.md): every third-party component with its licence and source, and open
  legal-review items.
- [Risk register](docs/RISK_REGISTER.md) and [decision records](docs/adr/).
- [Project state](PROJECT_STATE.md): what is done, what is next, known issues.

## Security and privacy

- Games, analyses and videos are private to their owner, and other users get 404.
- Uploaded PGN is parsed as data only.
- Files are stored under random names, and storage paths and internal errors are never sent to clients.
- Logging redacts secrets.

## License

ChessLens's own code and documentation are released under the [MIT License](LICENSE).

Third-party components keep their own licences. The full inventory, with versions and sources, is
[docs/licensing.md](docs/licensing.md). The ones that matter most:

- **python-chess** (GPL-3.0-or-later) is imported by the backend. The MIT source is compatible with it,
  but any *distributed* combination of the backend with python-chess (a container image, for example) is
  subject to GPL-3.0-or-later as a whole.
- **Stockfish** (GPL-3.0) and **FFmpeg** (the GPL-3.0 build with libx264 shipped by `imageio-ffmpeg`)
  run as separate processes. Neither is included in this repository.
- The **cburnett chess pieces** (Colin M.L. Burnett) are offered by their author under GPL-2.0+, BSD-3-Clause,
  CC BY-SA 3.0 or GFDL. Our copies came through Lichess and are treated as GPL-2.0-or-later. Their licence
  sits next to them in `pieces/cburnett/`.
- **Geologica, Literata and JetBrains Mono** (the web app) and **Inter, Fraunces and JetBrains Mono** (video
  frames, until Day 44) are under the SIL Open Font License 1.1.
- The web app serves the licences of everything in its JavaScript and CSS at `/third-party-licenses.txt`.

No binaries or container images are published. See [ADR-0008](docs/adr/0008-licensing-and-distribution.md)
for what publishing one would require.

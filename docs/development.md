# Development setup

How to get a working ChessLens checkout, run it, and run the checks CI runs. The decisions behind this
setup are in [ADR-0018](adr/0018-reproducible-development-and-ci.md); every configuration variable is in
[environment.md](environment.md).

## What you need

| Tool | Version | Used for | Pinned in |
|---|---|---|---|
| [uv](https://docs.astral.sh/uv/) | recent | Python and the backend's packages | — |
| Python | 3.12 | backend | `backend/.python-version` (uv installs it when missing) |
| Node with npm | 22 (22.22.2 or later) | frontend | `frontend/.nvmrc`, `engines` in `frontend/package.json` |
| Docker with Compose v2 | recent | PostgreSQL 18 and Redis 8 | `docker-compose.dev.yml` |
| Stockfish | 16 or later | analysis | `STOCKFISH_PATH` (found on `PATH` otherwise) |

Without Docker, `scripts/bootstrap-runtime.sh` unpacks PostgreSQL, Redis and Stockfish from Ubuntu packages
into `.runtime/`, without root ([ADR-0007](adr/0007-local-runtime-without-docker.md)).

**No secret is needed for development.** The AI coach is off (`AI_PROVIDER=none`), email is off until
`EMAIL_URL` is set, and while `DJANGO_DEBUG=true` Django signs with a built-in development key.

## First time

```bash
git clone https://github.com/kldidar/chesslens.git && cd chesslens
scripts/setup.sh
```

`scripts/setup.sh` checks the tools, installs exactly what `backend/uv.lock` and
`frontend/package-lock.json` name, creates `.env` from `.env.example` (readable by you only, with a secret
key of its own for the Docker stack), starts PostgreSQL and Redis, creates the tables, and says whether it
found Stockfish. Running it again is safe: it never overwrites `.env`.

## Every day

```bash
scripts/dev.sh          # then open http://127.0.0.1:5173
```

It starts the services, applies new migrations, and runs five processes in one terminal, each line tagged
with its name. Ctrl+C stops all of them.

| Tag | Process | Reloads on change |
|---|---|---|
| `web` | Django on 127.0.0.1:8000 (the API) | yes |
| `main` | Celery worker for the `default` and `ai` queues, with beat inside it | no |
| `engine` | Celery worker for the `analysis` queue: `ENGINE_MAX_PROCESSES` processes, each with its own Stockfish | no |
| `video` | Celery worker for the `video` queue | no |
| `vite` | the app on 127.0.0.1:5173; it sends `/api` to Django | yes |

Workers do not reload: run `scripts/dev.sh` again after changing a task. To run the processes separately,
use the commands in `scripts/dev.sh` from `backend/` and `frontend/`.

## Before pushing

```bash
scripts/check.sh              # or: scripts/check.sh backend | frontend
```

CI runs this script ([.github/workflows/ci.yml](../.github/workflows/ci.yml)), so the list of checks lives
in one place:

* **backend:** `uv.lock` matches `pyproject.toml`; ruff; mypy (strict); no missing migration; pytest, where
  any warning fails; bandit; the runtime licence gate (R-13); the dependency audit (R-03);
* **frontend:** typecheck; lint; Prettier; vitest; the build, with the licence notices it ships; `npm audit`.

The backend checks need PostgreSQL, Redis and Stockfish. CI also builds the Docker image and starts the whole
stack (below). The end-to-end tests are separate: `cd frontend && npm run e2e` against a running app (see
`frontend/playwright.config.ts`).

## Commits and pull requests

The owner set these rules on 2027-01-02. They hold for every roadmap day, branch and pull request.

**How many.** One or two commits for a roadmap day, three at most. A fourth needs the owner's explicit approval first,
with the reason. Corrections after a push, such as a CI fix, count too, so the checks run before the push.

**What a commit is.** One finished unit of work that can be understood by itself: the code, its tests, the documentation
and the configuration it needs. Tests, formatting, documentation and small corrections do not get commits of their own
when they belong to the same work. Nothing unfinished or failing is committed.

A second or third commit is for a separate piece of work: a substantial security or integration change, or an
independent follow-up. Work is not split to make more commits.

**Order of work**
1. Understand the task and its acceptance criteria.
2. Build the whole unit, with its tests.
3. Run the backend, frontend and end-to-end checks that apply.
4. Read the complete diff (`git diff`, and `git status` for new files) and fix what it shows.
5. Commit once, staging files by name.

**Subject line.** `day-NN: type(scope): summary`, with a Conventional Commit type and a summary of what was achieved:
`day-16: feat(games): add searchable game library`. Not `fix`, `update`, `small changes`, `final fix` or `working`.

**History.** What has been pushed is never rewritten or force-pushed, and commits and branches are not deleted. A local
commit that has not been pushed may be amended.

**Pull request text.** Its title and description become the merge commit (a repository setting), so they are written as
the permanent record of the day: what was delivered, what was fixed and why, what changes for users, the decisions
(ADRs), the checks run, and what remains.

**Pull requests.** One per day, from `roadmap/day-NN` to `main`. It is merged only when the owner has approved that pull
request and CI is green, with a merge commit: `git log --first-parent main` then shows one line per day, and a branch
built on another keeps merging cleanly. Squashing is for a branch whose own commits are not worth keeping, and never
for one that another open branch is built on: the squashed copy conflicts with the originals.

## PostgreSQL and Redis

```bash
scripts/dev-services.sh start | stop | status
```

Both providers listen on 127.0.0.1 only, on the same ports with the same credentials, so the addresses in
`.env.example` work with either:

| | Docker (`docker-compose.dev.yml`) | Rootless runtime (`.runtime/`) |
|---|---|---|
| PostgreSQL | `127.0.0.1:5433`, user and password `chesslens` | `127.0.0.1:5433`, user `chesslens`, trusted |
| Redis | `127.0.0.1:6380`, no persistence | `127.0.0.1:6380`, no persistence |
| Data | volume `chesslens-dev_pgdata` | `.runtime/pgdata/` |
| Start over | `docker compose -f docker-compose.dev.yml down --volumes` | stop, then delete `.runtime/pgdata/` |

`DEV_SERVICES=docker` or `DEV_SERVICES=runtime` chooses. Without it the runtime is used when it already holds
a database, so an existing checkout keeps its data, and Docker otherwise. `PGPORT` and `REDIS_PORT` move the
ports (then change `DATABASE_URL` and `REDIS_URL` to match).

The Docker services use the same images, commands and health checks as the full stack;
`backend/tests/test_infrastructure.py` fails if the two files drift apart.

## Test database and local files

* **Tests** run with `config.settings_test` on the same PostgreSQL. pytest-django creates
  `test_chesslens`, uses it, and drops it; the `chesslens` user may create databases in both setups. The
  tests use an in-process cache and a fast password hasher, and the real Stockfish and FFmpeg.
* **Files:** rendered videos go to `var/media/` (`PRIVATE_MEDIA_ROOT`, never served by URL), and the
  development beat keeps its schedule in `var/celerybeat-schedule`. `var/` is git-ignored.

## The full stack in Docker

```bash
docker compose up --build --wait      # http://localhost:8000
docker compose ps                     # each service and its health
docker compose down                   # add --volumes to delete the data
```

This is the production configuration (gunicorn, the built app, `DJANGO_DEBUG=false`); it needs a
`DJANGO_SECRET_KEY` in `.env`, which `scripts/setup.sh` writes. `--wait` returns once every service reports
healthy:

| Service | Healthy when |
|---|---|
| `web` | `/api/health/live/` answers (the image's `HEALTHCHECK`) |
| `worker-analysis`, `worker-ai`, `worker-video` | the worker answers `celery inspect ping` addressed to its own node name, through Redis |
| `beat` | its heartbeat file is less than three minutes old (it passes through its loop at least once a minute) |
| `postgres`, `redis` | `pg_isready`, `redis-cli ping` |

`migrate` runs once before `web` starts.

### Why development runs fewer workers than Compose

Development runs three workers: `main` (`default` and `ai`, two processes, with beat inside), `engine` (`analysis`) and
`video`. Compose runs one worker per queue (`analysis` ×2, `ai` ×4, `video` ×1) and beat on its own:

* separate workers keep a slow model call or a long render from delaying analysis, and give each its own
  memory limit;
* beat must run exactly once, and Celery advises against running it inside a worker in production. In
  development there is one `main` worker, so beat inside it is enough, and the scheduled clean-ups (stale
  jobs every five minutes, expired imports and videos every hour) run as they do in production.

## Container images

Every image comes from a named registry: Docker's official images through the ECR Public mirror
(`public.ecr.aws/docker/library/…`, the same images), and uv from `ghcr.io`. Docker Hub limits anonymous
pulls from shared CI runners and cannot be reached from some networks. A test fails on an image that would
come from Docker Hub.

ECR Public limits shared addresses too: busy CI runners are sometimes refused with `toomanyrequests`.
`scripts/dev-services.sh` pulls missing images before starting them and retries a refused pull four times
(15 to 60 s apart); `scripts/dev-services.sh pull` does only that, and CI's docker job uses it for the full
stack's PostgreSQL and Redis. A refusal while the image itself is built still fails the job; run it again.

## Troubleshooting

* **`toomanyrequests` while pulling.** The registry refused a burst from your address; the script has
  already retried. Wait a minute and start again.
* **Port 5433 or 6380 is in use.** The other provider, or another checkout, is running:
  `scripts/dev-services.sh status`, and stop the one you do not need.
* **`DJANGO_SECRET_KEY is a placeholder`.** The `.env` was copied from an old template. Generate a key with
  `python3 -c "import secrets; print(secrets.token_urlsafe(50))"` and put it in `.env`.
* **Analysis fails at once.** Run `cd backend && uv run python manage.py check_engine`: it
  starts the engine and says what is wrong with it.
* **`npm --version` prints 9 under Node 22.** A distribution's npm package shadows the one Node ships. The
  lockfile (version 3) works with both; Node's own npm 10 is used in CI and Docker.
* **npm warns `EBADENGINE`.** jsdom (used by the unit tests) asks for Node 22.22.2 or later, and so does
  `frontend/package.json`. An older 22 still runs the tests today, but update Node.
* **Playwright's Chromium does not start on WSL without system libraries.** Point it at the runtime's
  libraries: `LD_LIBRARY_PATH=<repo>/.runtime/root/usr/lib/x86_64-linux-gnu`.

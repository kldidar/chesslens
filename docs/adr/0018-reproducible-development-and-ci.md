# ADR-0018 — Reproducible development: local services, one check script and health-checked containers

**Status:** accepted · 2026-12-31 (roadmap Day 12). It keeps the rootless runtime of
[ADR-0007](0007-local-runtime-without-docker.md) as the fallback, closes R-13 (backend licence inventory)
and T-1 (test warnings), and documents DUP-4 (the worker layouts) from the baseline audit.

## Context
Day 12 asks for reproducible development: PostgreSQL and Redis from Compose, Celery worker and beat only
where needed, health checks, local storage, a test database, CI for the backend and frontend checks, and
documented setup. The acceptance is that a clean environment can start the required services, that CI runs
the same quality checks, and that local development needs no production secret.

What existed: a full Compose stack, rootless services for machines without Docker, and a CI workflow. What
did not hold:

* The checks were listed three times (CI, `CLAUDE.md`, the README), and had already drifted: the README did
  not mention the licence or audit gates.
* Development services came only from `.runtime/`, which needs Ubuntu packages. CI used GitHub's
  `services:` on other ports, so neither matched what a new contributor would run.
* The Celery workers and beat had their health checks disabled, so `docker compose ps` said nothing about
  them and `docker compose up --wait` could not be used.
* Compose pulled PostgreSQL and Redis from Docker Hub, which limits anonymous pulls from shared CI runners
  and could not be reached at all from the development network on Day 12.
* Starting the app took five commands in four terminals, and **none of them ran beat** (F-12-1): in
  development, stale jobs were never retried and expired imports and videos were never deleted.
* `.env.example` set `DJANGO_SECRET_KEY=change-me-to-a-long-random-string`. A copied template satisfied
  Compose's "key required" check and ran the production configuration with a key anyone can read (F-12-2);
  `docs/environment.md` said Compose would refuse.
* pytest printed 141 warnings (T-1), which hid a real one: an aborted video render left its pipe to FFmpeg
  open in the worker (F-12-3).
* Backend licences were checked by hand (R-13). Python and Node versions were written into CI only.

## Decision

### 1. One check script
`scripts/check.sh [backend|frontend]` holds every quality check. CI prepares a machine (services,
Stockfish, `uv sync --frozen`, `npm ci`) and runs the script; developers run it before pushing. In GitHub
Actions each check is a collapsible log group with an error annotation. `UV_FROZEN=1` runs against the lock
as it is, and a separate check (`uv lock --check`) fails when the lock and `pyproject.toml` disagree.
`backend/tests/test_infrastructure.py` fails if CI runs a check directly instead of through the script, or
if a check disappears from it.

### 2. Local services from Docker, with the runtime as fallback
`docker-compose.dev.yml` runs PostgreSQL and Redis with the full stack's images, commands and health checks,
published on 127.0.0.1 only, on the runtime's ports (5433, 6380) and with the same user. The template's
`DATABASE_URL` now carries the password, which the runtime (trust on loopback) ignores, so one `.env` works
with both. `scripts/dev-services.sh` chooses: `DEV_SERVICES` if set; otherwise the runtime when it already
holds a database, so an existing checkout keeps its data; otherwise Docker. CI's backend job starts its
services through the same script, so every push tests the file developers use.

`extends` would have avoided repeating the two services, but it reads the whole stack file, which refuses
to load without a production key. The test above keeps the copies equal instead.

### 3. Every image names its registry
Docker's official images come through the ECR Public mirror (`public.ecr.aws/docker/library/…`), as CI's
services and the Dockerfile already did; uv comes from `ghcr.io`. A test fails on an image reference that
would be resolved against Docker Hub.

### 4. Health checks that test the service, not the process
* **Workers:** `celery inspect ping --destination <node>@$HOSTNAME`. The reply travels through Redis and is
  sent by the worker's own consumer, so it shows the broker connection and the worker loop both work, and
  that this worker, not another, answered. It costs about 0.4 s and 50 MB every 30 s.
* **Beat:** it answers no ping. `config.celery.HeartbeatScheduler` (beat's usual scheduler) touches
  `BEAT_HEARTBEAT_FILE` on every pass of its loop; `CELERY_BEAT_MAX_LOOP_INTERVAL = 60` makes a pass happen
  at least once a minute, and the check fails when the file is older than 180 s.
* **web:** the image's `HEALTHCHECK` on `/api/health/live/`, unchanged.
* Every check probes every 2–5 s while the service starts (`start_interval`, Docker Engine 25 or later), so
  `docker compose up --wait` returns soon after the stack is ready.

CI's docker job builds the image, smoke-tests it as before, starts the whole stack with `--wait`, asks the
readiness endpoint and the app's page through it, prints every service's state and logs if anything fails,
and removes the stack.

### 5. Development runs beat inside its main worker
`scripts/dev.sh` starts the services, applies migrations, and runs Django, two workers and Vite in one
terminal with tagged output; Ctrl+C stops the whole process group. The `main` worker runs with `--beat`
(F-12-1). Compose keeps beat as its own service: it must run exactly once, and Celery advises against
embedding it in production workers. `docs/development.md` explains the two layouts (DUP-4).

### 6. No production secret in development, no public key in production
The template leaves `DJANGO_SECRET_KEY` empty: debug mode uses its built-in key, and Compose's required-variable
check now really refuses. `scripts/setup.sh` writes a random key into a new `.env` (mode 600), so the
full stack can start. With `DJANGO_DEBUG=false`, settings refuse keys that start with `change-me`,
`dev-insecure-` or `django-insecure-` (F-12-2).

### 7. Warnings fail the tests
`filterwarnings = ["error"]`; an exception needs its own entry and reason. T-1 is fixed at its cause:
Django's test runner turns `DEBUG` off, so WhiteNoise indexed `STATIC_ROOT`, which tests never build, once
per test client. Test settings set `WHITENOISE_AUTOREFRESH = True`. The encoder now closes FFmpeg's stdin when
it aborts (F-12-3), with a regression test. The earlier exception for Celery's deprecation warnings was no
longer needed and is gone.

### 8. A licence gate for the backend (R-13)
`tools/license_gate.py` walks the runtime closure of `pyproject.toml` (extras followed, markers evaluated,
development tools left out), reads each package's licence (SPDX expression, then the licence field, then
classifiers), and fails on a licence that is not permissive unless the package is in a reviewed list that
pins the licence it was reviewed under. Today: 56 packages, 50 permissive and 6 reviewed (python-chess,
psycopg and psycopg-binary, CairoSVG, certifi, imageio-ffmpeg). A reviewed package that changes its licence, a
package with no readable licence, or a stale entry also fails.

### 9. One version of each runtime
`backend/.python-version` (3.12) and `frontend/.nvmrc` (22) are read by uv, `actions/setup-node`,
`scripts/setup.sh` and the tests, which compare them with the Dockerfile's base images and `engines`.

## Rejected alternatives
* **A Makefile, tox/nox or the pre-commit framework** for the checks: each adds a tool or a second list; a
  shell script with no dependency is enough for two toolchains.
* **Keeping GitHub `services:`** in CI: simpler, but it tests a setup no developer uses.
* **Publishing the full stack's PostgreSQL port for development:** it would need a production key to start
  and would mix development data with the stack's.
* **Heartbeat files for the workers too:** cheaper, but a worker that lost Redis would still look healthy.
  **`celery status`** asks every node, so one healthy worker would vouch for the others.
* **A process manager (honcho, foreman) for `scripts/dev.sh`:** a new dependency for what forty lines of
  shell do.

## Consequences
* A clean machine with uv, Node 22 and Docker needs two commands: `scripts/setup.sh`, then `scripts/dev.sh`.
* CI logs show one step per job for the checks, grouped by check, instead of one step per check.
* CI depends on ECR Public as before, now also for the backend job's services; `uv lock --check` and the
  audits need the package indexes.
* The full stack now needs a real key; a `.env` copied from the old template stops with a message that says how
  to generate one.
* New tests guard the configuration (`test_infrastructure.py`) and the licence gate (`test_license_gate.py`);
  the encoder and the settings checks gained regression cases.

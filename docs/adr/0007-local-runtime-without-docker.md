# ADR-0007 — Rootless local runtime when Docker is unavailable

**Status:** accepted · 2026-12-14 · since Day 12 the fallback: a new checkout gets PostgreSQL and Redis from
Docker, and `scripts/dev-services.sh` keeps using this runtime where it already holds data
([ADR-0018](0018-reproducible-development-and-ci.md)).

## Context
The development machine (WSL2 Ubuntu 26.04) has no Docker integration enabled and no passwordless
sudo, so PostgreSQL, Redis, Stockfish and FFmpeg cannot be installed system-wide.

## Decision
`scripts/bootstrap-runtime.sh` downloads the *official Ubuntu packages* with `apt download`
(no root needed), extracts them with `dpkg -x` into `.runtime/` (git-ignored), and
`scripts/dev-services.sh` runs PostgreSQL 18 and Redis 8 as the current user on 127.0.0.1
(ports 5433/6380 to avoid clashing with system services). Stockfish 17.1 comes from the Ubuntu
`stockfish` package (GPL-3.0, sources available from Ubuntu). FFmpeg comes from `imageio-ffmpeg`.

Docker Compose remains the primary, documented way to run the full stack; the same settings work for
both because everything is configured via environment variables.

## Consequences
* Development and the test suite run against the *real* PostgreSQL/Redis/Stockfish, not mocks.
* Docker images are defined but cannot be build-verified on this machine until Docker Desktop's WSL
  integration is enabled — tracked in PROJECT_STATE.md.

## Update 2026-12-23 (roadmap Day 02)
Docker Engine 29.8.1 with Compose v5.5.1 is now available on the development machine. The Compose stack
was built and run end to end during the Day 01 baseline: readiness OK, Playwright suite passed. The
rootless `.runtime/` services remain the fast path for running the backend test suite.

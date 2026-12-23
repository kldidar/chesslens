# ADR-0001 — Platform stack and service topology

**Status:** accepted · 2026-12-14

## Context
ChessLens needs CPU-heavy work (Stockfish analysis, MP4 rendering) and slow I/O (LLM calls) next
to a responsive web UI. The brief prescribes Django/DRF, PostgreSQL, Redis, Celery, React/TS/Vite.

## Decision
* Django 6.0 + DRF 3.16+ (Python ≥ 3.12, uv-managed). Custom `User` model from day one.
* PostgreSQL 18 as the system of record; Redis 8 as Celery broker, cache, throttle store.
* Celery with three queues — `analysis`, `ai`, `video` — so each workload gets its own worker pool
  and resource limits. Engine concurrency == analysis worker concurrency (one Stockfish per process).
* React 19 + TypeScript 6 (strict) + Vite 8 SPA served same-origin with the API.
* Business logic in `services.py` / `domain/`; views stay thin.

## Consequences
* HTTP never blocks on heavy work; the UI polls job records with real progress counters.
* Three worker types to deploy; Docker Compose defines them.
* TypeScript is pinned to 6.0.x because typescript-eslint does not yet support TS 7 (`<6.1.0`).

## Update 2026-12-23 (roadmap Day 02)
* A fourth queue, `default`, carries periodic housekeeping from Celery beat: reaping stale jobs, purging
  expired imports and videos. In Docker Compose it is served by the analysis worker (`-Q analysis,default`).
* The topology, queue concurrency, storage abstraction and deployment assumptions are described in
  `ARCHITECTURE.md`. Licensing and distribution are decided in ADR-0008.

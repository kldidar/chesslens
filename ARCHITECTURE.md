# ChessLens — Architecture

> "See beyond the moves." This document describes how ChessLens is put together and *why*.
> Decisions with real trade-offs are recorded as ADRs in [`docs/adr/`](docs/adr/).

## 1. System overview

```
                         ┌──────────────────────────────┐
  Browser (React SPA) ──▶│  Django + DRF  (gunicorn)    │──▶ PostgreSQL
   same-origin, session  │  REST API /api/*             │
   cookie + CSRF         │  - validation, authz, CRUD   │──▶ Redis (cache, throttles, broker)
                         └───────────┬──────────────────┘
                                     │ Celery tasks (Redis broker)
        ┌────────────────────────────┼─────────────────────────────┐
        ▼                            ▼                             ▼
 queue "analysis"              queue "ai"                    queue "video"
 worker (concurrency =         worker: LLM calls,            worker: Pillow frame
 ENGINE_MAX_PROCESSES)         validation, fallback          renderer → FFmpeg (x264)
 1 Stockfish process/worker                                  → private media storage
```

* **The HTTP tier never runs the engine, the LLM, or the renderer.** Those happen in Celery workers;
  the API returns job records whose status/progress the SPA polls.
* **python-chess is the single source of chess truth** (rules, SAN/UCI, FEN, PGN). Stockfish is the
  single source of evaluations. The LLM only *explains* data the engine produced, and every LLM
  output is machine-validated against the position before it is shown as "engine-verified".

## 2. Repository layout

```
backend/                 Django project (uv-managed)
  config/                settings (env-driven), urls, celery app
  apps/common/           health checks, error envelope, throttles, base models, utilities
  apps/users/            custom User, session auth endpoints, profile/settings
  apps/games/            PGN import (preview → commit), Game, GameMove
  apps/chess_analysis/   domain/ (pure chess logic), engine adapter, analysis runs, probes
  apps/ai_coach/         LLM provider abstraction, context builder, validator, fallback
  apps/video_rendering/  scene planner, Pillow frame renderer, FFmpeg encoder, render jobs
  apps/sharing/          revocable public share links
  apps/analytics/        player-improvement aggregates (computed from stored analyses)
frontend/                React + TypeScript (strict) + Vite SPA
e2e/                     Playwright end-to-end suite (runs against the real stack)
docker/                  Dockerfiles; docker-compose.yml at repo root
scripts/                 rootless dev services (Postgres/Redis) when Docker is unavailable
docs/                    methodology docs, API reference, ADRs
```

### Layering inside a backend app

```
views.py (DRF)      → thin: parse/validate request, authorize, call a service, serialize
serializers.py      → I/O shapes only
services.py         → use-cases & transactions (import games, start analysis, …)
tasks.py            → Celery entry points; idempotent; delegate to services
domain/ (analysis)  → pure functions/dataclasses, no Django: evaluation math, classification,
                      tactics heuristics. Unit-testable without a DB or engine.
engine.py           → Stockfish/UCI adapter (process lifecycle, limits, restart on crash)
models.py           → persistence, constraints, indexes
```

## 3. Data model (core)

| Entity | Purpose | Key constraints |
|---|---|---|
| `User` | custom auth user; `player_aliases`, `explanation_level` | unique email |
| `PgnImport` | raw uploaded/pasted PGN held for preview → commit | owner-scoped, size-capped |
| `Game` | one imported game + headers; private by default | index (owner, created_at) |
| `GameMove` | one ply: SAN, UCI, FEN after, clock | unique (game, ply) |
| `PositionEvaluation` | **global engine cache** keyed by EPD + engine-config hash | unique (epd, config_hash) |
| `AnalysisRun` | one analysis of a game with a frozen config (engine version, depth, multipv, thresholds) | partial unique: one *active* run per (game, config_hash) |
| `PositionAnalysis` | evaluation of position after ply *n* within a run | unique (run, ply) |
| `PrincipalVariation` | ranked engine lines for a position | unique (position, rank) |
| `MoveAnalysis` | played vs best, win% before/after (mover POV), classification, flags | unique (run, ply) |
| `TacticalAnnotation` | motif + confidence (`engine_confirmed` / `heuristic`) + squares/arrows + evidence | FK move_analysis |
| `AIExplanation` | structured coaching output, provider/model, validation result | unique (move_analysis, level, prompt_version) |
| `VideoRender` | MP4 job: config, status, progress, private file | dedupe by (run, config_hash) |
| `ShareLink` | random token, revocable, optional expiry | unique token |

Evaluations are stored **White-relative** as `(cp | mate)` pairs — never a single blended number —
plus a `winner` for already-mated positions. Mover-relative values are derived at classification time.

## 4. Analysis pipeline

1. `AnalysisService.start(game, preset)` freezes config → `config_hash`; returns an existing
   queued/running/completed run for the same hash (dedup) or creates one and enqueues
   `analyse_game` on the `analysis` queue.
2. The task iterates positions 0..N. For each: terminal positions (mate/stalemate/insufficient
   material/75-move/fivefold) are scored without the engine; otherwise the cache
   (`PositionEvaluation`) is consulted, else Stockfish runs with `Limit(depth, time)` and MultiPV.
   Progress is written after each position; cancellation is checked between positions.
   Already-stored positions are skipped → the task is resumable after a worker crash
   (`acks_late`, `reject_on_worker_lost`).
3. `classify_moves()` (pure domain code) converts each pair of positions into a `MoveAnalysis`.
   See [`docs/chess-evaluation-methodology.md`](docs/chess-evaluation-methodology.md).
4. `detect_tactics()` annotates mistakes using the engine's refutation line and best line.
5. Run summary (accuracy, ACPL, counts per class, critical moments) is stored on the run.

## 5. AI coach pipeline

`ContextBuilder` (FEN, played/best SAN, evals, PVs in SAN, material, annotations) → `Prompt v1`
→ `LLMProvider` (Anthropic / OpenAI-compatible / none) → JSON → Pydantic schema →
`ExplanationValidator` (recommended move == engine best; any line must be a prefix of an engine PV;
every SAN token in prose must be legal in a referenced position or appear in an engine line;
motifs ⊆ detected annotations; eval numbers within tolerance) → on failure: one corrective retry →
on second failure or no provider: `DeterministicExplainer` (template-based, built only from engine
facts). The stored record says which path produced the text. See
[`docs/ai-explanation-methodology.md`](docs/ai-explanation-methodology.md).

## 6. Video pipeline

`ScenePlanner` (deterministic: picks top-k critical moments by win% swing, allocates durations)
→ `FrameRenderer` (Pillow; cached board/piece sprites; layouts for 16:9, 9:16, 1:1) →
raw RGB frames piped into FFmpeg (`libx264`, `yuv420p`, `+faststart`) → private storage with a
random name → authorized download endpoint. See ADR-0004 and
[`docs/video-rendering-methodology.md`](docs/video-rendering-methodology.md).

## 7. Security model (summary)

Session auth (HttpOnly cookie) + CSRF for the same-origin SPA; every queryset is owner-scoped;
object IDs are UUIDs; uploads are size-capped, decoded as text and parsed by python-chess only;
files use random names and are streamed through authorized views (never public media URLs);
share links are opt-in, random 256-bit tokens, revocable; DRF scoped throttles backed by Redis;
errors use a stable envelope `{error: {code, message}}` without stack traces or paths.
Details: [`docs/security.md`](docs/security.md).

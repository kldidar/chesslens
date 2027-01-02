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
 queues "analysis"+"default"   queue "ai"                    queue "video"
 worker: game analysis,        worker: LLM calls,            worker: Pillow frame
 position probes, beat         validation, fallback          renderer → FFmpeg (x264)
 housekeeping. 1 Stockfish                                   → private media storage
 process per worker process
                         Celery beat ──▶ "default": reap stale jobs (5 min),
                                          purge expired imports / videos (hourly)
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
  tools/                 tooling outside the Django apps (audit and licence gates, catalogues, schema diagram)
  Dockerfile             one image for web, workers and beat (builds the SPA in a Node stage)
frontend/                React + TypeScript (strict) + Vite SPA
  src/pages/             route-level screens (Landing, Dashboard, GameWorkspace, Insights, …)
  src/components/        analysis, board, insights, layout, sharing, ui, video
  src/lib/               API client, query hooks, chess/eval helpers, types
  src/state/             Zustand workspace store (current ply, playback, overlays)
  e2e/                   Playwright end-to-end suite (runs against the real stack)
  tooling/               build-time tooling (third-party licence notices)
docker-compose.yml       full stack: postgres, redis, migrate, web, three workers, beat (all health-checked)
docker-compose.dev.yml   PostgreSQL and Redis alone, for development on this machine
scripts/                 setup, dev (the app in one terminal), check (what CI runs), dev services
docs/                    methodology docs, ADRs (docs/adr/), licensing, risk register, audits
```

### Module dependencies (backend)

Arrows point from the importing app to the app it uses. `common` is the base layer. Its only upward
imports are inside housekeeping and health functions, made at call time.

```
users ──▶ games ◀──▶ chess_analysis ◀── ai_coach ◀── video_rendering
                         ▲    ▲                ▲            ▲
             analytics ──┘    └──── sharing ───┴────────────┘   (sharing also reads games)
all apps ──▶ common          common.tasks / common.health ──▶ chess_analysis, video_rendering (lazy)
```

* `games` ↔ `chess_analysis`: games list their latest analysis (`AnalysisRun` brief in serializers).
  Analysis reads `Game`/`GameMove`. The cycle is between models only. Services do not import each other
  in both directions.
* `sharing` composes a public, allow-listed view from games, analysis, coaching and videos. It writes
  to none of them.

### Layering inside a backend app

```
views.py (DRF)      → thin: parse/validate request, authorize, call a service, serialize
serializers.py      → I/O shapes only
services.py         → use-cases & transactions (import games, start analysis, …)
tasks.py            → Celery entry points; idempotent; delegate to services
domain/ (analysis)  → pure functions/dataclasses, no Django: evaluation math, classification,
                      tactics heuristics. Unit-testable without a DB or engine.
engine.py           → Stockfish runner (start-up checks, limits, replacement after a crash; ADR-0022, ADR-0023)
engine_launcher.py  → turns into the engine after binding it to its worker and limiting its memory
models.py           → persistence, constraints, indexes
```

## 3. Data model (core)

The full schema, with a diagram generated from the models, ownership rules, deletion and retention,
constraints, indexes and the migration strategy, is in [`docs/database/SCHEMA.md`](docs/database/SCHEMA.md)
(ADR-0014). This is the summary.

| Entity | Purpose | Key constraints |
|---|---|---|
| `User` | custom auth user; `player_aliases`, `explanation_level` | unique email, stored lower case |
| `PgnImport` | raw uploaded/pasted PGN held for preview → commit | owner-scoped, size-capped |
| `Game` | one imported game: normalised header columns, all headers as written, a fingerprint; private by default | index (owner, created_at); unique (owner, fingerprint): each game once per user (ADR-0020) |
| `GameMove` | one ply: SAN, UCI, FEN after, clock, comment, NAGs | unique (game, ply) |
| `PositionEvaluation` | **global engine cache** keyed by EPD + engine-config hash | unique (epd, config_hash) |
| `AnalysisRun` | one analysis of a game with a frozen config (engine version, depth, multipv, thresholds) | partial unique: one *active* run per (game, config_hash) |
| `PositionAnalysis` | evaluation of position after ply *n* within a run | unique (run, ply) |
| `PrincipalVariation` | ranked engine lines for a position | unique (position, rank) |
| `MoveAnalysis` | played vs best, win% before/after (mover POV), classification, flags | unique (run, ply) |
| `TacticalAnnotation` | motif + confidence (`engine_confirmed` / `heuristic`) + squares/arrows + evidence | FK move_analysis |
| `CoachExplanation` | structured coaching output, provider/model, validation result | unique (move, level); "engine-checked" only on finished text |
| `VideoRender` | MP4 job: config, status, progress, private file; the file is deleted with the row | partial unique: one *active* render per (owner, fingerprint) |
| `ShareLink` | random token, revocable, optional expiry | unique token |

Evaluations are stored **White-relative** as `(cp | mate)` pairs — never a single blended number —
plus a `winner` for already-mated positions; check constraints refuse a pair that contradicts itself.
Mover-relative values are derived at classification time.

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
share links are opt-in, random 144-bit tokens (`secrets.token_urlsafe(18)`), revocable, with optional
expiry; DRF scoped throttles backed by Redis; errors use a stable envelope `{error: {code, message}}`
without stack traces or paths. Details: [`docs/sharing.md`](docs/sharing.md) for links,
[`docs/environment.md`](docs/environment.md) for secrets and production settings. A consolidated
security document is a Day 51 deliverable.

## 8. Queues, workers and concurrency

| Queue | Tasks | Compose worker | Concurrency | Why separate |
|---|---|---|---|---|
| `analysis` | `chess_analysis.analyse_game`, `chess_analysis.probe_position` | `worker-analysis` (`-Q analysis,default`) | `ENGINE_MAX_PROCESSES`, 2 by default | CPU-bound Stockfish, one engine per worker process. The engines themselves are counted too, with a memory limit each, and none outlives its worker (ADR-0023). |
| `default` | `common.reap_stale_jobs`, `games.purge_expired_imports`, `video_rendering.purge_expired` (beat) | shares `worker-analysis` | — | Short housekeeping; must not wait behind renders |
| `ai` | `ai_coach.*` (explanation generation) | `worker-ai` | 4 | Network-bound LLM calls; independent of engine capacity |
| `video` | `video_rendering.render_video` | `worker-video` | 1 | CPU and memory heavy (frames + FFmpeg). Capped per user by `VIDEO_MAX_ACTIVE_PER_USER`. |

Routing is by task-name prefix (`CELERY_TASK_ROUTES`). Analysis, probe, coaching and render tasks use
`acks_late` with `reject_on_worker_lost`, so a crashed worker's job is redelivered. Analysis resumes from
the positions already stored. `common.reap_stale_jobs` re-enqueues a *running* job whose heartbeat
stopped (at most once), then fails it with a clear message.

**Engine probes.** The Studio's "evaluate this position" never runs the engine inside a request:
1. `POST /api/engine/evaluate/` validates the FEN and enqueues `probe_position` on `analysis`.
2. The SPA polls `GET /api/engine/evaluate/?fen=…` until the cached `PositionEvaluation` appears.

## 9. Storage

* **System of record:** PostgreSQL (games, analyses, explanations, jobs, share links).
* **Files:** rendered MP4s are the only user files. They live in Django's `default` storage, configured
  in `STORAGES` as a `FileSystemStorage` at `PRIVATE_MEDIA_ROOT` with **no base URL**. They are never
  served as public media, only streamed by an authorised view with HTTP range support. File names are
  random. Uploaded PGN is stored as text in the database and never written to disk.
* **Abstraction decision (Day 02):**
  * All code must go through Django's Storage API (`save`, `open`, `exists`, `size`, `delete`).
  * The encoder currently writes via `default_storage.path()`, which only filesystem storage supports.
  * Day 47 changes it to encode to a worker-local temporary file and hand the result to
    `default_storage.save()`.
  * After that, an S3-compatible backend is a settings change (see R-07 in the risk register).
* **Static files:** the built SPA and Django admin assets are served by WhiteNoise from the same origin.

## 10. Deployment assumptions

* **Target:** a single host running Docker Compose behind a TLS-terminating reverse proxy (Caddy or
  nginx). The proxy sets `X-Forwarded-Proto`.
* **Configuration:** Django runs with `DEBUG=0`, HSTS, secure cookies and `SECURE_PROXY_SSL_HEADER`,
  all from the environment (`docs/environment.md`).
* **Image:** one image runs gunicorn (3 workers, 60 s timeout), every Celery worker and beat.
* **Persistent state:** two named volumes, `pgdata` (PostgreSQL) and `media` (videos). Redis runs with
  persistence off. A Redis restart therefore drops the queue:
  * jobs that were *running* are re-enqueued by `reap_stale_jobs` once their heartbeat goes stale;
  * jobs still *queued* are not recovered yet (R-16).
* **Not assumed:** horizontal scaling, multiple hosts or a CDN. Backups, restore and sizing are
  documented on Day 53 (R-06).
* **Licensing:** images are built locally and not published (ADR-0008, `docs/licensing.md`).

## 11. Further reading

* Decisions: ADR-0001 (stack and topology) … ADR-0020 (game persistence and duplicates) in `docs/adr/`.
* Database: [`docs/database/SCHEMA.md`](docs/database/SCHEMA.md).
* Methodology: chess evaluation, AI explanation, analytics, video rendering (`docs/*-methodology.md`).
* Product flows and API: [`docs/product/USER_FLOWS.md`](docs/product/USER_FLOWS.md),
  [`docs/api/API_CONTRACT.md`](docs/api/API_CONTRACT.md).
* Risks and open questions: [`docs/RISK_REGISTER.md`](docs/RISK_REGISTER.md).
* Current status and next task: [`PROJECT_STATE.md`](PROJECT_STATE.md).

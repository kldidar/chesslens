# ChessLens — Implementation Plan

Each phase ends with: tests green, docs updated, `PROJECT_STATE.md` refreshed.

## Phase 0 — Audit & plan ✅
- Environment audit (see PROJECT_STATE.md §Environment).
- Architecture, ADRs, plan.

## Phase 1 — Foundation
- uv-managed Django 6 project, env-driven settings (`django-environ`), custom User.
- PostgreSQL + Redis (Docker Compose; rootless local fallback in `scripts/dev-services.sh`).
- Celery app with queues `analysis`, `ai`, `video`; task defaults (acks_late, time limits).
- Health endpoints: `/api/health/live`, `/api/health/ready` (DB, Redis, Stockfish, FFmpeg).
- Error envelope, structured logging, throttling, CORS/CSRF, security headers.
- Vite + React + strict TS scaffold, API client, design tokens.
- Dockerfiles + `docker-compose.yml`; GitHub Actions CI (lint, types, tests).

## Phase 2 — Chess engine foundation
- PGN preview/commit import (multi-game, size limits, helpful errors).
- `domain/evaluation.py`: Evaluation type, win%, perspective helpers, accuracy.
- `domain/classification.py`: thresholds, flags (missed/allowed mate, critical, swing, missed opportunity).
- `engine.py`: Stockfish adapter with limits, restart-on-crash, version capture.
- `AnalysisRun` task: caching, progress, cancel, resume, dedup.
- Tests: castling, en passant, promotion, checkmate, stalemate, draws, perspective, mate math.

## Phase 3 — Interactive replay
- Workspace: board (react-chessboard), move list, eval bar, eval graph (custom SVG + d3-scale),
  keyboard navigation, autoplay with speed, engine lines.
- Single store (zustand) for `currentPly` + exploration variation → everything stays in sync.

## Phase 4 — AI coach
- Provider abstraction (Anthropic, OpenAI-compatible, disabled), prompt v1, Pydantic schema,
  validator, retry, deterministic fallback, async generation + storage, level selection.

## Phase 5 — Mistake visualizer
- Tactics heuristics with confidence; investigation panel: played vs best vs refutation lines,
  arrows/highlights, step-through of each line on the board, free exploration (chess.js legal moves)
  with on-demand engine probes.

## Phase 6 — Video generator
- Scene planner, Pillow renderer, FFmpeg encoder, three aspect ratios, themes, progress,
  download, dedupe, deterministic output test (frame hash).

## Phase 7 — Analytics
- Per-user aggregates over the user's side in analyzed games; observations vs trends (n-gated).

## Phase 8 — UI/UX polish
- Design audit at desktop/tablet/mobile; empty/error/loading states; a11y and reduced motion.

## Phase 9 — Final audit
- Backend + frontend + e2e tests, mypy/ruff/tsc/eslint, bandit/pip-audit/npm audit,
  Docker build (when Docker is available), final report.

# ChessLens — Project State

_Last updated: 2026-12-21 · after public sharing (screen 9)_

## Environment
* WSL2 Ubuntu 26.04, Python 3.12 (uv), Node 22, no Docker integration, no passwordless sudo.
* Rootless runtime in `.runtime/` (ADR-0007): PostgreSQL 18.3 (:5433), Redis 8.0.5 (:6380),
  Stockfish 17.1. FFmpeg 9.0.2 (libx264) via `imageio-ffmpeg`. Playwright Chromium needs
  `LD_LIBRARY_PATH=$PWD/.runtime/root/usr/lib/x86_64-linux-gnu` (libnspr4/libnss3/libasound).

## Completed
* **Phase 0** — audit, architecture, plan, ADRs 0001–0007.
* **Phase 1** — Django 6 / DRF backend foundation (auth, CSRF, error envelope, request IDs,
  secret-redacting logging, health, Celery queues, throttles, CSP); React 19 + TS 6 + Vite 8
  frontend shell (router, query client, auth pages, design tokens, dark theme); Dockerfile,
  docker-compose, CI workflow.
* **Phase 2** — PGN import, Stockfish analysis pipeline, classification, tactical motifs, report API,
  exploration probes.
* **Phase 3** — analysis workspace: board (react-chessboard, cburnett pieces), eval bar, synced
  eval graph (slider semantics), move list, engine panel, moment panel with best/played/reply
  views, key moments, keyboard shortcuts, autoplay, exploration with live engine probes.
* **Phase 4** — AI coach: engine-fact context, structured output schema, python-chess/engine
  validator with regeneration feedback, deterministic fallback, Anthropic + OpenAI-compatible
  providers (env keys only), Celery `ai` queue, stalled-job recovery, API, Coach card with levels.
  See `docs/ai-explanation-methodology.md`.
* **Phase 6** — MP4 video generator: deterministic scene planner (duration budget with ordered
  degradation), Pillow frame compositor for 16:9 / 9:16 / 1:1, FFmpeg libx264 encoder (temp file +
  atomic rename, bit-exact flags), `VideoRender` jobs on the `video` queue with real frame progress,
  cancellation, dedupe, per-user limits, retention purge, owner-only download with Range support;
  Video studio page (config form, live dry-run plan, progress, inline player, download) and Videos
  library. See `docs/video-rendering-methodology.md`.
* **Phase 7** — Player analytics ("Insights"): report over the user's side of the latest completed
  analysis per game: accuracy (with timeline and t-based trend test), errors per phase with Wilson
  intervals, seven mistake categories plus an explicit "not measured" one, openings, clock-pressure
  comparison, ranked training priorities with example moves. Pattern = ≥5 games, ≥3 affected games,
  Wilson lower bound ≥20 %; trend = ≥8 games and a slope CI excluding zero. Side picker on the game
  page; new player names fill in unknown sides. See `docs/analytics-methodology.md`.
* **Sharing** — explicit, revocable public links (`/s/<token>`, 144-bit tokens) pinned to one analysis
  run; allow-listed payload (no owner identity, PGN headers or ids); optional name hiding (also blanks
  event/site/round; videos refused then), expiry, optional video; saved explanations only; no-store +
  noindex; Share panel on the game page and "Public links" in Settings. See `docs/sharing.md`.
* **Ops** — `.env` guide (`docs/environment.md`), Docker stack verified end to end, image build +
  smoke test in CI.

## Verified working
* 141 backend tests (real PostgreSQL + Stockfish + FFmpeg; includes a render-twice SHA-256
  determinism check of a real MP4); ruff, mypy clean.
* 47 frontend unit/component tests; typecheck, lint clean.
* Playwright E2E against the real stack: register → import → analyse → navigate → key moment →
  coach explanation (engine-based, verified) → level switch → exploration with live probe →
  video studio → render MP4 on the video worker (real progress) → download and verify the MP4 →
  claim a side → Insights shows the single game as observations only → share with a video, open the
  link signed-out (saved explanation, video byte range, no access to other APIs) → turn it off → 404 page.
  Passes against the Docker stack.

## Not yet done
* Polish pass (8), final audit (9).
* Optional TTS narration for videos (not implemented; videos are silent with on-screen text).

## Known issues / risks
* The Docker image uses Debian 12's Stockfish 15.1 (local runtime: 17.1); analysis works but is weaker.
* No live LLM call has been made (no API key in this environment); providers are tested with
  mocked clients/transports.
* python-chess's engine thread is non-daemon: scripts using the engine must call
  `shutdown_engine()` (Celery does this on worker shutdown; pytest via a session fixture).

## Running locally (no Docker)
`scripts/dev-services.sh start`, then in `backend/` (with `DJANGO_DEBUG=true`): `manage.py runserver`,
`celery -A config worker -Q analysis,default,ai -c 4 -n main@%h`,
`celery -A config worker -Q video -c 1 -n video@%h`; in `frontend/`: `npx vite`.

## Next
Phase 8 polish (responsive/a11y/reduced motion across all screens), then Phase 9 audit.

# Video rendering methodology

ChessLens renders real H.264 MP4 files of an analysed game, covering its key moments, the engine's lines and a
summary. Nothing in a video is invented: every evaluation, line and explanation comes from the stored
Stockfish analysis or from an explanation that passed the engine checks (see
`ai-explanation-methodology.md`).

## Pipeline

```
POST /api/analyses/{run}/videos/  ──►  VideoService.start
   validate VideoConfig (pydantic, extra fields rejected)
   build VideoInput + plan it (fails fast with a clear 400 if the config cannot be satisfied)
   dedupe: same owner + fingerprint → return the active job or the still-available finished file
   per-user limit on active jobs (VIDEO_MAX_ACTIVE_PER_USER) → 409 too_many_active_videos
   create VideoRender, enqueue on the `video` Celery queue after commit
                                    │
Celery `video` worker ──► RenderExecutor.execute
   preparing   rebuild VideoInput + Plan from the database (deterministic)
   rendering   FrameRenderer yields RGB frames → Mp4Encoder pipes them into FFmpeg (libx264)
               progress = frames encoded / frames planned, persisted every 0.5 s with a heartbeat;
               each report also checks for cancellation or deletion
   finalizing  FFmpeg exits → temp file atomically renamed into place
   done        status completed, file size, duration, expires_at = now + VIDEO_RETENTION_DAYS
```

| Module | Responsibility |
|---|---|
| `config.py` | `VideoConfig`: aspect (16:9 1920×1080, 9:16 1080×1920, 1:1 1080×1080), title, board theme, orientation, speed, explicit or automatic moments, target duration, explanations, best line, reader level. `fingerprint()` hashes the renderer version, run, fps and the canonical config. |
| `scenes.py` | Pure planner: `VideoInput` → `Plan` (segments with exact frame counts). No I/O. |
| `render.py` | Pillow compositor: board, pieces (cburnett SVGs rasterised with CairoSVG), arrows, badges, eval bar, progressively revealed eval graph, panels, transitions. |
| `encoder.py` | FFmpeg subprocess (fixed argument list, no shell), raw RGB on stdin, temp file + atomic rename. |
| `services.py` | Input building, dedupe, limits, executor, cancellation, retention purge, API payloads. |
| `views.py` | REST endpoints and the owner-only file endpoint with HTTP Range support. |

## What a video contains

1. **Title card**: title, players, event/date, result, number of moments, engine credit. It starts at full
   opacity, so the first frame doubles as the poster or thumbnail.
2. **Playback**: every move animates (captures fade, castling moves both pieces, en passant removes the right
   pawn), the eval bar eases to the new value, the graph reveals up to the current move, and a move
   ticker shows recent moves.
3. **For each featured moment**:
   - **Intro**: classification badge on the board and the evaluation swing. The mover's
     winning-chance loss comes from the stored analysis.
   - **Explanation pages**: "Why it's a mistake", "What to play instead" and "Takeaway". Each page
     shows its source: "AI coach · moves and numbers checked against Stockfish" or "Engine-based
     explanation built from the Stockfish analysis".
   - **The engine's reply line**: played out on the board, replayed legally with python-chess from
     the stored PV.
   - **The engine's better line**: optional, shown the same way.
   - **Return**: back to the game position.
4. **Summary**: per-side accuracy and blunder/mistake/inaccuracy counts from the analysis summary, plus up
   to three takeaways from the featured moments. The card is explicitly labelled *"Observations from a
   single game, not long-term trends."*

### Explanation source rule

For each moment the renderer uses a stored AI explanation **only if** it meets all of these conditions:
- it is completed;
- its source is `ai`;
- `engine_checked` is true;
- its `facts_hash` equals the current move context fingerprint, i.e. it was validated against exactly these
  engine facts.

Otherwise it uses the deterministic engine-based explainer, which is validated with the same checks.
Unverified AI text never appears in a video.

## Choosing moments and fitting the length

* **Automatic**: candidates are the inaccuracies, mistakes and blunders, plus moves flagged
  `allowed_mate`, `missed_mate` or `missed_opportunity`. They are ranked by severity, then whether a
  mate was involved, then the winning-chance loss. The top `max_moments` are kept.
* **Explicit**: the listed plies, which must all be candidates; otherwise the request is rejected with 400
  `invalid_video_config`.
* **Fitting the length**: the target is `min(target_duration, VIDEO_MAX_DURATION_SECONDS)`. When the
  video is too long, the planner degrades in a fixed order:
  1. Faster playback, down to 0.25 s per move.
  2. Condensed playback: only the 4 plies leading into each moment and into the end. A "N half-moves
     later" card covers the jumps.
  3. Drop the lowest-priority *automatically chosen* moments. Explicitly chosen moments are never
     dropped.
  4. Shorter reading time and lines.

  If even that exceeds the server cap, the request is rejected with a message asking for fewer moments.
* **Dry run**: `POST /api/analyses/{run}/videos/plan/` returns the plan without rendering: duration, frames,
  featured moments, dropped moments and condensed flag, plus all candidates. The studio uses it for its live
  preview.

## Determinism

The planner and renderer are pure: there is no randomness or wall-clock input, and iteration order is fixed.
The encoder pins the parameters that affect the bitstream: `libx264 -preset veryfast -crf 20 -tune animation
-g 2·fps -threads 4`. It also writes no metadata: `-fflags +bitexact -flags:v +bitexact -map_metadata -1`,
with an empty handler name.

For a given FFmpeg build, the same analysis, config and explanation texts give a byte-identical MP4. This
is tested in `test_real_mp4_is_deterministic`, which renders twice and compares SHA-256 hashes. A different
FFmpeg or x264 build can produce different bytes with identical visuals.

Two version strings track output changes:
- `RENDERER_VERSION` (in `config.py`) is part of the fingerprint. Bump it whenever visual output changes, so
  older files are not reused for new requests.
- The fingerprint does not cover explanation texts. A finished file for the same config is reused until it
  expires or is deleted, even if a verified AI explanation appears later. Delete the video and render it
  again to pick up new text.

## Progress, cancellation, failure

* **Progress**: `frames_done / frames_total` comes from the encoder's real frame count, and stage labels
  come from the executor. The UI never estimates progress.
* **Cancellation**:
  - A queued job is cancelled immediately.
  - A running job stops at its next progress report (within about 0.5 s). The encoder is killed and the
    temp file removed.
  - Deleting a running job behaves the same way, because a missing row counts as cancelled.
* **Failures** are stored with safe messages only:
  - `encoder_failed`: FFmpeg is missing or exited non-zero. The stderr tail goes to the server log.
  - `timeout`: the Celery soft time limit, derived from the frame count, was exceeded.
  - `invalid_video_config`
  - `internal_error`: anything else. The traceback is logged; the client only gets a generic message.
* **Stale workers**: `common.reap_stale_jobs` re-enqueues running jobs without a heartbeat once, then fails
  them.

## Storage, privacy, download

* Files live in the private default storage (`PRIVATE_MEDIA_ROOT`, `base_url=None`, so there is no public
  URL) under `videos/<random uuid hex>.mp4`. Names never derive from user input. The API never returns
  storage paths.
* `GET /api/videos/{id}/file/` is owner-only (404 for anyone else, 401 when signed out). It supports
  single byte ranges (206, or 416 when unsatisfiable) so `<video>` can seek. `?download=1` adds
  `Content-Disposition: attachment` with a slugified file name, e.g. `chesslens-opera-game-recap-square.mp4`.
  Responses send `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
* **Retention**: the hourly beat task `video_rendering.purge_expired` deletes files past `expires_at` (the
  download then answers 410 and the UI shows "Expired"). It removes failed and cancelled jobs older than the
  retention period, and orphaned `.render-*` temp files older than a day.
* Videos are private. Public sharing is a separate, explicit feature (not enabled for videos yet).

## Performance

The board positions, text panels, cards and the full eval graph are cached, so per-frame work is mostly
compositing. Measured on this machine:
- landscape 1080p: about 19 ms per frame;
- square 1080: about 11 ms per frame;
- the 43 s square Opera Game video (1306 frames) rendered and encoded in about 10 s on one worker process.

Run the `video` queue on its own worker with low concurrency (`-Q video -c 1`), because it is CPU-heavy.

## Limitations

* **No narration or TTS yet**: videos are silent with on-screen text. The spec lists TTS as optional; it is
  not implemented.
* **Standard chess only**: Chess960 castling animation works for king-takes-rook encoding, but the planner
  has not been tested on 960 games.
* **Text fitting**: very long AI sections are shrunk down to a minimum size, then truncated with an
  ellipsis. The full text remains in the app's coach card.

## Third-party assets

* **Pieces**: cburnett SVG set (Colin M.L. Burnett). The author offers it under GPL-2.0+, BSD-3-Clause,
  CC BY-SA 3.0 or GFDL. Our copies came through Lichess and are treated as GPL-2.0-or-later (`LICENSE.md`
  and `COPYING` beside the SVGs; legal-review item LR-2 in `docs/licensing.md`).
* **Fonts**: Inter, Fraunces and JetBrains Mono, under the SIL Open Font License (`assets/fonts/OFL.txt`).
* **Colours**: the app's Graphite roles, quality colours and board colours, read from `palette.json`, which
  `npm run tokens` generates from `docs/design/tokens.json` (`palette.py`; DESIGN_SYSTEM.md §11). The
  renderer keeps no colour values of its own.
* **FFmpeg**: the static build shipped by `imageio-ffmpeg` (GPL build including libx264). Deployments can
  point `FFMPEG_PATH` at a system FFmpeg instead. Review the licence obligations for your distribution
  model.

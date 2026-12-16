# ADR-0004 — Video rendering: Pillow frame renderer + FFmpeg

**Status:** accepted · 2026-12-14

## Options
| | Remotion (React → headless Chromium → FFmpeg) | Python Pillow frames → FFmpeg pipe |
|---|---|---|
| License | Remotion License: free only for individuals / companies ≤ 3 people; paid company license otherwise | Pillow: MIT-CMU (HPND). FFmpeg: LGPL/GPL (we use a GPL build with libx264, invoked as a separate process) |
| Runtime | Node + Chromium per worker (~1 GB image, high RAM) | Python + a static ffmpeg binary |
| Determinism | Good, but browser/font rendering can drift between Chromium versions | Exact: same inputs, fonts and code → byte-identical frames |
| Code reuse | Could reuse React components | Reuses the Python domain layer (python-chess, evaluations) directly |
| Effort | Separate Node service + bundling | In-process in the `video` Celery worker |

## Decision
Render frames with Pillow (supersampled anti-aliasing for arrows/curves, cached piece sprites
rasterised from the same cburnett SVGs via CairoSVG) and stream raw RGB24 frames to FFmpeg
(`libx264 -preset medium -crf 20 -pix_fmt yuv420p -movflags +faststart`).
FFmpeg binary: `FFMPEG_PATH` if set, else the static build shipped by `imageio-ffmpeg`.

## Consequences
* No browser in the render path; licensing is clear for commercial use (subject to FFmpeg GPL
  obligations when *distributing* the binary — see `docs/licensing.md`).
* Animations are implemented by us (easing, piece tweening, graph reveal); scope is kept focused on
  chess storytelling rather than generic motion graphics.
* Narration/TTS is an optional future layer (audio track muxed by FFmpeg); not required for MP4 output.

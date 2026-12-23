# ADR-0008 — Licensing and distribution

**Status:** accepted · 2026-12-23 (roadmap Day 02)

## Context
ChessLens combines its own code with third-party components that carry obligations: Stockfish (GPL-3.0),
python-chess (GPL-3.0-or-later), an FFmpeg build with libx264 (GPL-3.0), LGPL libraries (psycopg,
CairoSVG, Cairo), OFL fonts, multi-licensed piece artwork, and Redis 8 (RSALv2/SSPLv1/AGPLv3). Until
Day 01 the repository had no `LICENSE` file. The minified browser bundle also dropped the copyright
notices of the packages inside it.

On 2026-12-23 the owner decided that ChessLens is a portfolio project that is also published as open
source.

## Options for ChessLens's own license
| | MIT | Apache-2.0 | GPL-3.0-or-later |
|---|---|---|---|
| Fits a portfolio and open-source project | Yes; the most widely understood | Yes; adds an explicit patent grant | Yes |
| Compatible with python-chess (GPL-3.0+) in a distributed combination | Yes (GPL-compatible) | Yes with GPL-3.0 (not with GPL-2.0-only) | Same license |
| Lets others reuse the domain code (classification, validators) | Freely | Freely, with NOTICE handling | Only under GPL |
| Friction for contributors | Lowest | Low | Higher |

## Decision
1. **ChessLens's own code and documentation are MIT-licensed** (`LICENSE`). Third-party components keep
   their own licenses. `docs/licensing.md` is the inventory of record: every component, with its
   version, license, source and how ChessLens uses it.
2. **GPL components stay at arm's length, or are used as-is:**
   * Stockfish and FFmpeg run as **separate processes**. Neither is vendored in the repository; both are
     installed from distribution packages or a published wheel.
   * python-chess is imported in-process. Publishing MIT source is compatible with it. **Any distributed
     combination of the backend with python-chess is treated as GPL-3.0-or-later as a whole** (LR-1).
3. **No binaries or container images are published.** Publishing one requires first completing LR-3:
   license texts, and the corresponding source for Stockfish, FFmpeg/x264 and python-chess at the
   shipped versions.
4. **The browser bundle stays permissive.** A Vite plugin (`frontend/tooling/third-party-licenses.ts`)
   writes `third-party-licenses.txt` with the full license text of every bundled package. The build
   fails if a package's license is outside MIT, ISC, BSD-2/3-Clause, 0BSD, Apache-2.0 or OFL-1.1. This
   is why chessground (GPL-3.0) was rejected in ADR-0003.
5. **Assets carry their license next to them:**
   * The cburnett pieces have a `LICENSE.md` and the GPL-2.0 text (`COPYING`) in both copies, and are
     treated as GPL-2.0-or-later because of their Lichess provenance (LR-2).
   * The video fonts have a complete `OFL.txt` that names all three fonts.
6. **Unresolved questions are written down, not guessed.** LR-1 to LR-5 in `docs/licensing.md` are
   open items for a qualified review. Dependency upgrades that change a license must update that file.

## Consequences
* Anyone can read, fork and reuse ChessLens's own code under MIT. People who redistribute it together
  with python-chess inherit the GPL terms for that combination; the README says so.
* Hosting ChessLens is not distribution, so the GPL components do not require source offers for a
  hosted deployment. The Redis licence (LR-4) is the only open question for hosting; Valkey is a drop-in
  fallback.
* Two pieces of tooling keep the licence position from drifting silently:
  * the frontend build fails if a copyleft package enters the bundle;
  * `backend/tools/pip_audit_gate.py` keeps the dependency audit strict, with exceptions documented and
    self-expiring.

  The backend licence inventory is still checked by hand (a re-run recipe is in `docs/licensing.md`).
  Automating it is tracked as R-13 in `docs/RISK_REGISTER.md`.
* ADR-0003 stated that the pieces were "used under BSD". This ADR supersedes that statement for the
  copies in this repository: they came through Lichess and are treated as GPL-2.0-or-later until LR-2
  is resolved.

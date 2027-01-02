# Licensing and third-party components

_Last reviewed: 2026-12-23 (roadmap Day 02). Decision record:
[ADR-0008](adr/0008-licensing-and-distribution.md). This is an engineering inventory, not legal advice.
Open questions are listed as legal-review items (LR-n) instead of being answered by guesswork._

## ChessLens itself

* **License: MIT** ([`LICENSE`](../LICENSE)), "Copyright (c) 2026 kldidar and ChessLens contributors".
  It covers the code and documentation written for ChessLens.
* **Purpose:** a portfolio project published as open source (owner decision, 2026-12-23). No binaries or
  container images are published.
* **Contributions** are accepted under the same MIT license (inbound = outbound).
* **Third-party components keep their own licenses** (tables below). Two kinds live in this repository:
  * the chess-piece SVGs, under GPL-2.0-or-later, with a `LICENSE.md` and a `COPYING` beside them;
  * the fonts bundled for video rendering, under OFL-1.1, with `OFL.txt` beside them.

## What applies when

| You… | What applies |
|---|---|
| Read, clone or fork the source | MIT for ChessLens files. The pieces and fonts keep their own licenses. |
| Run ChessLens yourself, including as a website | Running server-side software is not distribution, so the GPL components add no obligations. Redis is used unmodified; see LR-4. |
| **Distribute** a program that contains the backend *with* python-chess (for example a container image) | The combination is subject to **GPL-3.0-or-later** as a whole (LR-1), and the image also carries the GPL binaries of Stockfish and FFmpeg. You must provide license texts and the corresponding source (LR-3). |
| Serve the web frontend | Browsers receive only permissively licensed code, which a build check enforces. Notices are served at `/third-party-licenses.txt`, and the piece SVGs are served with their own `LICENSE.md` and `COPYING`. |

## System components (separate programs)

| Component | Versions in use | License | Source | How ChessLens uses it |
|---|---|---|---|---|
| **Stockfish** | 17.1 local (Ubuntu package); 16 in CI (Ubuntu 24.04 package); 17.1 in Docker (Debian 13 package 17-1, held in the Dockerfile; ADR-0022) | **GPL-3.0** (package `copyright` files) | <https://github.com/official-stockfish/Stockfish>; distribution source packages | A separate process spoken to over UCI, through python-chess's engine module. Not in the repository; installed from distribution packages. |
| **FFmpeg** | n9.0.2 static build shipped inside the `imageio-ffmpeg` 0.8.2 wheel | **GPL-3.0**: built with `--enable-gpl --enable-version3 --enable-libx264` (`ffmpeg -buildconf`) | <https://ffmpeg.org>; build from <https://github.com/imageio/imageio-binaries> | Subprocess that encodes raw frames to H.264. An LGPL build would mean dropping libx264 (see ADR-0004). |
| PostgreSQL | 18 | PostgreSQL License (permissive) | <https://www.postgresql.org> | Separate database service |
| **Redis** | 8.0.5 local; 8.12.2 in Docker (`redis:8-alpine`) | Redis 8: **RSALv2, SSPLv1 or AGPLv3**, at the user's choice (package `copyright` file) | <https://github.com/redis/redis> | Separate, unmodified service (broker, cache, throttles). Not bundled. See LR-4. |
| Cairo (`libcairo2`) | 1.16.0-7 (Debian) | LGPL-2.1 or MPL-1.1 | <https://cairographics.org> | Shared library loaded by `cairocffi` to rasterise piece SVGs |
| Base images | `python:3.12-slim-bookworm`, `node:22-bookworm-slim` (build stage only) | PSF / MIT, plus Debian packages under their own licenses | Docker official images (ECR Public mirror) | Runtime and frontend build |

## Backend Python dependencies

Direct runtime dependencies (`backend/pyproject.toml`). Versions are from `uv.lock`; licenses come from
each package's installed metadata.

| Package | Version | License | Source |
|---|---|---|---|
| **python-chess** (`chess`) | 2.0.0 | **GPL-3.0-or-later** | <https://github.com/niklasf/python-chess> |
| Django | 6.0.11 | BSD-3-Clause | <https://www.djangoproject.com> |
| djangorestframework | 3.18.3 | BSD-3-Clause | <https://www.django-rest-framework.org> |
| django-cors-headers | 4.9.0 | MIT | <https://github.com/adamchainz/django-cors-headers> |
| django-environ | 0.14.0 | MIT | <https://github.com/joke2k/django-environ> |
| psycopg (+ psycopg-binary) | 3.3.10 | LGPL-3.0-only | <https://psycopg.org> |
| redis (redis-py) | 8.2.0 | MIT | <https://github.com/redis/redis-py> |
| celery | 5.7.0 | BSD-3-Clause | <https://github.com/celery/celery> |
| pydantic | 2.14.4 | MIT | <https://github.com/pydantic/pydantic> |
| pillow | 13.0.0 | MIT-CMU | <https://python-pillow.org> |
| imageio-ffmpeg | 0.8.2 | BSD-2-Clause (wrapper); bundled FFmpeg binary GPL-3.0 | <https://github.com/imageio/imageio-ffmpeg> |
| httpx | 0.29.0 | BSD-3-Clause | <https://github.com/encode/httpx> |
| anthropic | 2.20.0 | Apache-2.0 | <https://github.com/anthropics/anthropic-sdk-python> |
| gunicorn | 27.0.1 | MIT | <https://gunicorn.org> |
| whitenoise | 6.12.0 | MIT | <https://github.com/evansd/whitenoise> |
| CairoSVG | 2.9.1 | LGPL-3.0-or-later | <https://github.com/Kozea/CairoSVG> |

**Full runtime closure:** 58 packages (`uv export --no-dev`), 56 of them installed on Linux. Besides the
packages above, the copyleft ones are psycopg-binary (LGPL-3.0-only) and certifi (MPL-2.0). Everything else
is MIT, BSD, Apache-2.0, ISC, PSF, MIT-0 or MIT-CMU. The LGPL and MPL packages are used unmodified, as
separately installable libraries, which those licenses allow for software under any license.

**Checked on every build (Day 12, R-13):** `backend/tools/license_gate.py` walks the same runtime closure
from the installed metadata, prints each package with its licence, and fails on a licence that is not
permissive unless the package is on its reviewed list: python-chess, psycopg and psycopg-binary, CairoSVG,
certifi, and imageio-ffmpeg (a BSD wrapper that ships a GPL FFmpeg binary). The list pins the licence each
package had when it was reviewed, so a change of licence fails the check until someone reads it again.

## Frontend dependencies (shipped to browsers)

| Package | Version | License | Source |
|---|---|---|---|
| react, react-dom | 19.3.1 | MIT | <https://github.com/react/react> |
| react-router | 8.5.4 | MIT | <https://github.com/remix-run/react-router> |
| @tanstack/react-query | 5.108.7 | MIT | <https://github.com/TanStack/query> |
| zustand | 5.1.0 | MIT | <https://github.com/pmndrs/zustand> |
| react-chessboard (inlines @dnd-kit, MIT) | 5.12.4 | MIT | <https://github.com/Clariity/react-chessboard> |
| chess.js | 1.4.0 | BSD-2-Clause | <https://github.com/jhlywa/chess.js> |
| d3-scale, d3-shape | 4.0.3, 3.2.1 | ISC | <https://github.com/d3> |
| motion | 15.0.2 | MIT | <https://github.com/motiondivision/motion> |
| lucide-react (icons) | 1.91.0 | ISC | <https://github.com/lucide-icons/lucide> |
| @fontsource-variable/geologica, /literata | 6.0.x | OFL-1.1 | <https://github.com/fontsource/font-files> |
| @fontsource-variable/jetbrains-mono | 5.3.x | OFL-1.1 | <https://github.com/fontsource/font-files> |

**Notices and policy, enforced at build time** (`frontend/tooling/third-party-licenses.ts`):
* `npm run build` writes `dist/third-party-licenses.txt`, served at `/third-party-licenses.txt`. It
  contains every package whose code is in the bundle, together with each package's runtime dependency
  closure and full license text. On 2026-12-30 that was 35 packages: MIT, ISC, BSD-2-Clause, 0BSD and
  OFL-1.1. On that day Geologica and Literata replaced Inter and Fraunces in the browser (ADR-0010,
  ADR-0016); the build's font list in `vite.config.ts` names them.
* The build **fails** if any of those packages has a license outside the allow-list: MIT, ISC,
  BSD-2-Clause, BSD-3-Clause, 0BSD, Apache-2.0 and OFL-1.1.
* CI checks that the file is produced and that the Docker image contains it.

## Assets

| Asset | License | Where | Notes |
|---|---|---|---|
| **cburnett chess pieces** (Colin M.L. Burnett) | Author's choice of GFDL-1.2+, CC BY-SA 3.0, GPL-2.0+ or BSD-3-Clause. **ChessLens treats its copies as GPL-2.0-or-later.** | `frontend/public/pieces/cburnett/`, `backend/apps/video_rendering/assets/pieces/cburnett/` | The copies came through Lichess, which distributes them as GPL-2.0-or-later. Each directory has a `LICENSE.md` and the GPL-2 text in `COPYING`. See LR-2. |
| Inter, Fraunces, JetBrains Mono (TTF, for video frames) | OFL-1.1 | `backend/apps/video_rendering/assets/fonts/` with `OFL.txt` | On 2026-12-23 `OFL.txt` gained the copyright lines of Fraunces and JetBrains Mono, which were missing. Fraunces has no Cyrillic glyphs. The design direction (ADR-0010) replaces Inter and Fraunces with Geologica and Literata (both OFL-1.1, full Cyrillic). The browser switched on 2026-12-30 (Day 10); the video renderer still uses these files until Day 44. |
| ChessLens logo mark | MIT (original work) | `frontend/src/components/layout/Logo.tsx`, `frontend/public/favicon.svg` | To be replaced by the new mark on Day 10 (owner's decision, 2026-12-26). |
| Design reference plates (PNG) | MIT, except the pieces shown on them (BSD-3-Clause, Colin M.L. Burnett) | `docs/design/board/` with `NOTICE.md` | Rendered by `docs/design/tools/render-board.mjs`. The pieces are the author's own 2007-01-03 revisions from Wikimedia Commons, pinned by SHA-1 and recoloured; `NOTICE.md` reproduces the BSD-3-Clause text. Text is rendered in Geologica, Literata and JetBrains Mono (OFL-1.1); no font files are stored. The game shown is public domain (1858). |
| Screen prototypes (PNG) and their data | MIT, except the pieces (BSD-3-Clause, Colin M.L. Burnett) and the icons (Lucide, ISC; six of them derived from Feather, MIT) | `docs/design/prototypes/` with `NOTICE.md` | Rendered by `docs/design/tools/render-screens.mjs` (Day 05) from the same pinned piece revisions and the frontend's installed `lucide-react` 1.91.0. `NOTICE.md` reproduces the BSD-3-Clause, ISC and MIT texts. `data/classic-games.pgn` holds five public-domain games (1851–1912); `data/analyses.json` is ChessLens's own Stockfish analysis of them. |

## Development-only tools (not shipped)

These are not distributed, except that the small runtime helpers Vite and Rolldown inject into the bundle
(MIT) are listed in the browser notices:
* pytest, ruff, mypy, django-stubs, bandit, pip-audit;
* TypeScript, ESLint, Prettier, Vite, Rolldown, Tailwind CSS, Vitest, Testing Library, jsdom;
* Playwright (Apache-2.0).

## Evaluated and not used

* **chessground** (Lichess's board), GPL-3.0. Rejected in ADR-0003 because it would put GPL code in the
  browser bundle.
* **Remotion**, under the Remotion License. Read on 2026-12-23 at remotion.dev/docs/license and the
  repository's `LICENSE.md`:
  * Free for individuals, for-profit organisations of up to 3 people, and non-profits. Other organisations
    need a paid company license (per seat, or "Automators" per render).
  * Eligible users may automate rendering locally or in the cloud.
  * Rendering services must not let end users upload their own Remotion code.
  * The terms page announces changes for Remotion 5.0.

  Not used: ADR-0004 chose Pillow and FFmpeg, which needs no browser and has no per-company licence.

## Open legal-review items

These are recorded for a qualified review. They are not decided by assumption.

| ID | Question | Current handling |
|---|---|---|
| **LR-1** | python-chess (GPL-3.0-or-later) is imported in-process. Is a distributed backend a derivative work of python-chess? | ChessLens's MIT code is GPL-compatible, so publishing the source is fine under either reading. Any *distributed* combination is treated as GPL-3.0-or-later. No closed-source distribution of the backend without replacing python-chess and a legal review. |
| **LR-2** | Can the piece copies be used under the author's BSD-3-Clause grant even though they came through Lichess (GPL-2.0+)? What does the chosen license require for exported MP4s that show the pieces? | The copies are treated as GPL-2.0+, with license text and attribution next to them. **Checked on Day 04 (2026-12-26):** every Commons file page carries the author's `{{self|GFDL|migration=relicense|BSD|GPL}}`, and `Template:BSD` defaults to BSD-3-Clause. The current Commons revisions include edits by other contributors (2010–2022), so the clean source is the author's own last revision of each file (2007-01-03), as used for the design plates. Planned resolution: Day 27 replaces the product's copies with those revisions under BSD-3-Clause, or with an original ChessLens set. |
| **LR-3** | What exactly must accompany a published container image: corresponding source for Stockfish, FFmpeg/x264 and python-chess, plus license texts? | **No images are published.** Before publishing one: add the license texts (Debian `copyright` files are already in the image), provide or offer the source for the GPL binaries at the exact versions, and document it in `docs/licensing.md`. |
| **LR-4** | Redis 8 is RSALv2, SSPLv1 or AGPLv3. Does running it unmodified as a separate service create obligations for a hosted ChessLens? | It is used unmodified, as a separate service from the official image, and is not bundled. If in doubt, Valkey (BSD-3-Clause) is a drop-in replacement for the features ChessLens uses. |
| **LR-5** | Is the name "ChessLens" clear of existing trademarks? | Not searched. It needs checking before any public launch beyond a portfolio. |

## Re-running the inventory

```bash
cd backend && uv run python tools/license_gate.py                        # runtime closure with each license (CI runs it)
cd backend && uv export --no-dev --no-hashes --format requirements-txt   # the same closure, as locked
cd frontend && npm ls --omit=dev --all --json                              # runtime closure; licenses in package.json
cd frontend && npm run build && less dist/third-party-licenses.txt         # what browsers actually receive
"$(uv run python -c 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())')" -buildconf   # FFmpeg build flags
```

# Notice for the reference-board plates

The PNG plates in this folder were rendered by `docs/design/tools/render-board.mjs`. They contain the
third-party material listed below. Everything else on them is ChessLens's own work under the MIT
License (`LICENSE` at the repository root).

## Chess pieces

* **Work:** the twelve "Standard transparent" chess pieces `Chess_[kqrbnp][ld]t45.svg`.
* **Author:** Colin M.L. Burnett (Wikimedia Commons user Cburnett).
* **Source:** Wikimedia Commons. The renderer downloads the author's own last revision of each file,
  uploaded 2007-01-03, and checks it against the SHA-1 pinned in the script. Later revisions by other
  contributors are not used.
* **Licence:** the author offers the files under GFDL, GPL or BSD (`{{self|GFDL|migration=relicense|BSD|GPL}}`
  on each file page, checked 2026-12-26; Commons' `Template:BSD` means the 3-clause BSD licence when no
  version is given). ChessLens uses them here under **BSD-3-Clause**, reproduced below.
* **Changes:** the outline and fill colours were replaced with the ChessLens board tokens. The shapes
  are unchanged.

```
Copyright (c) 2006, 2007 Colin M.L. Burnett
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted
provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and
   the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions
   and the following disclaimer in the documentation and/or other materials provided with the
   distribution.

3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or
   promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED
WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A
PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR
TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF
ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

The pieces used by the ChessLens application itself are separate copies with a different provenance.
They are described in `docs/licensing.md` (LR-2).

## Fonts

Geologica, Literata and JetBrains Mono are licensed under the SIL Open Font License 1.1. The plates
contain rendered text only; no font files are stored in this folder.

## Game data

The positions and evaluations come from a ChessLens analysis of Morphy vs Duke Karl of Brunswick and
Count Isouard, Paris 1858. The game is in the public domain; the analysis was produced by ChessLens
with Stockfish 17.1 (`sample-analysis.json`).

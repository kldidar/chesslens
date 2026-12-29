# ChessLens reference board

_Roadmap Day 04 · 2026-12-26. Companion to [`DESIGN_DIRECTION.md`](DESIGN_DIRECTION.md)._

A small set of references, chosen for patterns rather than looks. For each one: what ChessLens takes,
and what it leaves. No third-party screenshots are stored here; follow the links. "Opened" means the page
was fetched from the development machine on 2026-12-26. Where that failed, the pattern is described from
the product as publicly known and is re-checked before Day 05 uses it.

## References

| # | Reference | Kind | Status | What ChessLens takes | What it leaves |
|---|---|---|---|---|---|
| 1 | [Lichess analysis board](https://lichess.org/analysis) and [chessground](https://github.com/lichess-org/chessground) | Chess | Opened | The board as the undisputed centre; a solid last-move wash; arrows with clear roles; keyboard-first replay. Measured: chessground 9.2.1 uses `#f0d9b5` light squares and a lime last-move overlay `rgba(155,199,0,0.41)`, which our highlight beats in its worst colour-vision case (DESIGN_DIRECTION §3.5) | Its look, its brown board, its lime, its code (GPL-3.0, rejected in ADR-0003) |
| 2 | [Chess annotation symbols](https://en.wikipedia.org/wiki/Chess_annotation_symbols) and the printed-diagram tradition | Chess | Opened | `!`, `?!`, `?`, `??`, `□` as the second encoding of move quality; outlined white pieces on pale squares, as in books; coordinates printed outside the diagram | Ornamental borders, figurine-only notation in R1 |
| 3 | [TCEC](https://tcec-chess.com) engine broadcasts | Chess | Not reachable from this machine | Engine lines shown as columns of notation with depth and evaluation; evaluation history over the whole game | Dense multi-engine panels; broadcast chrome |
| 4 | [FT Visual Vocabulary](https://github.com/Financial-Times/chart-doctor/tree/main/visual-vocabulary) | Editorial data-viz | Opened | Choosing the chart by the question it answers; one message per chart; change over time as a line or area | Its palette |
| 5 | [Datawrapper on colour](https://www.datawrapper.de/blog/colors-for-data-vis-style-guides) | Editorial data-viz | Opened | Grey for context and one colour for the point; testing palettes for colour-vision deficiencies; text in text colours, not series colours | — |
| 6 | [Our World in Data](https://ourworldindata.org) | Editorial data-viz | Not reachable from this machine | Every chart has a table view one click away; sources stated under the chart | Map views, which have no chess use |
| 7 | [Linear](https://linear.app) | Professional SaaS | Opened earlier the same day; unreachable on the final check | Keyboard-first density; quiet chrome; one accent; fast, short motion | Its purple, its marketing gradients |
| 8 | [Observable](https://observablehq.com) | Editorial data-viz | Not reachable from this machine | Prose next to a live instrument: the coach's explanation beside the position it explains | Notebook chrome, code cells |
| 9 | [Frame.io](https://frame.io) | Professional tool | Not reachable from this machine | Notes anchored to a point on a timeline: key moments and coach notes pinned to plies on the evaluation timeline | Video-review chrome |

Also checked: [the Wikimedia Commons category of SVG chess pieces](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces)
(opened), for the licence of the piece set (DESIGN_DIRECTION §7).

## Plates

Rendered from `tokens.draft.json` and a real ChessLens analysis. They show the direction applied, not
finished screens; Day 05 draws the screens.

| Plate | Shows |
|---|---|
| [01 Colour roles](board/01-colour-roles.png) | Every role in Graphite and Paper with its value and job; the shared board palette |
| [02 Type roles](board/02-type-roles.png) | Geologica, Literata and JetBrains Mono in every role, in English and Russian |
| [03 Board study](board/03-board-study.png) | Graphite: after 10.Nxb5, the engine's reply 10…Qb4+. Paper: the mistake 15…Nxd7 and its refutation 16.Qb8+. Coordinate rails, highlights, arrows, the reticle, the evaluation bar |
| [04 Evaluation instrument](board/04-evaluation-instrument.png) | The timeline for the whole game with the one mistake marked, the cursor and reticle, phase boundaries, the ply ruler and a move-list excerpt |
| [05 Mark drafts](board/05-mark-draft.png) | Brand mark drafts A and B from 16 to 128 px on both themes, with the wordmark |

**The data is real.** [`board/sample-analysis.json`](board/sample-analysis.json) is an extract of a
ChessLens analysis of Morphy vs Duke Karl of Brunswick and Count Isouard, Paris 1858 (public domain),
run on 2026-12-26 through ChessLens's own analysis service with the `standard` preset: Stockfish 17.1,
depth 16, three lines. Only the fields the plates need were kept. Nothing on the plates is invented: in
this game the engine classified exactly one move as a mistake (15…Nxd7, which allows mate in two).

## Regenerating the plates

```bash
cd frontend && npm ci && npx playwright install chromium   # once; already done for the E2E tests
cd .. && node docs/design/tools/render-board.mjs
```

* On the WSL development machine, Chromium also needs
  `LD_LIBRARY_PATH=$PWD/.runtime/root/usr/lib/x86_64-linux-gnu`.
* The first run needs network access. It downloads `@fontsource-variable/geologica@6.0.0` and
  `@fontsource-variable/literata@6.0.0` with `npm pack`, and the twelve piece revisions from
  `upload.wikimedia.org` (pinned by SHA-1; Wikimedia sometimes answers HTTP 429, in which case wait a few
  minutes and run it again). Everything is cached in the system temp folder under
  `chesslens-design-board/`. JetBrains Mono comes from `frontend/node_modules`.
* Text rendering can differ slightly between machines, so the PNGs are not compared byte for byte.
  The values they show come from the tokens, which the tokens test checks.
* Licences of what appears on the plates: [`board/NOTICE.md`](board/NOTICE.md).
* Since Day 05 the tokens, fonts, pinned pieces and board drawing live in `docs/design/tools/lib.mjs`,
  shared with the screen prototypes' renderer (`render-screens.mjs`). The move left all five plates
  byte-identical on the development machine. The screen prototypes and their rules are in
  [SCREEN_MAP.md](SCREEN_MAP.md).

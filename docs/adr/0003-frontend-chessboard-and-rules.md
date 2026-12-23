# ADR-0003 — Frontend chessboard and client-side rules

**Status:** accepted · 2026-12-14

## Options
| Option | License | Notes |
|---|---|---|
| chessground (Lichess) | **GPL-3.0** | Excellent, but would impose GPL on the SPA bundle we distribute to browsers. |
| react-chessboard v5 | MIT | Actively maintained, React-native API, arrows, square styles, drag & drop, custom pieces. |
| Hand-rolled SVG board | — | Full control, but re-implements drag/drop and accessibility. |

## Decision
* **react-chessboard** for rendering/interaction, **chess.js** (BSD-2) for client-side legal-move
  validation during free exploration. Dropping a piece is accepted only if chess.js accepts the move;
  the board then re-renders from chess.js's FEN — the board never owns game state.
* The backend (python-chess) stays authoritative: stored games, engine lines and AI validation are
  computed server-side; the client never sends moves that are persisted without server re-validation.
* Pieces: the "cburnett" set (Colin M.L. Burnett; GPLv2+/BSD/GFDL multi-licensed — used under BSD),
  shared by the UI and the video renderer so both look identical.

> **Update 2026-12-23 (ADR-0008):** our copies of the pieces came through Lichess, which distributes
> them as GPL-2.0-or-later, so ChessLens now treats them as GPL-2.0-or-later. Each copy has a `LICENSE.md`
> and the GPL text beside it. Whether the author's BSD grant can be relied on instead is legal-review
> item LR-2 in `docs/licensing.md`.

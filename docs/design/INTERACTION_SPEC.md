# ChessLens — Interaction specification

**Status:** approved for implementation on 2026-12-30 (Day 05), together with
[SCREEN_MAP.md](SCREEN_MAP.md), which gives the layouts. This file says how the core screens behave:
keyboard, focus, panels, the replay and critical-blunder states, numbers in two languages, motion and
announcements. Where today's code already does something, the "Today" column says so; §14 lists the
gaps and the day that closes each one.

## 1. Principles

* **One current ply.** The board, evaluation bar, timeline cursor, move list, engine lines and moment
  panel always show the same ply. Nothing on the screen may disagree with it.
* **Every action has a visible control.** Shortcuts are accelerators, never the only way.
* **Severity is never colour alone.** Every mark comes with its symbol (`?!`, `?`, `??`) and its word.
* **Motion explains a change of state** and is removed when the user asks for reduced motion.
* **Honest states.** Progress counts positions; a coach text names its source; "engine-checked" means
  the validator passed it.

## 2. Keyboard in the Studio

Shortcuts work anywhere in the Studio except while the user types in a field, and never with Ctrl, Alt
or Meta held. Letter shortcuts test the physical key (`event.code`), so they work in any keyboard layout
(finding F-05-2).

| Key | Action | Today |
|---|---|---|
| ← / → | Previous / next ply. During exploration, ← takes back the last explored move | Works (`state/workspaceControls.ts`) |
| Home / End | First / last ply | Works |
| Space | Start or stop autoplay. On a focused button, Space presses the button instead | Works |
| F (`KeyF`) | Flip the board | Works only with a Latin layout: the code tests `event.key`. **Fix on Day 28** |
| Esc | Leave exploration. Otherwise close the moment and return to replay at the same ply. Otherwise lower a raised bottom sheet | Leaves exploration only. **Day 36** adds the rest |
| Enter on a key moment, a timeline mark or a move with an error | Open the moment | Click only. **Day 36** |

On the timeline (§5) and in tab lists (§7), the arrow keys belong to that widget and do not move the
global ply twice. Those widgets handle the key and call `preventDefault()`; the global handler already
ignores handled events.

## 3. Focus order and landmarks (Studio)

1. "Skip to board" link (first tab stop, visible on focus).
2. The top bar (`<header>`, `<nav aria-label="Main">`).
3. The game head: back, Share, Video.
4. The board: one tab stop. During exploration the focused square moves with the arrow keys (§6).
5. The control bar (`<nav aria-label="Replay">`): buttons with names and their shortcut in
   `aria-keyshortcuts`.
6. The timeline (a slider).
7. The move list.
8. The context column or the rail: engine lines, key moments, or the moment panel and the coach.

Focus is always visible: a 2 px ring in `focus`, offset 2 px, never removed. When a moment opens from
the timeline or the list, focus moves to its title. When it closes, focus returns to the control that
opened it.

## 4. The move list

* A list of moves. Each move is a button whose name says the move, its number and its class, for
  example "19…Qxf3, blunder".
* The current move has `aria-current="step"`. It also has the raised background, the heavier weight
  and the reticle brackets, so the state never depends on colour.
* The list scrolls the current move into the middle of its viewport when the ply changes. It never
  moves the page.
* Activating a move sets the ply. Activating a move with an error also opens its moment.

## 5. The timeline

* `role="slider"` with `aria-valuemin` 0, `aria-valuemax` the last ply and `aria-valuenow` the current
  ply. `aria-valuetext` reads, for example, "19…Qxf3, +4.26".
* Keys: ← / → one ply, Home / End, Page Up / Page Down ten plies. This already works in
  `EvalGraph.tsx`.
* Pointer: a click or drag moves the cursor. Hovering shows a neutral tooltip: move, evaluation, class.
  On touch, a tap moves the cursor and shows the same tooltip until the next tap.
* Marks are 10 px on screen with a 24 px hit area. Activating one opens that moment.
* "Show as table" swaps the chart for a table (ply, move, evaluation, White's chances, class) with the
  same current row. Every chart has this view (DESIGN_DIRECTION §9).

## 6. The board and exploration

* In replay the board is read-only. Clicking a piece starts exploration, which follows the current
  rules (chess.js for legality; the probe endpoint for evaluation; F-07).
* **Keyboard exploration** (Day 33): with the board focused, the arrow keys move a focus square and
  Enter picks up or drops a piece. An input "Play a move" accepts SAN (for example `Nf3`) as a second
  way in. Both announce the result (§12).
* Drag and click-click both work with a pointer. On touch, only tap-tap: dragging on the board would
  compete with scrolling the page.
* Flipping keeps the rails, arrows and reticle correct, and the evaluation bar keeps White at the
  bottom of the white side.

## 7. Panels

| Width | Panels |
|---|---|
| ≥ 1280 | Moves and the context column are both visible. Nothing collapses. The context column scrolls on its own |
| 1024–1279 | One rail with tabs: Moves / Analysis / Coach in replay; Moment / Moves / Coach for a moment |
| 640–1023 | The same tabs, below the timeline, filling the rest of the viewport |
| < 640 | A bottom sheet with the same tabs |

**Tabs** follow the WAI-ARIA tabs pattern: ← / → move between tabs and activate them, and Home / End
go to the first and last tab. The selected tab has `aria-selected="true"`, primary text and the accent
underline. Opening a moment selects the Moment tab. Closing it returns to the tab that was selected
before.

**The bottom sheet** has three heights:

| Height | Top edge | Used for | Behaviour |
|---|---|---|---|
| Peek | Under the timeline | Replay: the tabs and about four rows | Non-modal; the board stays usable |
| Half | Under the board | A moment: the board and its arrow stay visible | Non-modal |
| Full | Under the studio bar | Reading the coach or the full move list | Modal: focus stays in the sheet, the rest is `inert`, Esc returns to half |

Drag the handle or tap a tab to change the height. The sheet never covers the 56 px control bar, so
replay always works. Swiping on the board never moves the sheet.

## 8. Replay state

* Changing the ply updates every view in one frame. Pieces slide over `duration.base` (180 ms, `easing.in-out`);
  the reticle and the timeline cursor follow in `duration.fast` (120 ms).
* The engine arrow shows the best move for the side to move. Engine lines are numbered from the next
  move (for example "14…a5 15. Bxd7+").
* Autoplay advances one ply every 1.1 s (today's value) and stops at the last ply, on any key, or when
  the user changes the ply. The play button becomes pause and its name changes with it.
* Before an analysis, replay works without evaluations: no bar, no marks, no lines, and the analysis
  launcher sits in the context column.

## 9. Opening a critical blunder

Entry points: a key moment, a timeline mark, a move with an error, or Enter on any of them.

1. The ply becomes the blunder's ply. The board shows the position *after* the move, with the
   last-move wash.
2. The reticle draws in on the square the motif names, or the refutation's target square
   (`duration.slow`, 260 ms).
3. The refutation arrow draws once from its origin (`duration.emphasis`, 520 ms). This is the screen's
   one authored motion.
4. The moment panel replaces the context column (or selects the Moment tab, or raises the sheet to
   half). Focus moves to its title.
5. "Best line" switches the board to the position *before* the move, with the mint engine arrow.
   "Refutation" switches back. The current ply's label says which position is shown.
6. Previous / next moment steps through the key moments in order and keeps the panel open.
7. "Try your own move" enters exploration from the shown position. Esc returns to the moment.
8. Esc, or "Key moments", closes the moment and returns to replay at the same ply.

**Numbers and words in both languages:**
* Engine evaluations are notation: `+4.26`, `−0.35`, `M2`, `−M3`, and `#` for checkmate on the board
  (`mate: 0`). They keep the point in Russian, like SAN (F-05-3, F-05-4).
* Accuracy and percentages are interface numbers and follow the locale: `94.4` and `50%` in English,
  `94,4` and `50 %` in Russian (`Intl.NumberFormat`).
* Counts use plural rules (`Intl.PluralRules`): `1 зевок`, `2 зевка`, `5 зевков`.
* Dates use `Intl.DateTimeFormat`. A partial PGN date shows only its year.
* The motif's confidence is always shown: "engine-confirmed" or "heuristic" (F-07).

## 10. Motion and reduced motion

| Change | Duration | Easing | With `prefers-reduced-motion` |
|---|---|---|---|
| Piece moves | 180 ms | in-out | Pieces jump |
| Reticle and timeline cursor follow the ply | 120 ms | out | Appear in place |
| Reticle draws in when a study starts | 260 ms | out | Appears in place |
| Refutation arrow when a moment opens | 520 ms, once | out | Appears complete |
| Panels and sheets open | 180 ms | out | Snap |
| Hover | 120 ms | out | Instant |

Nothing loops except an indicator of real progress, which is also reported as text ("Analysing:
24 of 47 positions"). Scrolling the move list uses `behavior: "auto"` under reduced motion. Autoplay
still works under reduced motion, because the user starts it; only the slides go.

Today: `styles/index.css` sets every animation and transition to 0.01 ms under reduced motion, and
`ChessBoard.tsx` reads `useReducedMotion()`. Both stay.

## 11. Touch and pointer

* Targets are at least 44 × 44 px on touch: the control bar, the tab bar, the sheet's tabs, moves in
  the list (full row height on phones).
* Nothing is reachable only by hover. The timeline tooltip works on tap, and icon buttons show their
  name on long press.
* The rails' coordinates are text, so they stay readable when zoomed. The page allows zoom to 200 %
  without horizontal scrolling at 320 px wide.

## 12. Announcements

One polite live region per screen, outside the panels:
* a ply change, at most once every 500 ms: "14. Rd1, best move, +6.41";
* during autoplay, only the final position;
* a moment opening: "19…Qxf3, blunder. Black's winning chances 50 % to 17 %. Best was Bd4.";
* an explored move: "You played Nf3. The engine is evaluating" and then the evaluation;
* analysis progress at 25 %, 50 %, 75 % and done, never every position.

Errors use an assertive region, once, with the recovery ("The analysis queue is unavailable. Try again
in a minute.").

The shell's notices (Day 11, ADR-0017) use the same pair: an assertive region for errors and a polite one
for the rest, both present before the first notice. A notice reports a result that is not visible where the
person is (a game deleted, a link revoked, a language that could not be saved). It stays 5 s, 9 s for an
error, and waits while the pointer or the focus is on it. After a change of page, focus moves to the main
content and the window title names the page.

## 13. States of the core screens

| Screen | Loading | Empty | Error | Other |
|---|---|---|---|---|
| Landing | Static | — | — | The call to action reads "Open your games" for a signed-in visitor |
| Game library | Skeleton rows of the same height | "No games yet": what PGN is, and Import | Message with "Try again" | "No games match …" with "Clear search"; "Not analysed yet" rows |
| Studio, replay | Board skeleton at the final size; rails and the control bar drawn; panels as skeletons | Before an analysis: replay without evaluations, the launcher in the context column | Game or analysis error with "Try again"; a failed analysis shows its `error.code` message | Running: "Analysing: 24 of 47 positions" with Cancel; cancelled: the launcher again |
| Studio, moment | The moment panel is filled from the loaded report and does not load | A game without errors: the key moments list says "No errors found", and lists critical moves if any | A probe error during exploration: `invalid_fen`, `illegal_position`, `queue_unavailable`, each with its message | Probe pending: "The engine is evaluating" with a real spinner; the coach card's own states (F-08) |

## 14. Gaps between today's code and this specification

| Gap | Day |
|---|---|
| Letter shortcuts use `event.key`, so F fails with a Russian layout (F-05-2) | 28 |
| ~~No bottom tab bar or studio bar yet; 5 px of overflow on the English landing page at 320 px (UI-1b)~~ Resolved on Day 11: top bar, tab bar and studio bar as in SCREEN_MAP §2; 0 px of sideways scrolling on 14 routes at 320–1440 px in both languages (ADR-0017) | 11 ✓ |
| No bottom sheet; the panels stack on phones | 34 |
| Opening a moment scrolls the board out of view at 1440 × 900 (UI-2) | 34 / 36 |
| Esc does not close a moment; Enter on a timeline mark does not open it | 36 |
| No keyboard exploration or SAN input | 33 |
| The timeline has no phase band, Paper colours (F-05-1), "#" for mate (F-05-4) or table view | 31 |
| No live region for ply changes and moments | 28 / 36 |
| ~~Numbers and dates are not localised; strings are hard-coded~~ Resolved on Day 09: every string is in the English and Russian catalogue, and numbers and dates go through `Intl` (ADR-0015) | 09 ✓ |

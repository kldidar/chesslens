# ChessLens — Screen map

**Status:** approved for implementation on 2026-12-30 (Day 05). On 2026-12-27 the owner delegated design
decisions to the agent; any of the choices below can be overruled, and the change is then recorded here.
Behaviour (keyboard, focus, panels, motion, states) is in [INTERACTION_SPEC.md](INTERACTION_SPEC.md).
The navigation and Studio layout decisions are summarised in
[ADR-0011](../adr/0011-core-screen-layouts.md).

Read with:
* [`PRODUCT.md`](../../PRODUCT.md) for who uses each screen and where;
* [DESIGN_DIRECTION.md](DESIGN_DIRECTION.md) for colour, type, the board, the reticle and the timeline;
* [USER_FLOWS.md](../product/USER_FLOWS.md) for each screen's data source, access rule and states.

## 1. How the prototypes were made

The 21 captures in [`prototypes/screens/`](prototypes/screens/) are not drawings. Each screen is one
HTML document built from `tokens.json`, with its layout in plain CSS (grid, media queries, the
token custom properties). `docs/design/tools/render-screens.mjs` loads the same document at several
widths, so the captures test the responsive rules below rather than illustrate them. The script also
loads every document at both edges of every breakpoint (320 to 1536 px) and fails if any of them
scrolls sideways.

**The data is real.** [`prototypes/data/analyses.json`](prototypes/data/analyses.json) holds ChessLens's
own analyses of five public-domain games (1851–1912), produced by `docs/design/tools/export_analysis.py`.
The script runs ChessLens's PGN parser and analysis executor (Stockfish 17.1, preset `standard`, depth
16) inside a database transaction that is always rolled back. Every evaluation, classification, motif,
accuracy and engine line on the captures comes from that file. Two texts need a note:
* the English coach card shows ChessLens's deterministic engine-based explanation exactly as the backend
  produced it, labelled as such, because no AI provider was configured;
* the Russian motif sentence is a draft translation of the backend's English template; motif text is
  localised with the annotations on Day 35. It is marked in the renderer's code.

| Screen | Mode | Captures |
|---|---|---|
| Landing | Persuade | EN 1440, 834, 390; RU 1440, 390 (full page) |
| Game library | Operate | EN 1440, 834, 390; RU 1440, 390 |
| Analysis Studio, replay | Operate | EN 1440, 834, 390; RU 1440, 390; **Paper at 1280 × 720** (projector) |
| Analysis Studio, critical blunder | Operate | EN 1440, 834, 390; RU 1440, 390 |

## 2. Breakpoints and the shell

Breakpoints are the tokens' 640, 768, 1024, 1280 and 1536 px.

| Width | Signed-in shell | Public shell |
|---|---|---|
| ≥ 768 | Top bar, 56 px: mark and wordmark; primary navigation (Games, Import, Insights, Videos); language switch; account menu. The current item has `aria-current="page"`, primary text and a 2 px accent underline | Bar, 64 px: mark and wordmark, "How it works", "Open source", language switch, "Sign in", "Create account" |
| < 768 | The top bar keeps the mark, the language switch and the account menu. Primary navigation moves to a **bottom tab bar** (64 px, four items, icon and label, 44 px targets). Settings and sign-out live in the account menu | 56 px: mark, language switch, "Sign in". "Create account" is the hero's call to action |
| < 640, inside the Studio or Video Studio | A 48 px **studio bar** replaces the top bar: back, the game title (truncated), "More" (share, video, flip, settings). The tab bar is hidden; replay controls take the bottom edge | — |

The language switch is visible at every width and on every screen (ADR-0009). Built on Day 11
(ADR-0017), which closed UI-1 and UI-1b: nothing in the shell has a fixed width, CSS chooses the bar so
nothing jumps, and a sweep of 14 routes at 320, 360, 390, 640, 768, 1024 and 1440 px in English and Russian
measures 0 px of sideways scrolling. Breadcrumbs appear from 640 px on the Studio and the Video Studio; below
it the studio bar's back button replaces them.

## 3. Screen inventory

| Route | Screen | Mode | Layout family | Drawn today | Built on |
|---|---|---|---|---|---|
| `/` | Landing | Persuade | Public | Yes | Day 11 (shell), Day 49 (polish) |
| `/register`, `/login` | Auth | Operate | Public, one column (440 px) | No: a form in the public shell | Day 07 |
| `/dashboard` | Game library | Operate | Shell + content | Yes | Day 16 |
| `/import` | Import | Operate | Shell + content: paste or upload, then one panel of games with a checkbox each; the import bar stays above the tab bar | No | Days 14–15 |
| `/games/:id` | Analysis Studio | Operate | Studio | Yes (replay and critical blunder) | Days 27–36 |
| `/games/:id/video` | Video Studio | Operate | Studio: preview in the board's place, settings in the rail | No | Days 44–46 |
| `/videos` | Video library | Operate | Shell + content, a table | No | Days 47–48 |
| `/insights` | Insights | Operate / Read | Shell + content, one measure per chart (DESIGN_DIRECTION §9) | No | Days 40–41 |
| `/settings` | Settings | Operate | Shell + content, sections in one column | No | Days 07 and 11 |
| `/s/:token` | Shared game | Read | Public bar + read-only Studio (no exploration, no coach requests) | No | Day 42 |
| `*` | Not found | Read | Public | No | Day 11 |

The screens not drawn reuse the families above. Each one is drawn on the day that builds it, against
this map.

## 4. Landing

![Landing, English, 1440 px](prototypes/screens/landing-en-desktop.png)

**What it must say in one screen:** what ChessLens does to a game, shown with a real analysed position,
and the way in.

Reading order:
1. the headline, "See beyond the moves." (Geologica 600, 72/74);
2. the board specimen: the Evergreen Game after 19…Qxf3??, with the refutation arrow, the reticle on e7
   and the moment card under the board;
3. the lead in Literata, then "Analyse a game".

Below the hero, three bands, each separated by a hairline:
* **"One game, read end to end":** the evaluation timeline of the same game, drawn full width, with
  the three steps (Import, Analyse, Investigate) under it. The third step carries the accent because it
  matches the timeline cursor;
* **"What ChessLens will not do":** the honesty rules from `PRODUCT.md`, as a list;
* **"Teach from the same screen":** the coach story, with a Paper-theme specimen.

The page has no grid of icon cards, no metrics strip and no stock imagery. The product's own board and
timeline are the pictures.

| Width | Hero | Lower bands |
|---|---|---|
| ≥ 1280 | Text left, specimen right (board 520 px); the card sits under the board, aligned with it | Heading left (5/12), content right (7/12) |
| 1024–1279 | Same, board 420 px, headline 60 px | Same |
| 640–1023 | One column: text, then the specimen centred | One column |
| < 640 | Headline 44 px; buttons share the width; the board fills the width less the rails | Steps stacked; the Paper specimen shows the board only |

An earlier draft overlapped the card on the board. That hid pieces, and in Russian it also covered the
line under the buttons, so it was dropped. Overlays never cover squares (§8).

![Landing, Russian, 390 px](prototypes/screens/landing-ru-mobile.png)

Other captures: [EN 834](prototypes/screens/landing-en-tablet.png),
[EN 390](prototypes/screens/landing-en-mobile.png), [RU 1440](prototypes/screens/landing-ru-desktop.png).

## 5. Game library

![Game library, English, 1440 px](prototypes/screens/dashboard-en-desktop.png)

**Job:** find a game and see at a glance what its analysis found.

Reading order:
1. the players;
2. what the analysis found, as severity marks with counts and words ("2 blunders · 1 mistake · 3
   inaccuracies");
3. the opening, the event and the date.

The table is a table: 36 px header, two-line rows, hairlines, no cards.

* **Accuracy** appears only when the user's side is known (`user_color`). Otherwise the row shows both
  sides' error counts, as in these classic games, which belong to no one.
* "No errors found" is written out; an empty cell would read as "not analysed".
* Unanalysed games say "Not analysed yet" with an "Analyse" action (not drawn).
* Dates follow the locale (`June 21, 1851`, `21 июня 1851 г.`). A partial PGN date shows only the year.
* Hover raises the row to `bg.raised`. The whole row opens the game; "More" holds delete, which asks for
  confirmation (F-04).

| Width | Layout |
|---|---|
| ≥ 1024 | Players · Result · Event (with date) · Opening · Moves · Analysis · More |
| 640–1023 | Event and Moves fold into a third line under the players ([capture](prototypes/screens/dashboard-en-tablet.png)) |
| < 640 | A list: players and result; opening, date and move count; the error marks. Search spans the width. Import moves to the tab bar ([EN](prototypes/screens/dashboard-en-mobile.png), [RU](prototypes/screens/dashboard-ru-mobile.png)) |

States (not drawn): skeleton rows of the same height; an error with "Try again"; "No games yet" with
the import action and a line on what PGN is; "No games match …" with "Clear search".

## 6. Analysis Studio: replay

![Studio, replay, English, 1440 × 900](prototypes/screens/studio-replay-en-desktop.png)

**The board is the anchor.** At 1440 × 900 it is 648 px, the largest element on the screen, and
everything else follows the current ply.

| Region | Content |
|---|---|
| Game head | Back to Games; players and result; event, date, opening; accuracy for both sides; the analysis run (preset and depth); Share; Video |
| Board column | Vertical evaluation bar (10 px); board with outside coordinate rails; last-move wash; engine arrow (deep mint) for the best reply; the reticle on the moved piece. Below it, the control bar: the evaluation readout (mono 20/24), first / previous / autoplay / next / last, the ply counter, flip |
| Timeline | The evaluation instrument from DESIGN_DIRECTION §9: phase labels in a band above the plot, severity marks only on lost value, the mint cursor with its reticle, a mono move ruler, "Show as table" |
| Moves | Two-column move list, 28 px rows: number, mark, SAN, annotation symbol. The current move has the raised row, heavier weight, the reticle brackets and `aria-current="step"`. Best moves get a mint mark; errors get their severity mark and symbol |
| Context | Engine lines for the current position (evaluation and line in mono, numbered from the next move); key moments with mark, move, label (severity word, or "critical · only move" for critical best moves) and evaluation |

The board size comes from the viewport height: `clamp(288px, 100vh − 252px, 880px)`.

| Width | Columns | Board at the captured size |
|---|---|---|
| ≥ 1280 | Board · Moves (280 px) · Context. The timeline spans Moves and Context | 648 px at 1440 × 900; 468 px at 1280 × 720 |
| 1024–1279 | Board · Rail (tabs: Moves / Analysis / Coach) | from the height |
| 640–1023 | One column: head, board, controls, compact timeline (64 px), then the tabbed rail filling the rest ([capture](prototypes/screens/studio-replay-en-tablet.png)) | `min(100vw − 96px, 50vh)`: 556 px at 834 × 1112 |
| < 640 | Studio bar; an evaluation strip (number, horizontal bar, current move); the board edge to edge with rails; a 44 px timeline; a bottom sheet at **peek** with the tabs; a 56 px control bar ([EN](prototypes/screens/studio-replay-en-mobile.png), [RU](prototypes/screens/studio-replay-ru-mobile.png)) | `100vw − 40px`: 350 px at 390 |

**Projector (Paper, 1280 × 720).** The coach's setting from `PRODUCT.md`, decided 2026-12-27.

![Studio, replay, Paper, 1280 × 720](prototypes/screens/studio-replay-en-paper-projector.png)

This capture found a real defect (§8, F-05-1): on Paper the timeline's White fill and the plot
background were 1.06:1 apart. Black's side of the plot now takes the dark-square colour.

## 7. Analysis Studio: investigating a critical blunder

![Studio, critical blunder, English, 1440 × 900](prototypes/screens/studio-blunder-en-desktop.png)

The Evergreen Game, 19…Qxf3?? The engine's verdict: Black's winning chances fall from 50 % to 17 %,
the best move was 19…Bd4, the refutation starts 20. Rxe7+, and the motif is an engine-confirmed loss
of about 8 points of material.

* **The board** shows the position after the blunder: the last-move wash on h5 and f3, the coral
  refutation arrow e1→e7 and the reticle on e7, the square the blunder loses.
* **The moment panel** replaces the context column:
  1. back to Key moments, "7 of 8", previous and next moment;
  2. the title: severity mark, move, symbol and word (never colour alone);
  3. the change in the mover's winning chances;
  4. Played against Best, side by side, each with its evaluation;
  5. a Refutation / Best line switch; with Best line, the board shows the position before the move
     and the mint engine arrow;
  6. the refutation in mono;
  7. the motif with its confidence ("engine-confirmed" or "heuristic") and its sentence;
  8. the invitation to try a move.
* **The coach card** follows. In English it shows the engine-based explanation with its source spelt
  out: "Engine-based explanation. No AI provider is configured, so this text is built from the
  engine's data." "Engine-checked" appears only when the validator passed an AI text (F-08). In
  Russian it shows the "not requested yet" state with "Explain this moment"
  ([capture](prototypes/screens/studio-blunder-ru-desktop.png)).

| Width | Layout |
|---|---|
| ≥ 1280 | As drawn: the moment panel and the coach in the context column, which scrolls on its own |
| 1024–1279 | The rail opens on the Moment tab (Moment / Moves / Coach) |
| 640–1023 | The board, then the rail on the Moment tab ([capture](prototypes/screens/studio-blunder-en-tablet.png)) |
| < 640 | The sheet rises to **half**, so the board and its arrow stay visible above it ([EN](prototypes/screens/studio-blunder-en-mobile.png), [RU](prototypes/screens/studio-blunder-ru-mobile.png)) |

## 8. Findings and rules that came out of the prototypes

| ID | Finding | Where it goes |
|---|---|---|
| F-05-1 | On Paper, the timeline fill (`square.light`, `#e6e3d7`) against the plot (`bg.sunken`, `#ede9e1`) is 1.06:1, so the chart vanished at the projector size. Black's side now uses `square.dark` (2.64:1, the board's own square contrast); the 50 % baseline uses `text.secondary` and the marks get a white ring. On Day 10 the baseline measured 2.67:1 on the dark fill and moved to `text.primary` (F-10-1) | DESIGN_DIRECTION §9 (updated); chart tokens on Day 10; Day 31 |
| F-05-2 | The flip shortcut tests `event.key === "f"`. With a Russian keyboard layout that key gives "а", so flip does not work for Russian users. Letter shortcuts must test `event.code` (`KeyF`) | INTERACTION_SPEC §2; Day 28 |
| F-05-3 | Engine evaluations are notation and keep the point in both languages (+4.26, like SAN). Accuracy and percentages are interface numbers and follow the locale (94,4; 50 %) | INTERACTION_SPEC §9; Day 09 |
| F-05-4 | A checkmate on the board has `mate: 0`. It is shown as "#", never "M0" or "−M0" | INTERACTION_SPEC §9; Day 31 |
| F-05-5 | The landing lead needs a size the scale lacks: Literata 20/31 (18/28 on phones). Proposed token `type.lead` | Done on Day 10: `type.lead` and `type.lead-sm` |
| F-05-6 | Overlays never cover squares. The hero card that overlapped the board hid pieces and, in Russian, text | This map, §4 |
| F-05-7 | A long player name ("Duke Karl of Brunswick and Count Isouard") made the library scroll sideways at 320 px and 640 px. Names wrap; they are never forced onto one line | §5; Day 16 |
| F-05-8 | Key moments include critical *best* moves (only moves). They are labelled by their flags with a mint mark, never with a severity colour | §6; Day 36 |
| F-05-9 | The token `layout.studio-panel` (380 px) no longer names one rail. It becomes the minimum width of the context column and of the tabbed rail (both measure 396 px, at 1280 × 720 and at 1024 × 768). A new `layout.studio-moves` holds the move list's 280 px | Tokens done on Day 10; the Studio uses them on Day 34 |

## 9. Russian variants

Russian was drawn for every screen at 1440 and 390 px. Measured in Geologica at the sizes used, the
Russian labels are 22 % wider in total than the English ones. Some are shorter, and the worst grows by
118 %:

| English | Russian | EN px | RU px | Change |
|---|---|---|---|---|
| Share | Поделиться | 38 | 82 | +118 % |
| Import games | Импортировать партии | 91 | 161 | +77 % |
| Best line | Лучшая линия | 52 | 91 | +75 % |
| Key moments | Ключевые моменты | 89 | 136 | +53 % |
| Show as table | Показать таблицей | 84 | 123 | +47 % |
| Standard · depth 16 | Стандартный · глубина 16 | 120 | 168 | +40 % |
| Black's winning chances 50% → 17% | Шансы чёрных 50 % → 17 % | 276 | 221 | −20 % |
| blunder | зевок | 50 | 38 | −23 % |

What follows from it, and holds in the captures:
* nothing has a fixed width; labels set the width of their buttons and tabs;
* on tablets and phones, Share and Video become icon buttons with accessible names, so the longest
  word never decides the layout;
* counts use the language's plural rules (`1 зевок`, `2 зевка`, `5 зевков`; `Intl.PluralRules`);
* SAN, engine lines and evaluations stay in English notation (ADR-0009).

## 10. Regenerating

```bash
cd backend && uv run python ../docs/design/tools/export_analysis.py \
  ../docs/design/prototypes/data/classic-games.pgn ../docs/design/prototypes/data/analyses.json   # needs dev services
cd .. && node docs/design/tools/render-screens.mjs          # all screens; or pass a prefix, e.g. "studio"
```

Shared helpers (tokens, fonts, the pinned pieces, Lucide icons, the board) are in
`docs/design/tools/lib.mjs`, which `render-board.mjs` also uses. On the WSL development machine,
Playwright's Chromium needs `LD_LIBRARY_PATH` as described in `CLAUDE.md`. Third-party material on
the captures is listed in [`prototypes/NOTICE.md`](prototypes/NOTICE.md).

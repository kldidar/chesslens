# ChessLens design direction: The Chess Observatory

_Roadmap Day 04 · 2026-12-26. This direction feeds the Day 05 wireframes. Day 10 (2026-12-30) implemented
the tokens; how they are built and used in code is in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). It expands the brief in `IMPLEMENTATION_PLAN.md` §2 and replaces the
direction that until now existed only in `frontend/src/styles/index.css`._

| Source | What it holds |
|---|---|
| [`PRODUCT.md`](../../PRODUCT.md) | Who ChessLens is for, where they use it, what it must never do |
| This file | How ChessLens looks and behaves, and why |
| [`tokens.json`](tokens.json) | Every value: colours, type, space, radii, motion, layout. DTCG-style, with aliases |
| [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) | How the tokens become code: the generator, the themes, the components, the rules, and the `/design` gallery |
| [`frontend/tooling/design-tokens.test.ts`](../../frontend/tooling/design-tokens.test.ts) | The contrast and colour-vision checks stored in the tokens file. They fail the frontend test run if a value drifts |
| [`REFERENCE_BOARD.md`](REFERENCE_BOARD.md) | The references studied, what was taken from each, and the rendered plates in [`board/`](board/) |
| [ADR-0010](../adr/0010-visual-direction.md), [ADR-0009](../adr/0009-interface-languages.md) | The decisions in short form: visual direction; English and Russian |

## 1. Thesis

An observatory is a quiet room built around one instrument, and everything in it serves the reading.
ChessLens works the same way. **The board is the instrument. Everything else is a reading taken from it.**
The interface should feel like precision equipment: a graphite housing, paper charts and one signal
light. It should not feel like a SaaS dashboard or a gaming site.

Three rules follow from that:

1. **One instrument per view.** In the Analysis Studio the board is the anchor, and the panels report on
   it. Insights shows one chart at a time, each answering one question.
2. **Measurements look like measurements.** Evaluations, ply numbers and coordinates use a mono face on
   scales and rulers with tick marks. Nothing is decorative: no gauges, no dials, no progress rings that
   do not measure anything.
3. **One signal colour.** Mint means "this is where you are looking": the current move, the engine's
   best move, the focused control. Amber and coral appear only where a move lost something.

What it is not:
* a gaming site: no wood textures, trophies, confetti or neon;
* a generic dark dashboard: no grid of cards, no gradients, no glass, no glow;
* a copy of chess.com or Lichess. We take patterns from them, never their look (see the reference
  board).

## 2. The scene, and why there are two themes

From `PRODUCT.md`:
* **Players** review their games at a desk, often in the evening, for 20 to 60 minutes at a time.
* **Coaches** work in daylight and sometimes show a game to a student on a shared screen or a projector.
  This setting was inferred on Day 04 and adopted as a design requirement on 2026-12-27 (§14).
* The owner named one failure above all: **an interface too dim or low-contrast for long sessions.**

That gives two themes, built from the same roles:

| Theme | Canvas | Use | Notes |
|---|---|---|---|
| **Graphite** (default) | `#1b1e23` (OKLCH L 0.234) | Evening review, long sessions | Lifted from today's near-black `#0c0e13`. Primary text is at least 11.8:1 on every surface |
| **Paper** | `#f6f3ed` | Daylight, coaching, projection, printed-looking share pages | Warm paper, not white. The board gets a 1 px frame here, because the light squares are only 1.16:1 against the canvas |

The setting is *Appearance: Graphite / Paper / System*. The public share page has no account setting to
read, so it follows the viewer's system preference (`prefers-color-scheme`) and offers the same switch
(§14).

## 3. Colour

### 3.1 Roles

The surfaces are four steps of one hue. Depth comes from these steps and from hairlines, not from
shadows.

| Role | Graphite | Paper | Job |
|---|---|---|---|
| `bg.sunken` | `#14171c` | `#ede9e1` | Inputs, wells, the mat behind the board |
| `bg.canvas` | `#1b1e23` | `#f6f3ed` | The page |
| `bg.surface` | `#22262a` | `#fcfaf6` | Panels and rails |
| `bg.raised` | `#2b2f35` | `#ffffff` | Menus, hovered and selected rows |
| `line.subtle` | `#3a3d42` | `#dcd9d1` | Decorative separators only |
| `line.control` | `#75797f` | `#89867e` | Borders that identify a control; the board frame (≥ 3:1) |
| `text.primary` | `#f2f0ec` | `#1a1e24` | Body text, moves, values |
| `text.secondary` | `#cbc9c3` | `#454950` | Supporting text |
| `text.muted` | `#a5a39d` | `#5f6469` | Metadata, coordinates, ply numbers. Still text, so ≥ 4.5:1 |
| `accent.fill` | `#80dfcd` | `#80dfcd` | The active state, the primary action |
| `accent.text` | `#80dfcd` | `#0c7064` | Links, the cursor, the focus ring |
| `quality.best` | = `accent.text` | = `accent.text` | The engine's best move |
| `quality.excellent` | `#9bc9bf` | `#54857d` | |
| `quality.good` | = `text.secondary` | = `text.secondary` | Neutral on purpose: most moves are fine and need no colour |
| `quality.forced` | = `text.muted` | = `text.muted` | The only legal move |
| `quality.inaccuracy` | `#ecd58c` | `#a48118` | |
| `quality.mistake` | `#f3a951` | `#a94e00` | Also `state.warning` |
| `quality.blunder` | `#ed756a` | `#9c1b1b` | Also `state.critical` |

Exact values, aliases and their OKLCH sources are in `tokens.json`.
[Plate 01](board/01-colour-roles.png) shows them side by side.

### 3.2 Rules

* **Move-quality colours are marks, not text.** They appear as an 8 px square beside a move, a dot on
  the evaluation timeline, or a wash on the board. The move itself stays in text inks. The annotation
  symbol (`?!`, `?`, `??`) may take the matching `quality-text.*` colour, which is checked at ≥ 4.5:1.
* **Colour is never the only signal.** Every severity also has its symbol and its word ("mistake"). The
  symbols are standard chess notation, so they stay as text even though Unicode glyph icons are banned
  (§8).
* **Mint is reserved for focus and the engine's choice.** `state.success` aliases it, so a completed
  action and the selected move share one colour. Nothing else is mint.
* **Amber and coral are reserved** for warnings and critical states. They are never a chart's
  "series 3".

### 3.3 Why mint, and not the current amber or a lime

The roadmap allowed "a muted electric lime or a cool mint". The deciding test is whether the accent
stays distinct from the amber warning colour under colour-vision deficiencies, because "look here" and
"this was a mistake" must never be confused. ΔE below is the OKLab distance ×100 after simulating each
deficiency (Machado 2009, full severity). 8 or more reads as clearly different.

| Accent candidate | vs warning amber: normal | protan | deutan | tritan | Worst |
|---|---|---|---|---|---|
| **Mint `#80dfcd` (chosen)** | 19.8 | 16.7 | 14.2 | 25.4 | **14.2** |
| Electric lime `#b9f55d` | 20.2 | 17.6 | 10.6 | 21.0 | 10.6 |
| Muted lime `#c1e975` | 16.4 | 14.6 | 8.6 | 18.3 | 8.6 |
| Muted lime `#bbe26e` | 15.3 | 12.5 | 6.6 | 17.3 | 6.6 |
| Lichess last-move lime `#9bc700` | 16.2 | 6.4 | 3.3 | 16.5 | 3.3 |
| Today's amber accent `#e2a63b` | 3.5 | 2.4 | 2.8 | 3.3 | 2.4 |

Today's accent is nearly the same colour as a warning, for everyone. Every lime moves towards amber
under deuteranopia. Mint's worst case is 3.6 better than the best lime's. The test
`records why the accent is mint` keeps this argument true if either colour changes.

### 3.4 Verified thresholds

Each check below is stored in `tokens.json` under `$extensions["chesslens.checks"]` (37 contrast
checks and 20 distinctness checks) and enforced by the tokens test. A mutation test makes sure the checks
can fail. "Worst" is the lowest value across the four surfaces of the theme.

| Contrast check | Target | Graphite worst | Paper worst |
|---|---|---|---|
| `text.primary` on any surface | ≥ 11:1 | 11.82 | 13.82 |
| `text.secondary` | ≥ 7:1 (AAA) | 8.13 | 7.47 |
| `text.muted` | ≥ 4.5:1 (AA) | 5.33 | 4.94 |
| `accent.text`: links and the cursor | ≥ 4.5:1 | 8.56 | 4.93 |
| Focus ring | ≥ 3:1 | 8.56 | 4.93 |
| `line.control`: control borders | ≥ 3:1 | 3.07 | 3.00 |
| Quality marks | ≥ 3:1 | 4.71 (blunder) | 3.03 (inaccuracy) |
| `quality-text.*`: symbols as text | ≥ 4.5:1 | 4.71 | 4.93 |
| Text on the accent fill | ≥ 4.5:1 | 10.63 | 10.64 |

| Distinctness (worst of normal, protan, deutan, tritan) | Target | Graphite | Paper |
|---|---|---|---|
| inaccuracy ↔ mistake | ≥ 8 | 8.8 | 8.6 |
| mistake ↔ blunder | ≥ 8 | 10.3 | 8.4 |
| good ↔ inaccuracy | ≥ 6 | 6.6 | 23.6 |
| best ↔ warning | ≥ 8 | 14.2 | 10.9 |

### 3.5 Board palette

One board palette is used in both themes and in exported videos, so a game looks the same everywhere.

| Token | Value | Measured |
|---|---|---|
| `square.light` | `#e6e3d7` (OKLCH 0.915 0.016 95) | |
| `square.dark` | `#97897d` (OKLCH 0.64 0.024 65) | Square contrast 2.64:1. The test keeps it between 2.2 and 3.2: enough to read the pattern, low enough that the pieces dominate |
| `highlight.light` / `.dark` | `#8acfc0` / `#8bb6a7` | The last move. A solid colour per square tone, not one translucent overlay. Worst ΔE against its square: 8.3 (light, protan) and 10.0 (dark, deutan) |
| `check.light` / `.dark` | `#d28a81` / `#b95048` | Worst ΔE 20.8 and 8.2 |
| `arrow.engine` | `#01675b` deep mint, drawn at 90 % opacity | Worst ΔE 13.2 against either square |
| `arrow.refutation` | `#b02b27` coral | Worst ΔE 13.5 |
| `arrow.exploration` | `#3d4958` ink | Worst ΔE 20.6 |
| `piece.white-fill` / `.black-fill` | `#f9f7f1` / `#1f2329` | The white fill against the light square is only 1.2:1, so white pieces rely on their ink outline, as in printed diagrams. The black fill against the dark square is 4.65:1 |

For comparison, Lichess's last-move highlight on its light square scores 10.3 in normal vision and 6.3
in its worst case (tritan). Ours scores 13.3 and 8.3.

**Coordinates move outside the board.** Files and ranks sit on a mono rail outside the frame, like the
scale on an instrument. They use `text.muted`: 6.63:1 on Graphite and 5.40:1 on Paper. The squares stay
clean, and the rail shares its tick style with the evaluation timeline's ply ruler.

## 4. Typography

### 4.1 Roles

| Role | Face | Used for | Settings |
|---|---|---|---|
| Interface and display | **Geologica Variable** | Everything in the UI: navigation, labels, buttons, headings, move lists, the landing headline | Weights 420 (body), 540 (labels), 600–660 (titles). `"tnum" 1` on every number |
| Prose | **Literata Variable** | Long reading only: coach explanations, the landing page's story, share-page narrative | 16/26, at most 68 characters per line |
| Measurement and notation | **JetBrains Mono Variable** | Evaluations, engine lines, FEN, PGN, UCI, coordinates, ply numbers, clocks | Never used as decoration or to look technical |

Text is sentence case everywhere. There are no tracked capitals and no small "eyebrow" labels above
headings; the old `.eyebrow` class was removed on Day 10.

Moves are shown in English SAN in both interface languages (ADR-0009). Engine lines and FEN use the mono
face, because they are read in columns. Moves in the move list use Geologica with tabular figures,
because they are read as words.

### 4.2 Candidates and why these three

Every candidate was checked in its Fontsource package files with fontTools, not from a specimen page.
"Full" Cyrillic means all Russian letters including Ёё, the Ukrainian and Belarusian letters
ЄєІіЇїҐґЎў, and the punctuation «»„“”‘’—–…№−×½·. Every candidate also passed a list of Latin Extended
letters common in player names (ł, ő, ș, ğ, ž and others).

| Face | Licence | Cyrillic | `tnum` | Verdict |
|---|---|---|---|---|
| **Geologica** | OFL-1.1 | Full | Yes | **Chosen for the UI.** Slightly squared, technical forms that suit an instrument; clear at 13–14 px; strong at display sizes. Weight axis 100–900 |
| Inter (until Day 10) | OFL-1.1 | Full | Yes | Replaced. Excellent, but it is the default face of the generic dashboard look this direction avoids. Its `cv11` and `ss01` settings in today's CSS do nothing: the Fontsource subsets do not include those features |
| Onest | OFL-1.1 | Full | Yes | Runner-up. Friendlier, less precise |
| Golos Text | OFL-1.1 | Full | Yes (and `lnum`) | Good Cyrillic, but the weight axis starts at 400, so there is no light weight for large display text |
| Commissioner, Manrope | OFL-1.1 | Full | Yes | Capable, but without a distinct character at UI sizes |
| Wix Madefor Text | OFL-1.1 | Full | **No** | Rejected: no tabular figures |
| **Literata** | OFL-1.1 | Full | Yes (and `lnum`) | **Chosen for prose.** Designed for long reading on screens, with first-class Cyrillic |
| Source Serif 4, Piazzolla, Brygada 1918 | OFL-1.1 | Full | Yes | Good alternatives. Literata reads best at 16 px on both themes |
| Fraunces (until Day 10) | OFL-1.1 | **None** | — | Dropped: Russian text would fall back to another face |
| Newsreader | OFL-1.1 | **None** | — | Rejected for the same reason |
| **JetBrains Mono** | OFL-1.1 | Full | n/a (monospaced) | **Kept** for measurement and notation |
| Martian Mono | OFL-1.1 | Full | n/a | Rejected: too wide for engine lines in a 380 px panel |

Fonts are self-hosted from the `@fontsource-variable/*` packages, so the app makes no requests to a
font CDN. The video renderer needs static TTF files with Cyrillic for the same three faces (Day 44).
[Plate 02](board/02-type-roles.png) shows every role in English and Russian.

### 4.3 Scale

| Token | Size / line height (px) | Use |
|---|---|---|
| `caption` | 12/16 | Timestamps, axis labels |
| `label` | 13/18 | Form labels, column headers, tabs |
| `body-ui` | 14/20 | Default UI text, move lists, tables |
| `body` | 16/24 | Forms and dialogs that are read rather than scanned |
| `prose` | 16/26 | Literata: coach text |
| `title-sm` / `title` / `page-title` | 16/22 · 20/26 · 28/34 | Panel, section and page titles |
| `display` / `display-lg` | 48/52 · 72/74 | Landing page only |
| `mono-sm` / `mono` / `eval-readout` | 11/14 · 13/18 · 20/24 | Coordinates; engine lines and FEN; the main evaluation number |

## 5. Space, grid, density and shape

* **Spacing:** a 4 px base, with the steps 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80 and 96.
  Spacing follows meaning: tight inside a group, wider between groups.
* **Grid:** 4 columns on mobile, 8 on tablet, 12 on desktop. Breakpoints at 640, 768, 1024, 1280 and
  1536 px. Content is at most 1440 px wide; reading text at most 68 characters.
* **The Analysis Studio**, the anchor screen (drawn on Day 05; [SCREEN_MAP.md](SCREEN_MAP.md) §6–7 and
  ADR-0011):
  * at 1280 px and wider: the board is sized from the viewport height
    (`clamp(288px, 100vh − 252px, 880px)`, 648 px at 1440 × 900), then a 280 px move list and a context
    column, with the timeline across those two. Day 04 planned one 380 px rail; the prototypes showed
    that this left a third of a 1440 px screen empty;
  * from 1024 to 1279 px: the board and one tabbed rail;
  * on tablets: the board on top, the rail below as tabs;
  * on mobile: a full-width board, a sticky 56 px control bar, and panels as bottom sheets.
* **Density:** rows of 32 px (compact, with 28 px move rows), 36 px (regular) and 44 px (comfortable,
  and the minimum touch target).
* **Radii:** 0 for the board, the timeline and tables; 3 px for marks and small controls; 6 px for
  inputs, buttons and menus; 10 px at most, for dialogs and sheets. Today's 16 px cards go.
* **Depth:** surface steps and hairlines. A shadow appears only on popovers and menus that float above
  content.

## 6. The signature: the lens reticle

**Four corner brackets mark the thing being studied.** They come from a camera viewfinder and a
microscope's field marks. A crosshair inside a circle was rejected because it reads as a weapon sight.

The reticle appears in four places and always means the same thing:

| Where | What it marks | Plate |
|---|---|---|
| The board | The square under study: the piece that just moved, or the square a mistake hangs on | [03](board/03-board-study.png) |
| The evaluation timeline | The cursor at the current ply | [04](board/04-evaluation-instrument.png) |
| The move list | The current move's row | [04](board/04-evaluation-instrument.png) |
| The brand mark | The product itself | [05](board/05-mark-draft.png) |

Drawing rules:
* On the board, the arms are 26 % of the square and inset 6 %: an ink stroke over a thin light halo, so
  it reads on both square colours. In the UI it is a 2 px stroke in `accent.text`.
* It draws in once (260 ms) when a study starts, then follows the selection in 120 ms. It never pulses
  or loops.
* It is never the only indicator. The current move also has `aria-current`, a raised row background and
  a heavier weight.

## 7. The board and pieces

* **Squares, highlights, check and arrows** follow §3.5.
* **The piece style is the classic Staunton outline set** by Colin M.L. Burnett: ink outlines and solid
  fills, recognisable at 28 px. The fills come from the tokens, so white pieces are warm paper and black
  pieces are ink.
* **Source and licence.** Today's copies came through Lichess and are treated as GPL-2.0-or-later
  (LR-2). On 2026-12-26 the Wikimedia Commons pages for all 12 files were checked: the author licensed
  them with `{{self|GFDL|migration=relicense|BSD|GPL}}`, and Commons' `Template:BSD` defaults to
  BSD-3-Clause. The *current* revisions on Commons, however, include later edits by other contributors
  (2010–2022). So the plates here pin **the author's own last revisions, uploaded 2007-01-03 and
  checked by SHA-1**, and use them under BSD-3-Clause ([`board/NOTICE.md`](board/NOTICE.md)). Day 27
  does the same for the product's piece files, or replaces them with an original ChessLens set, and
  then closes LR-2.
* **Board themes.** Today's ivory, walnut and slate options are re-derived from these rules on Day 27,
  or dropped. Any board theme must pass the same board checks.

## 8. Icons

* **lucide** (ISC; `lucide-react` is already a dependency). 1.75 px strokes at 16 and 20 px, in
  `text.secondary` or in the role colour of the control they belong to.
* Icons label actions; they are not decoration. An icon-only button always has an accessible name and a
  tooltip.
* **Unicode symbols are not icons.** Today's ★ and ✓ become drawn icons on Day 10. The annotation
  symbols `!`, `?!`, `?`, `??` and the forced-move `□` are chess notation, so they stay as text, in mono.

## 9. Charts

The evaluation timeline is the product's main chart, and it is drawn as an instrument
([plate 04](board/04-evaluation-instrument.png)):
* **One series, one axis.** White's winning chances from 0 to 100 %, filled from the bottom in the light
  square's colour so that the chart reads like the board. A 1.5 px line in `text.secondary`. The only
  gridline is a dashed 50 % baseline.
* **Black's side of the plot depends on the theme** (Day 05, finding F-05-1). On Graphite it is
  `bg.sunken`. On Paper, `bg.sunken` (`#ede9e1`) is only 1.06:1 from the light-square fill, and the
  chart vanished on a projector; there Black's side takes `square.dark` (2.64:1, the board's own square
  contrast), the baseline takes `text.secondary` and the marks get a white ring. Day 10 measured that
  baseline at 2.67:1 on the dark fill and moved it to `text.primary` (finding F-10-1). The plot's colours
  are the `chart.*` tokens of each theme (DESIGN_SYSTEM.md §6).
* **Marks only where a move lost something:** 10 px dots in the severity colours (as on plate 04), with
  a 2 px ring in the plot's colour so they stay visible on the line. Best moves get no mark on the chart.
* **The cursor** is a mint line with the reticle, and follows the selected move.
* **A mono ply ruler** runs below, with move numbers. Phase boundaries are hairlines; their
  sentence-case labels ("middlegame", "endgame") sit in a band above the plot, never on the fill, and a
  label near the right edge hangs to the left of its line.
* **Interaction:** hovering shows a neutral tooltip with the move, evaluation and classification. Arrow
  keys move the cursor. "Show as table" gives the same data as rows.

For Insights and any later chart:
* one measure per chart, never two y-axes;
* grey context with one highlighted series; sequential data in a single hue;
* observations, patterns and trends are labelled as such, following `docs/analytics-methodology.md`. A
  trend is drawn only when it has passed its statistical gate;
* every chart has a table view;
* no pies, donuts, gauges or 3D.

## 10. Motion

| Token | Value | Use |
|---|---|---|
| `duration.fast` | 120 ms | Hover; the cursor and reticle following the selection |
| `duration.base` | 180 ms | Piece moves, panels opening |
| `duration.slow` | 260 ms | The reticle drawing in at the start of a study |
| `duration.emphasis` | 520 ms | Played once when a mistake is opened: the refutation arrow draws from its origin |
| `easing.out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Things arriving |
| `easing.in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | Things moving from place to place |

Motion explains a change of state; it never decorates. Nothing loops except an indicator of real
progress. With `prefers-reduced-motion`, every duration is 0: pieces jump, the reticle appears in place,
and progress is reported in text.

## 11. The brand mark

The current magnifier logo is replaced (the owner's decision, 2026-12-26).
[Plate 05](board/05-mark-draft.png) shows two drafts from 16 to 128 px on both themes:

* **A: the reticle over a 2×2 fragment of the board**, with the studied square in mint. It tells the
  whole story at 64 px and above, but at 16 px it turns to noise.
* **B: the reticle around a single mint square.** It stays clear at 16 px.

**Decision: B, as both the mark and the favicon** (2026-12-27; the owner delegated the choice). The
wordmark is "ChessLens" in Geologica at weight 620 with −0.015 em tracking (`type.wordmark`). Day 10 drew
the final mark from one set of rectangles (`frontend/src/lib/mark.ts`), with a hinted drawing below 40 px,
and generated the favicon set from it (DESIGN_SYSTEM.md §10).

## 12. What ChessLens refuses

* Small tracked-caps labels above headings ("eyebrows").
* Gradients, glass, glows, neon, and drop shadows on cards.
* A grid of 16 px-radius cards as the default layout.
* Monospace used to look technical.
* Unicode glyphs as icons.
* Colour as the only carrier of meaning.
* False precision: decimals the engine did not produce, progress that does not measure work, trends
  without enough games behind them.
* Wood, leather and marble textures on the board.

## 13. Hand-offs

| Day | What changes |
|---|---|
| 05 | Done: [SCREEN_MAP.md](SCREEN_MAP.md), [INTERACTION_SPEC.md](INTERACTION_SPEC.md) and ADR-0011, with 21 prototype captures built from these tokens |
| 09 | The i18n foundation (ADR-0009) |
| 10 | Done: tokens generated from `tokens.json` (renamed from `tokens.draft.json`) for both themes, with the Appearance setting; Geologica and Literata replace Inter and Fraunces; `.eyebrow` and the glyph icons removed; the final mark and favicon set; the video renderer reads the same colours (DUP-1). See [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) and ADR-0016 |
| 11 | The shell, with a language switch |
| 27 | The board: the author's piece revisions or an original set (LR-2), coordinate rails, the highlight and arrow tokens, the reticle |
| 31 | The evaluation timeline as specified in §9 |
| 41 | Insights charts as specified in §9 |
| 44 | The video renderer: tokens, pieces, and fonts with Cyrillic |
| 49 | The visual audit covers both themes and both languages |

## 14. Questions and decisions

On 2026-12-27 the owner delegated the first three questions; the decisions below are the agent's, recorded
with their reasons.

| Question | Decision | Reason |
|---|---|---|
| Do coaches present on a projector or a shared screen? | **Yes, it is a supported setting.** Paper is the theme for it, and the Day 49 visual audit adds a Paper pass at 1280×720 | Projectors wash out contrast and run at low resolution. Paper already meets the thresholds in §3, so the cost is one more audit pass |
| Should public share pages open in Paper? | **No. They follow the viewer's system setting** and offer the Appearance switch | The viewer, not the coach, reads the page, often on a phone at night. Forcing Paper would bring back the glare the dark theme avoids |
| Mark A or B? | **B** (§11) | Only B stays legible at 16 px, the favicon size |
| Coaches with several students in one account | Not in R1 (`PRODUCT.md`) | |
| Figurine notation (♘f3) as an option | Later; English SAN in R1 | |

## 15. How this is checked

* `npm test` in `frontend/` runs `tooling/design-tokens.test.ts`. It resolves every alias, checks all
  61 stored contrast and distinctness rules (57 on Day 04; Day 10 added four chart checks), confirms
  that a deliberate mutation fails, and checks the mint-versus-lime margin.
* `node docs/design/tools/render-board.mjs` re-renders the five plates from the tokens and a real
  analysis (see `REFERENCE_BOARD.md`). The plates are evidence for this document, not UI code.

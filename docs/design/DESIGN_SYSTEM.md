# ChessLens design system

_Roadmap Day 10 · 2026-12-30. This is how the visual direction ([DESIGN_DIRECTION.md](DESIGN_DIRECTION.md))
is built in code: the token pipeline, the two themes, the components and the rules for using them.
The decisions behind it are in [ADR-0016](../adr/0016-design-system-implementation.md)._

The living reference is the gallery at **`/design`** in the running app (public, no account needed). It
renders every component below from the same code the screens use, with its token values read from the
page, in whichever theme is active.

## 1. Where things live

| What | Where |
|---|---|
| Every value: colours for both themes, type, space, radii, motion, layout, board and chart roles | [`tokens.json`](tokens.json) |
| The generator and its outputs | `frontend/tooling/tokens.ts`, `icons.ts`, `write-tokens.ts` → `frontend/src/styles/tokens.css`, `tokens.gen.ts`, `frontend/public/` icons, `backend/apps/video_rendering/palette.json` |
| Page-wide styles: focus, selection, the `.panel` and `.input` classes, reduced motion | `frontend/src/styles/index.css` |
| Components | `frontend/src/components/ui/` |
| Appearance (theme) setting | `frontend/public/appearance.js` (before first paint), `frontend/src/lib/appearance.ts` |
| The mark's geometry | `frontend/src/lib/mark.ts` |
| Gallery | `frontend/src/pages/DesignSystemPage.tsx`, route `/design` |

## 2. Tokens, themes and Appearance

### 2.1 The pipeline

`tokens.json` is the only place a value is written. After changing it, run:

```bash
cd frontend && npm run tokens
```

It regenerates:
* `src/styles/tokens.css`: Tailwind 4 `@theme` variables for the Graphite theme, a `[data-theme="paper"]`
  block, a `prefers-color-scheme` block for System, and the reduced-motion overrides;
* `src/styles/tokens.gen.ts`: the values JavaScript needs (`BOARD`, `BOARD_THEMES`, `CANVAS`,
  `DURATION_MS`, `BREAKPOINT_PX`);
* the favicon set (`favicon.svg`, `favicon.ico` at 16 and 32 px, `apple-touch-icon.png`, `icon-192.png`,
  `icon-512.png`) and `site.webmanifest`;
* `backend/apps/video_rendering/palette.json`, the renderer's colours (§11).

All generated files are committed. `tooling/tokens.test.ts` regenerates them in memory and fails if a
committed file differs, so a token cannot change without its outputs.

**Tailwind's defaults are removed.** `tokens.css` resets Tailwind's colour palette, type sizes, font
weights, tracking, radii, shadows, easings, animations and breakpoints, so only the tokens exist. A class
such as `text-sm`, `bg-white` or `rounded-xl` produces no CSS at all; `tooling/design-system.test.ts` turns
that silent failure into a failing test. Tailwind's spacing scale (multiples of 4 px) is kept, because it
is the token spacing scale.

### 2.2 Themes and the Appearance setting

`<html data-theme>` is `graphite`, `paper` or `system`. Graphite is the default; System follows the
device's colour scheme. The setting belongs to the device, not the account (`localStorage` key
`chesslens.appearance`), because the same coach may use Paper on a projector and Graphite at home.

* `public/appearance.js` is a classic script in `<head>`. It applies the stored choice before the first
  paint, so a Paper reader never sees a Graphite flash. It is a file, not inline code, because the
  Content-Security-Policy allows no inline script.
* Public share pages (`/s/…`) default to System: the reader has no account and often reads on a phone.
* `useAppearance()` returns `{ appearance, theme, setAppearance }`; `theme` is what is on screen.
  Changing it updates `<meta name="theme-color">` and follows a change made in another tab.
* The switch is `<AppearanceSwitch />`: in Settings, in the public bar of share pages and the gallery
  (compact, icons with names for assistive technology) and in the public footer. Signed in, the account
  menu offers the same three choices as radio items.

## 3. Colour, type and shape

### 3.1 Colour roles

Components name a **role**, never a value. The same class gives the right colour in both themes.

| Group | Roles (Tailwind suffix) | Use |
|---|---|---|
| Surfaces | `sunken`, `canvas`, `surface`, `raised` | Field and well backgrounds; the page; panels; hover, selection and menus |
| Lines | `hairline`, `control` | Panel and divider borders (decorative); borders that must be seen: inputs, buttons, the board's edge (3:1) |
| Text | `primary`, `secondary`, `muted`, `on-accent` | Content; supporting text; hints and metadata (still 4.5:1); text on a mint fill |
| Signal | `accent`, `accent-ink`, `focus` | Mint fills (the primary button); mint text and thin lines on any surface; focus rings |
| Status | `success`, `warning`, `critical` | Notices and field errors, always with an icon and words |
| Move quality | `q-best` … `q-blunder`, `q-ink-best`, `q-ink-inaccuracy`, `q-ink-mistake`, `q-ink-blunder` | `q-*` for marks (dots, bars); `q-ink-*` for text and symbols, which need 4.5:1 |
| Charts | `chart-white-fill`, `chart-black-fill`, `chart-line`, `chart-baseline`, `chart-grid`, `chart-ring`, `chart-cursor` | §6 |
| Board | `board-light`, `board-dark`, `board-highlight-*`, `board-check-*`, `board-arrow-*`, `board-piece-*-fill`, `board-<theme>-light/dark` | §6 |

Rules:
* Text is drawn only in text roles, `accent-ink` or `q-ink-*`. Never in `accent` (a fill colour) or `q-*`.
* Colour never carries meaning alone: a quality colour comes with its symbol or word, a status colour
  with an icon and text.
* Tints are made with an alpha suffix on a role (`bg-accent/85`), never with a new hex value.

### 3.2 Type

| Role | Face | Size / line, weight | Use |
|---|---|---|---|
| `text-caption` | Geologica | 12/16, 450 | Axis labels, footnotes |
| `text-label` | Geologica | 13/18, 540 | Buttons, field labels, navigation, badges |
| `text-body-ui` | Geologica | 14/20, 420 | Default interface text |
| `text-body` | Geologica | 16/24, 400 | Longer interface paragraphs |
| `text-prose` | Literata | 16/26, 400 | Coach explanations and other reading (with `font-prose`) |
| `text-lead`, `text-lead-sm` | Literata | 20/31, 18/28 | The landing story's opening paragraph (F-05-5) |
| `text-title-sm`, `text-title` | Geologica | 16/22, 20/26, 600 | Panel and section headings |
| `text-page-title` | Geologica | 28/34, 620 | One per page, the `h1` |
| `text-display`, `text-display-lg` | Geologica | 48/52, 72/74 | The landing page only |
| `text-wordmark` | Geologica | 17/22, 620, −0.015 em | "ChessLens" beside the mark |
| `text-mono-sm`, `text-mono` | JetBrains Mono | 11/14, 13/18, 500 | Notation, FEN, coordinates, ply numbers |
| `text-eval-readout` | JetBrains Mono | 20/24, 600 | The evaluation beside the board |

Interface numbers are tabular (`"tnum"` is the default feature); `font-prose` switches reading text to
proportional figures. Monospace is for notation and engine numbers, never decoration. Headings are
sentence case, with no tracked capitals or labels above them.

### 3.3 Shape

* Radii: `rounded-sm` 3 px (chips, marks, the tooltip), `rounded-md` 6 px (buttons, fields, panels),
  `rounded-lg` 10 px (dialogs). Nothing rounder.
* Borders are 1 px; focus is 2 px; the reticle is 2 px.
* One shadow, `shadow-popover`, and only on layers that float over the page: menus, tooltips, dialogs.
  Panels are separated by a surface step and a hairline, never by a shadow.

## 4. Layout

| Primitive | What it gives |
|---|---|
| `Container` | The page column: `max-w-content` (1440 px) with gutters of 16, 24 and 32 px at phone, tablet and desktop |
| `Stack`, `Cluster` | Vertical and wrapping horizontal groups with a gap from the scale (1, 2, 3, 4, 6, 8, 12) |
| `PageHeader` | The page title, an optional count and description, and actions that wrap below on a phone |
| `Panel` | A titled section (`h2` or `h3`), optional actions, a body with 16 px padding or `flush` |
| `Kbd` | A keyboard key in running text |

Width tokens (usable with `w-`, `min-w-` and `max-w-`): `content` 1440 px, `reading` 68 ch for prose,
`studio-panel` 380 px, the minimum width of the Studio's context column and tabbed rail (F-05-9), and
`studio-moves` 280 px, the move list. The Studio adopts the last two when it is rebuilt (Day 34). Breakpoints are the tokens: `sm` 640,
`md` 768, `lg` 1024, `xl` 1280, `2xl` 1536 px. Control heights follow density: 32, 36 and 44 px (the last
is the touch-target minimum).

A grid that has columns only from some width declares one column below it (`grid-cols-1`, which is
`minmax(0, 1fr)`): an implicit column grows to its widest child and pushes the page sideways on a phone
(F-11-1).

Screens are laid out per breakpoint in [SCREEN_MAP.md](SCREEN_MAP.md); the gallery is checked at 390, 834
and 1440 px wide.

### 4.1 The shell

The frame around every screen (ADR-0017, SCREEN_MAP §2), in `components/layout/`:

| Part | What it is |
|---|---|
| `AppShell` | Signed-in frame. From 768 px a 56 px top bar: the mark and wordmark, the four sections with `aria-current` and a 2 px `accent-ink` underline, `LanguageSwitch`, the account menu. Below 768 px the sections are a 64 px bottom tab bar (icon and label, `bg-canvas`, a hairline above). Below 640 px on a studio screen, a 48 px studio bar (back, title, "More") replaces both. CSS chooses the bar, so nothing jumps |
| `PublicShell` | Public frame: a 64 px bar (56 px below 768 px; the mark alone below 640 px) with "How it works", "Open source", the language, Sign in and Create account; a footer with the licence, the source, the third-party licences, the gallery and the Appearance switch |
| `LanguageSwitch` | `EN \| RU` as a small segmented control; each option names its language in that language for assistive technology (`lang="ru"`) |
| `SkipLink` | "Skip to content", the first tab stop of both shells |
| `--shell-bottom` | A CSS variable set by the shell: how much of the bottom edge its bars take, so notices sit above them |

## 5. Components

### 5.1 Buttons

`Button`, `ButtonLink` and `IconButton` (`components/ui/Button.tsx`); the class builders `buttonClass()` and
`iconButtonClass()` (`buttonStyles.ts`) style other elements as buttons, such as a menu trigger.

| Variant | Look | Use |
|---|---|---|
| `primary` | Mint fill, dark text | The one main action of a view |
| `secondary` | Outlined in `control` | Other actions |
| `quiet` | No border until hover | Toolbars, navigation, dismissals |
| `danger` | Outlined in `critical`, red ink | Destructive actions, always confirmed |

Sizes `sm`, `md`, `lg` are 32, 36 and 44 px high. An `IconButton` must have a `label`: it becomes the
accessible name and the tooltip.

### 5.2 Other components

| Component | Behaviour |
|---|---|
| `Field` + `TextInput`, `TextArea`, `Select`, `Checkbox` | The label is a real `<label>`; the hint and the error are tied to the control with `aria-describedby`. An error replaces the hint, sets `aria-invalid` and shows an icon with the text. `Checkbox` takes `indeterminate` for "some of them" |
| `Menu` | WAI-ARIA menu button. ArrowDown or ArrowUp opens on the first or last item; arrows, Home and End move, skipping disabled items; Escape closes and returns focus; Tab or a click outside closes. Items with `checked` are radio items (`menuitemradio`, a check mark); items with the same `group` form a labelled group between separators; a `header` (the account's name and email) becomes the menu's description |
| `Breadcrumbs` | Where a page two levels deep sits (Games › a game › Video studio), from 640 px. The last crumb is the page: not a link, `aria-current="page"`, cut with an ellipsis with the full text as a tooltip |
| `Tooltip` | Shows after 300 ms on hover and at once on keyboard focus; Escape hides it; the pointer can move onto it. It describes its trigger, except an icon button, whose name it already is |
| `Tabs` | WAI-ARIA tabs with automatic activation: one tab in the Tab order, arrows, Home and End select. The panel is labelled by its tab |
| `Segmented` | A radio group for two to four short options, with roving focus. Each segment is as wide as its label. It never grows past its container: a label that does not fit wraps inside its segment, and the segments keep one height |
| `Dialog` | The native `<dialog>` opened with `showModal()`: the page behind is inert, Escape and a click on the backdrop close it, and focus returns to the opener |
| `Badge` | Tones: `neutral` for settled states (analysed, ready, the source of a text); `accent` for something live or an engine fact; `warning` for critical or swing moments; `critical` for failures and invalid input |
| `QualityMark`, `QualitySymbol`, `ClassificationBadge` | A move class as a square mark, its notation symbol in its ink, or both with the word |
| `Reticle` | Four corner brackets around what is being studied, in `accent-ink`. Never the only sign of the current item |
| `AppearanceSwitch` | §2.2 |

## 6. The board and charts

**Board.** The board's colours are tokens shared by both themes: the default squares, the three themes
(ivory, walnut, slate), last-move highlights in a light-square and a dark-square shade, check, the engine,
refutation and exploration arrows, and the piece fills. `components/analysis/decorations.ts` draws
highlights and arrows only from `BOARD` in `tokens.gen.ts`. The board's edge is a 1 px `control` outline and
its corners are square. `BoardThemePreview` draws a 4×4 corner of a position (last move, check, the best
arrow and the reticle) in any theme; Settings uses it for the board-theme choice.

**Charts** use the chart roles:

| Role | Graphite | Paper | Use |
|---|---|---|---|
| `chart-white-fill` | the light square | the light square | White's share, rising from the bottom |
| `chart-black-fill` | `sunken` | the dark square (F-05-1) | Black's share, the plot field |
| `chart-line` | `secondary` | `secondary` | The evaluation line |
| `chart-baseline` | `control` | `primary` (F-10-1) | The 50 % line, which crosses both fills |
| `chart-grid` | `hairline` | `hairline` | Other gridlines |
| `chart-ring` | `sunken` | white | The ring that keeps a mark visible on the line |
| `chart-cursor` | `accent` | `accent-ink` | The selected move |

F-10-1: on Paper, the baseline in `secondary` measured 2.67:1 on the dark-square fill, under the 3:1 a
graphic needs; it is now `primary` (4.93:1), and the check that caught it is stored in `tokens.json`.

The evaluation graph, the evaluation bar, the engine panel's score chip, the accuracy timeline and the
phase breakdown use these roles. Error marks are filled with the class's mark colour and ringed with
`chart-ring`. The full evaluation timeline of DESIGN_DIRECTION §9 is built on Day 31.

## 7. Focus and keyboard

* Every focusable element shows a 2 px `focus` outline with a 2 px offset on `:focus-visible`
  (`index.css`). Fields use offset 0 and a `focus` border. Nothing removes the outline.
* Controls drawn over a hidden native input (the board-theme cards in Settings) show the ring on the
  visible card with `has-focus-visible:`.
* Menus and dialogs return focus to the element that opened them.
* Letter shortcuts test `event.code`, so they work with a Russian layout (INTERACTION_SPEC).

## 8. Feedback: loading, empty, error and status

| Component | Use |
|---|---|
| `Spinner`, `PageLoader` | Work of unknown length; the loader is announced politely. A route's loader appears only after 200 ms (`delayMs`) and holds its space, so a fast load shows nothing |
| `ProgressBar` | Work with a real measure (`role="progressbar"`, a name and a value). Never shown for progress that is not measured |
| `Skeleton` | The shape of content that is loading. Static: it does not pulse |
| `EmptyState` | Nothing to show yet: a title, one sentence and the action that fills it |
| `ErrorState` | A failed request: a title, the text from `errorText()` and a retry. Announced as an alert |
| `InlineError` | A field's error, with an icon |
| `Notice` | Information, success, warning or critical, with an icon; `live` announces it |
| `Toaster` + `notify(tone, text)` | A result that is not visible where the person is: a game deleted, a link revoked, a setting not saved. Bottom right from 640 px, above the bars on a phone. Errors go to an assertive region and stay 9 s, the rest to a polite one for 5 s; the timer waits while the pointer or focus is on a notice; at most three, repeats merged. Never for a form error, which stays at its field |

`EmptyState` and `ErrorState` take a heading `level`, so they fit the page outline they appear in.

## 9. Motion

| Token | Value | Use |
|---|---|---|
| `duration-fast` | 120 ms | Hover, colour changes, the cursor |
| `duration-base` | 180 ms | Piece moves, panels opening, progress |
| `duration-slow` | 260 ms | Entrances on the landing page |
| `duration-emphasis` | 520 ms | Reserved for the refutation arrow (Day 27) |
| `ease-out`, `ease-in-out` | | Arriving; moving from place to place |

JavaScript animation reads `DURATION_MS` from `tokens.gen.ts`. Nothing loops; a spinner is the only
continuous motion, and only while work is under way.

**Reduced motion.** With `prefers-reduced-motion: reduce`, `tokens.css` sets every duration to 0, a rule in
`index.css` stops transitions and animations that do not use the tokens, and components that animate in
JavaScript check `useReducedMotion()`: pieces jump, entrances appear in place.

## 10. The mark and icons

The mark is draft B (DESIGN_DIRECTION §11): the reticle around a single mint square. `lib/mark.ts` holds
its rectangles on a 32-unit grid, and a hinted drawing on a 16-unit grid that is used below 40 px. `Logo` draws it in `primary` and
`accent-ink` beside the wordmark; the generator rasterises the same rectangles into the favicon set, so
the mark has one source.

Icons are Lucide, at 14–18 px beside a text label (larger in empty states), with `aria-hidden`. Unicode glyphs (★ ✓ and
similar) are not used as icons.

## 11. The video renderer

`palette.json` gives the renderer the Graphite roles, the quality colours, the board colours and the three
board themes. `backend/apps/video_rendering/palette.py` loads it and fails at import if a colour the renderer
uses is missing; `render.py` contains no colour values of its own, which a backend test checks. Video
frames therefore use the same roles as the app: chart fills, last-move shades, arrows, text inks.

Still to do on Day 44: the video's fonts (Inter and Fraunces, which lack Cyrillic), the new mark in the
frame, and the composition.

## 12. Rules for writing interface code

* Use a component or a role; do not add a colour, size or radius. If a value is missing, add a token
  (§14).
* `cn()` (`lib/format.ts`) joins class names; it does **not** resolve conflicts. Never pass a class that
  sets a property the component already sets (display, padding, alignment, wrapping): wrap the
  component or add a prop instead.
* One `h1` per page (`text-page-title`); sections use `h2`, panels `h2` or `h3`.
* One primary button per view.
* Interface text comes from the catalogue (`useI18n()`), in English and Russian.
* Show API errors with `errorText()`, never `error.message`.

## 13. How it is checked

| Check | What it proves |
|---|---|
| `tooling/design-tokens.test.ts` | All 61 contrast and colour-vision rules stored in `tokens.json` (41 contrast, 20 distinctness), in both themes |
| `tooling/tokens.test.ts` | The generated CSS, TypeScript, icons and video palette match the tokens; the icons decode |
| `tooling/design-system.test.ts` | No Tailwind default colours, sizes, radii or shadows; no pre-Day-10 palette classes, gradients, looping animations, eyebrows, glass or hard-coded colours; every colour class names a role that exists; the page shell paints the Graphite canvas and loads the appearance script |
| `src/lib/appearance.test.ts` | The boot script and the module agree on the key, the values and the share-page default; storage failures are handled |
| `src/components/ui/primitives.test.tsx` | Keyboard and ARIA behaviour of the menu, tabs, tooltip, dialog, field and appearance switch |
| `src/pages/DesignSystemPage.test.tsx` | The gallery renders its sections in both languages, with working components |
| `backend/tests/test_video_rendering.py` | The renderer has no colours of its own and paints frames in the token colours |
| Manual, recorded in `DAY_LOG.md` | The gallery and the main screens at 390, 834 and 1440 px in both themes, with no horizontal scrolling; keyboard paths through the menu, tooltip, dialog and tabs |

## 14. Adding to the system

**A token.** Add it to `tokens.json` with a `$description`. If it is a colour that text or a graphic sits
on, add a contrast rule to `$extensions["chesslens.checks"]` with the reason. Run `npm run tokens`, then
`npm test`. Change an existing threshold only with a recorded reason.

**A component.** Put it in `components/ui/`, built from roles and existing components. Give it the
keyboard and ARIA behaviour of its WAI-ARIA pattern, a test for that behaviour, and a section in the
gallery. Its strings go in the catalogue in both languages.

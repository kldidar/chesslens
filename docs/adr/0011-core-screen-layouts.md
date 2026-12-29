# ADR-0011 — Core screen layouts and navigation

**Status:** accepted · 2026-12-30 (roadmap Day 05). The owner delegated design decisions on 2026-12-27.

## Context
Day 05 had to validate the four most important screens (landing, game library, Analysis Studio, mistake
investigation) at desktop, tablet and phone widths, in English and Russian, before any of them is
rebuilt. Constraints:
* the board must be the Studio's visual anchor (roadmap acceptance), and DESIGN_DIRECTION §5 sizes it
  from the viewport height;
* today's header overflows at 768 px and on phones (UI-1, UI-1b), and opening a moment scrolls the
  board out of view at 1440 × 900 (UI-2);
* Russian labels run up to 118 % wider than English ones (measured; SCREEN_MAP §9);
* coaches present on projectors (decided 2026-12-27), so the Studio must work at 1280 × 720 in Paper.

## Options considered
* **Navigation:** a left sidebar; a top bar everywhere with a menu button on phones; or a top bar with a
  bottom tab bar on phones.
* **Studio at ≥ 1280 px:** the board with one 380 px tabbed rail (the old plan), or the board with two
  columns (moves and context) and the timeline across them.
* **Studio on phones:** panels stacked under the board, or panels in a bottom sheet over a fixed board.

## Decision
1. **A 56 px top bar from 768 px up; a bottom tab bar below 768 px.** The four primary destinations stay
   one tap away on phones. A sidebar would take width the board needs. In the Studio and Video Studio
   below 640 px, a 48 px studio bar replaces the top bar and the replay controls take the bottom edge.
2. **The Studio at ≥ 1280 px uses three columns:** the board column (board sized
   `clamp(288px, 100vh − 252px, 880px)`, controls under it), a 280 px move list, and a context column
   (engine lines and key moments, or the moment panel and the coach). The timeline spans the two
   right-hand columns. At 1440 × 900 the board is 648 px, and opening a moment never moves it (closes
   UI-2's cause).
3. **Below 1280 px the two right-hand columns become one tabbed rail;** below 1024 px everything stacks
   under the board.
4. **On phones, panels live in a bottom sheet** with three heights (peek, half, full) over a fixed board
   and a fixed 56 px control bar.
5. **Prototypes are code, not drawings.** `docs/design/tools/render-screens.mjs` builds each screen from
   the tokens with CSS layout and real analyses, captures it at several widths and fails on horizontal
   overflow at every breakpoint edge.

## Consequences
* Day 11 builds the shell (top bar, tab bar, studio bar, language switch) and closes UI-1 and UI-1b.
* Days 27–36 build the Studio to SCREEN_MAP §6–7 and INTERACTION_SPEC.
* The timeline needs theme-aware colours: on Paper, Black's side takes the dark-square colour
  (DESIGN_DIRECTION §9, finding F-05-1).
* Letter shortcuts must use `event.code` so they work with a Russian layout (F-05-2, Day 28).
* The prototype renderer and its shared helpers (`lib.mjs`) are maintained with the design docs; the
  Day 04 plates now use the same helpers and render byte-for-byte as before.

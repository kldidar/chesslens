# ADR-0016 — Design system implementation: generated tokens, Appearance and own primitives

**Status:** accepted · 2026-12-30 (roadmap Day 10). It carries out item 7 of
[ADR-0010](0010-visual-direction.md). The working reference is
[`docs/design/DESIGN_SYSTEM.md`](../design/DESIGN_SYSTEM.md); the gallery is `/design` in the app.

## Context
ADR-0010 chose the visual direction and stored every value in a tested tokens file, which no code read yet.
The interface still drew with the Day 01 palette: `ink-*`, `fog-*` and `lens-*` classes, an amber accent,
Inter and Fraunces, `.eyebrow` labels, glyph icons, colours written as hex in chart and board code, and the
same colours repeated in the video renderer (DUP-1). There was one theme. Primitives existed for buttons,
badges and feedback, but not for fields, menus, tooltips, tabs, dialogs or layout.

Day 10 asks for the tokens, both themes with an Appearance setting, the fonts and the mark of ADR-0010,
the missing primitives, a board theme preview, chart styling, focus states, a reduced-motion policy,
`DESIGN_SYSTEM.md` and a gallery, with every component on shared tokens and checked for focus and contrast.

## Decision
1. **`tokens.json` stays the only source, and code is generated from it.** The file loses its `.draft`
   name. `npm run tokens` runs `tooling/tokens.ts` and `tooling/icons.ts` and writes `src/styles/tokens.css`
   (Tailwind 4 `@theme` variables plus the Paper and System blocks), `src/styles/tokens.gen.ts` (values
   JavaScript needs), the favicon set and `backend/apps/video_rendering/palette.json`. The outputs are
   committed, so a reviewer sees what a token change does and neither CI nor Docker needs a generation
   step; `tooling/tokens.test.ts` fails when a committed output differs from what the tokens produce.
   The generator is our own TypeScript. Style Dictionary was the alternative; it would add a build
   dependency and its own configuration format for one token file and four outputs. The scripts run
   through Vite's module runner because the Node version in use cannot strip TypeScript.
2. **Tailwind's own scales are removed.** `tokens.css` resets the default colours, type sizes, weights,
   tracking, radii, shadows, easings, animations and breakpoints, so only token classes exist. Spacing is
   kept: Tailwind's 4 px steps are the token spacing scale. A removed class generates no CSS and fails
   silently, so `tooling/design-system.test.ts` scans the source for default and pre-Day-10 classes,
   gradients, looping animations, glass, eyebrows, hard-coded colours and colour classes that name no role.
3. **Themes are CSS variables switched by `<html data-theme>`**, with the values `graphite`, `paper` and
   `system`. Graphite is the default. The Appearance choice is stored on the device (`localStorage`), not
   in the account, because the same person uses different screens. A classic script, `public/appearance.js`,
   applies it before the first paint; it is a file because the Content-Security-Policy forbids inline
   script. Public share pages default to System, as decided in DESIGN_DIRECTION §14. The setting is in
   Settings and, compact, on share pages; the shell's switch comes with the shell on Day 11.
4. **Fonts:** Geologica and Literata (Fontsource variable packages, OFL-1.1, Latin and Cyrillic) replace
   Inter and Fraunces in the browser; JetBrains Mono stays. The licence gate's font list names them.
5. **The mark has one drawing.** `src/lib/mark.ts` holds draft B as rectangles on a 32-unit grid, plus a
   hinted 16-unit drawing for sizes under 40 px. `Logo` draws it as SVG; the generator rasterises the
   same rectangles into PNG and ICO with a small encoder of our own, so no image tool or binary is needed.
   The wordmark is a type token, `type.wordmark`.
6. **Our own primitives on native elements, no headless UI library.** Fields use `<label>` and
   `aria-describedby`; the dialog is the native `<dialog>` with `showModal()`; the menu, tabs, tooltip and
   segmented control follow their WAI-ARIA patterns in a few dozen lines each, with one positioning hook
   (`floating.ts`). Radix and React Aria were considered. Both are permissively licensed, but six patterns
   do not justify a second styling idiom and the bundle weight. A combobox, a date picker or a virtualised
   list would reopen this.
7. **Motion is quiet and switchable.** Durations are tokens; JavaScript reads `DURATION_MS`. Skeletons
   are static and nothing loops except a spinner during real work. Reduced motion is honoured three ways:
   the duration tokens become 0, a global rule stops other transitions and animations, and JavaScript
   animation checks `useReducedMotion()`.
8. **Board and chart drawing use roles.** Highlights, check and arrows come from `BOARD` in `tokens.gen.ts`
   (last-move and check colours per square shade, as the tokens define them); charts use seven chart roles.
   Day 10 measured the Paper baseline at 2.67:1 on the dark-square fill and moved it to the primary ink
   (finding F-10-1); a stored check now covers it.
9. **Badge tones have meanings.** `neutral` for settled states, `accent` for something live or an engine
   fact, `warning` for critical moments, `critical` for failures. Mint no longer marks ordinary states.
10. **`cn()` stays a plain join.** tailwind-merge would resolve conflicting classes at run time; instead
    the rule is that a caller never passes a class for a property the component already sets. The
    conflicts found on Day 10 were fixed at their source.
11. **The video renderer reads `palette.json` (DUP-1, first step).** `palette.py` loads and checks it;
    `render.py` keeps no colour values. Fonts, the mark in the frame and the composition stay for Day 44.
12. **The gallery is a public route, `/design`.** It shows no user data, so it needs no account. It is a
    lazy chunk; its text is in the catalogue in both languages like every other screen.

## Consequences
* Every screen changed colour and type at once, and the guard test keeps old classes from returning.
  Paper and System work everywhere, including share pages.
* The main bundle grows from 431.2 kB recorded on Day 09 to 444.2 kB (140.9 kB gzip): the new primitives,
  the Appearance code and the gallery's 98 English messages, which ship with the English catalogue. The
  gallery itself is a 27.3 kB chunk. The Russian chunk is 75.8 kB.
* A new colour, size or radius now needs a token and, for colours, a contrast rule with a reason. The
  stored checks grew to 61 rules.
* Videos now use the mint accent and the app's chart and board colours instead of amber.
* Still to come, each with its day: the shell with the language and appearance switch (Day 11, which also
  rebuilds the header that overflowed tablets; Day 10 removed that overflow, UI-1), the board's pieces,
  coordinate rails and reticle (Day 27), the evaluation timeline of DESIGN_DIRECTION §9 (Day 31), the
  video's fonts and mark (Day 44).

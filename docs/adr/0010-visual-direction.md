# ADR-0010 — Visual direction: the Chess Observatory

**Status:** accepted · 2026-12-26 (roadmap Day 04)

## Context
The roadmap's creative direction (`IMPLEMENTATION_PLAN.md` §2) asks for graphite and ink, warm paper,
one accent ("a muted electric lime or a cool mint"), amber warnings, coral blunders, a custom board, and
typefaces with verified Latin and Cyrillic. The shipped UI differs from it (Day 01 audit, R-09):
* the accent is amber (`#e2a63b`), almost the same colour as the amber warning (ΔE 3.5, and 2.4 for
  protanopia);
* Fraunces, the display face, has no Cyrillic, while release 1 ships in Russian (ADR-0009);
* the canvas is near-black (`#0c0e13`), and the owner named "too dim for long sessions" as the failure
  to avoid;
* colours are duplicated between the frontend and the video renderer (DUP-1);
* the pieces came through Lichess and are treated as GPL-2.0-or-later (LR-2).

## Options considered
| | Keep today's look | Lime accent | Mint accent |
|---|---|---|---|
| Accent vs warning, worst case under a colour-vision deficiency (ΔE) | 2.4 | 3.3–10.6 depending on the lime | 14.2 |
| Fits the roadmap brief | No | Yes | Yes |
| Rework | None now; Cyrillic and contrast problems remain | Same as mint | Tokens and fonts change on Day 10 |

## Decision
The full specification is `docs/design/DESIGN_DIRECTION.md`. In short:
1. **Accent: signal mint** (`#80dfcd`; deep mint `#0c7064` for text on Paper). It is reserved for focus,
   the current selection and the engine's best move.
2. **Two themes from one set of roles:** Graphite (default, canvas lifted to OKLCH L 0.234) and Paper
   (warm light). Appearance setting: Graphite, Paper or System.
3. **Move-quality colours are marks, not text,** and always come with their annotation symbol and word.
4. **Type:** Geologica for the interface, Literata for prose, JetBrains Mono for measurement and
   notation. All are OFL-1.1, with full Latin and Cyrillic checked in the font files. Inter and Fraunces
   are retired on Day 10.
5. **The signature is the lens reticle:** four corner brackets that mark the studied square, the
   timeline cursor and the current move, and that form the new brand mark.
6. **Board:** one palette for both themes and for videos, with coordinates outside the board.
   Burnett's Staunton outline pieces are recoloured with the tokens; the source is fixed on Day 27
   (LR-2).
7. **`docs/design/tokens.draft.json` is the single source of values.** It stores its own contrast and
   colour-vision checks, and `frontend/tooling/design-tokens.test.ts` enforces them in the frontend
   test run. Day 10 generates the CSS from it, and the video renderer reads the same values (DUP-1).
   _Day 10 renamed it `docs/design/tokens.json` and generates the CSS, the icons and the renderer's palette
   from it (ADR-0016)._

## Consequences
* Day 10 changes every screen's colours and fonts at once. Because the tokens are tested before any
  screen uses them, the change is a substitution, not a redesign per screen.
* A colour change that breaks a contrast or distinctness rule fails `npm test`. Thresholds may only be
  changed with a reason recorded in the tokens file.
* The plates in `docs/design/board/` are regenerated from the tokens with
  `node docs/design/tools/render-board.mjs`, so the documentation cannot silently drift from the values.
* The brand mark had two drafts. Draft B, a reticle around a single square, was chosen on 2026-12-27
  (the owner delegated the choice); Day 10 makes the final mark and favicon.

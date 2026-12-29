# Product

<!-- impeccable:product-schema 1 -->

This file records the product facts that design work relies on. Details live in
[`docs/product/USER_FLOWS.md`](docs/product/USER_FLOWS.md) (screens and flows) and
[`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) §1–2 (product goal and creative brief). Facts marked
*confirmed 2026-12-26* came from the owner's answers on Day 04.

## Platform

web

## Users
* **Players (primary).** Online or club players who want to understand their own games. They import PGN,
  run an engine analysis, replay it, examine mistakes, read coaching, follow progress across games, and
  sometimes share a game or export a video.
* **Coaches (primary, confirmed 2026-12-26).** Coaches who review their students' games. They use the
  same flows on games that are not their own. ChessLens has no student roster today.
* **Viewers (secondary).** People who open a public share link. They have no account and see one game,
  read-only, showing only what the owner chose to share.

## Product Purpose
ChessLens turns a game record into an understanding of the game: where it was decided, what should have
been played, and why. Success means a player or coach can open any game, find its critical moments within
seconds, and trust every number and explanation they see.

## Positioning
* AI explanations are checked against the engine's output before they are shown. If a draft fails the
  checks, or no AI provider is configured, ChessLens shows a deterministic engine-based explanation
  instead.
* Statistics are honest: a single game produces observations, and trends are claimed only when the data
  supports them statistically.
* The video export is a real H.264 MP4 rendered from the analysis, with real progress.

## Operating Context
* Players review games on a laptop or desktop after they play, often in long sessions. A light theme helps
  in daylight. On a phone they mostly look up a game, replay it or share it.
* Coaches review a game and then explain it to a student: on a shared screen, through a share link, or
  through an exported video. *(The shared-screen and projector setting was inferred from the coach
  audience; on 2026-12-27 it became a supported setting, `docs/design/DESIGN_DIRECTION.md` §14.)*
* Games arrive as PGN from any site (Lichess, Chess.com, over-the-board records).

## Capabilities and Constraints
* Release 1 covers 12 flows: sign-up, import, multi-game selection, library, analysis, replay, mistake
  investigation, coaching, insights, sharing, video export and settings.
* **Interface languages: English and Russian in release 1 (confirmed 2026-12-26).** The localisation
  layer is not built yet; see ADR-0009.
* External credentials are optional. Without an AI key the coach uses engine-based explanations.
* Insights assume that one account belongs to one player (the player names in Settings). Separating
  several students inside one coach account is **undecided** and is not in release 1.
* Out of scope: a playing server, live games, social feeds, marketplaces.

## Brand Commitments
* Name and promise: **ChessLens — See beyond the moves.**
* The creative brief "The Chess Observatory" (`IMPLEMENTATION_PLAN.md` §2) is binding. Its main points:
  * graphite and ink surfaces, with warm paper surfaces where useful;
  * one signature accent for active analysis and engine recommendations;
  * amber for warnings and restrained coral for blunders;
  * a custom board;
  * a "lens + board coordinate" mark;
  * restrained depth and limited radii.
* **The current logo (a magnifier over a 2×2 board) is replaced (confirmed 2026-12-26).**
* What the owner named as the main failure: a look that is **too dim or low in contrast for long
  sessions** (confirmed 2026-12-26).

## Evidence on Hand
* A working application with real engine analysis, coaching, insights, sharing and MP4 export. See
  `README.md` and `docs/`.
* No testimonials, user counts, ratings or press exist. They must not be invented.
* Sample games for demonstrations come from public PGN or are labelled as samples.

## Product Principles
1. **Engine truth first.** Every evaluation, line and classification shown comes from a real engine run.
   Language and design never claim more certainty than the data has.
2. **The board is the anchor.** Analysis happens on the position; every other panel serves it and stays
   in sync with it.
3. **Explain, don't decorate.** Colour, motion and type carry meaning (state, severity, focus), not
   ornament.
4. **Private by default.** Nothing becomes public without an explicit share action.
5. **Readable for hours.** Long review sessions in two languages are the normal case, not the edge case.

## Accessibility & Inclusion
* WCAG 2.2 AA: text contrast ≥ 4.5:1, UI component boundaries ≥ 3:1, full keyboard operation, visible
  focus, `prefers-reduced-motion` respected.
* Severity and state are never shown by colour alone: chess annotation symbols, labels and icons go
  with them.
* Latin and Cyrillic are both first-class: every typeface must cover both fully.

# ADR-0002 — Evaluation representation and mistake classification

**Status:** accepted · 2026-12-14

## Context
Naive centipawn-loss classification has two well-known failure modes: (1) mate scores get turned
into huge fake centipawn numbers, and (2) losing 300 cp in a +12 position is treated like losing
300 cp at 0.00. Mixing White- and Black-relative values is the most common bug in this area.

## Decision
* Store evaluations **White-relative** as a tagged pair: `cp` *or* `mate` (never both), plus
  `winner` for already-checkmated positions. No arithmetic is ever done on raw mate values.
* Convert every evaluation to an **expected score (win %) from the mover's perspective** using the
  logistic model published by Lichess (`50 + 50·(2/(1+e^(−0.00368208·cp)) − 1)`, cp clamped to
  ±1000; mate → 100/0).
* Classify by the drop in mover win % between the best line and the played move.
  Defaults (configurable via settings, snapshotted in each `AnalysisRun.config`):
  inaccuracy ≥ 10, mistake ≥ 20, blunder ≥ 30 points.
* Additional flags are orthogonal to the class: `missed_mate`, `allowed_mate`,
  `missed_opportunity`, `critical`, `only_move`, `forced`, `swing`, `defensive_resource`.
* If the played move appears among the root's MultiPV lines its score comes from **that same
  search** (consistent depth); otherwise from the evaluation of the resulting position. The source
  is stored (`played_eval_source`) for traceability.
* Centipawn loss is still reported when both sides of the comparison are `cp` scores; it is `null`
  when a mate score is involved, and ACPL averages only cp-comparable moves.

## Consequences
* Thresholds are heuristics, and the UI and docs say so. See
  `docs/chess-evaluation-methodology.md`.
* Results are reproducible: engine name/version, depth, time, MultiPV and thresholds are frozen per run.

# Chess evaluation methodology

Everything in this document is implemented in `backend/apps/chess_analysis/domain/` and covered by
`backend/tests/test_evaluation.py`, `test_classification.py`, `test_tactics.py` and
`test_engine_analysis.py`. Thresholds are **heuristics**, not universal truths; they are
configurable and frozen into every `AnalysisRun.config` so results are reproducible.

## 1. What is analysed

For a game with *N* half-moves, positions 0 … N are evaluated (position *k* = after *k* plies).
Move *k* is judged by comparing position *k−1* (before) and position *k* (after).

* **Engine**: Stockfish via UCI (python-chess). The full move history is sent with each position so
  the engine knows about repetitions.
* **Limits**: depth per preset (quick 12 / standard 16 / deep 20) **and** a hard time cap per
  position (`ENGINE_MAX_SECONDS_PER_POSITION`, default 3 s). MultiPV 2–3.
* **Terminal positions** (checkmate, stalemate, insufficient material, 75-move rule, fivefold
  repetition) are scored by python-chess without the engine.
* **Reproducibility**: engine name/version, depth, MultiPV, time cap, threads, hash and thresholds
  are stored per run. With `Threads=1` and a depth limit Stockfish is deterministic for a given hash
  state; `ucinewgame` is sent at the start of every run.

## 2. Representation

`Evaluation` is **White-relative** and holds exactly one of:

| field | meaning |
|---|---|
| `cp` | centipawns (+ good for White) |
| `mate` | moves to mate: `> 0` White mates, `< 0` Black mates |
| `mate = 0` + `winner` | the position on the board is checkmate |

Mate scores are never converted to fake centipawn values and never enter centipawn arithmetic.

## 3. Expected score (win %)

All comparisons use the mover's **expected score** `W ∈ [0, 100]`:

```
W(cp)   = 50 + 50 · (2 / (1 + e^(−0.00368208 · clamp(cp, ±1000))) − 1)     (Lichess logistic fit)
W(mate) = 100 if the mover delivers the mate, else 0
```

This is why losing 300 cp at +12 barely matters while losing 300 cp at 0.00 is serious, and why the
evaluation graph stays readable when one position is +2 and another +20.

## 4. Which evaluation is "after the move"?

1. Played move == engine best move → the best line's own score (loss = 0).
2. Played move appears among the root's MultiPV lines → **that line's score from the same search**
   (same depth; avoids noise from a separate search).
3. Otherwise → the evaluation of the resulting position.

The chosen source is stored in `MoveAnalysis.played_eval_source`.

## 5. Classification

`loss = max(0, W_mover(best) − W_mover(played))` in percentage points.

| class | rule (defaults) |
|---|---|
| forced | only one legal move |
| best | played the engine's first choice |
| excellent | loss < 2 |
| good | 2 ≤ loss < 10 |
| inaccuracy | 10 ≤ loss < 20 |
| mistake | 20 ≤ loss < 30 |
| blunder | loss ≥ 30 |

**Mate floors** (adapted from Lichess's open-source advice rules — win % alone would call
"mate → +6" nearly lossless):

* *Lost a forced mate*, remaining advantage `r` (cp, mover POV): `r > 999` → ≥ inaccuracy,
  `r > 700` → ≥ mistake, otherwise ≥ blunder.
* *Allowed a forced mate*, previous value `p`: `p < −999` → ≥ inaccuracy, `p < −700` → ≥ mistake,
  otherwise ≥ blunder.

## 6. Flags (orthogonal to the class)

| flag | rule |
|---|---|
| `missed_mate` | best line mates for the mover, played move does not |
| `allowed_mate` | played move allows a forced mate that best play avoided |
| `missed_opportunity` | opponent's previous move raised the mover's best W by ≥ 10, and the mover lost ≥ 10 |
| `critical` | W(best) − W(2nd best) ≥ 15 (only one good move) |
| `only_move` | critical and the mover found it |
| `defensive_resource` | critical while the mover's W(best) ≤ 55 |
| `swing` | the White-relative W of the position changed by ≥ 20 |

## 7. Accuracy and ACPL

* Per-move accuracy (Lichess formula): `103.1668 · e^(−0.04354 · loss) − 3.1669`, clamped to 0–100.
* Game accuracy = **arithmetic mean** of per-move accuracies for that side. (Lichess additionally
  weights by position volatility and uses a harmonic mean; ours is simpler and documented as such.)
* ACPL = mean centipawn loss over moves where both evaluations are centipawn scores; each value is
  clamped to ±1000 cp first. The number of contributing moves (`acpl_sample`) is reported.

## 8. Phase detection (heuristic)

Endgame when ≤ 6 knights/bishops/rooks/queens remain; opening while move ≤ 12 and > 10 such pieces
remain; otherwise middlegame.

## 9. Engine cache

`PositionEvaluation` caches engine output by EPD (pieces, side, castling, en passant) and a hash of
everything that changes engine output (engine version, depth, MultiPV, time cap, threads, hash).
Positions that are repetitions or have a halfmove clock ≥ 80 are **not** cached, because their value
depends on history the EPD does not contain.

## 10. Tactical motifs (heuristic, with confidence)

Detectors run on the engine's best line (what the mover missed) and refutation line (what the
opponent gets). Each annotation states `engine_confirmed` (a forced mate or ≥ 2 points of material
actually change hands in the engine line, using a recapture-aware settle) or `heuristic` (the
pattern exists geometrically). Detected: hanging piece, fork / double attack, absolute pin, skewer
(only if the skewering piece is safe), discovered attack/check, back-rank mate, missed/allowed mate,
material loss/gain, king exposure. **Not detected**: overloaded defenders, deflection, decoys,
zwischenzug, quiet combinations, positional themes.

## 11. Measured performance (dev machine, Stockfish 17.1, 1 thread, 64 MB hash)

| game | preset | positions | time | per position |
|---|---|---|---|---|
| Blackburne–Shilling trap | standard (d16, 3 PV) | 15 | 11.7 s | 0.78 s |
| Opera Game | standard | 34 | 20.7 s | 0.61 s |
| same games re-analysed | standard | — | 0.4–0.7 s | cache hits |

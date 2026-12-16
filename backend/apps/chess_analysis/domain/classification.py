"""Move classification. Pure domain code — see docs/chess-evaluation-methodology.md.

The core quantity is the drop in the *mover's* expected score (win %, 0–100) between the best
move and the move actually played. Both numbers are taken from the mover's perspective, which
is the single most important invariant in this module.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from enum import StrEnum
from statistics import fmean
from typing import Any

import chess

from .evaluation import CP_CLAMP, Evaluation, color_name, move_accuracy
from .material import minor_and_major_count


class Classification(StrEnum):
    BEST = "best"
    EXCELLENT = "excellent"
    GOOD = "good"
    INACCURACY = "inaccuracy"
    MISTAKE = "mistake"
    BLUNDER = "blunder"
    FORCED = "forced"


SEVERITY: dict[Classification, int] = {
    Classification.BEST: 0,
    Classification.FORCED: 0,
    Classification.EXCELLENT: 0,
    Classification.GOOD: 1,
    Classification.INACCURACY: 2,
    Classification.MISTAKE: 3,
    Classification.BLUNDER: 4,
}


class Flag(StrEnum):
    MISSED_MATE = "missed_mate"            # best move forced mate, played move does not
    ALLOWED_MATE = "allowed_mate"          # played move allows a forced mate that best play avoided
    MISSED_OPPORTUNITY = "missed_opportunity"  # opponent erred, mover failed to exploit it
    CRITICAL = "critical"                  # best move is much better than the 2nd-best
    ONLY_MOVE = "only_move"                # critical position and the mover found the best move
    DEFENSIVE_RESOURCE = "defensive_resource"  # critical position for a side that is not better
    SWING = "swing"                        # large change of the position evaluation


class Phase(StrEnum):
    OPENING = "opening"
    MIDDLEGAME = "middlegame"
    ENDGAME = "endgame"


ATTENTION_FLAGS = {Flag.MISSED_MATE, Flag.ALLOWED_MATE, Flag.MISSED_OPPORTUNITY}


@dataclass(frozen=True)
class Thresholds:
    excellent: float = 2.0
    inaccuracy: float = 10.0
    mistake: float = 20.0
    blunder: float = 30.0
    critical_gap: float = 15.0
    swing: float = 20.0

    @classmethod
    def from_mapping(cls, data: Mapping[str, Any]) -> Thresholds:
        known = {k: float(v) for k, v in data.items() if k in cls.__dataclass_fields__}
        thresholds = cls(**known)
        if not (0 <= thresholds.excellent <= thresholds.inaccuracy <= thresholds.mistake <= thresholds.blunder):
            raise ValueError("thresholds must satisfy excellent ≤ inaccuracy ≤ mistake ≤ blunder")
        return thresholds


@dataclass(frozen=True)
class EngineLine:
    eval: Evaluation
    pv: tuple[str, ...]  # UCI moves
    depth: int | None = None


@dataclass(frozen=True)
class PositionEval:
    eval: Evaluation  # equals lines[0].eval when engine lines exist
    lines: tuple[EngineLine, ...] = ()
    terminal: str | None = None

    @property
    def best_move(self) -> str | None:
        return self.lines[0].pv[0] if self.lines and self.lines[0].pv else None


@dataclass(frozen=True)
class MoveVerdict:
    ply: int
    color: chess.Color
    played_uci: str
    best_uci: str | None
    eval_before: Evaluation   # value of the best move (White-relative)
    eval_after: Evaluation    # value of the played move (White-relative)
    played_eval_source: str   # best | multipv | next_position
    win_before: float         # mover's expected score with best play
    win_after: float          # mover's expected score after the played move
    win_loss: float
    cp_loss: int | None       # only when both sides of the comparison are centipawn scores
    accuracy: float
    classification: Classification
    flags: tuple[Flag, ...] = field(default=())
    phase: Phase = Phase.MIDDLEGAME

    @property
    def severity(self) -> int:
        return SEVERITY[self.classification]

    @property
    def needs_attention(self) -> bool:
        return self.severity >= 2 or bool(ATTENTION_FLAGS.intersection(self.flags))


def game_phase(board: chess.Board) -> Phase:
    """Heuristic phase detector (inspired by Lichess's Divider): piece count + move number."""
    pieces = minor_and_major_count(board)
    if pieces <= 6:
        return Phase.ENDGAME
    if board.fullmove_number <= 12 and pieces > 10:
        return Phase.OPENING
    return Phase.MIDDLEGAME


def _clamp(cp: int) -> int:
    return max(-CP_CLAMP, min(CP_CLAMP, cp))


def _at_least(current: Classification, floor: Classification) -> Classification:
    if current == Classification.FORCED:
        return current
    return floor if SEVERITY[floor] > SEVERITY[current] else current


def mate_lost_floor(remaining_cp: int) -> Classification:
    """Severity floor when a forced mate was available but the played move keeps only ``remaining_cp``."""
    if remaining_cp > 999:
        return Classification.INACCURACY
    if remaining_cp > 700:
        return Classification.MISTAKE
    return Classification.BLUNDER


def mate_allowed_floor(previous_cp: int) -> Classification:
    """Severity floor when the played move allows a forced mate; ``previous_cp`` = best-play value."""
    if previous_cp < -999:
        return Classification.INACCURACY
    if previous_cp < -700:
        return Classification.MISTAKE
    return Classification.BLUNDER


def classify_move(
    *,
    board_before: chess.Board,
    played: chess.Move,
    before: PositionEval,
    after: PositionEval,
    prev_opponent: PositionEval | None,
    thresholds: Thresholds,
    ply: int,
) -> MoveVerdict:
    """Classify one move.

    ``before``/``after`` are the evaluations of the positions before/after the move.
    ``prev_opponent`` is the position before the opponent's preceding move (ply - 2), used to
    detect missed opportunities. All evaluations are White-relative; perspective is applied here.
    """
    mover = board_before.turn
    played_uci = played.uci()
    best_line = before.lines[0] if before.lines else None
    best_eval = best_line.eval if best_line else before.eval
    best_uci = before.best_move

    matching = next((line for line in before.lines if line.pv and line.pv[0] == played_uci), None)
    if best_uci == played_uci:
        played_eval, source = best_eval, "best"
    elif matching is not None:
        played_eval, source = matching.eval, "multipv"  # same search, same depth → consistent
    else:
        played_eval, source = after.eval, "next_position"

    win_before = best_eval.win_percent(mover)
    win_after = played_eval.win_percent(mover)
    win_loss = 0.0 if source == "best" else max(0.0, win_before - win_after)

    cp_loss: int | None = None
    best_cp, played_cp = best_eval.pov_cp(mover), played_eval.pov_cp(mover)
    if best_cp is not None and played_cp is not None:
        cp_loss = 0 if source == "best" else max(0, _clamp(best_cp) - _clamp(played_cp))

    legal_count = board_before.legal_moves.count()
    if legal_count == 1:
        classification = Classification.FORCED
    elif source == "best":
        classification = Classification.BEST
    elif win_loss >= thresholds.blunder:
        classification = Classification.BLUNDER
    elif win_loss >= thresholds.mistake:
        classification = Classification.MISTAKE
    elif win_loss >= thresholds.inaccuracy:
        classification = Classification.INACCURACY
    elif win_loss < thresholds.excellent:
        classification = Classification.EXCELLENT
    else:
        classification = Classification.GOOD

    flags: list[Flag] = []
    if best_eval.mates_for(mover) and not played_eval.mates_for(mover):
        flags.append(Flag.MISSED_MATE)
        # Win % treats "+6" and "mate" as almost equal, so mate transitions get explicit floors
        # (same rule as Lichess's open-source advice logic): losing a forced mate is a blunder
        # unless the remaining advantage is still huge.
        remaining = played_eval.pov_cp(mover)
        if remaining is not None:
            classification = _at_least(classification, mate_lost_floor(remaining))
    if played_eval.mates_for(not mover) and not best_eval.mates_for(not mover):
        flags.append(Flag.ALLOWED_MATE)
        # Walking into a forced mate is a blunder unless the position was already hopeless.
        previous = best_eval.pov_cp(mover)
        if previous is not None:
            classification = _at_least(classification, mate_allowed_floor(previous))
    if len(before.lines) >= 2 and legal_count > 1:
        gap = win_before - before.lines[1].eval.win_percent(mover)
        if gap >= thresholds.critical_gap:
            flags.append(Flag.CRITICAL)
            if source == "best":
                flags.append(Flag.ONLY_MOVE)
            if win_before <= 55.0:
                flags.append(Flag.DEFENSIVE_RESOURCE)
    if abs(after.eval.win_percent(chess.WHITE) - before.eval.win_percent(chess.WHITE)) >= thresholds.swing:
        flags.append(Flag.SWING)
    if prev_opponent is not None:
        opportunity = win_before - prev_opponent.eval.win_percent(mover)
        if opportunity >= thresholds.inaccuracy and win_loss >= thresholds.inaccuracy:
            flags.append(Flag.MISSED_OPPORTUNITY)

    return MoveVerdict(
        ply=ply,
        color=mover,
        played_uci=played_uci,
        best_uci=best_uci,
        eval_before=best_eval,
        eval_after=played_eval,
        played_eval_source=source,
        win_before=round(win_before, 2),
        win_after=round(win_after, 2),
        win_loss=round(win_loss, 2),
        cp_loss=cp_loss,
        accuracy=round(move_accuracy(win_before, win_before - win_loss), 1),
        classification=classification,
        flags=tuple(flags),
        phase=game_phase(board_before),
    )


def summarize(verdicts: Sequence[MoveVerdict], *, key_moment_limit: int = 8) -> dict[str, Any]:
    """Per-side accuracy / ACPL / counts and the most instructive moments of the game."""
    summary: dict[str, Any] = {}
    for color in chess.COLORS:
        side = [v for v in verdicts if v.color == color]
        cp_losses = [v.cp_loss for v in side if v.cp_loss is not None]
        summary[color_name(color)] = {
            "moves": len(side),
            "accuracy": round(fmean(v.accuracy for v in side), 1) if side else None,
            "acpl": round(fmean(cp_losses)) if cp_losses else None,
            "acpl_sample": len(cp_losses),
            "counts": {c.value: sum(1 for v in side if v.classification == c) for c in Classification},
        }
    moments = sorted(
        (v for v in verdicts if v.needs_attention or Flag.ONLY_MOVE in v.flags),
        key=lambda v: (v.severity, v.win_loss, Flag.ONLY_MOVE in v.flags),
        reverse=True,
    )[:key_moment_limit]
    summary["key_moments"] = sorted(v.ply for v in moments)
    return summary

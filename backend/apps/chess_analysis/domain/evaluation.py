"""White-relative evaluations and expected-score math. Pure domain code (no Django).

Conventions (see docs/chess-evaluation-methodology.md):
* ``Evaluation`` is always stored from **White's** point of view.
* Exactly one of ``cp`` (centipawns) or ``mate`` (moves to mate) is set — mate scores are never
  converted into fake centipawn numbers.
* ``mate > 0``: White mates in ``mate``; ``mate < 0``: Black mates in ``-mate``;
  ``mate == 0``: the position *is* checkmate and ``winner`` says who delivered it.
* Perspective changes happen only through ``pov_cp`` / ``win_percent(color)``.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

import chess
import chess.engine

CP_CLAMP = 1000
_WIN_K = 0.00368208  # Lichess logistic fit (centipawns → expected score)


def win_percent_from_cp(cp: int) -> float:
    """Expected score (0–100) for the side whose centipawn advantage is ``cp``."""
    clamped = max(-CP_CLAMP, min(CP_CLAMP, cp))
    return 50.0 + 50.0 * (2.0 / (1.0 + math.exp(-_WIN_K * clamped)) - 1.0)


def move_accuracy(win_before: float, win_after: float) -> float:
    """Per-move accuracy (0–100) from the mover's expected-score drop (Lichess formula)."""
    drop = max(0.0, win_before - win_after)
    raw = 103.1668100711649 * math.exp(-0.04354415386753951 * drop) - 3.166924740191411
    return max(0.0, min(100.0, raw))


def color_name(color: chess.Color) -> str:
    return "white" if color == chess.WHITE else "black"


def parse_color(value: str | None) -> chess.Color | None:
    if value is None or value == "":
        return None
    if value not in ("white", "black"):
        raise ValueError(f"invalid color: {value!r}")
    return chess.WHITE if value == "white" else chess.BLACK


@dataclass(frozen=True, slots=True)
class Evaluation:
    cp: int | None = None
    mate: int | None = None
    winner: chess.Color | None = None

    def __post_init__(self) -> None:
        if (self.cp is None) == (self.mate is None):
            raise ValueError("Evaluation needs exactly one of cp or mate")
        if self.mate is None:
            if self.winner is not None:
                raise ValueError("winner is only meaningful for mate scores")
            return
        expected = None if self.mate == 0 else (chess.WHITE if self.mate > 0 else chess.BLACK)
        if expected is None:
            if self.winner is None:
                raise ValueError("mate == 0 (checkmate on board) requires a winner")
        elif self.winner is None:
            object.__setattr__(self, "winner", expected)
        elif self.winner != expected:
            raise ValueError("winner contradicts the sign of the mate score")

    # -- constructors -------------------------------------------------------------------------
    @classmethod
    def centipawns(cls, cp: int) -> Evaluation:
        return cls(cp=int(cp))

    @classmethod
    def mate_in(cls, moves: int) -> Evaluation:
        if moves == 0:
            raise ValueError("use Evaluation.checkmated() for a checkmate on the board")
        return cls(mate=int(moves))

    @classmethod
    def checkmated(cls, loser: chess.Color) -> Evaluation:
        return cls(mate=0, winner=not loser)

    @classmethod
    def from_pov_score(cls, score: chess.engine.PovScore) -> Evaluation:
        white = score.white()
        if white.is_mate():
            moves = white.mate()
            assert moves is not None
            if moves == 0:
                # python-chess: MateGiven (+0) = White has delivered mate; Mate(-0) = White is mated.
                winner = chess.WHITE if isinstance(white, chess.engine.MateGivenType) else chess.BLACK
                return cls(mate=0, winner=winner)
            return cls(mate=moves)
        cp = white.score()
        assert cp is not None
        return cls(cp=cp)

    # -- perspective helpers ------------------------------------------------------------------
    @property
    def is_mate(self) -> bool:
        return self.mate is not None

    def pov_cp(self, color: chess.Color) -> int | None:
        if self.cp is None:
            return None
        return self.cp if color == chess.WHITE else -self.cp

    def pov_mate(self, color: chess.Color) -> int | None:
        """Moves to mate from ``color``'s view: positive = color mates, negative = color is mated."""
        if self.mate is None:
            return None
        distance = abs(self.mate)
        return distance if self.winner == color else -distance

    def mates_for(self, color: chess.Color) -> bool:
        return self.mate is not None and self.winner == color

    def win_percent(self, color: chess.Color) -> float:
        if self.mate is not None:
            return 100.0 if self.winner == color else 0.0
        cp = self.pov_cp(color)
        assert cp is not None
        return win_percent_from_cp(cp)

    # -- serialisation ------------------------------------------------------------------------
    def to_dict(self) -> dict[str, Any]:
        return {
            "cp": self.cp,
            "mate": self.mate,
            "winner": color_name(self.winner) if self.winner is not None else None,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Evaluation:
        return cls.from_fields(data.get("cp"), data.get("mate"), data.get("winner"))

    @classmethod
    def from_fields(cls, cp: int | None, mate: int | None, winner: str | None) -> Evaluation:
        return cls(cp=cp, mate=mate, winner=parse_color(winner) if mate is not None else None)

    def format(self) -> str:
        """Human label from White's view: +1.25, -0.40, M3 (White mates), -M2, 1-0 / 0-1."""
        if self.mate is None:
            assert self.cp is not None
            return f"{self.cp / 100:+.2f}"
        if self.mate == 0:
            return "1-0" if self.winner == chess.WHITE else "0-1"
        return f"M{self.mate}" if self.mate > 0 else f"-M{-self.mate}"


def terminal_evaluation(board: chess.Board) -> tuple[Evaluation, str] | None:
    """Score positions that are over by rule, without consulting an engine."""
    if board.is_checkmate():
        return Evaluation.checkmated(board.turn), "checkmate"
    if board.is_stalemate():
        return Evaluation(cp=0), "stalemate"
    if board.is_insufficient_material():
        return Evaluation(cp=0), "insufficient_material"
    if board.is_seventyfive_moves():
        return Evaluation(cp=0), "seventyfive_moves"
    if board.is_fivefold_repetition():
        return Evaluation(cp=0), "fivefold_repetition"
    return None

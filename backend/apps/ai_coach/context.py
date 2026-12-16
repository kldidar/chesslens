"""Engine facts about one move, gathered from a completed analysis run.

This is the *only* information the coach (LLM or deterministic) may use. Everything here comes
from Stockfish output stored by the analysis pipeline and from python-chess.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from typing import Any

import chess

from apps.chess_analysis.domain.evaluation import Evaluation, parse_color
from apps.chess_analysis.domain.material import material_summary
from apps.chess_analysis.models import MoveAnalysis, PositionAnalysis

MAX_LINE_PLIES = 10
EXPLAINABLE_CLASSES = frozenset({"inaccuracy", "mistake", "blunder"})
EXPLAINABLE_FLAGS = frozenset({"missed_mate", "missed_opportunity", "allowed_mate"})


@dataclass(frozen=True)
class EngineLineInfo:
    """A principal variation. ``origin`` is "before" (from the position before the move,
    i.e. alternatives to the played move) or "after" (opponent's best reply line)."""

    origin: str
    rank: int
    evaluation: Evaluation
    san: list[str]

    def to_dict(self) -> dict[str, Any]:
        return {"rank": self.rank, "evaluation_white_relative": self.evaluation.format(), "moves": self.san}


@dataclass(frozen=True)
class MoveContext:
    ply: int
    move_label: str  # "15." or "15…"
    mover: chess.Color
    fen_before: str
    fen_after: str
    played_san: str
    played_uci: str
    best_san: str | None
    best_uci: str | None
    eval_before: Evaluation  # White-relative, best play from the position before the move
    eval_after: Evaluation  # White-relative, after the played move
    win_before: float  # mover's expected score, 0-100
    win_after: float
    win_loss: float
    classification: str
    flags: list[str]
    phase: str
    best_lines: list[EngineLineInfo]  # MultiPV from the position before the move
    reply_line: EngineLineInfo | None  # opponent's best line after the played move
    material_before: dict[str, Any]
    material_after: dict[str, Any]
    annotations: list[dict[str, Any]] = field(default_factory=list)
    terminal_after: str | None = None

    # -- derived ----------------------------------------------------------------------------------
    @property
    def mover_name(self) -> str:
        return "White" if self.mover == chess.WHITE else "Black"

    @property
    def opponent_name(self) -> str:
        return "Black" if self.mover == chess.WHITE else "White"

    @property
    def played_is_best(self) -> bool:
        return self.best_uci is None or self.best_uci == self.played_uci

    @property
    def is_explainable(self) -> bool:
        return self.classification in EXPLAINABLE_CLASSES or bool(EXPLAINABLE_FLAGS & set(self.flags))

    @property
    def principal_best_line(self) -> EngineLineInfo | None:
        return self.best_lines[0] if self.best_lines else None

    def all_lines(self) -> list[EngineLineInfo]:
        return [*self.best_lines, *([self.reply_line] if self.reply_line else [])]

    def evaluations(self) -> list[Evaluation]:
        return [self.eval_before, self.eval_after, *(line.evaluation for line in self.all_lines())]

    def to_prompt_dict(self) -> dict[str, Any]:
        """Facts passed to the LLM. Deliberately excludes player names and PGN headers."""
        return {
            "position_before_move_fen": self.fen_before,
            "side_to_move": self.mover_name,
            "move_number": self.move_label,
            "played_move": self.played_san,
            "engine_best_move": self.best_san,
            "played_move_was_engine_best": self.played_is_best,
            "evaluation_before_move_white_relative": self.eval_before.format(),
            "evaluation_after_move_white_relative": self.eval_after.format(),
            "mover_winning_chances_before_percent": round(self.win_before, 1),
            "mover_winning_chances_after_percent": round(self.win_after, 1),
            "mover_winning_chances_lost_percent": round(self.win_loss, 1),
            "classification": self.classification,
            "flags": self.flags,
            "game_phase": self.phase,
            "engine_lines_from_position_before_move": [line.to_dict() for line in self.best_lines],
            "opponent_best_line_after_played_move": self.reply_line.to_dict() if self.reply_line else None,
            "game_over_after_move": self.terminal_after,
            "material_before_move": self.material_before,
            "material_after_move": self.material_after,
            "tactical_annotations": self.annotations,
        }

    def fingerprint(self) -> str:
        """Stable hash of the facts; an explanation is reusable only for identical facts."""
        payload = json.dumps(self.to_prompt_dict(), sort_keys=True, ensure_ascii=True)
        return hashlib.sha256(payload.encode()).hexdigest()


def _lines(position: PositionAnalysis | None, origin: str) -> list[EngineLineInfo]:
    if position is None:
        return []
    return [
        EngineLineInfo(origin=origin, rank=pv.rank, evaluation=pv.evaluation, san=list(pv.moves_san[:MAX_LINE_PLIES]))
        for pv in position.lines.all()
        if pv.moves_san
    ]


def _move_label(board: chess.Board) -> str:
    return f"{board.fullmove_number}." if board.turn == chess.WHITE else f"{board.fullmove_number}…"


def build_move_context(move: MoveAnalysis) -> MoveContext:
    positions = {
        p.ply: p
        for p in PositionAnalysis.objects.filter(
            run_id=move.run_id, ply__in=[move.ply - 1, move.ply]
        ).prefetch_related("lines")
    }
    before = positions.get(move.ply - 1)
    after = positions.get(move.ply)
    fen_before = before.fen if before else move.game_move.game.initial_fen
    board = chess.Board(fen_before)
    mover = parse_color(move.color)
    if mover is None:
        mover = board.turn
    board_after = board.copy(stack=False)
    board_after.push_uci(move.played_uci)

    reply_lines = _lines(after, "after")
    annotations = [
        {"motif": a.motif, "line": a.line, "confidence": a.confidence, "description": a.description}
        for a in move.annotations.all()
    ]
    return MoveContext(
        ply=move.ply,
        move_label=_move_label(board),
        mover=mover,
        fen_before=fen_before,
        fen_after=board_after.fen(),
        played_san=move.played_san,
        played_uci=move.played_uci,
        best_san=move.best_san or None,
        best_uci=move.best_uci or None,
        eval_before=move.eval_before,
        eval_after=move.eval_after,
        win_before=move.win_before,
        win_after=move.win_after,
        win_loss=move.win_loss,
        classification=move.classification,
        flags=list(move.flags or []),
        phase=move.phase,
        best_lines=_lines(before, "before"),
        reply_line=reply_lines[0] if reply_lines else None,
        material_before=material_summary(board),
        material_after=material_summary(board_after),
        annotations=annotations,
        terminal_after=(after.terminal or None) if after else None,
    )

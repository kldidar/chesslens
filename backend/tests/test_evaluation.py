"""Evaluation representation, perspective handling and expected-score math."""

from __future__ import annotations

import chess
import chess.engine
import pytest

from apps.chess_analysis.domain.evaluation import (
    Evaluation,
    move_accuracy,
    terminal_evaluation,
    win_percent_from_cp,
)


def test_win_percent_is_symmetric_and_centered() -> None:
    assert win_percent_from_cp(0) == pytest.approx(50.0)
    for cp in (35, 150, 420, 999):
        assert win_percent_from_cp(cp) + win_percent_from_cp(-cp) == pytest.approx(100.0)
        assert win_percent_from_cp(cp) > 50.0


def test_win_percent_is_monotonic_and_clamped() -> None:
    values = [win_percent_from_cp(cp) for cp in range(-1200, 1201, 50)]
    assert values == sorted(values)
    assert win_percent_from_cp(5000) == win_percent_from_cp(1000)
    assert win_percent_from_cp(1000) < 100.0  # a centipawn score is never treated as a forced win


def test_perspective_conversion_for_centipawns() -> None:
    e = Evaluation(cp=120)
    assert e.pov_cp(chess.WHITE) == 120 and e.pov_cp(chess.BLACK) == -120
    assert e.win_percent(chess.WHITE) + e.win_percent(chess.BLACK) == pytest.approx(100.0)


def test_mate_scores_are_not_centipawns() -> None:
    white_mates = Evaluation(mate=3)
    assert white_mates.cp is None and white_mates.winner == chess.WHITE
    assert white_mates.win_percent(chess.WHITE) == 100.0
    assert white_mates.win_percent(chess.BLACK) == 0.0
    assert white_mates.pov_mate(chess.WHITE) == 3 and white_mates.pov_mate(chess.BLACK) == -3
    assert white_mates.pov_cp(chess.WHITE) is None
    black_mates = Evaluation(mate=-2)
    assert black_mates.mates_for(chess.BLACK) and not black_mates.mates_for(chess.WHITE)


def test_checkmate_on_board_keeps_the_winner() -> None:
    e = Evaluation.checkmated(chess.BLACK)
    assert e.mate == 0 and e.winner == chess.WHITE
    assert e.win_percent(chess.WHITE) == 100.0
    assert e.format() == "1-0"
    assert Evaluation.from_dict(e.to_dict()) == e


@pytest.mark.parametrize("kwargs", [{}, {"cp": 1, "mate": 1}, {"mate": 0}, {"cp": 5, "winner": chess.WHITE},
                                    {"mate": 2, "winner": chess.BLACK}])
def test_invalid_evaluations_are_rejected(kwargs: dict) -> None:  # type: ignore[type-arg]
    with pytest.raises(ValueError):
        Evaluation(**kwargs)


def test_from_pov_score_converts_to_white_relative() -> None:
    assert Evaluation.from_pov_score(chess.engine.PovScore(chess.engine.Cp(50), chess.BLACK)).cp == -50
    assert Evaluation.from_pov_score(chess.engine.PovScore(chess.engine.Mate(2), chess.BLACK)).mate == -2
    given = Evaluation.from_pov_score(chess.engine.PovScore(chess.engine.MateGiven, chess.WHITE))
    assert given.mate == 0 and given.winner == chess.WHITE
    mated = Evaluation.from_pov_score(chess.engine.PovScore(chess.engine.Mate(-0), chess.WHITE))
    assert mated.mate == 0 and mated.winner == chess.BLACK


def test_format_labels() -> None:
    assert Evaluation(cp=53).format() == "+0.53"
    assert Evaluation(cp=-140).format() == "-1.40"
    assert Evaluation(mate=3).format() == "M3"
    assert Evaluation(mate=-2).format() == "-M2"


def test_move_accuracy_bounds() -> None:
    assert move_accuracy(60, 60) == pytest.approx(100.0, abs=0.01)
    assert move_accuracy(60, 70) == pytest.approx(100.0, abs=0.01)  # improvements are not penalised
    assert move_accuracy(80, 10) < 10
    assert move_accuracy(50, 40) > move_accuracy(50, 30) > move_accuracy(50, 20)


def test_terminal_positions() -> None:
    mate = chess.Board("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3")  # fool's mate
    evaluation, reason = terminal_evaluation(mate)  # type: ignore[misc]
    assert reason == "checkmate" and evaluation.winner == chess.BLACK
    stalemate = chess.Board("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")
    assert terminal_evaluation(stalemate) == (Evaluation(cp=0), "stalemate")
    assert terminal_evaluation(chess.Board("8/8/4k3/8/8/4K3/8/8 w - - 0 1"))[1] == "insufficient_material"  # type: ignore[index]
    assert terminal_evaluation(chess.Board()) is None

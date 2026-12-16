"""Move classification: perspective, centipawn loss, mate handling, flags, thresholds."""

from __future__ import annotations

import chess
import pytest

from apps.chess_analysis.domain.classification import (
    Classification,
    EngineLine,
    Flag,
    Phase,
    PositionEval,
    Thresholds,
    classify_move,
    game_phase,
    summarize,
)
from apps.chess_analysis.domain.evaluation import Evaluation

T = Thresholds()


def pe(*lines: tuple[Evaluation, tuple[str, ...]]) -> PositionEval:
    built = tuple(EngineLine(eval=e, pv=pv, depth=12) for e, pv in lines)
    return PositionEval(eval=built[0].eval, lines=built)


def classify(fen: str, played: str, before: PositionEval, after: PositionEval,
             prev: PositionEval | None = None, thresholds: Thresholds = T):  # type: ignore[no-untyped-def]
    board = chess.Board(fen)
    return classify_move(board_before=board, played=chess.Move.from_uci(played), before=before, after=after,
                         prev_opponent=prev, thresholds=thresholds, ply=2)


AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"


def test_black_move_uses_black_perspective() -> None:
    """Regression guard: +250 (White-relative) after a Black move is BAD for Black."""
    before = pe((Evaluation(cp=30), ("e7e5",)))
    after = pe((Evaluation(cp=250), ("d2d4",)))
    v = classify(AFTER_E4, "g7g5", before, after)
    assert v.color == chess.BLACK
    assert v.cp_loss == 220
    assert v.win_before == pytest.approx(47.24, abs=0.05)
    assert v.win_after == pytest.approx(28.49, abs=0.05)
    assert v.classification == Classification.INACCURACY
    assert v.played_eval_source == "next_position"


def test_black_move_that_improves_black_is_not_penalised() -> None:
    before = pe((Evaluation(cp=30), ("e7e5",)))
    after = pe((Evaluation(cp=-20), ("d2d4",)))  # better for Black than the engine's best (search noise)
    v = classify(AFTER_E4, "c7c5", before, after)
    assert v.win_loss == 0 and v.cp_loss == 0
    assert v.classification == Classification.EXCELLENT


def test_white_blunder() -> None:
    before = pe((Evaluation(cp=50), ("g1f3",)))
    after = pe((Evaluation(cp=-400), ("d8h4",)))
    v = classify(chess.STARTING_FEN, "f2f3", before, after)
    assert v.classification == Classification.BLUNDER
    assert v.cp_loss == 450
    assert Flag.SWING in v.flags


def test_played_best_move_is_best_even_if_next_eval_differs() -> None:
    before = pe((Evaluation(cp=40), ("e2e4", "e7e5")), (Evaluation(cp=20), ("d2d4",)))
    after = pe((Evaluation(cp=-15), ("e7e5",)))  # deeper/shallower search noise
    v = classify(chess.STARTING_FEN, "e2e4", before, after)
    assert v.classification == Classification.BEST and v.win_loss == 0 and v.cp_loss == 0


def test_played_move_found_in_multipv_uses_same_search() -> None:
    before = pe((Evaluation(cp=40), ("e2e4",)), (Evaluation(cp=-180), ("g2g4",)))
    after = pe((Evaluation(cp=10), ("e7e5",)))  # would understate the loss
    v = classify(chess.STARTING_FEN, "g2g4", before, after)
    assert v.played_eval_source == "multipv"
    assert v.cp_loss == 220
    assert v.classification in (Classification.MISTAKE, Classification.INACCURACY)


def test_missed_mate_has_no_centipawn_loss() -> None:
    fen = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1"
    before = pe((Evaluation(mate=1), ("d1d8",)))
    after = pe((Evaluation(cp=600), ("g8f8",)))
    v = classify(fen, "g2g3", before, after)
    assert Flag.MISSED_MATE in v.flags
    assert v.cp_loss is None
    assert v.win_before == 100.0
    assert v.classification == Classification.BLUNDER  # losing a mate-in-1 while only +6 remains


def test_missed_mate_with_huge_remaining_advantage_is_only_inaccuracy() -> None:
    fen = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1"
    v = classify(fen, "g2g3", pe((Evaluation(mate=1), ("d1d8",))), pe((Evaluation(cp=1500), ("g8f8",))))
    assert v.classification == Classification.INACCURACY and Flag.MISSED_MATE in v.flags


def test_allowing_mate_in_lost_position_is_graded_by_how_lost_it_was() -> None:
    mate = pe((Evaluation(mate=-1), ("d8h4",)))
    hopeless = classify(chess.STARTING_FEN, "f2f3", pe((Evaluation(cp=-1200), ("g1f3",))), mate)
    bad = classify(chess.STARTING_FEN, "f2f3", pe((Evaluation(cp=-800), ("g1f3",))), mate)
    worse = classify(chess.STARTING_FEN, "f2f3", pe((Evaluation(cp=-400), ("g1f3",))), mate)
    assert (hopeless.classification, bad.classification, worse.classification) == (
        Classification.INACCURACY, Classification.MISTAKE, Classification.BLUNDER)


def test_allowed_mate_is_blunder_from_equal_position() -> None:
    before = pe((Evaluation(cp=0), ("g1f3",)))
    after = pe((Evaluation(mate=-1), ("d8h4",)))
    v = classify(chess.STARTING_FEN, "f2f3", before, after)
    assert Flag.ALLOWED_MATE in v.flags
    assert v.classification == Classification.BLUNDER
    assert v.win_after == 0.0


def test_lost_position_getting_mated_faster_is_not_a_blunder() -> None:
    before = pe((Evaluation(mate=-6), ("g1f3",)))
    after = pe((Evaluation(mate=-2), ("d8h4",)))
    v = classify(chess.STARTING_FEN, "f2f3", before, after)
    assert v.win_loss == 0
    assert Flag.ALLOWED_MATE not in v.flags  # the mate was already unavoidable


def test_forced_move() -> None:
    fen = "k7/8/8/8/8/8/1q6/K7 w - - 0 1"  # only Kxb2
    before = pe((Evaluation(cp=0), ("a1b2",)))
    after = pe((Evaluation(cp=0), ("a8b7",)))
    assert classify(fen, "a1b2", before, after).classification == Classification.FORCED


def test_critical_position_only_move_and_defence() -> None:
    before = pe((Evaluation(cp=0), ("e2e4",)), (Evaluation(cp=-350), ("d2d4",)))
    after = pe((Evaluation(cp=0), ("e7e5",)))
    v = classify(chess.STARTING_FEN, "e2e4", before, after)
    assert {Flag.CRITICAL, Flag.ONLY_MOVE, Flag.DEFENSIVE_RESOURCE} <= set(v.flags)


def test_missed_opportunity_after_opponent_error() -> None:
    prev = pe((Evaluation(cp=0), ("e7e5",)))           # before Black's previous move: equal
    before = pe((Evaluation(cp=500), ("d1h5",)))      # Black erred: White could win
    after = pe((Evaluation(cp=10), ("e7e5",)))        # White let it go
    v = classify(chess.STARTING_FEN, "a2a3", before, after, prev)
    assert Flag.MISSED_OPPORTUNITY in v.flags
    assert v.classification == Classification.BLUNDER


def test_thresholds_are_configurable() -> None:
    before = pe((Evaluation(cp=30), ("e7e5",)))
    after = pe((Evaluation(cp=250), ("d2d4",)))
    strict = Thresholds(inaccuracy=5, mistake=8, blunder=15)
    assert classify(AFTER_E4, "g7g5", before, after, thresholds=strict).classification == Classification.BLUNDER
    with pytest.raises(ValueError):
        Thresholds.from_mapping({"inaccuracy": 30, "mistake": 20})


def test_game_phase_heuristic() -> None:
    assert game_phase(chess.Board()) == Phase.OPENING
    assert game_phase(chess.Board("4k3/8/8/8/8/8/4R3/4K3 w - - 0 40")) == Phase.ENDGAME
    middlegame = chess.Board("r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 15")
    assert game_phase(middlegame) == Phase.MIDDLEGAME


def test_summary_accuracy_and_acpl_exclude_mate_moves() -> None:
    good = classify(chess.STARTING_FEN, "e2e4", pe((Evaluation(cp=40), ("e2e4",))), pe((Evaluation(cp=40), ("e7e5",))))
    bad = classify(chess.STARTING_FEN, "f2f3", pe((Evaluation(cp=0), ("g1f3",))), pe((Evaluation(mate=-1), ("d8h4",))))
    summary = summarize([good, bad])
    white = summary["white"]
    assert white["moves"] == 2
    assert white["acpl"] == 0 and white["acpl_sample"] == 1  # mate move excluded from ACPL
    assert white["counts"]["blunder"] == 1 and white["counts"]["best"] == 1
    assert summary["black"]["accuracy"] is None
    assert summary["key_moments"] == [bad.ply]

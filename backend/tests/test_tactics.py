"""Tactical motif heuristics on hand-built positions with engine-like lines."""

from __future__ import annotations

import chess

from apps.chess_analysis.domain.tactics import detect_tactics, material_swing


def mv(*ucis: str) -> list[chess.Move]:
    return [chess.Move.from_uci(u) for u in ucis]


def motifs(annotations) -> dict[tuple[str, str], str]:  # type: ignore[no-untyped-def]
    return {(a.motif, a.line): a.confidence for a in annotations}


def test_knight_fork_in_best_line_is_engine_confirmed() -> None:
    board = chess.Board("r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1")
    found = detect_tactics(board_before=board, played=chess.Move.from_uci("e1e2"),
                           best_pv=mv("b5c7", "e8d7", "c7a8"), refutation_pv=[],
                           best_mate_for_mover=None, allowed_mate_in=None, include_best_line=True)
    result = motifs(found)
    assert result[("fork", "best")] == "engine_confirmed"
    assert result[("material_gain", "best")] == "engine_confirmed"
    fork = next(a for a in found if a.motif == "fork")
    assert set(fork.squares) == {"c7", "e8", "a8"}


def test_hanging_piece_and_material_loss_in_played_line() -> None:
    board = chess.Board("6k1/8/8/8/1n6/8/8/R5K1 b - - 0 1")
    found = detect_tactics(board_before=board, played=chess.Move.from_uci("b4a2"), best_pv=mv("g8f7"),
                           refutation_pv=mv("a1a2", "g8f7"), best_mate_for_mover=None, allowed_mate_in=None,
                           include_best_line=True)
    result = motifs(found)
    assert result[("hanging_piece", "played")] == "engine_confirmed"
    assert result[("material_loss", "played")] == "engine_confirmed"
    hanging = next(a for a in found if a.motif == "hanging_piece")
    assert "knight on a2" in hanging.description


def test_absolute_pin_is_heuristic_without_material_gain() -> None:
    board = chess.Board("4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1")
    found = detect_tactics(board_before=board, played=chess.Move.from_uci("e1d1"), best_pv=mv("f1b5"),
                           refutation_pv=[], best_mate_for_mover=None, allowed_mate_in=None, include_best_line=True)
    assert motifs(found)[("pin", "best")] == "heuristic"


def test_skewer_king_and_queen() -> None:
    board = chess.Board("3q4/8/8/8/3k4/8/8/K6R w - - 0 1")
    found = detect_tactics(board_before=board, played=chess.Move.from_uci("a1b1"), best_pv=mv("h1d1"),
                           refutation_pv=[], best_mate_for_mover=None, allowed_mate_in=None, include_best_line=True)
    skewer = next(a for a in found if a.motif == "skewer")
    assert skewer.squares == ("d1", "d4", "d8")


def test_discovered_check() -> None:
    board = chess.Board("4k3/8/8/8/4N3/8/8/K3R3 w - - 0 1")
    found = detect_tactics(board_before=board, played=chess.Move.from_uci("a1b1"), best_pv=mv("e4c5"),
                           refutation_pv=[], best_mate_for_mover=None, allowed_mate_in=None, include_best_line=True)
    discovered = next(a for a in found if a.motif == "discovered_attack")
    assert "check" in discovered.description


def test_back_rank_mate_and_missed_mate() -> None:
    board = chess.Board("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1")
    found = detect_tactics(board_before=board, played=chess.Move.from_uci("g2g3"), best_pv=mv("d1d8"),
                           refutation_pv=[], best_mate_for_mover=1, allowed_mate_in=None, include_best_line=True)
    result = motifs(found)
    assert result[("back_rank", "best")] == "engine_confirmed"
    assert result[("missed_mate", "best")] == "engine_confirmed"


def test_allowed_mate_annotation() -> None:
    board = chess.Board()
    board.push_uci("f2f3")
    board.push_uci("e7e5")
    found = detect_tactics(board_before=board, played=chess.Move.from_uci("g2g4"), best_pv=mv("e2e4"),
                           refutation_pv=mv("d8h4"), best_mate_for_mover=None, allowed_mate_in=1,
                           include_best_line=True)
    assert motifs(found)[("allowed_mate", "played")] == "engine_confirmed"


def test_material_swing_is_conservative_over_exchanges() -> None:
    board = chess.Board("r1bqkb1r/pppp1ppp/2n2n2/4p1B1/4P3/2N5/PPPP1PPP/R2QKBNR w KQkq - 4 4")
    assert material_swing(board, mv("g5f6", "d8f6"), chess.WHITE) == 0
    # cut in the middle of the exchange (…Qxf6 is available) → never over-states the gain
    assert material_swing(board, mv("g5f6"), chess.WHITE) == 0
    # a capture that cannot be recaptured is counted
    assert material_swing(chess.Board("r3k3/2N5/8/8/8/8/8/4K3 w - - 0 1"), mv("c7a8"), chess.WHITE) == 5
    assert material_swing(board, mv("g5f6", "d8f6", "c3d5"), chess.WHITE) == 0


def test_illegal_engine_line_is_ignored_safely() -> None:
    board = chess.Board()
    found = detect_tactics(board_before=board, played=chess.Move.from_uci("e2e4"), best_pv=mv("e7e5"),
                           refutation_pv=mv("a1a8"), best_mate_for_mover=None, allowed_mate_in=None,
                           include_best_line=True)
    assert found == []

"""PGN parsing and legal-move reconstruction (python-chess is the rules authority)."""

from __future__ import annotations

import chess
import pytest

from apps.games.normalise import game_tags
from apps.games.pgn import PgnDecodeError, decode_pgn_bytes, parse_pgn
from tests import pgn_fixtures as fx


def parse_one(text: str):  # type: ignore[no-untyped-def]
    result = parse_pgn(text, max_games=50, max_plies=600)
    assert len(result.games) == 1
    return result.games[0]


def test_single_game_headers_moves_and_checkmate() -> None:
    game = parse_one(fx.SHILLING_TRAP)
    assert game.is_valid
    tags = game_tags(game.headers)
    assert tags.white == "Alice" and tags.black_elo == 1500
    assert game.result == "0-1"
    assert len(game.moves) == 14
    assert game.moves[0].san == "e4" and game.moves[0].uci == "e2e4"
    assert game.moves[-1].san == "Nf3#"
    assert game.final_status == "checkmate"
    assert chess.Board(game.moves[-1].fen_after).is_checkmate()
    assert game.has_clock and game.moves[0].clock_seconds == 300
    assert str(tags.played_on) == "2024-03-09"
    assert "[%clk" not in game.normalized_pgn  # clocks are stored per move, not in the stored copy


def test_multiple_games_with_invalid_and_unsupported_entries() -> None:
    result = parse_pgn(fx.MULTI, max_games=50, max_plies=600)
    assert [g.index for g in result.games] == [0, 1, 2, 3]
    trap, broken, fischer, opera = result.games
    assert trap.is_valid and opera.is_valid
    assert not broken.is_valid
    error = next(i for i in broken.issues if i.severity == "error")
    assert "5." in error.message and "Ke3" in error.message and "not a legal move" in error.message
    assert error.ply == 9
    assert not fischer.is_valid
    assert "not supported" in fischer.issues[0].message


def test_en_passant_reconstruction() -> None:
    game = parse_one(fx.EN_PASSANT)
    move = game.moves[0]
    assert move.uci == "e5f6" and move.san == "exf6"
    board = chess.Board(move.fen_after)
    assert board.piece_at(chess.F5) is None  # captured pawn removed
    assert board.piece_at(chess.F6) == chess.Piece(chess.PAWN, chess.WHITE)


def test_castling_both_sides() -> None:
    game = parse_one(fx.CASTLING)
    assert [m.uci for m in game.moves[:2]] == ["e1g1", "e8c8"]
    board = chess.Board(game.moves[1].fen_after)
    assert board.piece_at(chess.G1) == chess.Piece(chess.KING, chess.WHITE)
    assert board.piece_at(chess.F1) == chess.Piece(chess.ROOK, chess.WHITE)
    assert board.piece_at(chess.C8) == chess.Piece(chess.KING, chess.BLACK)
    assert board.piece_at(chess.D8) == chess.Piece(chess.ROOK, chess.BLACK)


def test_underpromotion() -> None:
    game = parse_one(fx.UNDERPROMOTION)
    assert game.moves[0].uci == "a7a8n" and game.moves[0].san == "a8=N"
    assert chess.Board(game.moves[0].fen_after).piece_at(chess.A8) == chess.Piece(chess.KNIGHT, chess.WHITE)


def test_stalemate_and_threefold_detection() -> None:
    assert parse_one(fx.LOYD_STALEMATE).final_status == "stalemate"
    assert parse_one(fx.THREEFOLD).final_status == "threefold_repetition"


def test_insufficient_material_final_status() -> None:
    # 1...Kxb2 would be illegal (the king on a1 guards b2); after 1.Bxb2+ neither side can mate.
    pgn = '[SetUp "1"]\n[FEN "8/8/8/8/8/2k5/1r6/K1B5 w - - 0 1"]\n[Result "1/2-1/2"]\n\n1. Bxb2+ 1/2-1/2'
    game = parse_one(pgn)
    assert game.is_valid and game.final_status == "insufficient_material"


def test_warnings_for_unfinished_and_inconsistent_results() -> None:
    unfinished = parse_one('[White "a"]\n[Black "b"]\n[Result "*"]\n\n1. e4 e5 *')
    assert unfinished.is_valid
    assert any("no final result" in i.message for i in unfinished.issues)
    wrong = parse_one(fx.SHILLING_TRAP.replace('[Result "0-1"]', '[Result "1-0"]').replace("Nf3# {[%clk 0:04:30]} 0-1", "Nf3# 1-0"))
    assert any("checkmate" in i.message for i in wrong.issues)


def test_variations_are_ignored_with_warning() -> None:
    game = parse_one('[White "a"]\n[Black "b"]\n\n1. e4 (1. d4 d5) e5 2. Nf3 *')
    assert [m.san for m in game.moves] == ["e4", "e5", "Nf3"]
    assert any(i.code == "variations_ignored" and i.params == {"count": 1} for i in game.issues)


def test_game_without_moves_is_invalid() -> None:
    game = parse_one('[Event "Empty"]\n[White "a"]\n[Black "b"]\n[Result "*"]\n\n*')
    assert not game.is_valid
    assert "no moves" in game.issues[0].message


def test_garbage_text_is_reported_not_crashing() -> None:
    result = parse_pgn("hello this is not chess", max_games=5, max_plies=600)
    assert all(not g.is_valid for g in result.games)
    assert parse_pgn("", max_games=5, max_plies=600).games == []


def test_max_games_and_max_plies_limits() -> None:
    many = "\n\n".join([fx.OPERA_GAME] * 4)
    result = parse_pgn(many, max_games=2, max_plies=600)
    assert len(result.games) == 2 and result.truncated
    long = parse_pgn(fx.OPERA_GAME, max_games=1, max_plies=10).games[0]
    assert not long.is_valid and "longer than" in long.issues[0].message


def test_invalid_fen_header() -> None:
    game = parse_one('[SetUp "1"]\n[FEN "8/8/8/8/8/8/8/8 w - - 0 1"]\n\n1. e4 *')
    assert not game.is_valid


def test_decode_rejects_binary_and_accepts_legacy_encodings() -> None:
    with pytest.raises(PgnDecodeError):
        decode_pgn_bytes(b"\x89PNG\r\n\x1a\n\x00\x00")
    text = decode_pgn_bytes('[White "Müller"]\r\n\r\n1. e4 *'.encode("cp1252"))
    assert "Müller" in text and "\r" not in text
    assert decode_pgn_bytes("﻿[White \"x\"]".encode()).startswith("[White")

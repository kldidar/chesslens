"""Material counting (conventional 1/3/3/5/9 values)."""

from __future__ import annotations

import chess

PIECE_VALUES: dict[chess.PieceType, int] = {
    chess.PAWN: 1,
    chess.KNIGHT: 3,
    chess.BISHOP: 3,
    chess.ROOK: 5,
    chess.QUEEN: 9,
    chess.KING: 0,
}
_SYMBOLS = {chess.QUEEN: "Q", chess.ROOK: "R", chess.BISHOP: "B", chess.KNIGHT: "N", chess.PAWN: "P"}


def material(board: chess.Board, color: chess.Color) -> int:
    return sum(len(board.pieces(pt, color)) * value for pt, value in PIECE_VALUES.items())


def material_balance(board: chess.Board) -> int:
    """White material minus Black material."""
    return material(board, chess.WHITE) - material(board, chess.BLACK)


def minor_and_major_count(board: chess.Board) -> int:
    return sum(len(board.pieces(pt, c)) for pt in (chess.KNIGHT, chess.BISHOP, chess.ROOK, chess.QUEEN)
               for c in chess.COLORS)


def material_summary(board: chess.Board) -> dict[str, object]:
    def pieces(color: chess.Color) -> dict[str, int]:
        return {sym: len(board.pieces(pt, color)) for pt, sym in _SYMBOLS.items()}

    return {
        "white": material(board, chess.WHITE),
        "black": material(board, chess.BLACK),
        "balance": material_balance(board),
        "white_pieces": pieces(chess.WHITE),
        "black_pieces": pieces(chess.BLACK),
    }

"""Heuristic tactical-motif detection on concrete engine lines.

Every detector inspects positions reached by *legal engine moves* on a python-chess board;
nothing here invents moves. Confidence levels are explicit:

* ``engine_confirmed`` — the motif is backed by the engine's own line (a forced mate or a
  material gain of ≥ 2 points that actually happens in the principal variation).
* ``heuristic``        — the geometric pattern is present (e.g. a piece now attacks two targets),
  but the engine line does not by itself prove that it wins anything.

Not detected (documented limitation): overloaded defenders, deflection, decoys, zwischenzug,
quiet-move combinations, and positional themes.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any, Literal

import chess

from .material import PIECE_VALUES, material_balance

LineKind = Literal["played", "best"]
Confidence = Literal["engine_confirmed", "heuristic"]
COLOR_NAME = {chess.WHITE: "White", chess.BLACK: "Black"}
KING_VALUE = 100
CONFIRM_MATERIAL = 2
MAX_ANNOTATIONS = 6
_PRIORITY = ["allowed_mate", "missed_mate", "back_rank", "fork", "double_attack", "discovered_attack",
             "skewer", "pin", "hanging_piece", "material_loss", "material_gain", "king_exposure"]


@dataclass(frozen=True)
class Annotation:
    motif: str
    line: LineKind
    confidence: Confidence
    description: str
    squares: tuple[str, ...] = ()
    arrows: tuple[tuple[str, str], ...] = ()
    evidence: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "motif": self.motif, "line": self.line, "confidence": self.confidence,
            "description": self.description, "squares": list(self.squares),
            "arrows": [list(a) for a in self.arrows], "evidence": self.evidence,
        }


def _value(piece: chess.Piece) -> int:
    return KING_VALUE if piece.piece_type == chess.KING else PIECE_VALUES[piece.piece_type]


def _name(piece: chess.Piece) -> str:
    return chess.piece_name(piece.piece_type)


def _sq(square: chess.Square) -> str:
    return chess.square_name(square)


def _legal_prefix(board: chess.Board, pv: Sequence[chess.Move], limit: int) -> list[chess.Move]:
    probe = board.copy(stack=False)
    moves: list[chess.Move] = []
    for move in pv[:limit]:
        if not probe.is_legal(move):
            break
        probe.push(move)
        moves.append(move)
    return moves


def material_swing(board: chess.Board, pv: Sequence[chess.Move], perspective: chess.Color, max_plies: int = 8) -> int:
    """Material change for ``perspective`` along an engine line.

    Conservative: the result is the *worse* of the last two plies, so a line that is cut
    in the middle of an exchange never over-states the gain.
    """
    sign = 1 if perspective == chess.WHITE else -1
    probe = board.copy(stack=False)
    start = material_balance(probe) * sign
    deltas: list[int] = [0]
    last_was_capture = False
    last_square: chess.Square | None = None
    for move in _legal_prefix(board, pv, max_plies):
        last_was_capture = probe.is_capture(move)
        last_square = move.to_square
        probe.push(move)
        deltas.append(material_balance(probe) * sign - start)
    # If the line stops right after a capture that can be recaptured, the exchange is unfinished:
    # take the worse of the last two values instead of trusting the half-finished trade.
    if last_was_capture and last_square is not None and probe.is_attacked_by(probe.turn, last_square):
        return min(deltas[-2], deltas[-1])
    return deltas[-1]


def _ends_in_mate(board: chess.Board, pv: Sequence[chess.Move]) -> chess.Board | None:
    probe = board.copy(stack=False)
    for move in _legal_prefix(board, pv, 40):
        probe.push(move)
    return probe if probe.is_checkmate() else None


def _undefended(board: chess.Board, square: chess.Square, owner: chess.Color) -> bool:
    return not board.attackers(owner, square)


# --- individual detectors (operate on the position *before* ``move``; attacker = side to move) ---

def _detect_capture(board: chess.Board, move: chess.Move) -> tuple[chess.Square, chess.Piece, bool] | None:
    """A capture of a piece that was undefended or worth more than the capturing piece."""
    if not board.is_capture(move) or board.is_en_passant(move):
        return None
    victim = board.piece_at(move.to_square)
    attacker = board.piece_at(move.from_square)
    if victim is None or attacker is None or (victim.piece_type == chess.PAWN and attacker.piece_type == chess.PAWN):
        return None
    undefended = _undefended(board, move.to_square, victim.color)
    if undefended or _value(victim) > _value(attacker):
        return move.to_square, victim, undefended
    return None


def _detect_fork(board: chess.Board, move: chess.Move) -> tuple[chess.Square, list[chess.Square]] | None:
    piece = board.piece_at(move.from_square)
    if piece is None:
        return None
    after = board.copy(stack=False)
    after.push(move)
    defender = not piece.color
    targets: list[chess.Square] = []
    for square in after.attacks(move.to_square):
        victim = after.piece_at(square)
        if victim is None or victim.color != defender:
            continue
        if victim.piece_type == chess.KING or (PIECE_VALUES[victim.piece_type] >= 3 and (
            _value(victim) > _value(piece) or _undefended(after, square, defender)
        )):
            targets.append(square)
    if len(targets) >= 2 and any(after.piece_at(t) and after.piece_at(t).piece_type != chess.KING for t in targets):  # type: ignore[union-attr]
        return move.to_square, targets
    return None


def _detect_pin(board: chess.Board, move: chess.Move) -> tuple[chess.Square, chess.Square] | None:
    piece = board.piece_at(move.from_square)
    if piece is None or piece.piece_type not in (chess.BISHOP, chess.ROOK, chess.QUEEN):
        return None
    defender = not piece.color
    after = board.copy(stack=False)
    after.push(move)
    for square in chess.SquareSet(after.occupied_co[defender]):
        victim = after.piece_at(square)
        if victim is None or victim.piece_type in (chess.KING, chess.PAWN):
            continue
        newly_pinned = after.is_pinned(defender, square) and not board.is_pinned(defender, square)
        if newly_pinned and move.to_square in after.pin(defender, square):
            return move.to_square, square
    return None


def _sign(value: int) -> int:
    return (value > 0) - (value < 0)


def _detect_skewer(board: chess.Board, move: chess.Move) -> tuple[chess.Square, chess.Square, chess.Square] | None:
    piece = board.piece_at(move.from_square)
    if piece is None or piece.piece_type not in (chess.BISHOP, chess.ROOK, chess.QUEEN):
        return None
    after = board.copy(stack=False)
    after.push(move)
    origin = move.to_square
    if after.is_attacked_by(not piece.color, origin):
        return None  # the "skewering" piece can simply be taken — not a skewer
    for front in after.attacks(origin):
        front_piece = after.piece_at(front)
        if front_piece is None or front_piece.color == piece.color or _value(front_piece) < 5:
            continue
        df = _sign(chess.square_file(front) - chess.square_file(origin))
        dr = _sign(chess.square_rank(front) - chess.square_rank(origin))
        f, r = chess.square_file(front) + df, chess.square_rank(front) + dr
        while 0 <= f < 8 and 0 <= r < 8:
            behind = chess.square(f, r)
            behind_piece = after.piece_at(behind)
            if behind_piece is not None:
                if (behind_piece.color != piece.color and PIECE_VALUES[behind_piece.piece_type] >= 3
                        and _value(behind_piece) < _value(front_piece)):
                    return origin, front, behind
                break
            f, r = f + df, r + dr
    return None


def _detect_discovered(board: chess.Board, move: chess.Move) -> tuple[chess.Square, chess.Square] | None:
    mover = board.turn
    after = board.copy(stack=False)
    after.push(move)
    for slider in chess.SquareSet(board.occupied_co[mover]):
        if slider == move.from_square:
            continue
        piece = board.piece_at(slider)
        if piece is None or piece.piece_type not in (chess.BISHOP, chess.ROOK, chess.QUEEN):
            continue
        newly = after.attacks(slider) & ~board.attacks(slider)
        for target in newly:
            victim = after.piece_at(target)
            if victim is None or victim.color == mover:
                continue
            if (victim.piece_type == chess.KING or PIECE_VALUES[victim.piece_type] >= 3) and \
                    move.from_square in chess.SquareSet(chess.between(slider, target)):
                return slider, target
    return None


def _detect_back_rank(mated: chess.Board) -> tuple[chess.Square, chess.Square] | None:
    loser = mated.turn
    king = mated.king(loser)
    if king is None:
        return None
    back = 0 if loser == chess.WHITE else 7
    if chess.square_rank(king) != back:
        return None
    for checker in mated.checkers():
        piece = mated.piece_at(checker)
        if piece and piece.piece_type in (chess.ROOK, chess.QUEEN) and chess.square_rank(checker) == back:
            forward = back + (1 if loser == chess.WHITE else -1)
            blockers = sum(
                1 for f in range(max(0, chess.square_file(king) - 1), min(7, chess.square_file(king) + 1) + 1)
                if (p := mated.piece_at(chess.square(f, forward))) is not None and p.color == loser
            )
            if blockers >= 2:
                return checker, king
    return None


def _describe_attack_line(board: chess.Board, pv: Sequence[chess.Move], line: LineKind,
                          gain: int, out: list[Annotation]) -> None:
    """Run geometric detectors on the first move of ``pv`` (played by the side to move)."""
    if not pv or not board.is_legal(pv[0]):
        return
    first = pv[0]
    attacker = board.turn
    san = board.san(first)
    confidence: Confidence = "engine_confirmed" if gain >= CONFIRM_MATERIAL else "heuristic"
    who = COLOR_NAME[attacker]
    victim_side = COLOR_NAME[not attacker]
    piece = board.piece_at(first.from_square)

    capture = _detect_capture(board, first)
    if capture:
        square, victim, undefended = capture
        state = "undefended" if undefended else "worth more than the capturing piece"
        text = (f"{victim_side}'s {_name(victim)} on {_sq(square)} was {state}; {san} wins it."
                if line == "best" else
                f"{victim_side}'s {_name(victim)} on {_sq(square)} is left {state}: {who} replies {san}.")
        out.append(Annotation("hanging_piece", line, confidence, text, (_sq(square),),
                              ((_sq(first.from_square), _sq(square)),), {"move": san}))

    fork = _detect_fork(board, first)
    if fork and piece:
        origin, targets = fork
        motif = "fork" if piece.piece_type in (chess.KNIGHT, chess.PAWN, chess.KING) else "double_attack"
        after = board.copy(stack=False)
        after.push(first)
        names = " and ".join(f"{_name(after.piece_at(t))} on {_sq(t)}" for t in targets if after.piece_at(t))  # type: ignore[arg-type]
        out.append(Annotation(motif, line, confidence,
                              f"{san} attacks the {names} at the same time.",
                              (_sq(origin), *(_sq(t) for t in targets)),
                              tuple((_sq(origin), _sq(t)) for t in targets), {"move": san}))

    pin = _detect_pin(board, first)
    if pin:
        pinner, pinned = pin
        after = board.copy(stack=False)
        after.push(first)
        pinned_piece = after.piece_at(pinned)
        if pinned_piece:
            out.append(Annotation("pin", line, confidence,
                                  f"{san} pins {victim_side}'s {_name(pinned_piece)} on {_sq(pinned)} to the king.",
                                  (_sq(pinner), _sq(pinned)), ((_sq(pinner), _sq(pinned)),), {"move": san}))

    skewer = _detect_skewer(board, first)
    if skewer:
        origin, front, behind = skewer
        out.append(Annotation("skewer", line, confidence,
                              f"{san} skewers the piece on {_sq(front)}; once it moves, {_sq(behind)} falls.",
                              (_sq(origin), _sq(front), _sq(behind)), ((_sq(origin), _sq(behind)),), {"move": san}))

    discovered = _detect_discovered(board, first)
    if discovered:
        slider, target = discovered
        kind = "check" if board.piece_type_at(target) == chess.KING else "attack"
        out.append(Annotation("discovered_attack", line, confidence,
                              f"{san} uncovers a discovered {kind} from {_sq(slider)} on {_sq(target)}.",
                              (_sq(slider), _sq(target)), ((_sq(slider), _sq(target)),), {"move": san}))

    mated = _ends_in_mate(board, pv)
    if mated is not None:
        back_rank = _detect_back_rank(mated)
        if back_rank:
            checker, king = back_rank
            out.append(Annotation("back_rank", line, "engine_confirmed",
                                  f"The engine line ends in a back-rank mate: the king on {_sq(king)} "
                                  "is trapped behind its own pieces.",
                                  (_sq(checker), _sq(king)), ((_sq(checker), _sq(king)),)))


def detect_tactics(
    *,
    board_before: chess.Board,
    played: chess.Move,
    best_pv: Sequence[chess.Move],
    refutation_pv: Sequence[chess.Move],
    best_mate_for_mover: int | None,
    allowed_mate_in: int | None,
    include_best_line: bool,
) -> list[Annotation]:
    """Annotate one move. ``refutation_pv`` starts from the position *after* the played move."""
    mover = board_before.turn
    opponent = not mover
    out: list[Annotation] = []
    played_san = board_before.san(played)
    board_after = board_before.copy(stack=False)
    board_after.push(played)

    # ---- what the played move allows -------------------------------------------------------
    if allowed_mate_in is not None:
        king = board_after.king(mover)
        out.append(Annotation(
            "allowed_mate", "played", "engine_confirmed",
            f"After {played_san}, {COLOR_NAME[opponent]} has a forced mate in {allowed_mate_in}.",
            (_sq(king),) if king is not None else (), (), {"mate_in": allowed_mate_in}))
    if refutation_pv:
        swing = material_swing(board_after, refutation_pv, opponent)
        _describe_attack_line(board_after, refutation_pv, "played", swing, out)
        if swing >= CONFIRM_MATERIAL:
            out.append(Annotation(
                "material_loss", "played", "engine_confirmed",
                f"In the engine's main line after {played_san}, {COLOR_NAME[mover]} loses about "
                f"{swing} point{'s' if swing != 1 else ''} of material.", (), (), {"material_delta": -swing}))
        king = board_before.king(mover)
        piece = board_before.piece_at(played.from_square)
        if king is not None and piece is not None and piece.piece_type == chess.PAWN:
            direction = 1 if mover == chess.WHITE else -1
            shield = {chess.square(f, chess.square_rank(king) + d * direction)
                      for f in range(max(0, chess.square_file(king) - 1), min(7, chess.square_file(king) + 1) + 1)
                      for d in (1, 2) if 0 <= chess.square_rank(king) + d * direction < 8}
            probe = board_after.copy(stack=False)
            checks = 0
            for move in _legal_prefix(board_after, refutation_pv, 4):
                if probe.turn == opponent and probe.gives_check(move):
                    checks += 1
                probe.push(move)
            if played.from_square in shield and checks:
                out.append(Annotation(
                    "king_exposure", "played", "heuristic",
                    f"{played_san} weakens the pawn cover in front of the king; the engine line "
                    "follows up with checks.", (_sq(king), _sq(played.from_square)), (), {"checks": checks}))

    # ---- what the best move would have achieved ---------------------------------------------
    if include_best_line and best_pv and best_pv[0] != played:
        best_san = board_before.san(best_pv[0]) if board_before.is_legal(best_pv[0]) else None
        if best_mate_for_mover is not None and best_san:
            out.append(Annotation(
                "missed_mate", "best", "engine_confirmed",
                f"{best_san} would have started a forced mate in {best_mate_for_mover}.",
                (), ((_sq(best_pv[0].from_square), _sq(best_pv[0].to_square)),), {"mate_in": best_mate_for_mover}))
        gain = material_swing(board_before, best_pv, mover)
        _describe_attack_line(board_before, best_pv, "best", gain, out)
        if gain >= CONFIRM_MATERIAL and best_san:
            out.append(Annotation(
                "material_gain", "best", "engine_confirmed",
                f"The engine's line starting with {best_san} wins about {gain} point{'s' if gain != 1 else ''} "
                "of material.", (), (), {"material_delta": gain}))

    unique: dict[tuple[str, str], Annotation] = {}
    for annotation in out:
        unique.setdefault((annotation.motif, annotation.line), annotation)
    ranked = sorted(unique.values(), key=lambda a: (_PRIORITY.index(a.motif) if a.motif in _PRIORITY else 99,
                                                    a.confidence != "engine_confirmed"))
    return ranked[:MAX_ANNOTATIONS]

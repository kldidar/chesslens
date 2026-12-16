"""Check a coach draft against the engine facts and the rules of chess.

What is verified (and therefore what "checked against the engine" means in the UI):

* every move written in the prose (piece moves, captures, castling, promotions, numbered pawn
  moves) appears in the played move or in a Stockfish line for this position;
* the recommended move is the engine's best move;
* every cited variation is legal (replayed with python-chess) and is a prefix of an engine line;
* every signed evaluation ("+1.40"), mate distance ("mate in 3") and winning-chance percentage
  matches a number in the engine data.

Qualitative prose ("the knight is passive") cannot be proven mechanically; the prompt forbids
claims that are not supported by the supplied facts, and the UI words the badge accordingly.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

import chess

from .context import MAX_LINE_PLIES, MoveContext
from .schemas import CoachDraft

MAX_SECTION_CHARS = 1400
MAX_HEADLINE_CHARS = 160
EVAL_TOLERANCE_PAWNS = 0.15
PERCENT_TOLERANCE = 2.5

PROSE_FIELDS = ("headline", "what_happened", "why_mistake", "what_to_play", "overlooked", "how_to_improve")

_MOVE_PATTERNS = [
    re.compile(r"(?<![\w-])[KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?(?![\w-])"),  # piece moves
    re.compile(r"(?<![\w-])[a-h]x[a-h][1-8](?:=[QRBN])?[+#]?(?![\w-])"),  # pawn captures
    re.compile(r"(?<![\w-])[a-h][18]=[QRBN][+#]?(?![\w-])"),  # promotions
    re.compile(r"(?<![\w-])[O0]-[O0](?:-[O0])?[+#]?(?![\w-])"),  # castling
]
# Pawn pushes are only treated as moves when numbered ("12. e4", "12...e5", "12… e5"); a bare
# "e4" in prose usually names a square.
_NUMBERED_PAWN = re.compile(r"\b\d{1,3}\.(?:\.\.|…)?\s*([a-h][1-8])(?![\w=])")
_SIGNED_EVAL = re.compile(r"(?<![\w.])[+\-−](\d{1,2}\.\d{1,2})(?![\d])")
_MATE_CLAIM = re.compile(r"\bmate[- ]in[- ](\d{1,2})\b|(?<![\w])[+\-−]?M(\d{1,2})\b", re.IGNORECASE)
_PERCENT = re.compile(r"(\d{1,3}(?:\.\d)?)\s?%")


@dataclass
class ValidationReport:
    ok: bool = True
    issues: list[dict[str, str]] = field(default_factory=list)
    moves_checked: list[str] = field(default_factory=list)
    lines_checked: int = 0
    numbers_checked: int = 0

    def fail(self, code: str, detail: str) -> None:
        self.ok = False
        self.issues.append({"code": code, "detail": detail})

    def to_dict(self) -> dict[str, Any]:
        return {
            "ok": self.ok,
            "issues": self.issues,
            "moves_checked": sorted(set(self.moves_checked)),
            "lines_checked": self.lines_checked,
            "numbers_checked": self.numbers_checked,
        }


def normalize_san(san: str) -> str:
    out = san.strip().rstrip("!?").rstrip("+#").replace("0-0-0", "O-O-O").replace("0-0", "O-O")
    return out


def supported_moves(ctx: MoveContext) -> set[str]:
    moves = {normalize_san(ctx.played_san)}
    if ctx.best_san:
        moves.add(normalize_san(ctx.best_san))
    for line in ctx.all_lines():
        moves.update(normalize_san(m) for m in line.san)
    for annotation in ctx.annotations:
        moves.update(normalize_san(m) for m in extract_moves(str(annotation.get("description", ""))))
    return moves


def extract_moves(text: str) -> list[str]:
    found: list[str] = []
    for pattern in _MOVE_PATTERNS:
        found.extend(m.group(0) for m in pattern.finditer(text))
    found.extend(m.group(1) for m in _NUMBERED_PAWN.finditer(text))
    return found


def _known_numbers(ctx: MoveContext) -> tuple[list[float], set[int], list[float]]:
    pawns: list[float] = []
    mates: set[int] = set()
    for evaluation in ctx.evaluations():
        if evaluation.cp is not None:
            pawns.append(abs(evaluation.cp) / 100)
        elif evaluation.mate:
            mates.add(abs(evaluation.mate))
    # Each eval change is also a legitimate figure to quote ("the evaluation dropped by 2.1").
    if ctx.eval_before.cp is not None and ctx.eval_after.cp is not None:
        pawns.append(abs(ctx.eval_before.cp - ctx.eval_after.cp) / 100)
    percents = [ctx.win_before, ctx.win_after, ctx.win_loss, 100 - ctx.win_before, 100 - ctx.win_after]
    return pawns, mates, percents


def _line_matches(cited: list[str], engine_line: list[str]) -> bool:
    return len(cited) <= len(engine_line) and all(
        normalize_san(a) == normalize_san(b) for a, b in zip(cited, engine_line, strict=False)
    )


def _replay(fen: str, moves: list[str]) -> str | None:
    """Return None if every move is legal in sequence, else the first illegal move."""
    board = chess.Board(fen)
    for san in moves:
        try:
            board.push_san(san)
        except ValueError:
            return san
    return None


def validate_draft(draft: CoachDraft, ctx: MoveContext) -> ValidationReport:
    report = ValidationReport()

    # --- shape ---------------------------------------------------------------------------------
    for name in PROSE_FIELDS:
        value = getattr(draft, name).strip()
        limit = MAX_HEADLINE_CHARS if name == "headline" else MAX_SECTION_CHARS
        if not value:
            report.fail("empty_section", f"The '{name}' section is empty.")
        elif len(value) > limit:
            report.fail("section_too_long", f"The '{name}' section exceeds {limit} characters.")

    # --- recommended move ----------------------------------------------------------------------
    expected = ctx.best_san or ctx.played_san
    if normalize_san(draft.recommended_move) != normalize_san(expected):
        report.fail(
            "wrong_recommended_move",
            f"Recommended move '{draft.recommended_move}' is not the engine's best move {expected}.",
        )

    # --- moves mentioned in prose --------------------------------------------------------------
    allowed = supported_moves(ctx)
    prose = "\n".join(getattr(draft, name) for name in PROSE_FIELDS)
    for token in extract_moves(prose):
        report.moves_checked.append(token)
        if normalize_san(token) not in allowed:
            report.fail("unsupported_move", f"'{token}' does not appear in the engine lines for this position.")

    # --- cited variations ----------------------------------------------------------------------
    reply = ctx.reply_line.san if ctx.reply_line else []
    for cited in draft.cited_lines:
        report.lines_checked += 1
        moves = [m for m in cited.moves if m.strip()]
        label = " ".join(moves) or "(empty)"
        if not moves:
            report.fail("empty_line", "A cited line has no moves.")
            continue
        if len(moves) > MAX_LINE_PLIES + 1:
            report.fail("line_too_long", f"Cited line '{label}' is longer than the engine data.")
            continue
        start = ctx.fen_before if cited.origin == "before" else ctx.fen_after
        illegal = _replay(start, moves)
        if illegal is not None:
            report.fail("illegal_move", f"'{illegal}' is not legal in the cited line '{label}'.")
            continue
        if cited.origin == "before":
            candidates = [line.san for line in ctx.best_lines] + [[ctx.played_san, *reply]]
        else:
            candidates = [reply]
        if not any(_line_matches(moves, candidate) for candidate in candidates if candidate):
            report.fail("unsupported_line", f"Cited line '{label}' does not match any engine line.")

    # --- numbers -------------------------------------------------------------------------------
    pawns, mates, percents = _known_numbers(ctx)
    for match in _SIGNED_EVAL.finditer(prose):
        report.numbers_checked += 1
        value = float(match.group(1))
        if not any(abs(value - known) <= EVAL_TOLERANCE_PAWNS for known in pawns):
            report.fail("unsupported_evaluation", f"Evaluation '{match.group(0)}' is not in the engine data.")
    for match in _MATE_CLAIM.finditer(prose):
        report.numbers_checked += 1
        distance = int(match.group(1) or match.group(2))
        if distance not in mates:
            report.fail("unsupported_mate", f"'{match.group(0)}' does not match any engine mate score.")
    for match in _PERCENT.finditer(prose):
        report.numbers_checked += 1
        value = float(match.group(1))
        if not any(abs(value - known) <= PERCENT_TOLERANCE for known in percents):
            report.fail("unsupported_percentage", f"'{match.group(0)}' does not match the engine's winning chances.")

    return report

"""Safe PGN decoding and parsing on top of python-chess (the authoritative rules layer).

PGN content is only ever *parsed* — never evaluated or executed. Every move is replayed on a
python-chess board, so a stored game is guaranteed to consist of legal moves only.
"""

from __future__ import annotations

import io
import re
from dataclasses import dataclass, field
from datetime import date
from typing import Literal

import chess
import chess.pgn

Severity = Literal["error", "warning"]
VALID_RESULTS = {"1-0", "0-1", "1/2-1/2", "*"}
MAX_HEADER_VALUE = 200
MAX_HEADERS = 60
_SAN_ERROR = re.compile(r"(illegal|invalid|ambiguous) san: '([^']{0,40})'", re.IGNORECASE)
_PGN_DATE = re.compile(r"^(\d{4})\.(\d{2})\.(\d{2})$")
STANDARD_VARIANTS = {"", "standard", "chess", "normal", "from position"}


class PgnDecodeError(ValueError):
    """The uploaded bytes are not a readable text PGN."""


@dataclass(frozen=True)
class ParseIssue:
    severity: Severity
    message: str
    ply: int | None = None

    def to_dict(self) -> dict[str, object]:
        return {"severity": self.severity, "message": self.message, "ply": self.ply}


@dataclass(frozen=True)
class ParsedMove:
    ply: int
    san: str
    uci: str
    fen_after: str
    clock_seconds: float | None


@dataclass
class ParsedGame:
    index: int
    headers: dict[str, str]
    initial_fen: str
    moves: list[ParsedMove] = field(default_factory=list)
    issues: list[ParseIssue] = field(default_factory=list)
    final_status: str = "ongoing"
    normalized_pgn: str = ""

    @property
    def is_valid(self) -> bool:
        return not any(i.severity == "error" for i in self.issues)

    @property
    def has_clock(self) -> bool:
        return any(m.clock_seconds is not None for m in self.moves)

    def header(self, name: str) -> str:
        value = self.headers.get(name, "").strip()
        return "" if value in {"?", "??", "????.??.??", "-"} else value

    @property
    def result(self) -> str:
        value = self.headers.get("Result", "*").strip()
        return value if value in VALID_RESULTS else "*"

    @property
    def played_on(self) -> date | None:
        match = _PGN_DATE.match(self.header("Date") or self.header("UTCDate"))
        if not match:
            return None
        try:
            return date(int(match[1]), int(match[2]), int(match[3]))
        except ValueError:
            return None

    def elo(self, side: str) -> int | None:
        raw = self.header(f"{side}Elo")
        return int(raw) if raw.isdigit() and 0 < int(raw) < 4000 else None


@dataclass(frozen=True)
class PgnParseResult:
    games: list[ParsedGame]
    truncated: bool


def decode_pgn_bytes(data: bytes) -> str:
    """Decode an uploaded file. Rejects binary content instead of guessing."""
    if b"\x00" in data:
        raise PgnDecodeError("This file looks like binary data, not a PGN text file.")
    text: str | None = None
    for encoding in ("utf-8-sig", "cp1252"):
        try:
            text = data.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        text = data.decode("latin-1")
    control = sum(1 for ch in text if ord(ch) < 32 and ch not in "\n\r\t\f")
    if text and control / len(text) > 0.01:
        raise PgnDecodeError("This file contains unexpected control characters and is not a PGN text file.")
    return normalize_newlines(text)


def normalize_newlines(text: str) -> str:
    return text.replace("\r\n", "\n").replace("\r", "\n")


class _CollectingGameBuilder(chess.pgn.GameBuilder[chess.pgn.Game]):
    """Collects parse errors on the game instead of logging them."""

    def handle_error(self, error: Exception) -> None:
        self.game.errors.append(error)


def parse_pgn(text: str, *, max_games: int, max_plies: int) -> PgnParseResult:
    stream = io.StringIO(text)
    games: list[ParsedGame] = []
    truncated = False
    while True:
        game = chess.pgn.read_game(stream, Visitor=_CollectingGameBuilder)
        if game is None:
            break
        if not _looks_like_game(game):
            continue
        if len(games) >= max_games:
            truncated = True
            break
        games.append(_convert(game, index=len(games), max_plies=max_plies))
    return PgnParseResult(games=games, truncated=truncated)


def _looks_like_game(game: chess.pgn.Game) -> bool:
    if game.variations or game.errors:
        return True
    defaults = {
        "Event": "?", "Site": "?", "Date": "????.??.??", "Round": "?", "White": "?", "Black": "?", "Result": "*",
    }
    return any(game.headers.get(k) != v for k, v in defaults.items()) or len(game.headers) > len(defaults)


def _clean_headers(game: chess.pgn.Game) -> dict[str, str]:
    headers: dict[str, str] = {}
    for key, value in list(game.headers.items())[:MAX_HEADERS]:
        headers[str(key)[:40]] = str(value)[:MAX_HEADER_VALUE]
    return headers


def _describe_error(error: Exception, board: chess.Board) -> str:
    move_label = f"{board.fullmove_number}{'.' if board.turn == chess.WHITE else '...'}"
    match = _SAN_ERROR.search(str(error))
    if match:
        kind, token = match[1].lower(), match[2]
        reason = {
            "illegal": "is not a legal move in that position",
            "ambiguous": "is ambiguous — more than one piece can make that move",
            "invalid": "is not valid move notation",
        }[kind]
        return f"Move {move_label} '{token}' {reason}."
    return f"Could not read the game near move {move_label}: {str(error)[:120]}"


def _convert(game: chess.pgn.Game, *, index: int, max_plies: int) -> ParsedGame:
    headers = _clean_headers(game)
    issues: list[ParseIssue] = []

    variant = headers.get("Variant", "").strip().lower()
    try:
        board = game.board()
    except ValueError:
        return ParsedGame(index, headers, chess.STARTING_FEN,
                          issues=[ParseIssue("error", "The starting position (FEN header) is invalid.")])

    if variant not in STANDARD_VARIANTS or board.chess960 or type(board) is not chess.Board:
        name = headers.get("Variant", "this variant")
        return ParsedGame(index, headers, chess.STARTING_FEN, issues=[ParseIssue(
            "error", f"'{name}' is not supported yet — ChessLens analyses standard chess only.")])
    if board.status() != chess.STATUS_VALID:
        issue = ParseIssue("error", "The starting position (FEN header) is not a legal chess position.")
        return ParsedGame(index, headers, chess.STARTING_FEN, issues=[issue])

    initial_fen = board.fen()
    parsed = ParsedGame(index=index, headers=headers, initial_fen=initial_fen)
    ignored_variations = 0
    for ply, node in enumerate(game.mainline(), start=1):
        move = node.move
        parent = node.parent
        if parent is not None:
            ignored_variations += max(0, len(parent.variations) - 1)
        if not board.is_legal(move):  # python-chess already guarantees this; defence in depth
            issues.append(ParseIssue("error", f"Illegal move at ply {ply}.", ply))
            break
        san = board.san(move)
        board.push(move)
        parsed.moves.append(ParsedMove(ply, san, move.uci(), board.fen(), node.clock()))
        if ply > max_plies:
            issues.append(ParseIssue("error", f"Game is longer than the supported {max_plies} half-moves.", ply))
            break

    for error in game.errors:
        issues.append(ParseIssue("error", _describe_error(error, board), len(parsed.moves) + 1))

    if not parsed.moves and not any(i.severity == "error" for i in issues):
        issues.append(ParseIssue("error", "This game has no moves."))

    raw_result = headers.get("Result", "*").strip()
    if raw_result not in VALID_RESULTS:
        issues.append(ParseIssue("warning", f"Unknown result '{raw_result[:20]}' — treated as unfinished."))

    outcome = board.outcome(claim_draw=True)
    parsed.final_status = outcome.termination.name.lower() if outcome else "ongoing"
    if outcome and outcome.termination == chess.Termination.CHECKMATE:
        expected = "1-0" if outcome.winner == chess.WHITE else "0-1"
        if parsed.result != expected:
            issues.append(ParseIssue("warning", f"The game ends in checkmate but the result says '{parsed.result}'."))
    if parsed.result == "*" and parsed.moves:
        issues.append(ParseIssue("warning", "The game has no final result; it will be analysed as unfinished."))
    if ignored_variations:
        issues.append(ParseIssue(
            "warning", f"{ignored_variations} side variation(s) were ignored; only the main line is imported."
        ))

    parsed.issues = issues
    if parsed.is_valid:
        exporter = chess.pgn.StringExporter(headers=True, variations=False, comments=False)
        parsed.normalized_pgn = game.accept(exporter)
    return parsed

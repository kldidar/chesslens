"""Safe, bounded PGN reading on top of python-chess, the rules authority (ADR-0019).

What the parser guarantees:

* **Only data.** PGN text is split, tokenised and replayed on a board. Nothing in it is evaluated, imported,
  executed or used as a path; ``tests/test_pgn_fixtures.py`` watches the interpreter's audit events to prove it.
* **Legal moves only.** Every move is replayed on a python-chess board, so a stored game is legal.
* **One game at a time.** The text is split into games before python-chess reads it. A comment that is never
  closed, or a game that starts without a blank line, cannot swallow or merge into its neighbour.
* **Nothing skipped.** A word among the moves that cannot be read stops the game with an error. python-chess
  would skip it, or read `Кf3` (a knight, in Russian letters) as the pawn move `f3`.
* **Bounded work.** python-chess reads at most ``max_plies`` main-line moves and ``MAX_COMMENTS`` comments
  of a game and never parses side lines, so a 1 MB file costs about as much as one long game, whatever it
  contains.
* **Predictable outcomes.** Every problem is a :class:`ParseIssue` with a stable ``code``, a severity, the
  ply it concerns, its parameters and a message in the request's language. An error makes the game
  impossible to import; a warning does not.
"""

from __future__ import annotations

import io
import re
from collections.abc import Iterable, Iterator, Mapping
from dataclasses import dataclass, field
from typing import Literal

import chess
import chess.pgn
from django.utils.translation import gettext, gettext_noop

Severity = Literal["error", "warning"]
VALID_RESULTS = {"1-0", "0-1", "1/2-1/2", "*"}
DECISIVE_RESULTS = {"1-0", "0-1"}
STANDARD_VARIANTS = {"", "standard", "chess", "normal", "from position"}
MAX_HEADERS = 60
MAX_HEADER_NAME = 40
MAX_HEADER_VALUE = 200
MAX_COMMENT = 1000
# python-chess re-filters a move's comments each time one is added, so their number must be bounded: two per
# half-move at the ply limit is far more than any real game has.
MAX_COMMENTS = 2000
MAX_TAG_WARNINGS = 3

# A line that sets out to be a tag: `[Name "`. The same tag names python-chess accepts.
_TAG_START = re.compile(r'\s*\[[A-Za-z0-9][A-Za-z0-9_+#=:-]*\s+"')
_TAG_NAMES = re.compile(r'\[([A-Za-z0-9][A-Za-z0-9_+#=:-]*)\s+"')
# Complete tags, then whatever follows them on the line.
_TAGS_THEN_REST = re.compile(r'((?:\s*\[[A-Za-z0-9][A-Za-z0-9_+#=:-]*\s+"(?:[^"\\]|\\.)*"\s*\])+)(.*)')
_MOVETEXT_TOKEN = re.compile(r"[{};]|[^\s{};]+")
# What python-chess looks for in the moves: a comment, the brackets of a side line, and a move. It searches for
# these and passes over everything between them, so `_unread_word` has to look at what it passed over.
_MAIN_LINE_TOKEN = re.compile(r"\{[^}]*\}?|;[^\n]*|[()]|[^\s{}();]+")
_MOVE = re.compile(
    r"[PNBRQK]?[a-h]?[1-8]?[-x]?[a-h][1-8](?:=?[nbrqkNBRQK])?|[PNBRQK]?@[a-h][1-8]|O-O(?:-O)?|0-0(?:-0)?|--|Z0|0000|@@@@"
)
_EN_PASSANT_NOTE = re.compile(r"e\.?p\.?")
# The start of a move at the very end of the text: the file was cut short there.
_CUT_OFF_MOVE = re.compile(r"[PNBRQK]?[a-h]?[1-8]?x?|O(?:-(?:O-?)?)?")
# `[%clk 0:05:00]`, `[%eval 0.3]`, `[%cal Ge2e4]`: instructions for programs, not words for people. Clocks are
# read separately; evaluations by other engines are never imported as ChessLens results.
_COMMENT_COMMAND = re.compile(r"\[%[^\]]*\]")
_WHITESPACE = re.compile(r"\s+")

# Every issue the parser reports. The code and the parameters are the contract; the message is for people.
_ISSUES: dict[str, tuple[Severity, str]] = {
    "unsupported_variant": (
        "error", gettext_noop("{variant} is not supported: ChessLens analyses standard chess only.")
    ),
    "invalid_fen": ("error", gettext_noop("The starting position in the FEN tag cannot be read.")),
    "illegal_position": ("error", gettext_noop("The starting position in the FEN tag is not a legal position.")),
    "illegal_move": ("error", gettext_noop("Move {move} '{san}' is not a legal move in that position.")),
    "ambiguous_move": (
        "error", gettext_noop("Move {move} '{san}' is ambiguous: more than one piece can make that move.")
    ),
    "invalid_notation": (
        "error", gettext_noop("Move {move} '{san}' is not valid notation. PGN names the pieces K, Q, R, B and N.")
    ),
    "null_move": ("error", gettext_noop("Move {move} is a null move, which a played game cannot contain.")),
    "unreadable_moves": ("error", gettext_noop("The moves cannot be read near move {move}.")),
    "unclosed_comment": (
        "error",
        gettext_noop("A comment before move {move} has no closing brace, so the rest of the game cannot be read."),
    ),
    "too_long": ("error", gettext_noop("The game is longer than the supported {limit} half-moves.")),
    "no_moves": ("error", gettext_noop("This game has no moves.")),
    "unreadable_tag": ("warning", gettext_noop("A tag cannot be read and was skipped: {line}")),
    "tags_shortened": ("warning", gettext_noop("Some tags were too long or too many and were shortened.")),
    "comment_shortened": ("warning", gettext_noop("Comments longer than {limit} characters were shortened.")),
    "comments_dropped": ("warning", gettext_noop("Only the first comments of the game were kept (at most {limit}).")),
    "unknown_result": (
        "warning", gettext_noop("'{result}' is not a chess result; the game is treated as unfinished.")
    ),
    "no_result": ("warning", gettext_noop("The game has no final result; it will be analysed as unfinished.")),
    "missing_termination": (
        "warning",
        gettext_noop("The moves do not end with a result (1-0, 0-1, 1/2-1/2 or *); the file may be cut short."),
    ),
    "result_mismatch": (
        "warning", gettext_noop("The Result tag says {tag}, but the moves end with {movetext}; the tag is used.")
    ),
    "checkmate_result": ("warning", gettext_noop("The game ends in checkmate, but the result says {result}.")),
    "draw_result": (
        "warning", gettext_noop("The final position is a draw by the rules, but the result says {result}.")
    ),
    "variations_ignored": (
        "warning", gettext_noop("Side lines were ignored ({count}); only the main line is imported.")
    ),
}
ISSUE_CODES = frozenset(_ISSUES)


class PgnDecodeError(ValueError):
    """The uploaded bytes are not a readable text PGN."""


@dataclass(frozen=True)
class ParseIssue:
    code: str
    severity: Severity
    message: str
    ply: int | None = None
    params: dict[str, str | int] = field(default_factory=dict)

    def to_dict(self) -> dict[str, object]:
        return {
            "code": self.code, "severity": self.severity, "message": self.message, "ply": self.ply,
            "params": dict(self.params),
        }


def _issue(code: str, ply: int | None = None, **params: str | int) -> ParseIssue:
    severity, template = _ISSUES[code]
    return ParseIssue(code, severity, gettext(template).format(**params), ply, params)


@dataclass(frozen=True)
class ParsedMove:
    ply: int
    san: str
    uci: str
    fen_after: str
    clock_seconds: float | None
    comment: str = ""
    nags: tuple[int, ...] = ()


@dataclass
class ParsedGame:
    index: int
    headers: dict[str, str]
    initial_fen: str
    moves: list[ParsedMove] = field(default_factory=list)
    issues: list[ParseIssue] = field(default_factory=list)
    final_status: str = "ongoing"
    normalized_pgn: str = ""
    comment: str = ""

    @property
    def is_valid(self) -> bool:
        return not any(i.severity == "error" for i in self.issues)

    @property
    def has_clock(self) -> bool:
        return any(m.clock_seconds is not None for m in self.moves)

    @property
    def result(self) -> str:
        value = self.headers.get("Result", "*").strip()
        return value if value in VALID_RESULTS else "*"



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


def parse_pgn(text: str, *, max_games: int, max_plies: int) -> PgnParseResult:
    """Read up to ``max_games`` games; ``truncated`` says that more followed."""
    games: list[ParsedGame] = []
    truncated = False
    for raw in split_games(normalize_newlines(text).removeprefix("\ufeff")):
        game, reader = _read_game(raw, max_plies)
        if game is None or not _looks_like_game(game):
            continue
        if len(games) >= max_games:
            truncated = True
            break
        games.append(_convert(game, reader, raw, index=len(games)))
    return PgnParseResult(games=games, truncated=truncated)


# --- splitting the text into games -------------------------------------------------------------------


@dataclass
class RawGame:
    """The lines of one game, as the splitter found them."""

    header_lines: list[str] = field(default_factory=list)
    movetext_lines: list[str] = field(default_factory=list)
    unclosed_comment: bool = False

    def text(self) -> str:
        # One blank line between tags and moves, none among the moves: python-chess ends a game at a blank line.
        return "\n".join(self.header_lines) + "\n\n" + "\n".join(self.movetext_lines) + "\n"

    def unreadable_tag_lines(self, read: set[str]) -> list[str]:
        """Tag lines that python-chess skipped, wholly or in part."""
        return [
            line.strip() for line in self.header_lines
            if not (names := _TAG_NAMES.findall(line)) or any(name not in read for name in names)
        ]


def split_games(text: str) -> Iterator[RawGame]:
    """Split PGN text into games, following comments the way python-chess reads them.

    A game ends where the next one's tags begin: after its moves (with or without a blank line between), or
    after a blank line when it has tags and no moves. It also ends at a blank line after a result. Inside a
    comment, a complete tag line ends the comment and the game: that comment was never closed, and the game is
    marked so the parser can say so.
    """
    game = RawGame()
    in_comment = False
    ended = False  # the moves so far end with a result
    gap = False  # a blank line since the last line kept
    for line in text.split("\n"):
        if in_comment:
            if not _is_tag_line(line):
                game.movetext_lines.append(line)
                in_comment, ended = _scan_movetext(line, in_comment=True, ended=ended)
                continue
            game.unclosed_comment = True
            in_comment = False
        stripped = line.strip()
        if not stripped:
            if game.movetext_lines and ended:
                yield game
                game, ended = RawGame(), False
            gap = True
            continue  # other blank lines are dropped; text() puts back the one python-chess needs
        if line.startswith("%"):
            continue  # an escape line: meant for other programs, ignored by the PGN standard
        new_tags, gap = gap, False
        if stripped.startswith("[") and (_TAG_START.match(line) or not game.movetext_lines):
            if game.movetext_lines or (game.header_lines and new_tags):
                yield game
                game, ended = RawGame(), False
            whole = _TAGS_THEN_REST.fullmatch(line)
            if whole is None or not whole[2].strip():
                game.header_lines.append(line)
                continue
            # Moves on the same line as the last tag: python-chess would drop them.
            game.header_lines.append(whole[1])
            line = whole[2]
        game.movetext_lines.append(line)
        in_comment, ended = _scan_movetext(line, in_comment=False, ended=ended)
    if in_comment:
        game.unclosed_comment = True
    if game.header_lines or game.movetext_lines:
        yield game


def _is_tag_line(line: str) -> bool:
    whole = _TAGS_THEN_REST.fullmatch(line)
    return whole is not None and not whole[2].strip()


def _scan_movetext(line: str, *, in_comment: bool, ended: bool) -> tuple[bool, bool]:
    """Follow `{…}` and `;` comments; say whether a comment is still open and whether the moves end with a result."""
    for match in _MOVETEXT_TOKEN.finditer(line):
        word = match[0]
        if in_comment:
            in_comment = word != "}"
        elif word == "{":
            in_comment = True
        elif word == ";":
            break
        elif word != "}":
            ended = word in VALID_RESULTS
    return in_comment, ended


# --- reading one game --------------------------------------------------------------------------------


class _GameReader(chess.pgn.GameBuilder[chess.pgn.Game]):
    """python-chess's game builder, bounded: side lines are skipped and moves past ``max_plies`` are not read."""

    def __init__(self, max_plies: int) -> None:
        super().__init__()
        self.max_plies = max_plies
        self.plies = 0
        self.over_limit = False
        self.side_lines = 0
        self.movetext_result: str | None = None
        self.tags_read: set[str] = set()
        self.comments = 0
        self.comments_dropped = False
        self.last_san = ""

    def visit_header(self, tagname: str, tagvalue: str) -> None:
        self.tags_read.add(tagname)
        super().visit_header(tagname, tagvalue)

    def begin_variation(self) -> chess.pgn.SkipType:  # type: ignore[override]  # GameBuilder never skips
        self.side_lines += 1
        return chess.pgn.SKIP

    def end_variation(self) -> None:
        """Every side line was skipped, so there is nothing to close."""

    def begin_parse_san(self, board: chess.Board, san: str) -> chess.pgn.SkipType | None:
        if self.plies >= self.max_plies:
            self.over_limit = True
            return chess.pgn.SKIP
        self.last_san = san
        return None

    def visit_move(self, board: chess.Board, move: chess.Move) -> None:
        self.plies += 1
        super().visit_move(board, move)

    def visit_comment(self, comment: str | list[str]) -> None:
        if self.comments >= MAX_COMMENTS:
            self.comments_dropped = True
            return
        self.comments += 1
        super().visit_comment(comment)

    def visit_result(self, result: str) -> None:
        self.movetext_result = result
        super().visit_result(result)

    def handle_error(self, error: Exception) -> None:
        self.game.errors.append(error)  # reported as issues; python-chess would also log them


def _read_game(raw: RawGame, max_plies: int) -> tuple[chess.pgn.Game | None, _GameReader]:
    reader = _GameReader(max_plies)
    return chess.pgn.read_game(io.StringIO(raw.text()), Visitor=lambda: reader), reader


def _unread_word(movetext: str, max_plies: int) -> tuple[int, str] | None:
    """The first main-line word that python-chess would skip, wholly or in part, and the number of moves before it.

    Letters and chess figurines carry meaning; stray punctuation, digits and `e.p.` do not and are let through. So
    are words after the result ("1-0 on time") and a move cut off at the end of the text, unless a move would be
    read out of them.
    """
    moves = depth = 0
    ended = False
    for match in _MAIN_LINE_TOKEN.finditer(movetext):
        word = match[0]
        if word[0] in "{;":
            continue
        if word == "(":
            depth += 1 if moves else 0  # like python-chess, which opens no side line before the first move
        elif word == ")":
            depth = max(0, depth - 1)
        elif depth == 0:
            rest, found = _MOVE.subn(" ", word)
            rest = _EN_PASSANT_NOTE.sub("", rest)
            has_letters = any(ch.isalpha() or "♔" <= ch <= "♟" for ch in rest)
            # The cut-off check copies the rest of the text. It comes last, so it runs at most once for a game.
            if has_letters and (found or not (ended or _is_cut_off(movetext, match))):
                return moves, word
            ended = ended or word in VALID_RESULTS
            moves += found
            if moves > max_plies:
                return None
    return None


def _is_cut_off(movetext: str, word: re.Match[str]) -> bool:
    return _CUT_OFF_MOVE.fullmatch(word[0]) is not None and not movetext[word.end() :].strip()


def _looks_like_game(game: chess.pgn.Game) -> bool:
    if game.variations or game.errors:
        return True
    defaults = {
        "Event": "?", "Site": "?", "Date": "????.??.??", "Round": "?", "White": "?", "Black": "?", "Result": "*",
    }
    return any(game.headers.get(k) != v for k, v in defaults.items()) or len(game.headers) > len(defaults)


def _clean_headers(game: chess.pgn.Game) -> tuple[dict[str, str], bool]:
    items = list(game.headers.items())
    headers = {str(k)[:MAX_HEADER_NAME]: str(v)[:MAX_HEADER_VALUE] for k, v in items[:MAX_HEADERS]}
    shortened = len(items) > MAX_HEADERS or any(
        len(str(k)) > MAX_HEADER_NAME or len(str(v)) > MAX_HEADER_VALUE for k, v in items
    )
    return headers, shortened


def _comment(parts: list[str]) -> tuple[str, bool]:
    """People's words from PGN comments: commands removed, whitespace collapsed, invisible characters dropped.

    Braces are dropped too: a PGN comment cannot hold them (a ``;`` comment can), and python-chess removes
    them when it writes one, so a kept comment comes back unchanged from ``export_pgn``.
    """
    text = _WHITESPACE.sub(" ", _COMMENT_COMMAND.sub(" ", " ".join(parts)).replace("{", "").replace("}", ""))
    text = "".join(ch for ch in text.strip() if ch.isprintable())
    if len(text) > MAX_COMMENT:
        return text[: MAX_COMMENT - 1].rstrip() + "…", True
    return text, False


def _move_label(board: chess.Board) -> str:
    return f"{board.fullmove_number}{'.' if board.turn == chess.WHITE else '...'}"


def _error_issue(error: Exception, board: chess.Board, ply: int, san: str) -> ParseIssue:
    move = _move_label(board)
    if isinstance(error, chess.AmbiguousMoveError):
        return _issue("ambiguous_move", ply, move=move, san=san)
    if isinstance(error, chess.IllegalMoveError):
        return _issue("illegal_move", ply, move=move, san=san)
    if isinstance(error, chess.InvalidMoveError):
        return _issue("invalid_notation", ply, move=move, san=san)
    return _issue("unreadable_moves", ply, move=move)


def _rejected(index: int, headers: dict[str, str], issues: list[ParseIssue], issue: ParseIssue) -> ParsedGame:
    return ParsedGame(index, headers, chess.STARTING_FEN, issues=[*issues, issue])


def _convert(game: chess.pgn.Game, reader: _GameReader, raw: RawGame, *, index: int) -> ParsedGame:
    headers, headers_shortened = _clean_headers(game)
    issues: list[ParseIssue] = [
        _issue("unreadable_tag", line=line[:60]) for line in raw.unreadable_tag_lines(reader.tags_read)
    ][:MAX_TAG_WARNINGS]
    if headers_shortened:
        issues.append(_issue("tags_shortened"))

    variant = headers.get("Variant", "").strip()
    if variant.lower() not in STANDARD_VARIANTS:
        return _rejected(index, headers, issues, _issue("unsupported_variant", variant=variant[:40]))
    try:
        board = game.board()
    except ValueError:
        return _rejected(index, headers, issues, _issue("invalid_fen"))
    if board.chess960 or type(board) is not chess.Board:
        return _rejected(index, headers, issues, _issue("unsupported_variant", variant="Chess960"))
    if board.status() != chess.STATUS_VALID:
        return _rejected(index, headers, issues, _issue("illegal_position"))

    parsed = ParsedGame(index=index, headers=headers, initial_fen=board.fen())
    parsed.comment, comment_shortened = _comment(game.comments)
    unread = _unread_word("\n".join(raw.movetext_lines), reader.max_plies)
    for ply, node in enumerate(game.mainline(), start=1):
        if unread is not None and ply > unread[0]:
            break  # what python-chess read after a word it skipped is not the game that was played
        move = node.move
        if not move:
            issues.append(_issue("null_move", ply, move=_move_label(board)))
            break
        if not board.is_legal(move):  # python-chess already guarantees this; defence in depth
            issues.append(_issue("illegal_move", ply, move=_move_label(board), san=move.uci()))
            break
        san = board.san(move)
        board.push(move)
        comment, shortened = _comment([*node.starting_comments, *node.comments])
        comment_shortened = comment_shortened or shortened
        nags = tuple(sorted(n for n in node.nags if 0 < n < 256))
        parsed.moves.append(ParsedMove(ply, san, move.uci(), board.fen(), node.clock(), comment, nags))

    next_ply = len(parsed.moves) + 1
    if unread is not None and len(parsed.moves) == unread[0] and not any(i.severity == "error" for i in issues):
        issues.append(_issue("invalid_notation", next_ply, move=_move_label(board), san=unread[1][:20]))
    else:
        issues.extend(_error_issue(error, board, next_ply, reader.last_san) for error in game.errors)
    if raw.unclosed_comment:
        issues.append(_issue("unclosed_comment", next_ply, move=_move_label(board)))
    if reader.over_limit:
        issues.append(_issue("too_long", next_ply, limit=reader.max_plies))
    if not parsed.moves and not any(i.severity == "error" for i in issues):
        issues.append(_issue("no_moves"))
    if comment_shortened:
        issues.append(_issue("comment_shortened", limit=MAX_COMMENT))
    if reader.comments_dropped:
        issues.append(_issue("comments_dropped", limit=MAX_COMMENTS))
    complete = not any(i.severity == "error" for i in issues)
    issues.extend(_result_issues(parsed, reader, board, complete=complete))
    if reader.side_lines:
        issues.append(_issue("variations_ignored", count=reader.side_lines))

    outcome = board.outcome(claim_draw=True)
    parsed.final_status = outcome.termination.name.lower() if outcome else "ongoing"
    parsed.issues = issues
    if parsed.is_valid:  # the stored copy keeps the shortened tags and the cleaned comments
        parsed.normalized_pgn = export_pgn(headers, ((m.uci, m.comment, m.nags) for m in parsed.moves), parsed.comment)
    return parsed


def export_pgn(headers: Mapping[str, str], moves: Iterable[tuple[str, str, Iterable[int]]], comment: str = "") -> str:
    """A game as PGN: its tags, its main line with comments and annotation symbols, its result.

    It is built from the values ChessLens stores (tags, and per move its UCI, comment and symbols), so a stored
    game can be written out again from its rows (ADR-0020). Clocks are stored per move and not repeated here.
    Tags follow the PGN export order, the Seven Tag Roster then the others by name, so the text does not
    depend on the order a database returns them in.
    """
    roster = [name for name in chess.pgn.TAG_ROSTER if name in headers]
    game = chess.pgn.Game({name: headers[name] for name in [*roster, *sorted(set(headers) - set(roster))]})
    game.comments = [comment] if comment else []
    node: chess.pgn.GameNode = game
    for uci, text, nags in moves:
        node = node.add_main_variation(chess.Move.from_uci(uci), comment=text, nags=nags)
    return game.accept(chess.pgn.StringExporter(headers=True, variations=False, comments=True))


def _result_issues(parsed: ParsedGame, reader: _GameReader, board: chess.Board, *, complete: bool) -> list[ParseIssue]:
    issues: list[ParseIssue] = []
    tag = parsed.headers.get("Result", "*").strip()
    if tag not in VALID_RESULTS:
        issues.append(_issue("unknown_result", result=tag[:20]))
    result, movetext = parsed.result, reader.movetext_result
    if movetext is None and result != "*":
        issues.append(_issue("missing_termination"))
    elif movetext is not None and movetext != "*" and result != "*" and movetext != result:
        issues.append(_issue("result_mismatch", tag=result, movetext=movetext))
    if not complete or not parsed.moves:
        return issues  # the last position read is not where the game ended
    if board.is_checkmate():
        if result != ("1-0" if board.turn == chess.BLACK else "0-1"):
            issues.append(_issue("checkmate_result", result=result))
        return issues
    automatic = board.outcome(claim_draw=False)
    if automatic is not None and automatic.winner is None and result in DECISIVE_RESULTS:
        issues.append(_issue("draw_result", result=result))
    if result == "*":
        issues.append(_issue("no_result"))
    return issues

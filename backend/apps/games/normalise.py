"""What a game's tags mean once read, and how one game is recognised when it is imported again (ADR-0020).

``game_tags`` turns the tags of a parsed game into the values ChessLens stores, searches and shows: one form
for "unknown", one date format, a valid ECO code or none. ``Game.headers`` keeps every tag as written.

``game_fingerprint`` identifies a game by its starting position, its moves and its identifying tags, so the
same game imported twice by one user is found instead of copied (``uniq_game_owner_fingerprint``).
"""

from __future__ import annotations

import datetime
import hashlib
import json
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass

from .pgn import VALID_RESULTS

# The fingerprint's recipe. Changing what goes into it changes every fingerprint, so it needs a data
# migration that recomputes the stored ones; the version keeps old and new values from matching by accident.
FINGERPRINT_VERSION = 1

# Column widths of `Game`; the parser already caps every tag at 200 characters.
WIDTHS = {"white": 200, "black": 200, "event": 200, "site": 200, "round": 50, "termination": 120,
          "opening": 200, "time_control": 50}

_UNKNOWN = re.compile(r"[?\-.\s]*")  # "?", "??", "-", "????.??.??", "" …: the PGN ways of saying "unknown"
_DATE = re.compile(r"(\d{4})[.\-/](\d{2}|\?\?)[.\-/](\d{2}|\?\?)")
_ECO = re.compile(r"[A-E]\d{2}")


@dataclass(frozen=True)
class GameTags:
    white: str
    black: str
    white_elo: int | None
    black_elo: int | None
    event: str
    site: str
    round: str
    date: str  # "YYYY.MM.DD", with "??" for an unknown month or day; "" when the year is unknown
    played_on: datetime.date | None  # only when the date is complete and exists
    result: str
    termination: str
    eco: str
    opening: str
    time_control: str


def clean(value: str | None) -> str:
    """One space between words; "" for every way of writing "unknown"."""
    text = " ".join((value or "").split())
    return "" if _UNKNOWN.fullmatch(text) else text


def pgn_date(value: str | None) -> tuple[str, datetime.date | None]:
    """A PGN date in its standard form, and the calendar date when it is complete and real.

    Accepts "2024.03.05", "2024-03-05", "2024/03/05" and "2024.??.??". A date without a year is unknown; a
    month or day out of range, or a day the month does not have ("2023.02.30"), becomes "??".
    """
    match = _DATE.fullmatch(clean(value))
    if not match:
        return "", None
    year, month, day = match[1], match[2], match[3]
    if month != "??" and not 1 <= int(month) <= 12:
        month, day = "??", "??"
    if day != "??" and not 1 <= int(day) <= 31:
        day = "??"
    if "?" in month + day:
        return f"{year}.{month}.{day}", None
    try:
        return f"{year}.{month}.{day}", datetime.date(int(year), int(month), int(day))
    except ValueError:  # 30 February
        return f"{year}.{month}.??", None


def elo(value: str | None) -> int | None:
    raw = clean(value)
    return int(raw) if raw.isdigit() and 0 < int(raw) < 4000 else None


def game_tags(headers: Mapping[str, str]) -> GameTags:
    def text(name: str, column: str) -> str:
        return clean(headers.get(name))[: WIDTHS[column]]

    played, played_on = pgn_date(headers.get("Date"))
    if not played:
        played, played_on = pgn_date(headers.get("UTCDate"))
    eco = clean(headers.get("ECO")).upper()
    result = clean(headers.get("Result"))
    return GameTags(
        # An unknown player is shown as the side's name, as before (I18N-1: the word is English, F-14-4).
        white=text("White", "white") or "White",
        black=text("Black", "black") or "Black",
        white_elo=elo(headers.get("WhiteElo")),
        black_elo=elo(headers.get("BlackElo")),
        event=text("Event", "event"),
        site=text("Site", "site"),
        round=text("Round", "round"),
        date=played,
        played_on=played_on,
        result=result if result in VALID_RESULTS else "*",
        termination=text("Termination", "termination"),
        eco=eco if _ECO.fullmatch(eco) else "",
        opening=text("Opening", "opening"),
        time_control=text("TimeControl", "time_control"),
    )


def game_fingerprint(tags: GameTags, initial_fen: str, uci_moves: Iterable[str]) -> str:
    """SHA-256 of the starting position, the moves and the tags that tell two games with the same moves apart.

    Comments, clocks, ratings and the opening name are left out: the same game exported with or without them
    is still the same game. Names, event and site are compared without case.
    """
    recipe = {
        "v": FINGERPRINT_VERSION,
        "fen": initial_fen,
        "moves": list(uci_moves),
        "white": tags.white.casefold(),
        "black": tags.black.casefold(),
        "event": tags.event.casefold(),
        "site": tags.site.casefold(),
        "round": tags.round,
        "date": tags.date,
        "result": tags.result,
    }
    text = json.dumps(recipe, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    return hashlib.sha256(text.encode()).hexdigest()

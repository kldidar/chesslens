"""Player analytics report: pure functions from analysed games to a JSON-ready dict.

Inputs are the user's own moves from the latest completed analysis of each game (see
``services.load_games``). Nothing is estimated or invented: every number is a count, a mean or a
documented interval over those moves. Claims are graded:

* **observation** — something that happened in the analysed games;
* **pattern** — a mistake category that recurs across enough *distinct* games that chance alone is an
  unlikely explanation (see ``PATTERN_*``);
* **trend** — a change in game accuracy over time whose 95 % confidence interval excludes zero.

See docs/analytics-methodology.md.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass
from datetime import date
from statistics import fmean
from typing import Any

from .stats import linear_trend, wilson_interval

# --- thresholds (documented in docs/analytics-methodology.md) -------------------------------------
PATTERN_MIN_GAMES = 5            # games in which the category could occur
PATTERN_MIN_OCCURRENCE_GAMES = 3  # distinct games in which it did occur
PATTERN_MIN_SHARE_LOW = 0.20     # Wilson 95 % lower bound of the share of games affected
TREND_MIN_GAMES = 8
LOW_CLOCK_MIN_SECONDS = 10.0
LOW_CLOCK_SHARE = 0.10           # "low clock" = at most max(10 s, 10 % of the starting time) left
EXAMPLES_PER_CATEGORY = 3
OPENINGS_LIMIT = 8
PRIORITIES_LIMIT = 3

ERRORS = ("inaccuracy", "mistake", "blunder")
SERIOUS = frozenset({"mistake", "blunder"})
TACTICAL_MOTIFS = frozenset({"fork", "double_attack", "discovered_attack", "skewer", "pin", "back_rank"})
PHASES = ("opening", "middlegame", "endgame")


@dataclass(frozen=True)
class MoveRecord:
    ply: int
    san: str
    phase: str
    classification: str
    accuracy: float
    flags: frozenset[str]
    played_motifs: frozenset[str]      # motifs on the line *after* the played move (what it allowed)
    confirmed_played: frozenset[str]   # ... of those, the ones the engine line confirms
    best_motifs: frozenset[str]        # motifs on the engine's best line (what was available)
    clock_seconds: float | None = None  # clock remaining after the move, from PGN [%clk]

    @property
    def counted(self) -> bool:
        """Forced moves (the only legal move) carry no decision and are left out of rates."""
        return self.classification != "forced"

    @property
    def serious(self) -> bool:
        return self.classification in SERIOUS


@dataclass(frozen=True)
class GameRecord:
    game_id: str
    title: str
    color: str          # the user's side
    outcome: str        # win | draw | loss | unfinished (user's perspective)
    when: date          # played date when known, otherwise the import date
    date_source: str    # played | imported
    opening: str
    eco: str
    has_clock: bool
    moves: tuple[MoveRecord, ...]

    @property
    def accuracy(self) -> float | None:
        # Same definition as the game page: mean per-move accuracy of the side, forced moves included.
        return fmean(m.accuracy for m in self.moves) if self.moves else None

    @property
    def low_clock_threshold(self) -> float | None:
        clocks = [m.clock_seconds for m in self.moves if m.clock_seconds is not None]
        if not self.has_clock or not clocks:
            return None
        return max(LOW_CLOCK_MIN_SECONDS, LOW_CLOCK_SHARE * max(clocks))


# --- categories -------------------------------------------------------------------------------------
Scope = Callable[[GameRecord, MoveRecord], bool]
Matcher = Callable[[GameRecord, MoveRecord], bool]


@dataclass(frozen=True)
class Category:
    key: str
    label: str
    definition: str
    advice: str
    scope: Scope
    matches: Matcher


def _everywhere(_game: GameRecord, _move: MoveRecord) -> bool:
    return True


def _in_phase(phase: str) -> Scope:
    return lambda _game, move: move.phase == phase


def _with_clock(game: GameRecord, move: MoveRecord) -> bool:
    return game.low_clock_threshold is not None and move.clock_seconds is not None


def _low_clock(game: GameRecord, move: MoveRecord) -> bool:
    threshold = game.low_clock_threshold
    return threshold is not None and move.clock_seconds is not None and move.clock_seconds <= threshold


CATEGORIES: tuple[Category, ...] = (
    Category(
        "tactics_allowed", "Walking into tactics",
        "A mistake or blunder after which the engine's reply line contains a fork, double attack, pin, "
        "skewer, discovered attack or back-rank pattern against you.",
        "Before each move, list your opponent's forcing replies (checks, captures, threats). Practise "
        "puzzles with forks, pins and skewers, including from the defending side.",
        _everywhere,
        lambda _g, m: m.serious and bool(m.played_motifs & TACTICAL_MOTIFS),
    ),
    Category(
        "missed_tactics", "Missed tactical chances",
        "The engine flagged a missed mate or a missed opportunity, or you made a mistake while the best "
        "line contained a tactic or a confirmed material win.",
        "When the opponent's last move changed the position, look for your own checks, captures and "
        "threats first. Regular tactics puzzles train exactly this skill.",
        _everywhere,
        lambda _g, m: bool(m.flags & {"missed_mate", "missed_opportunity"})
        or (m.serious and bool(m.best_motifs & (TACTICAL_MOTIFS | {"material_gain", "missed_mate"}))),
    ),
    Category(
        "material_blunders", "Material blunders",
        "A mistake or blunder that left a piece hanging or lost material in the engine's line.",
        "Before releasing a move, check which of your pieces it leaves undefended and what the opponent "
        "can capture next.",
        _everywhere,
        lambda _g, m: m.serious and ("material_loss" in m.confirmed_played or "hanging_piece" in m.played_motifs),
    ),
    Category(
        "king_safety", "King safety",
        "A move that allowed a forced mate, or a mistake or blunder that exposed your king or allowed a "
        "back-rank pattern.",
        "Watch the squares around your king: avoid loosening pawn moves in front of it and check for "
        "back-rank and mating patterns before going on the attack.",
        _everywhere,
        lambda _g, m: "allowed_mate" in m.flags
        or (m.serious and bool(m.played_motifs & {"king_exposure", "back_rank", "allowed_mate"})),
    ),
    Category(
        "opening_errors", "Opening mistakes",
        "Mistakes and blunders made in the opening phase.",
        "Replay the opening positions where you went wrong and learn the plans behind the openings you "
        "play most, not only the move order.",
        _in_phase("opening"),
        lambda _g, m: m.serious,
    ),
    Category(
        "endgame_errors", "Endgame mistakes",
        "Mistakes and blunders made in the endgame phase.",
        "Study core endgame technique (king activity, passed pawns, rook endings) and replay the endgames "
        "in which you lost value.",
        _in_phase("endgame"),
        lambda _g, m: m.serious,
    ),
    Category(
        "time_trouble", "Mistakes with little time left",
        "Mistakes and blunders made with at most max(10 s, 10 % of the starting time) on your clock. "
        "Only games with clock data count.",
        "Keep a time reserve: play routine moves faster so you still have time when the position becomes "
        "critical.",
        _with_clock,
        lambda g, m: m.serious and _low_clock(g, m),
    ),
)

NOT_MEASURED = (
    {
        "key": "piece_coordination",
        "label": "Piece coordination",
        "definition": "ChessLens has no reliable detector for piece coordination yet, so it does not "
        "report on it rather than guess.",
    },
)


# --- helpers ----------------------------------------------------------------------------------------
def _round(value: float | None, digits: int = 1) -> float | None:
    return None if value is None else round(value, digits)


def _per_100(count: int, moves: int) -> float | None:
    return round(100 * count / moves, 1) if moves else None


def _interval_per_100(count: int, moves: int) -> list[float] | None:
    if not moves:
        return None
    low, high = wilson_interval(count, moves)
    return [round(100 * low, 1), round(100 * high, 1)]


def _games_phrase(k: int, n: int) -> str:
    return f"{k} of {n} game" + ("" if n == 1 else "s")


def evidence_level(games_with: int, games_applicable: int) -> tuple[str, list[float] | None]:
    """Grade a category: none, observation or pattern, with the Wilson interval of the game share."""
    if games_with == 0:
        return "none", None
    low, high = wilson_interval(games_with, games_applicable)
    interval = [round(low, 3), round(high, 3)]
    is_pattern = (
        games_applicable >= PATTERN_MIN_GAMES
        and games_with >= PATTERN_MIN_OCCURRENCE_GAMES
        and low >= PATTERN_MIN_SHARE_LOW
    )
    return ("pattern" if is_pattern else "observation"), interval


def _evidence_sentence(evidence: str, games_with: int, games_applicable: int,
                       interval: list[float] | None) -> str:
    if games_applicable == 0:
        return "No analysed game gave a chance to measure this yet."
    if evidence == "none":
        return f"Not seen in {games_applicable} analysed game" + ("." if games_applicable == 1 else "s.")
    seen = f"Seen in {_games_phrase(games_with, games_applicable)}"
    if evidence == "pattern" and interval:
        return (f"{seen}: recurring across games (95 % interval: {round(interval[0] * 100)}–"
                f"{round(interval[1] * 100)} % of games).")
    if games_applicable < PATTERN_MIN_GAMES:
        return (f"{seen}. That is too few games to tell a habit from a one-off; at least "
                f"{PATTERN_MIN_GAMES} are needed.")
    return f"{seen}. Not frequent enough across games to call it a pattern yet."


# --- sections ---------------------------------------------------------------------------------------
def _category_report(category: Category, games: Sequence[GameRecord]) -> dict[str, Any]:
    games_applicable = 0
    moves_applicable = 0
    occurrences: list[tuple[GameRecord, MoveRecord]] = []
    for game in games:
        in_scope = [m for m in game.moves if m.counted and category.scope(game, m)]
        if not in_scope:
            continue
        games_applicable += 1
        moves_applicable += len(in_scope)
        occurrences.extend((game, m) for m in in_scope if category.matches(game, m))

    games_with = len({g.game_id for g, _ in occurrences})
    evidence, interval = evidence_level(games_with, games_applicable)
    recent = sorted(occurrences, key=lambda gm: (gm[0].when, gm[0].game_id, gm[1].ply), reverse=True)
    report: dict[str, Any] = {
        "key": category.key,
        "label": category.label,
        "definition": category.definition,
        "advice": category.advice,
        "measured": True,
        "evidence": evidence,
        "summary": _evidence_sentence(evidence, games_with, games_applicable, interval),
        "occurrences": len(occurrences),
        "games_with": games_with,
        "games_applicable": games_applicable,
        "moves_applicable": moves_applicable,
        "per_100_moves": _per_100(len(occurrences), moves_applicable),
        "share_of_games": round(games_with / games_applicable, 3) if games_applicable else None,
        "share_interval": interval,
        "examples": [
            {"game_id": g.game_id, "game_title": g.title, "ply": m.ply, "san": m.san,
             "classification": m.classification, "phase": m.phase}
            for g, m in recent[:EXAMPLES_PER_CATEGORY]
        ],
    }
    if category.key == "time_trouble":
        report["clock_comparison"] = _clock_comparison(games)
    return report


def _clock_comparison(games: Sequence[GameRecord]) -> dict[str, Any] | None:
    """Serious-error rate with a low clock vs. otherwise, over games with clock data."""
    low = [m for g in games for m in g.moves if m.counted and _with_clock(g, m) and _low_clock(g, m)]
    rest = [m for g in games for m in g.moves if m.counted and _with_clock(g, m) and not _low_clock(g, m)]
    if not low and not rest:
        return None

    def block(moves: list[MoveRecord]) -> dict[str, Any]:
        errors = sum(m.serious for m in moves)
        return {"moves": len(moves), "serious_errors": errors, "per_100_moves": _per_100(errors, len(moves)),
                "interval": _interval_per_100(errors, len(moves))}

    low_block, rest_block = block(low), block(rest)
    separated = bool(
        low_block["interval"] and rest_block["interval"] and low_block["interval"][0] > rest_block["interval"][1]
    )
    return {"low_clock": low_block, "otherwise": rest_block, "clearly_worse_when_low": separated}


def _phase_report(games: Sequence[GameRecord]) -> list[dict[str, Any]]:
    out = []
    for phase in PHASES:
        moves = [m for g in games for m in g.moves if m.counted and m.phase == phase]
        game_count = sum(1 for g in games if any(m.phase == phase and m.counted for m in g.moves))
        serious = sum(m.serious for m in moves)
        out.append({
            "phase": phase,
            "games": game_count,
            "moves": len(moves),
            "accuracy": _round(fmean(m.accuracy for m in moves)) if moves else None,
            "counts": {c: sum(m.classification == c for m in moves) for c in ERRORS},
            "serious_per_100_moves": _per_100(serious, len(moves)),
            "serious_interval": _interval_per_100(serious, len(moves)),
        })
    return out


def _timeline(games: Sequence[GameRecord]) -> list[dict[str, Any]]:
    return [
        {
            "game_id": g.game_id,
            "title": g.title,
            "date": g.when.isoformat(),
            "date_source": g.date_source,
            "color": g.color,
            "outcome": g.outcome,
            "accuracy": _round(g.accuracy),
            "serious_errors": sum(m.serious for m in g.moves),
            "moves": sum(m.counted for m in g.moves),
        }
        for g in games
    ]


def _trend(games: Sequence[GameRecord]) -> dict[str, Any]:
    values = [g.accuracy for g in games if g.accuracy is not None]
    base: dict[str, Any] = {"games": len(values), "min_games": TREND_MIN_GAMES}
    if len(values) < TREND_MIN_GAMES:
        return {**base, "status": "insufficient_data", "slope_per_game": None, "interval": None,
                "summary": f"A trend needs at least {TREND_MIN_GAMES} analysed games; you have {len(values)}."}
    trend = linear_trend(values)
    assert trend is not None  # len(values) >= TREND_MIN_GAMES >= 3
    if trend.excludes_zero:
        status = "improving" if trend.slope > 0 else "declining"
        summary = (f"Game accuracy is {status} by about {abs(trend.slope):.1f} points per game "
                   f"(95 % interval {trend.low:+.1f} to {trend.high:+.1f}).")
    else:
        status = "no_clear_trend"
        summary = (f"No clear trend: the change per game ({trend.slope:+.1f} points) is within the noise "
                   f"(95 % interval {trend.low:+.1f} to {trend.high:+.1f}).")
    return {**base, "status": status, "slope_per_game": round(trend.slope, 2),
            "interval": [round(trend.low, 2), round(trend.high, 2)], "summary": summary}


def _openings(games: Sequence[GameRecord]) -> list[dict[str, Any]]:
    groups: dict[tuple[str, str], list[GameRecord]] = defaultdict(list)
    for game in games:
        name = game.opening or (f"ECO {game.eco}" if game.eco else "Unknown opening")
        groups[(name, game.color)].append(game)
    rows: list[dict[str, Any]] = []
    for (name, color), members in groups.items():
        opening_moves = [m for g in members for m in g.moves if m.counted and m.phase == "opening"]
        outcomes = Counter(g.outcome for g in members)
        rows.append({
            "opening": name,
            "eco": next((g.eco for g in members if g.eco), ""),
            "color": color,
            "games": len(members),
            "results": {k: outcomes.get(k, 0) for k in ("win", "draw", "loss")},
            "opening_accuracy": _round(fmean(m.accuracy for m in opening_moves)) if opening_moves else None,
            "opening_serious_errors": sum(m.serious for m in opening_moves),
            "game_ids": [g.game_id for g in members],
        })
    rows.sort(key=lambda r: (-r["games"], r["opening"], r["color"]))
    return rows[:OPENINGS_LIMIT]


def _priorities(categories: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    ranked = sorted(
        (c for c in categories if c["measured"] and c["occurrences"]),
        # Patterns first; then the number of *distinct games* affected, so "1 of 2 games" never outranks
        # "3 of 7 games" just because its denominator is small.
        key=lambda c: (c["evidence"] != "pattern", -c["games_with"], -(c["share_of_games"] or 0), -c["occurrences"],
                       c["key"]),
    )
    return [
        {"key": c["key"], "label": c["label"], "evidence": c["evidence"], "summary": c["summary"],
         "advice": c["advice"], "examples": c["examples"]}
        for c in ranked[:PRIORITIES_LIMIT]
    ]


def build_report(games: Sequence[GameRecord], *, excluded: dict[str, int]) -> dict[str, Any]:
    """The whole analytics payload. ``games`` must be in chronological order."""
    accuracies = [a for g in games if (a := g.accuracy) is not None]
    counted = [m for g in games for m in g.moves if m.counted]
    counts = {c: sum(m.classification == c for m in counted) for c in ERRORS}
    outcomes = Counter(g.outcome for g in games)
    categories = [_category_report(c, games) for c in CATEGORIES]
    categories += [{**c, "measured": False, "evidence": "not_measured"} for c in NOT_MEASURED]
    return {
        "sample": {
            "games": len(games),
            "moves": len(counted),
            "excluded": excluded,
            "pattern_min_games": PATTERN_MIN_GAMES,
            "trend_min_games": TREND_MIN_GAMES,
            "enough_for_patterns": len(games) >= PATTERN_MIN_GAMES,
        },
        "accuracy": {
            "mean": _round(fmean(accuracies)) if accuracies else None,
            "min": _round(min(accuracies)) if accuracies else None,
            "max": _round(max(accuracies)) if accuracies else None,
        },
        "results": {k: outcomes.get(k, 0) for k in ("win", "draw", "loss", "unfinished")},
        "errors": {
            "counts": counts,
            "per_100_moves": {c: _per_100(n, len(counted)) for c, n in counts.items()},
        },
        "phases": _phase_report(games),
        "timeline": _timeline(games),
        "trend": _trend(games),
        "openings": _openings(games),
        "categories": categories,
        "priorities": _priorities(categories),
    }

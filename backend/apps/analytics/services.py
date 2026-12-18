"""Load the user's analysed games for the analytics report (a handful of queries, no N+1)."""

from __future__ import annotations

from collections import defaultdict
from typing import Any, Literal

from django.db.models import F

from apps.chess_analysis.models import AnalysisRun, MoveAnalysis, TacticalAnnotation
from apps.common.models import JobStatus
from apps.games.models import Game, GameResult

from .report import GameRecord, MoveRecord, build_report

ColorFilter = Literal["white", "black"] | None

_OUTCOME: dict[tuple[str, str], str] = {
    ("white", GameResult.WHITE_WINS): "win", ("black", GameResult.BLACK_WINS): "win",
    ("white", GameResult.BLACK_WINS): "loss", ("black", GameResult.WHITE_WINS): "loss",
}


def outcome_for(color: str, result: str) -> str:
    if result == GameResult.DRAW:
        return "draw"
    return _OUTCOME.get((color, result), "unfinished")


def _latest_completed_runs(owner: Any) -> dict[Any, AnalysisRun]:
    """The most recent completed analysis of each of the owner's games (PostgreSQL DISTINCT ON)."""
    runs = (
        AnalysisRun.objects.filter(game__owner=owner, status=JobStatus.COMPLETED)
        .order_by("game_id", F("finished_at").desc(nulls_last=True), "-created_at")
        .distinct("game_id")
        .only("id", "game_id")
    )
    return {run.game_id: run for run in runs}


def load_games(owner: Any, *, color: ColorFilter = None, last: int | None = None
               ) -> tuple[list[GameRecord], dict[str, int]]:
    """The user's analysed games in chronological order, plus counts of games left out and why."""
    runs = _latest_completed_runs(owner)
    owned = list(Game.objects.filter(owner=owner).only(
        "id", "white", "black", "user_color", "result", "played_on", "created_at", "opening", "eco",
        "has_clock_data",
    ))
    excluded = {
        "side_unknown": sum(1 for g in owned if not g.user_color and g.id in runs),
        "not_analysed": sum(1 for g in owned if g.id not in runs),
    }
    candidates = [g for g in owned if g.user_color and g.id in runs and (color is None or g.user_color == color)]
    candidates.sort(key=lambda g: (g.played_on or g.created_at.date(), g.created_at, str(g.id)))
    if last is not None:
        candidates = candidates[-last:]
    if not candidates:
        return [], excluded

    run_ids = [runs[g.id].id for g in candidates]
    side_of_run = {runs[g.id].id: g.user_color for g in candidates}
    moves_by_run: dict[Any, list[Any]] = defaultdict(list)
    rows = (
        MoveAnalysis.objects.filter(run_id__in=run_ids)
        .order_by("run_id", "ply")
        .values("id", "run_id", "ply", "color", "played_san", "phase", "classification", "accuracy", "flags",
                "game_move__clock_seconds")
    )
    for row in rows:
        if row["color"] == side_of_run[row["run_id"]]:
            moves_by_run[row["run_id"]].append(row)

    motifs: dict[int, dict[str, set[str]]] = defaultdict(lambda: {"played": set(), "confirmed": set(), "best": set()})
    move_ids = [row["id"] for moves in moves_by_run.values() for row in moves]
    for move_id, motif, line, confidence in TacticalAnnotation.objects.filter(move_id__in=move_ids).values_list(
        "move_id", "motif", "line", "confidence"
    ):
        bucket = motifs[move_id]
        if line == "best":
            bucket["best"].add(motif)
        else:
            bucket["played"].add(motif)
            if confidence == "engine_confirmed":
                bucket["confirmed"].add(motif)

    games: list[GameRecord] = []
    for game in candidates:
        run = runs[game.id]
        move_records = tuple(
            MoveRecord(
                ply=row["ply"],
                san=row["played_san"],
                phase=row["phase"],
                classification=row["classification"],
                accuracy=row["accuracy"],
                flags=frozenset(row["flags"] or ()),
                played_motifs=frozenset(motifs[row["id"]]["played"]),
                confirmed_played=frozenset(motifs[row["id"]]["confirmed"]),
                best_motifs=frozenset(motifs[row["id"]]["best"]),
                clock_seconds=row["game_move__clock_seconds"],
            )
            for row in moves_by_run[run.id]
        )
        color_name = game.user_color or "white"
        games.append(GameRecord(
            game_id=str(game.id),
            title=f"{game.white} vs {game.black}",
            color=color_name,
            outcome=outcome_for(color_name, game.result),
            when=game.played_on or game.created_at.date(),
            date_source="played" if game.played_on else "imported",
            opening=game.opening,
            eco=game.eco,
            has_clock=game.has_clock_data,
            moves=move_records,
        ))
    return games, excluded


def player_report(owner: Any, *, color: ColorFilter = None, last: int | None = None) -> dict[str, Any]:
    games, excluded = load_games(owner, color=color, last=last)
    report = build_report(games, excluded=excluded)
    report["filters"] = {"color": color, "last": last}
    return report

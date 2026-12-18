"""Player analytics: honest statistics (observation vs pattern vs trend), data loading and API."""

from __future__ import annotations

from datetime import date, timedelta
from statistics import fmean
from typing import Any

import pytest
from django.test import override_settings
from rest_framework.test import APIClient

from apps.analytics.report import (
    PATTERN_MIN_GAMES,
    TREND_MIN_GAMES,
    GameRecord,
    MoveRecord,
    build_report,
    evidence_level,
)
from apps.analytics.services import load_games, outcome_for
from apps.analytics.stats import linear_trend, t_critical_95, wilson_interval
from apps.chess_analysis.models import AnalysisRun, MoveAnalysis
from apps.chess_analysis.services import AnalysisExecutor, AnalysisService
from apps.common.models import JobStatus
from apps.games.models import Game
from apps.games.pgn import parse_pgn
from apps.games.services import create_game_from_parsed
from tests import pgn_fixtures as fx

FAST = "quick:depth=10,multipv=2"


# --- builders for synthetic games -----------------------------------------------------------------
def mv(ply: int, classification: str = "best", *, phase: str = "middlegame", accuracy: float | None = None,
       flags: tuple[str, ...] = (), played: tuple[str, ...] = (), confirmed: tuple[str, ...] = (),
       best: tuple[str, ...] = (), clock: float | None = None) -> MoveRecord:
    default_accuracy = {"blunder": 20.0, "mistake": 45.0, "inaccuracy": 70.0}.get(classification, 98.0)
    return MoveRecord(
        ply=ply, san=f"m{ply}", phase=phase, classification=classification,
        accuracy=default_accuracy if accuracy is None else accuracy,
        flags=frozenset(flags), played_motifs=frozenset(played), confirmed_played=frozenset(confirmed),
        best_motifs=frozenset(best), clock_seconds=clock,
    )


def game(index: int, moves: list[MoveRecord], *, outcome: str = "win", opening: str = "Italian Game",
         has_clock: bool = False, color: str = "white") -> GameRecord:
    return GameRecord(
        game_id=f"g{index:02d}", title=f"Game {index}", color=color, outcome=outcome,
        when=date(2026, 1, 1) + timedelta(days=index), date_source="played", opening=opening, eco="C50",
        has_clock=has_clock, moves=tuple(moves),
    )


def clean_game(index: int, accuracy: float = 95.0) -> GameRecord:
    return game(index, [mv(p, "best", accuracy=accuracy) for p in range(1, 21, 2)])


def fork_blunder_game(index: int) -> GameRecord:
    return game(index, [mv(1), mv(3), mv(5, "blunder", played=("fork",), confirmed=("material_loss",))])


def category(report: dict[str, Any], key: str) -> dict[str, Any]:
    return next(c for c in report["categories"] if c["key"] == key)


# --- statistics -----------------------------------------------------------------------------------
def test_wilson_interval_matches_reference_values() -> None:
    low, high = wilson_interval(5, 10)
    assert (round(low, 4), round(high, 4)) == (0.2366, 0.7634)
    low, high = wilson_interval(0, 10)
    assert low == 0.0 and round(high, 4) == 0.2775
    assert wilson_interval(0, 0) == (0.0, 1.0)
    with pytest.raises(ValueError, match="between"):
        wilson_interval(3, 2)


def test_t_critical_values() -> None:
    assert t_critical_95(1) == 12.706 and t_critical_95(10) == 2.228 and t_critical_95(30) == 2.042
    assert t_critical_95(45) == 2.0 and round(t_critical_95(500), 2) == 1.96
    with pytest.raises(ValueError):
        t_critical_95(0)


def test_linear_trend() -> None:
    rising = linear_trend([60.0 + 2 * i + (0.5 if i % 2 else -0.5) for i in range(10)])
    assert rising is not None and rising.excludes_zero and rising.low > 0 and round(rising.slope) == 2
    noisy = linear_trend([70.0, 90.0, 65.0, 88.0, 72.0, 85.0, 69.0, 87.0, 71.0])
    assert noisy is not None and not noisy.excludes_zero
    assert linear_trend([80.0, 81.0]) is None


# --- evidence grading -----------------------------------------------------------------------------
def test_a_single_game_never_establishes_a_pattern() -> None:
    report = build_report([fork_blunder_game(1)], excluded={"side_unknown": 0, "not_analysed": 0})
    tactics = category(report, "tactics_allowed")
    assert tactics["occurrences"] == 1 and tactics["games_with"] == 1
    assert tactics["evidence"] == "observation"
    assert "too few games" in tactics["summary"]
    assert not report["sample"]["enough_for_patterns"]
    assert report["trend"]["status"] == "insufficient_data"
    assert all(c["evidence"] != "pattern" for c in report["categories"])


def test_even_a_blunder_in_every_game_needs_enough_games() -> None:
    games = [fork_blunder_game(i) for i in range(PATTERN_MIN_GAMES - 1)]
    assert category(build_report(games, excluded={}), "tactics_allowed")["evidence"] == "observation"


def test_recurring_category_across_games_is_a_pattern() -> None:
    games = [fork_blunder_game(i) for i in range(4)] + [clean_game(i) for i in range(4, 7)]
    tactics = category(build_report(games, excluded={}), "tactics_allowed")
    assert tactics["games_with"] == 4 and tactics["games_applicable"] == 7
    assert tactics["evidence"] == "pattern"
    assert tactics["share_interval"][0] >= 0.2
    assert "recurring across games" in tactics["summary"]


def test_rare_category_in_many_games_stays_an_observation() -> None:
    games = [fork_blunder_game(0)] + [clean_game(i) for i in range(1, 12)]
    assert category(build_report(games, excluded={}), "tactics_allowed")["evidence"] == "observation"
    # Two affected games out of ten: still below the three-game minimum.
    assert evidence_level(2, 10)[0] == "observation"
    assert evidence_level(0, 10) == ("none", None)


def test_categories_match_the_right_moves() -> None:
    g = game(1, [
        mv(1, "mistake", phase="opening"),
        mv(3, "blunder", flags=("allowed_mate",)),
        mv(5, "inaccuracy", played=("fork",)),        # inaccuracies are not counted as tactical errors
        mv(7, "mistake", best=("fork",)),
        mv(9, "best", flags=("missed_opportunity",)),  # flagged by the engine even when not a mistake
        mv(11, "blunder", phase="endgame", played=("hanging_piece",)),
    ])
    report = build_report([g], excluded={})
    assert category(report, "opening_errors")["occurrences"] == 1
    assert category(report, "endgame_errors")["occurrences"] == 1
    assert category(report, "king_safety")["occurrences"] == 1
    assert category(report, "tactics_allowed")["occurrences"] == 0
    assert category(report, "missed_tactics")["occurrences"] == 2
    assert category(report, "material_blunders")["occurrences"] == 1
    coordination = category(report, "piece_coordination")
    assert coordination["measured"] is False and coordination["evidence"] == "not_measured"


def test_forced_moves_are_left_out_of_rates() -> None:
    g = game(1, [mv(1, "forced"), mv(3, "forced"), mv(5, "blunder"), mv(7)])
    report = build_report([g], excluded={})
    assert report["sample"]["moves"] == 2
    assert report["errors"]["per_100_moves"]["blunder"] == 50.0


def test_time_trouble_needs_clock_data() -> None:
    no_clock = build_report([fork_blunder_game(1)], excluded={})
    trouble = category(no_clock, "time_trouble")
    assert trouble["games_applicable"] == 0 and trouble["evidence"] == "none"
    assert "No analysed game" in trouble["summary"] and trouble["clock_comparison"] is None

    clocked = game(2, [mv(1, clock=300.0), mv(3, clock=200.0), mv(5, "mistake", clock=120.0),
                       mv(7, "blunder", clock=25.0), mv(9, clock=20.0)], has_clock=True)
    trouble = category(build_report([clocked], excluded={}), "time_trouble")
    # Threshold = max(10 s, 10 % of 300 s) = 30 s: only the blunder at 25 s counts.
    assert trouble["occurrences"] == 1 and trouble["examples"][0]["ply"] == 7
    comparison = trouble["clock_comparison"]
    assert comparison["low_clock"]["moves"] == 2 and comparison["otherwise"]["moves"] == 3
    assert comparison["clearly_worse_when_low"] is False  # two moves prove nothing


def test_trend_requires_enough_games_and_a_clear_signal() -> None:
    few = [clean_game(i, 60 + 3 * i) for i in range(TREND_MIN_GAMES - 1)]
    assert build_report(few, excluded={})["trend"]["status"] == "insufficient_data"

    improving = [clean_game(i, 60 + 3 * i + (1 if i % 2 else -1)) for i in range(TREND_MIN_GAMES)]
    trend = build_report(improving, excluded={})["trend"]
    assert trend["status"] == "improving" and trend["interval"][0] > 0

    noisy = [clean_game(i, acc) for i, acc in enumerate([70, 90, 66, 88, 73, 85, 69, 87, 72])]
    assert build_report(noisy, excluded={})["trend"]["status"] == "no_clear_trend"


def test_priorities_rank_patterns_first_and_cite_evidence() -> None:
    games = [fork_blunder_game(i) for i in range(4)] + [clean_game(i) for i in range(4, 7)]
    games.append(game(7, [mv(1, "mistake", phase="endgame")]))
    priorities = build_report(games, excluded={})["priorities"]
    assert len(priorities) == 3
    patterns = [p for p in priorities if p["evidence"] == "pattern"]
    assert patterns and priorities[: len(patterns)] == patterns  # patterns come first
    assert all(p["examples"] and p["advice"] for p in priorities)
    assert build_report([clean_game(1)], excluded={})["priorities"] == []


def test_priorities_prefer_more_affected_games_over_a_small_denominator() -> None:
    # Endgame mistakes: 1 of 1 endgame game (100 %). Opening mistakes: 3 of 7 games (43 %).
    games = [game(i, [mv(1, "mistake", phase="opening")]) for i in range(3)]
    games += [clean_game(i) for i in range(3, 6)]
    games.append(game(6, [mv(1), mv(41, "mistake", phase="endgame")]))
    keys = [p["key"] for p in build_report(games, excluded={})["priorities"]]
    assert keys.index("opening_errors") < keys.index("endgame_errors")


def test_summary_numbers_are_plain_aggregates() -> None:
    games = [game(1, [mv(1, accuracy=90.0), mv(3, "mistake", accuracy=50.0)], outcome="loss"),
             game(2, [mv(1, accuracy=100.0)], outcome="draw", opening="", color="black")]
    report = build_report(games, excluded={"side_unknown": 2, "not_analysed": 1})
    assert report["accuracy"] == {"mean": 85.0, "min": 70.0, "max": 100.0}
    assert report["results"] == {"win": 0, "draw": 1, "loss": 1, "unfinished": 0}
    assert report["sample"]["excluded"] == {"side_unknown": 2, "not_analysed": 1}
    names = {row["opening"] for row in report["openings"]}
    assert names == {"Italian Game", "ECO C50"}
    assert [t["game_id"] for t in report["timeline"]] == ["g01", "g02"]


def test_empty_report() -> None:
    report = build_report([], excluded={"side_unknown": 0, "not_analysed": 0})
    assert report["accuracy"]["mean"] is None and report["timeline"] == [] and report["priorities"] == []
    assert report["trend"]["status"] == "insufficient_data"


def test_outcome_from_the_users_side() -> None:
    assert outcome_for("white", "1-0") == "win" and outcome_for("black", "1-0") == "loss"
    assert outcome_for("black", "0-1") == "win" and outcome_for("white", "1/2-1/2") == "draw"
    assert outcome_for("white", "*") == "unfinished"


# --- database + API (real Stockfish analysis) -----------------------------------------------------
@pytest.fixture
def _no_broker(monkeypatch: Any) -> None:
    monkeypatch.setattr("apps.chess_analysis.services.enqueue_analysis", lambda run: None)


def import_game(owner: Any, pgn: str, side: str | None) -> Game:
    g = create_game_from_parsed(owner, parse_pgn(pgn, max_games=1, max_plies=600).games[0])
    g.user_color = side
    g.save(update_fields=["user_color"])
    return g


def analyse(owner: Any, g: Game) -> AnalysisRun:
    with override_settings(ANALYSIS_PRESET_OVERRIDES=FAST):
        run, _ = AnalysisService().start(game=g, user=owner, preset="quick")
    AnalysisExecutor().execute(str(run.id))
    run.refresh_from_db()
    assert run.status == JobStatus.COMPLETED
    return run


@pytest.mark.engine
@pytest.mark.django_db
@pytest.mark.usefixtures("_no_broker")
def test_report_uses_only_the_users_side_of_analysed_games(user: Any, other_user: Any,
                                                          auth_client: APIClient) -> None:
    shilling = import_game(user, fx.SHILLING_TRAP, "white")  # Alice (White) falls into the trap
    run = analyse(user, shilling)
    analyse(user, import_game(user, fx.OPERA_GAME, None))   # side unknown → excluded, but counted
    import_game(user, fx.OPERA_GAME, "white")                # never analysed → excluded
    analyse(other_user, import_game(other_user, fx.OPERA_GAME, "white"))  # someone else's game

    response = auth_client.get("/api/analytics/report/")
    assert response.status_code == 200
    report = response.json()
    assert report["sample"]["games"] == 1
    assert report["sample"]["excluded"] == {"side_unknown": 1, "not_analysed": 1}
    # The same number the game page shows: mean accuracy of the user's side in that analysis.
    assert report["accuracy"]["mean"] == run.summary["white"]["accuracy"]
    white_moves = MoveAnalysis.objects.filter(run=run, color="white").exclude(classification="forced")
    assert report["sample"]["moves"] == white_moves.count()
    assert report["results"]["loss"] == 1
    assert [t["game_id"] for t in report["timeline"]] == [str(shilling.id)]
    assert all(c["evidence"] in ("none", "observation", "not_measured") for c in report["categories"])
    serious = [m for m in white_moves if m.classification in ("mistake", "blunder")]
    assert sum(t["serious_errors"] for t in report["timeline"]) == len(serious)
    trouble = next(c for c in report["categories"] if c["key"] == "time_trouble")
    assert trouble["games_applicable"] == 1  # the Shilling game has [%clk] data

    assert auth_client.get("/api/analytics/report/?color=black").json()["sample"]["games"] == 0


@pytest.mark.engine
@pytest.mark.django_db
@pytest.mark.usefixtures("_no_broker")
def test_latest_completed_analysis_wins(user: Any) -> None:
    g = import_game(user, fx.SHILLING_TRAP, "white")
    analyse(user, g)
    newest = analyse(user, g)
    AnalysisRun.objects.filter(game=g).exclude(id=newest.id).update(finished_at=None)
    games, _ = load_games(user)
    assert len(games) == 1
    expected = fmean(MoveAnalysis.objects.filter(run=newest, color="white").values_list("accuracy", flat=True))
    assert games[0].accuracy == pytest.approx(expected)


@pytest.mark.django_db
def test_report_requires_login_and_valid_filters(api_client: APIClient, auth_client: APIClient) -> None:
    assert api_client.get("/api/analytics/report/").status_code in (401, 403)
    bad = auth_client.get("/api/analytics/report/?color=green&last=7")
    assert bad.status_code == 400
    assert {d["field"] for d in bad.json()["error"]["details"]} == {"color", "last"}
    ok = auth_client.get("/api/analytics/report/?color=white&last=10")
    assert ok.status_code == 200 and ok.json()["filters"] == {"color": "white", "last": 10}


@pytest.mark.django_db
def test_new_aliases_fill_in_unknown_sides_without_overriding_choices(user: Any, auth_client: APIClient) -> None:
    unknown = import_game(user, fx.SHILLING_TRAP, None)          # Alice vs Bob
    chosen = import_game(user, fx.SHILLING_TRAP, "black")        # user said they were Black
    response = auth_client.patch("/api/auth/me/", {"player_aliases": ["alice"]}, format="json")
    assert response.status_code == 200
    unknown.refresh_from_db()
    chosen.refresh_from_db()
    assert unknown.user_color == "white" and chosen.user_color == "black"

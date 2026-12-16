"""End-to-end analysis pipeline against the real Stockfish binary (marker: engine)."""

from __future__ import annotations

from typing import Any

import chess
import pytest
from django.test import override_settings

from apps.chess_analysis.engine import EngineUnavailableError, SearchLimits, StockfishEngine, get_engine
from apps.chess_analysis.models import AnalysisRun, PositionAnalysis
from apps.chess_analysis.services import AnalysisExecutor, AnalysisService, ProbeService, run_probe
from apps.common.models import JobStatus
from apps.games.pgn import parse_pgn
from apps.games.services import create_game_from_parsed
from tests import pgn_fixtures as fx

pytestmark = [pytest.mark.engine, pytest.mark.django_db]
FAST = "quick:depth=10,multipv=2"


@pytest.fixture(autouse=True)
def _no_broker(monkeypatch: Any) -> list[Any]:
    started: list[Any] = []
    monkeypatch.setattr("apps.chess_analysis.services.enqueue_analysis", started.append)
    return started


def import_game(user: Any, pgn: str = fx.SHILLING_TRAP) -> Any:
    return create_game_from_parsed(user, parse_pgn(pgn, max_games=1, max_plies=600).games[0])


def run_analysis(user: Any, game: Any, force: bool = False) -> AnalysisRun:
    with override_settings(ANALYSIS_PRESET_OVERRIDES=FAST):
        run, _ = AnalysisService().start(game=game, user=user, preset="quick", force=force)
    AnalysisExecutor().execute(str(run.id))
    run.refresh_from_db()
    return run


def test_engine_adapter_multipv_and_mate_in_one() -> None:
    engine = get_engine()
    assert engine.name.startswith("Stockfish")
    lines = engine.analyse(chess.Board(), SearchLimits(depth=8, time_s=2, multipv=2))
    assert len(lines) == 2 and lines[0].pv and lines[0].depth
    mate = engine.analyse(chess.Board("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1"), SearchLimits(depth=8, time_s=2, multipv=1))
    assert mate[0].eval.mate == 1 and mate[0].pv[0] == "d1d8"
    # Black to move with a mate: mate score must be negative (White-relative).
    black = engine.analyse(chess.Board("3r2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1"), SearchLimits(depth=8, time_s=2, multipv=1))
    assert black[0].eval.mate == -1


def test_full_pipeline_on_shilling_trap(user: Any) -> None:
    game = import_game(user)
    run = run_analysis(user, game)
    assert run.status == JobStatus.COMPLETED, run.error_message
    assert run.positions_done == run.positions_total == 15
    assert run.engine_name.startswith("Stockfish")

    final = run.positions.get(ply=14)
    assert final.terminal == "checkmate" and final.eval_winner == "black" and final.eval_mate == 0
    assert final.lines.count() == 0

    moves = {m.ply: m for m in run.moves.all()}
    assert len(moves) == 14
    assert moves[1].color == "white" and moves[2].color == "black"
    # 5.Nxf7?? (ply 9) loses to ...Qxg2 — a serious error by White.
    assert moves[9].classification in ("mistake", "blunder")
    # Black's final move is mate: best and no loss.
    assert moves[14].played_san == "Nf3#" and moves[14].win_loss == 0
    summary = run.summary
    assert summary["black"]["accuracy"] > summary["white"]["accuracy"]
    assert summary["key_moments"]
    # Every PV stored in SAN is legal from its position.
    for position in run.positions.prefetch_related("lines"):
        for line in position.lines.all():
            board = chess.Board(position.fen)
            for san in line.moves_san:
                board.push_san(san)


def test_mistakes_have_traceable_annotations(user: Any) -> None:
    run = run_analysis(user, import_game(user))
    flagged = [m for m in run.moves.prefetch_related("annotations") if m.classification in ("mistake", "blunder")]
    assert flagged
    assert any(m.annotations.exists() for m in flagged)
    for move in flagged:
        for annotation in move.annotations.all():
            assert annotation.confidence in ("engine_confirmed", "heuristic")
            assert annotation.line in ("played", "best")


def test_cache_is_reused_on_rerun(user: Any) -> None:
    game = import_game(user)
    first = run_analysis(user, game)
    second = run_analysis(user, game, force=True)
    assert second.id != first.id and second.status == JobStatus.COMPLETED
    assert second.cache_hits == 14  # every non-terminal position came from the cache
    assert list(second.moves.values_list("classification", flat=True)) == \
        list(first.moves.values_list("classification", flat=True))


def test_start_is_deduplicated(user: Any) -> None:
    game = import_game(user)
    with override_settings(ANALYSIS_PRESET_OVERRIDES=FAST):
        a, created_a = AnalysisService().start(game=game, user=user, preset="quick")
        b, created_b = AnalysisService().start(game=game, user=user, preset="quick")
    assert created_a and not created_b and a.id == b.id


def test_cancel_before_execution(user: Any) -> None:
    game = import_game(user)
    with override_settings(ANALYSIS_PRESET_OVERRIDES=FAST):
        run, _ = AnalysisService().start(game=game, user=user, preset="quick")
    AnalysisService().cancel(run)
    AnalysisExecutor().execute(str(run.id))
    run.refresh_from_db()
    assert run.status == JobStatus.CANCELLED and run.positions.count() == 0


def test_resume_skips_existing_positions(user: Any) -> None:
    game = import_game(user)
    with override_settings(ANALYSIS_PRESET_OVERRIDES=FAST):
        run, _ = AnalysisService().start(game=game, user=user, preset="quick")
    PositionAnalysis.objects.create(run=run, ply=0, fen=chess.STARTING_FEN, eval_cp=20, best_move_uci="e2e4")
    AnalysisExecutor().execute(str(run.id))
    run.refresh_from_db()
    assert run.status == JobStatus.COMPLETED
    assert run.positions.get(ply=0).eval_cp == 20  # untouched


def test_engine_unavailable_fails_gracefully(user: Any) -> None:
    game = import_game(user)
    with override_settings(ANALYSIS_PRESET_OVERRIDES=FAST):
        run, _ = AnalysisService().start(game=game, user=user, preset="quick")
    broken = StockfishEngine("/nonexistent/stockfish", threads=1, hash_mb=16, startup_timeout=2)

    def factory() -> StockfishEngine:
        broken.ensure_started()
        return broken

    AnalysisExecutor(engine_factory=factory).execute(str(run.id))
    run.refresh_from_db()
    assert run.status == JobStatus.FAILED and run.error_code == "engine_unavailable"
    assert "/nonexistent" not in run.error_message
    with pytest.raises(EngineUnavailableError):
        broken.ensure_started()


def test_engine_restarts_after_crash() -> None:
    engine = StockfishEngine(get_engine().path, threads=1, hash_mb=16, startup_timeout=5)
    engine.ensure_started()
    assert engine._engine is not None
    engine._engine.transport.kill()  # simulate a crash  # type: ignore[attr-defined]
    lines = engine.analyse(chess.Board(), SearchLimits(depth=6, time_s=2, multipv=1))
    assert lines
    engine.close()


def test_probe_roundtrip(monkeypatch: Any) -> None:
    calls: list[str] = []
    monkeypatch.setattr("apps.chess_analysis.tasks.probe_position.apply_async",
                        lambda args, **kw: calls.append(args[0]))
    fen = "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3"
    with override_settings(ENGINE_PROBE_DEPTH=8):
        assert ProbeService().evaluate(fen)["status"] == "pending"
        assert ProbeService().evaluate(fen)["status"] == "pending"
        assert len(calls) == 1  # de-duplicated while pending
        run_probe(fen)
        done = ProbeService().evaluate(fen)
    assert done["status"] == "completed" and done["lines"][0]["moves_san"]

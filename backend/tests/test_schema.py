"""The database schema (roadmap Day 08, docs/database/SCHEMA.md).

Covers what the models promise beyond single endpoints: migrations build an empty database and reverse
cleanly; every foreign key is indexed and no index repeats another; the checks refuse impossible values;
deleting a game, a video or an account removes every row and stored file under it (BF-2); the ownership
rules that span tables hold and are detected when broken; long PGN text is stored compressed; the schema
diagram matches the models.
"""

from __future__ import annotations

import os
import random
import subprocess
import sys
import uuid
from collections.abc import Callable
from datetime import timedelta
from pathlib import Path
from typing import Any
from urllib.parse import quote

import chess
import chess.pgn
import psycopg
import pytest
from django.apps import apps
from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import IntegrityError, connection, models, transaction
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.ai_coach.models import CoachExplanation
from apps.ai_coach.services import CoachService
from apps.chess_analysis.models import (
    AnalysisRun,
    MoveAnalysis,
    PositionAnalysis,
    PrincipalVariation,
    TacticalAnnotation,
)
from apps.chess_analysis.services import AnalysisExecutor, AnalysisService
from apps.common.integrity import ownership_violations
from apps.common.models import JobStatus
from apps.games.models import Game, GameMove, PgnImport
from apps.games.pgn import parse_pgn
from apps.games.services import create_game_from_parsed
from apps.sharing.models import ShareLink
from apps.sharing.services import ShareService
from apps.video_rendering import encoder as video_encoder
from apps.video_rendering import services as video_services
from apps.video_rendering.config import VideoConfig
from apps.video_rendering.models import VideoRender, random_file_name
from tests import pgn_fixtures as fx
from tools.schema_diagram import APPS, SCHEMA_DOC, document_block, render_diagram

BACKEND = Path(__file__).resolve().parents[1]
FAST = "quick:depth=10,multipv=2"


def our_models() -> list[type[models.Model]]:
    return [m for label in APPS for m in apps.get_app_config(label).get_models() if not m._meta.auto_created]


# -- the diagram and the migrations ---------------------------------------------------------------------
def test_schema_diagram_matches_the_models() -> None:
    assert document_block(SCHEMA_DOC.read_text()) == render_diagram(), (
        "docs/database/SCHEMA.md is out of date: run `uv run python tools/schema_diagram.py --write` in backend/"
    )


@pytest.mark.django_db
def test_models_and_migrations_agree() -> None:
    call_command("makemigrations", "--check", "--dry-run", verbosity=0)


@pytest.mark.django_db
def test_migrations_build_an_empty_database_and_reverse_cleanly() -> None:
    """Every migration applies to an empty database, unapplies, and applies again, in a throwaway database."""
    db = connection.settings_dict
    name = f"chesslens_migrations_{uuid.uuid4().hex[:10]}"
    credentials = quote(db["USER"]) + (f":{quote(db['PASSWORD'])}" if db["PASSWORD"] else "")
    url = f"postgres://{credentials}@{db['HOST'] or '127.0.0.1'}:{db['PORT'] or 5432}/{name}"
    env = {**os.environ, "DATABASE_URL": url, "DJANGO_SETTINGS_MODULE": "config.settings_test"}
    admin = {"host": db["HOST"] or None, "port": db["PORT"] or None, "user": db["USER"],
             "password": db["PASSWORD"] or None, "dbname": db["NAME"]}

    def manage(*args: str) -> str:
        done = subprocess.run(  # noqa: S603 - fixed arguments, our own manage.py
            [sys.executable, "manage.py", *args], cwd=BACKEND, env=env, capture_output=True, text=True, check=False
        )
        assert done.returncode == 0, f"manage.py {' '.join(args)} failed:\n{done.stdout}\n{done.stderr}"
        return done.stdout

    with psycopg.connect(**admin, autocommit=True) as conn:
        conn.execute(f'CREATE DATABASE "{name}"')
    try:
        # Refuse to touch anything but the throwaway database: the next steps drop every table.
        shown = manage("shell", "-c", "from django.db import connection; print(connection.settings_dict['NAME'])")
        assert shown.strip().splitlines()[-1] == name
        manage("migrate", "--noinput")
        manage("migrate", "users", "zero", "--noinput")  # unapplies every migration of ours, newest first
        manage("migrate", "--noinput")
        manage("migrate", "--check")
    finally:
        with psycopg.connect(**admin, autocommit=True) as conn:
            conn.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')


# -- indexes ---------------------------------------------------------------------------------------------
INDEXES_SQL = """
SELECT i.relname, ix.indisunique, ix.indpred IS NOT NULL,
       array(SELECT a.attname FROM unnest(ix.indkey::int2[]) WITH ORDINALITY k(n, o)
             JOIN pg_attribute a ON a.attrelid = ix.indrelid AND a.attnum = k.n ORDER BY k.o),
       array(SELECT c.opcname FROM unnest(ix.indclass::oid[]) WITH ORDINALITY k(n, o)
             JOIN pg_opclass c ON c.oid = k.n ORDER BY k.o)
FROM pg_index ix JOIN pg_class i ON i.oid = ix.indexrelid
WHERE ix.indrelid = %s::regclass
"""


def table_indexes(table: str) -> list[tuple[str, bool, bool, list[str], list[str]]]:
    with connection.cursor() as cursor:
        cursor.execute(INDEXES_SQL, [table])
        return [(n, u, p, list(cols), list(ops)) for n, u, p, cols, ops in cursor.fetchall()]


@pytest.mark.django_db
def test_every_foreign_key_leads_an_index() -> None:
    """Cascades and per-parent lists look rows up by their foreign key, so each one needs an index."""
    missing = []
    for model in our_models():
        indexes = [cols for _, _, partial, cols, _ in table_indexes(model._meta.db_table) if not partial]
        missing += [f"{model._meta.label}.{field.name}" for field in model._meta.concrete_fields
                    if field.is_relation and not any(cols[0] == field.column for cols in indexes)]
    assert not missing


@pytest.mark.django_db
def test_no_index_repeats_another() -> None:
    """An index whose columns start another index costs writes and space and serves no query (Day 08)."""
    repeated = []
    for model in our_models():
        indexes = table_indexes(model._meta.db_table)
        for name, unique, partial, cols, ops in indexes:
            if unique or partial:
                continue
            repeated += [
                f"{name} is covered by {other}" for other, _, other_partial, other_cols, other_ops in indexes
                if other != name and not other_partial
                and other_cols[: len(cols)] == cols and other_ops[: len(ops)] == ops
            ]
    assert not repeated


# -- checks ----------------------------------------------------------------------------------------------
@pytest.fixture
def rows(user: Any) -> dict[str, models.Model]:
    """One row of every kind, written directly: these tests are about the database, not the engine."""
    game = create_game_from_parsed(user, parse_pgn(fx.SHILLING_TRAP, max_games=1, max_plies=600).games[0])
    run = AnalysisRun.objects.create(game=game, requested_by=user, status=JobStatus.COMPLETED, preset="quick",
                                     config={}, config_hash="h")
    position = PositionAnalysis.objects.create(run=run, ply=0, fen=game.initial_fen, eval_cp=20)
    line = PrincipalVariation.objects.create(position=position, rank=1, eval_cp=20, moves_uci=[], moves_san=[])
    first = game.moves.get(ply=1)
    move = MoveAnalysis.objects.create(
        run=run, game_move=first, ply=1, color="white", played_uci="e2e4", played_san="e4",
        before_cp=20, after_cp=25, played_eval_source="best", win_before=0.5, win_after=0.5, win_loss=0.0,
        accuracy=100.0, classification="best", phase="opening",
    )
    annotation = TacticalAnnotation.objects.create(move=move, motif="fork", line="played", confidence="heuristic",
                                                   description="")
    explanation = CoachExplanation.objects.create(
        move=move, level="beginner", status=JobStatus.COMPLETED, source="engine", prompt_version="t",
        facts_hash="h", content={"headline": "e4"}, engine_checked=True,
    )
    video = VideoRender.objects.create(owner=user, run=run, config={}, fingerprint="f", fps=30, width=1280,
                                       height=720)
    return {"game": game, "game_move": first, "run": run, "position": position, "line": line, "move": move,
            "annotation": annotation, "explanation": explanation, "video": video}


REFUSED = [
    ("game", {"result": "2-0"}, "game_result_valid"),
    ("game", {"user_color": ""}, "game_user_color_valid"),
    ("game", {"eco": "Z99"}, "game_eco_valid"),
    ("game", {"eco": "c41"}, "game_eco_valid"),
    ("game", {"date": "5 March"}, "game_date_valid"),
    ("game", {"date": "????.??.??"}, "game_date_valid"),  # unknown is ""
    ("game_move", {"ply": 0}, "game_move_ply_positive"),
    ("run", {"status": "complete"}, "analysis_status_valid"),
    ("position", {"eval_mate": 3, "eval_winner": "white"}, "position_eval_valid"),  # cp and mate both set
    ("position", {"eval_cp": None}, "position_eval_valid"),  # neither set
    ("position", {"eval_cp": None, "eval_mate": 2, "eval_winner": "black"}, "position_eval_valid"),  # wrong side
    ("position", {"eval_winner": "white"}, "position_eval_valid"),  # a winner without a mate score
    ("line", {"rank": 0}, "pv_rank_positive"),
    ("line", {"eval_cp": None, "eval_mate": 0, "eval_winner": ""}, "pv_eval_valid"),  # checkmate, no winner
    ("move", {"ply": 0}, "move_ply_positive"),
    ("move", {"color": "w"}, "move_color_valid"),
    ("move", {"classification": "brilliant"}, "move_classification_valid"),
    ("move", {"phase": "late"}, "move_phase_valid"),
    ("move", {"after_cp": None}, "move_after_eval_valid"),
    ("move", {"before_mate": -1, "before_winner": "black"}, "move_before_eval_valid"),
    ("annotation", {"line": "maybe"}, "annotation_line_valid"),
    ("annotation", {"confidence": "certain"}, "annotation_confidence_valid"),
    ("explanation", {"status": JobStatus.QUEUED}, "explanation_checked_has_content"),
    ("explanation", {"content": None}, "explanation_checked_has_content"),
    ("explanation", {"source": "gpt"}, "explanation_source_valid"),
    ("explanation", {"level": "expert"}, "explanation_level_valid"),
    ("explanation", {"status": "done", "engine_checked": False}, "explanation_status_valid"),
    ("video", {"status": "rendering"}, "video_status_valid"),
    ("video", {"stage": "encoding"}, "video_stage_valid"),
]


@pytest.mark.django_db
@pytest.mark.parametrize(("kind", "changes", "constraint"), REFUSED,
                         ids=[f"{name}-{'-'.join(changes)}" for _, changes, name in REFUSED])
def test_database_refuses_impossible_values(
    rows: dict[str, models.Model], kind: str, changes: dict[str, Any], constraint: str
) -> None:
    row = rows[kind]
    with pytest.raises(IntegrityError) as refused, transaction.atomic():
        type(row).objects.filter(pk=row.pk).update(**changes)
    assert constraint in str(refused.value)


@pytest.mark.django_db
def test_database_accepts_the_edge_values(rows: dict[str, models.Model]) -> None:
    position = PositionAnalysis.objects.filter(pk=rows["position"].pk)
    position.update(eval_cp=None, eval_mate=0, eval_winner="black")  # checkmate on the board
    position.update(eval_cp=None, eval_mate=-4, eval_winner="black")
    Game.objects.filter(pk=rows["game"].pk).update(user_color=None)  # side unknown
    Game.objects.filter(pk=rows["game"].pk).update(eco="", date="")  # both unknown
    Game.objects.filter(pk=rows["game"].pk).update(eco="E99", date="2024.??.??")  # a partial date
    CoachExplanation.objects.filter(pk=rows["explanation"].pk).update(
        status=JobStatus.QUEUED, content=None, engine_checked=False, source=""
    )


# -- cascades, files and ownership (real analyses) ----------------------------------------------------
@pytest.fixture
def media(tmp_path: Path, settings: Any) -> Path:
    settings.STORAGES = {
        **settings.STORAGES,
        "default": {"BACKEND": "django.core.files.storage.FileSystemStorage",
                    "OPTIONS": {"location": str(tmp_path), "base_url": None}},
    }
    settings.VIDEO_FPS = 4
    return tmp_path


@pytest.fixture
def no_queues(monkeypatch: Any) -> None:
    monkeypatch.setattr("apps.chess_analysis.services.enqueue_analysis", lambda run: None)
    monkeypatch.setattr("apps.video_rendering.services.enqueue_render", lambda video: None)


def owned_graph(owner: Any) -> dict[str, Any]:
    """An import, a game, a real analysis, an explanation, a stored video file and a public link."""
    pgn_import = PgnImport.objects.create(owner=owner, source="paste", raw_text=fx.SHILLING_TRAP, game_count=1)
    parsed = parse_pgn(fx.SHILLING_TRAP, max_games=1, max_plies=600).games[0]
    game = create_game_from_parsed(owner, parsed, pgn_import)
    with override_settings(ANALYSIS_PRESET_OVERRIDES=FAST):
        run, _ = AnalysisService().start(game=game, user=owner, preset="quick")
    AnalysisExecutor().execute(str(run.id))
    run.refresh_from_db()
    assert run.status == JobStatus.COMPLETED
    worst = MoveAnalysis.objects.filter(run=run).order_by("-win_loss").first()
    assert worst is not None
    with override_settings(AI_PROVIDER="none"):
        explanation, _ = CoachService().request(run, worst.ply, "beginner")
    # The file's bytes do not matter here, only that it is stored and must go with its row.
    name = default_storage.save(random_file_name(), ContentFile(b"\x00\x00\x00\x18ftypisom"))
    video = VideoRender.objects.create(
        owner=owner, run=run, config={}, fingerprint=uuid.uuid4().hex, fps=4, width=1080, height=1080,
        status=JobStatus.COMPLETED, stage="done", file_name=name, file_size=12,
        expires_at=timezone.now() + timedelta(days=1),
    )
    share = ShareService().create(owner=owner, game_id=game.id, video_id=video.id)
    return {"import": pgn_import, "game": game, "run": run, "explanation": explanation, "video": video,
            "share": share, "file": name}


def rows_under(game: Game) -> dict[str, int]:
    return {
        "moves": GameMove.objects.filter(game=game).count(),
        "runs": AnalysisRun.objects.filter(game=game).count(),
        "positions": PositionAnalysis.objects.filter(run__game=game).count(),
        "lines": PrincipalVariation.objects.filter(position__run__game=game).count(),
        "move_analyses": MoveAnalysis.objects.filter(run__game=game).count(),
        "annotations": TacticalAnnotation.objects.filter(move__run__game=game).count(),
        "explanations": CoachExplanation.objects.filter(move__run__game=game).count(),
        "videos": VideoRender.objects.filter(run__game=game).count(),
        "shares": ShareLink.objects.filter(game=game).count(),
    }


@pytest.fixture
def graphs(user: Any, other_user: Any, media: Path, no_queues: None) -> tuple[dict[str, Any], dict[str, Any]]:
    return owned_graph(user), owned_graph(other_user)


@pytest.mark.engine
@pytest.mark.django_db
def test_deleting_a_game_removes_everything_under_it_and_its_file(
    user: Any, graphs: tuple[dict[str, Any], dict[str, Any]], django_capture_on_commit_callbacks: Any
) -> None:
    mine, theirs = graphs
    before = rows_under(mine["game"])
    assert all(before[k] > 0 for k in ("moves", "runs", "positions", "lines", "move_analyses", "explanations",
                                        "videos", "shares"))
    theirs_before = rows_under(theirs["game"])
    client = APIClient()
    client.force_login(user)
    with django_capture_on_commit_callbacks(execute=True):
        assert client.delete(f"/api/games/{mine['game'].id}/").status_code == 204
    assert set(rows_under(mine["game"]).values()) == {0}
    assert not default_storage.exists(mine["file"])  # BF-2: the MP4 went with its rows
    assert PgnImport.objects.filter(id=mine["import"].id).exists()  # the import outlives its games
    assert rows_under(theirs["game"]) == theirs_before and default_storage.exists(theirs["file"])
    assert set(ownership_violations().values()) == {0}


@pytest.mark.engine
@pytest.mark.django_db
def test_a_rolled_back_delete_keeps_the_file(
    graphs: tuple[dict[str, Any], dict[str, Any]], django_capture_on_commit_callbacks: Any
) -> None:
    mine, _ = graphs
    game_id = mine["game"].id  # delete() clears the instance's id even when the transaction rolls back
    with django_capture_on_commit_callbacks(execute=True) as callbacks, pytest.raises(RuntimeError), \
            transaction.atomic():
        mine["game"].delete()
        raise RuntimeError("roll back")
    assert not callbacks
    assert Game.objects.filter(id=game_id).exists() and default_storage.exists(mine["file"])


@pytest.mark.engine
@pytest.mark.django_db
def test_deleting_an_account_removes_its_files_only(
    user: Any, graphs: tuple[dict[str, Any], dict[str, Any]], django_capture_on_commit_callbacks: Any
) -> None:
    mine, theirs = graphs
    owner_id = user.id
    with django_capture_on_commit_callbacks(execute=True):
        user.delete()
    assert not default_storage.exists(mine["file"]) and default_storage.exists(theirs["file"])
    assert not Game.objects.filter(owner_id=owner_id).exists()
    assert not PgnImport.objects.filter(owner_id=owner_id).exists()


@pytest.mark.engine
@pytest.mark.django_db
def test_deleting_a_video_or_an_import_keeps_what_points_at_it(
    graphs: tuple[dict[str, Any], dict[str, Any]], django_capture_on_commit_callbacks: Any
) -> None:
    mine, _ = graphs
    with django_capture_on_commit_callbacks(execute=True):
        video_services.VideoService().delete(mine["video"])
    assert not default_storage.exists(mine["file"])
    mine["share"].refresh_from_db()
    assert mine["share"].video is None  # the link stays, without the video
    mine["import"].delete()
    mine["game"].refresh_from_db()
    assert mine["game"].source_import is None  # games outlive the import they came from


@pytest.mark.engine
@pytest.mark.django_db
def test_a_video_deleted_while_finalising_leaves_no_file(
    user: Any, media: Path, no_queues: None, monkeypatch: Any, caplog: Any
) -> None:
    graph = owned_graph(user)
    config = VideoConfig(aspect="square", speed="fast", target_duration=20)
    video, _ = video_services.VideoService().start(user=user, run=graph["run"], config=config)
    finish = video_encoder.Mp4Encoder.finish

    def finish_then_vanish(self: Any, *args: Any, **kwargs: Any) -> int:
        size = finish(self, *args, **kwargs)
        VideoRender.objects.filter(id=video.id).delete()  # the owner deletes the game at this moment
        return size

    monkeypatch.setattr(video_encoder.Mp4Encoder, "finish", finish_then_vanish)
    video_services.RenderExecutor().execute(str(video.id))
    assert not VideoRender.objects.filter(id=video.id).exists()
    assert {p.name for p in media.glob("videos/*")} == {Path(graph["file"]).name}  # only the fixture's file
    assert not [r for r in caplog.records if r.levelname == "ERROR"]


@pytest.mark.django_db
def test_purge_removes_old_files_that_no_row_refers_to(user: Any, media: Path) -> None:
    """Files orphaned before the BF-2 fix are cleaned up by the hourly purge, after a day's grace."""
    run = AnalysisRun.objects.create(
        game=create_game_from_parsed(user, parse_pgn(fx.SHILLING_TRAP, max_games=1, max_plies=600).games[0]),
        status=JobStatus.COMPLETED, preset="quick", config={}, config_hash="h",
    )
    kept = default_storage.save(random_file_name(), ContentFile(b"kept"))
    VideoRender.objects.create(owner=user, run=run, config={}, fingerprint="f", fps=4, width=1080, height=1080,
                               status=JobStatus.COMPLETED, stage="done", file_name=kept,
                               expires_at=timezone.now() + timedelta(days=1))
    orphan = default_storage.save(random_file_name(), ContentFile(b"orphan"))
    fresh = default_storage.save(random_file_name(), ContentFile(b"being written"))
    temporary = default_storage.save("videos/.render-abc.mp4", ContentFile(b"encoding"))
    two_days_ago = timezone.now().timestamp() - 2 * 24 * 3600
    for name in (kept, orphan):
        os.utime(default_storage.path(name), (two_days_ago, two_days_ago))
    assert video_services.purge_expired() == {"files": 0, "jobs": 0, "orphans": 1}
    assert not default_storage.exists(orphan)
    assert all(default_storage.exists(name) for name in (kept, fresh, temporary))


BREAKS: dict[str, Callable[[dict[str, Any], dict[str, Any]], Any]] = {
    "game_import_has_another_owner": lambda a, b: Game.objects.filter(id=a["game"].id).update(
        source_import=b["import"]),
    "run_requested_by_someone_else": lambda a, b: AnalysisRun.objects.filter(id=a["run"].id).update(
        requested_by=b["game"].owner),
    "move_analysis_of_another_game": lambda a, b: MoveAnalysis.objects.filter(run=a["run"], ply=1).update(
        game_move=GameMove.objects.get(game=b["game"], ply=1)),
    "video_owner_is_not_game_owner": lambda a, b: VideoRender.objects.filter(id=a["video"].id).update(
        owner=b["game"].owner),
    "share_owner_is_not_game_owner": lambda a, b: ShareLink.objects.filter(id=a["share"].id).update(
        owner=b["game"].owner),
    "share_run_of_another_game": lambda a, b: ShareLink.objects.filter(id=a["share"].id).update(run=b["run"]),
    "share_video_of_another_run": lambda a, b: ShareLink.objects.filter(id=a["share"].id).update(
        video=b["video"]),
}


@pytest.mark.engine
@pytest.mark.django_db
def test_ownership_rules_hold_and_each_break_is_detected(graphs: tuple[dict[str, Any], dict[str, Any]]) -> None:
    mine, theirs = graphs
    assert set(ownership_violations()) == set(BREAKS)
    assert set(ownership_violations().values()) == {0}
    call_command("check_ownership", verbosity=0)
    for rule, corrupt in BREAKS.items():
        savepoint = transaction.savepoint()
        corrupt(mine, theirs)
        assert ownership_violations()[rule] >= 1, rule
        with pytest.raises(CommandError):
            call_command("check_ownership", verbosity=0)
        transaction.savepoint_rollback(savepoint)
    assert set(ownership_violations().values()) == {0}


# -- storage of long PGN text ---------------------------------------------------------------------------
def long_game(seed: int, plies: int = 300) -> str:
    """A legal game of random moves with clock comments. It is less repetitive than real play, so it is a
    cautious sample for compression; it is storage test data only, never shown or analysed."""
    rng, board, game = random.Random(seed), chess.Board(), chess.pgn.Game()
    game.headers.update({"Event": f"Storage sample {seed}", "White": f"White {seed}", "Black": f"Black {seed}"})
    node, clock = game, 600.0
    for _ in range(plies):
        legal = list(board.legal_moves)
        if not legal:
            break
        move = rng.choice(legal)
        node = node.add_variation(move)
        board.push(move)
        clock = max(1.0, clock - rng.uniform(0.5, 9.0))
        node.set_clock(clock)
    return str(game)


@pytest.mark.django_db
def test_long_pgn_is_stored_compactly(user: Any) -> None:
    """The raw import is compressed by PostgreSQL (TOAST); a game keeps its mainline only, with the clocks in
    a numeric column, so its PGN is a fraction of the uploaded text."""
    text = "\n\n".join(long_game(seed) for seed in range(settings.PGN_MAX_GAMES_PER_IMPORT))
    assert len(text.encode()) <= settings.PGN_MAX_UPLOAD_BYTES
    pgn_import = PgnImport.objects.create(owner=user, source="paste", raw_text=text, game_count=50)
    uploaded = long_game(7)
    game = create_game_from_parsed(user, parse_pgn(uploaded, max_games=1, max_plies=600).games[0])
    with connection.cursor() as cursor:
        cursor.execute("SELECT octet_length(raw_text), pg_column_size(raw_text) FROM games_pgnimport WHERE id = %s",
                       [pgn_import.id])
        raw, stored = cursor.fetchone()
        cursor.execute("SELECT pg_column_size(pgn) FROM games_game WHERE id = %s", [game.id])
        (game_stored,) = cursor.fetchone()
    assert stored < raw * 0.5, f"import text stored at {stored / raw:.0%} of its size"
    assert game_stored < len(uploaded) * 0.3, f"{game_stored} bytes stored for a {len(uploaded)}-byte game"
    assert game.moves.exclude(clock_seconds=None).count() == game.ply_count  # the clocks were kept

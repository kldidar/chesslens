"""Video generator: planner, renderer, real MP4 encoding, jobs and API.

Unit tests use a synthetic game so they run without Stockfish; the API tests analyse a real game
(marker: engine) and render real MP4 files at a low frame rate to stay fast.
"""

from __future__ import annotations

import hashlib
import io
import json
import re
from datetime import timedelta
from pathlib import Path
from typing import Any

import chess
import chess.pgn
import imageio_ffmpeg
import pytest
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from apps.ai_coach.context import build_move_context
from apps.ai_coach.deterministic import explain
from apps.ai_coach.models import CoachExplanation
from apps.ai_coach.validation import validate_draft
from apps.chess_analysis.models import AnalysisRun, MoveAnalysis
from apps.chess_analysis.services import AnalysisExecutor, AnalysisService
from apps.common.models import JobStatus
from apps.games.pgn import parse_pgn
from apps.games.services import create_game_from_parsed
from apps.video_rendering import render, services
from apps.video_rendering.config import VideoConfig
from apps.video_rendering.encoder import Mp4Encoder
from apps.video_rendering.models import VideoRender
from apps.video_rendering.palette import PALETTE_FILE, PaletteError, hex_rgb, load_palette, parse_palette
from apps.video_rendering.render import FrameRenderer, move_anim
from apps.video_rendering.scenes import (
    LineDemo,
    Moment,
    MovePoint,
    PlanError,
    SideSummary,
    VideoInput,
    plan_video,
)
from tests import pgn_fixtures as fx

FAST = "quick:depth=10,multipv=2"
SCHOLAR = "1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#"
OPERA_MOVES = (
    "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 "
    "10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#"
)


# -- synthetic input ----------------------------------------------------------------------------------
def synthetic_input(pgn: str = SCHOLAR, moment_plies: tuple[int, ...] = (6,)) -> VideoInput:
    game = chess.pgn.read_game(io.StringIO(pgn))
    assert game is not None
    board = game.board()
    moves: list[MovePoint] = []
    for ply, move in enumerate(game.mainline_moves(), start=1):
        before = board.fen()
        san = board.san(move)
        board.push(move)
        moves.append(MovePoint(ply, san, move.uci(), before, board.fen(),
                               "blunder" if ply in moment_plies else "good", 50.0 + ply / 2, f"+0.{ply:02d}"))
    moments = []
    for ply in moment_plies:
        point = moves[ply - 1]
        after = chess.Board(point.fen_after)
        reply = sorted(after.legal_moves, key=lambda m: m.uci())[0]
        moments.append(Moment(
            ply=ply, move_label=f"{(ply + 1) // 2}{'.' if ply % 2 else '…'} {point.san}", classification="blunder",
            eval_before="+0.30", eval_after="M1", win_loss=40.0 + ply, flags=["allowed_mate"],
            headline=f"{point.san} allowed mate",
            sections=[("Why it's a mistake", "It allows a mate in one."), ("Takeaway", "Check every check.")],
            source="engine", checked=True,
            reply=LineDemo("reply", point.fen_after, [reply.uci()], [after.san(reply)]), best=None,
        ))
    return VideoInput(
        title="Synthetic", subtitle="Test", result="1-0", initial_fen=chess.STARTING_FEN, initial_white_win=50.0,
        moves=moves, moments=moments, white=SideSummary("W", 1500, 90.0, {"blunder": 0}),
        black=SideSummary("B", None, 40.0, {"blunder": 1}), lessons=["Check every check."], credit="Test engine",
    )


def render_mp4(path: Path, data: VideoInput, config: VideoConfig, fps: int) -> int:
    plan = plan_video(data, config, fps, 240)
    with Mp4Encoder(path, *config.size, fps) as encoder:
        for frame in FrameRenderer(data, plan, config).frames():
            encoder.write(frame)
        encoder.finish()
    return plan.total_frames


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


# -- config + planner ---------------------------------------------------------------------------------
def test_config_validation() -> None:
    config = VideoConfig(title="  My   game ", moments=[9, 3, 3])
    assert config.title == "My game" and config.moments == [3, 9]
    with pytest.raises(ValueError):
        VideoConfig.model_validate({"aspect": "landscape", "codec": "h265"})
    with pytest.raises(ValueError):
        VideoConfig(moments=[0])
    assert VideoConfig().fingerprint("run", 30) == VideoConfig().fingerprint("run", 30)
    assert VideoConfig().fingerprint("run", 30) != VideoConfig(theme="slate").fingerprint("run", 30)


def test_plan_is_deterministic_and_complete() -> None:
    data = synthetic_input()
    config = VideoConfig()
    first, second = plan_video(data, config, 30, 240), plan_video(data, config, 30, 240)
    assert first.to_dict() == second.to_dict()
    kinds = [s.kind for s in first.segments]
    assert kinds[0] == "title" and kinds[-1] == "summary"
    assert kinds.count("move") == len(data.moves)
    assert {"moment", "explain", "line", "back"} <= set(kinds)
    assert first.moments == [6]


def test_plan_degrades_to_fit_target_duration() -> None:
    data = synthetic_input(OPERA_MOVES, moment_plies=(10, 16, 22, 30))
    roomy = plan_video(data, VideoConfig(target_duration=600), 30, 600)
    tight = plan_video(data, VideoConfig(target_duration=40), 30, 600)
    assert roomy.duration > tight.duration
    assert roomy.moments == [10, 16, 22, 30] and not roomy.condensed
    assert tight.seconds_per_move < roomy.seconds_per_move
    assert tight.condensed and tight.dropped_moments  # lowest-priority moments dropped first
    assert set(tight.moments) | set(tight.dropped_moments) == {10, 16, 22, 30}
    assert 30 in tight.moments  # the highest win-loss moment survives


def test_plan_rejects_unknown_moment_and_respects_server_cap() -> None:
    data = synthetic_input()
    with pytest.raises(PlanError):
        plan_video(data, VideoConfig(moments=[3]), 30, 240)
    with pytest.raises(PlanError):
        plan_video(data, VideoConfig(target_duration=20), 30, 5)


@pytest.mark.parametrize(
    ("moves", "travellers", "captured"),
    [
        (["e2e4", "d7d5", "e4d5"], 1, "bP"),
        (["e2e4", "g8f6", "e4e5", "d7d5", "e5d6"], 1, "bP"),  # en passant
        (["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "e1g1"], 2, None),  # castling moves the rook too
    ],
)
def test_move_animation_pieces(moves: list[str], travellers: int, captured: str | None) -> None:
    board = chess.Board()
    for uci in moves[:-1]:
        board.push_uci(uci)
    anim = move_anim(board, chess.Move.from_uci(moves[-1]))
    assert len(anim.travellers) == travellers
    assert (anim.captured[0] if anim.captured else None) == captured


# -- renderer + encoder -------------------------------------------------------------------------------
@pytest.mark.parametrize("aspect", ["landscape", "portrait", "square"])
def test_frames_have_the_requested_size(aspect: str) -> None:
    data = synthetic_input()
    config = VideoConfig(aspect=aspect)  # type: ignore[arg-type]
    plan = plan_video(data, config, 4, 240)
    frames = list(FrameRenderer(data, plan, config).frames())
    assert len(frames) == plan.total_frames
    assert {f.size for f in frames} == {config.size}
    assert len({f.tobytes() for f in frames[:: max(1, len(frames) // 8)]}) > 3  # it actually changes


# -- colours: the design tokens (DUP-1, ADR-0016) -----------------------------------------------------
def test_renderer_has_no_colours_of_its_own() -> None:
    source = Path(render.__file__).read_text(encoding="utf-8")
    assert not re.findall(r"#[0-9a-fA-F]{3,8}\b", source)
    assert not re.findall(r"\b(?:INK|FOG|LENS)_\d+\b", source)
    assert "hex_rgb(" not in source


def test_renderer_colours_are_the_graphite_tokens() -> None:
    data = json.loads(PALETTE_FILE.read_text(encoding="utf-8"))
    assert data["theme"] == "graphite"
    roles = {name: hex_rgb(value) for name, value in data["roles"].items()}
    assert roles["primary"] == render.PRIMARY
    assert roles["sunken"] == render.SUNKEN
    assert roles["accent"] == render.ACCENT
    assert render.CLASS_COLORS["blunder"] == roles["q-blunder"]
    assert roles["chart-white-fill"] == render.CHART_WHITE_FILL
    assert hex_rgb(data["board"]["arrow-refutation"]) == render.REPLY_ARROW_COLOR
    assert render.THEMES["walnut"] == (
        hex_rgb(data["board_themes"]["walnut"]["light"]),
        hex_rgb(data["board_themes"]["walnut"]["dark"]),
    )


def test_frames_are_painted_in_token_colours() -> None:
    data = synthetic_input()
    config = VideoConfig(aspect="landscape")
    plan = plan_video(data, config, 4, 240)
    renderer = FrameRenderer(data, plan, config)
    frame = list(renderer.frames())[plan.total_frames // 2]
    bx, by, _ = renderer.layout.board
    assert frame.getpixel((bx - 2, by - 2)) == render.CONTROL  # the board's frame
    width, height = frame.size
    for xy in ((0, 0), (width - 1, 0), (0, height - 1), (width - 1, height - 1)):
        # The background shades from canvas behind the board to sunken at the edges.
        pixel = frame.getpixel(xy)
        assert isinstance(pixel, tuple)
        assert all(min(a, b) <= c <= max(a, b) for a, b, c in zip(render.SUNKEN, render.CANVAS, pixel, strict=True))


def test_palette_rejects_a_missing_or_malformed_colour() -> None:
    good = json.loads(PALETTE_FILE.read_text(encoding="utf-8"))
    assert load_palette().roles["primary"] == hex_rgb(good["roles"]["primary"])
    missing = json.loads(json.dumps(good))
    del missing["roles"]["accent"]
    with pytest.raises(PaletteError, match="accent"):
        parse_palette(missing)
    malformed = json.loads(json.dumps(good))
    malformed["board_themes"]["slate"]["dark"] = "slate"
    with pytest.raises(PaletteError, match="#rrggbb"):
        parse_palette(malformed)


def test_real_mp4_is_deterministic(tmp_path: Path) -> None:
    data = synthetic_input()
    config = VideoConfig(aspect="square", speed="fast")
    fps = 6
    frames = render_mp4(tmp_path / "a.mp4", data, config, fps)
    render_mp4(tmp_path / "b.mp4", data, config, fps)
    raw = (tmp_path / "a.mp4").read_bytes()
    assert raw[4:8] == b"ftyp"  # ISO base media (MP4) container
    assert sha256(tmp_path / "a.mp4") == sha256(tmp_path / "b.mp4")
    counted, seconds = imageio_ffmpeg.count_frames_and_secs(str(tmp_path / "a.mp4"))
    assert counted == frames
    assert abs(seconds - frames / fps) < 0.5
    assert not list(tmp_path.glob(".render-*"))  # temporary file renamed into place


def test_encoder_failure_leaves_no_partial_file(tmp_path: Path) -> None:
    destination = tmp_path / "out.mp4"
    with pytest.raises(ValueError), Mp4Encoder(destination, 64, 64, 5) as encoder:
        encoder.write(Image.new("RGB", (32, 32)))  # wrong size
    assert not destination.exists()
    assert not list(tmp_path.glob(".render-*"))


def test_an_aborted_encoder_closes_its_pipe(tmp_path: Path) -> None:
    """A worker renders many videos, so a failed one must not leave its pipe to FFmpeg open."""
    with pytest.raises(ValueError), Mp4Encoder(tmp_path / "out.mp4", 64, 64, 5) as encoder:
        encoder.write(Image.new("RGB", (64, 64)))  # a frame that is still in the buffer when FFmpeg stops
        encoder.write(Image.new("RGB", (32, 32)))
    process = encoder._proc
    assert process is not None and process.stdin is not None
    assert process.returncode is not None
    assert process.stdin.closed


# -- jobs + API (real analysis) -----------------------------------------------------------------------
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
def queued(monkeypatch: Any) -> list[VideoRender]:
    jobs: list[VideoRender] = []
    monkeypatch.setattr("apps.chess_analysis.services.enqueue_analysis", lambda run: None)
    monkeypatch.setattr("apps.video_rendering.services.enqueue_render", jobs.append)
    return jobs


@pytest.fixture
def session_client(user: Any) -> APIClient:
    client = APIClient()
    client.force_login(user)
    return client


def analyse(user: Any, pgn: str = fx.SHILLING_TRAP) -> AnalysisRun:
    game = create_game_from_parsed(user, parse_pgn(pgn, max_games=1, max_plies=600).games[0])
    with override_settings(ANALYSIS_PRESET_OVERRIDES=FAST):
        run, _ = AnalysisService().start(game=game, user=user, preset="quick")
    AnalysisExecutor().execute(str(run.id))
    run.refresh_from_db()
    assert run.status == JobStatus.COMPLETED
    return run


def body(response: Any) -> bytes:
    return b"".join(response.streaming_content)


@pytest.mark.engine
@pytest.mark.django_db
def test_video_input_uses_only_engine_backed_text(user: Any, queued: list[VideoRender]) -> None:
    run = analyse(user)
    data = services.build_video_input(run, VideoConfig())
    assert data.moments, "the Shilling trap has explainable mistakes"
    for moment in data.moments:
        move = MoveAnalysis.objects.get(run=run, ply=moment.ply)
        assert moment.source == "engine" and moment.checked
        assert moment.eval_after == move.eval_after.format()
        if moment.reply:  # the line shown is the stored engine line, replayed legally
            ctx = build_move_context(move)
            assert ctx.reply_line is not None
            assert moment.reply.san == ctx.reply_line.san[: len(moment.reply.san)]
    # An AI explanation is used only once it passed validation for exactly these facts.
    move = MoveAnalysis.objects.get(run=run, ply=data.moments[0].ply)
    ctx = build_move_context(move)
    content = explain(ctx, "intermediate").model_copy(update={"headline": "A checked AI headline"})
    assert validate_draft(content, ctx).ok
    explanation = CoachExplanation.objects.create(
        move=move, level="intermediate", status=JobStatus.COMPLETED, source="ai", prompt_version="coach-v1",
        facts_hash=ctx.fingerprint(), content=content.model_dump(), engine_checked=False,
    )
    assert services.build_video_input(run, VideoConfig()).moments[0].source == "engine"
    explanation.engine_checked = True
    explanation.save()
    first = services.build_video_input(run, VideoConfig()).moments[0]
    assert first.source == "ai" and first.headline == "A checked AI headline"
    explanation.facts_hash = "stale"
    explanation.save()
    assert services.build_video_input(run, VideoConfig()).moments[0].source == "engine"


@pytest.mark.engine
@pytest.mark.django_db
def test_video_api_end_to_end(
    user: Any, other_user: Any, session_client: APIClient, media: Path, queued: list[VideoRender],
    django_capture_on_commit_callbacks: Any,
) -> None:
    run = analyse(user)
    plan = session_client.post(f"/api/analyses/{run.id}/videos/plan/", {"aspect": "square"}, format="json")
    assert plan.status_code == 200, plan.content
    assert plan.json()["candidates"] and plan.json()["plan"]["frames"] > 0

    bad = session_client.post(f"/api/analyses/{run.id}/videos/", {"aspect": "cinema"}, format="json")
    assert bad.status_code == 400 and bad.json()["error"]["code"] == "validation_error"
    missing = session_client.post(f"/api/analyses/{run.id}/videos/", {"moments": [1]}, format="json")
    assert missing.status_code == 400 and missing.json()["error"]["code"] == "invalid_video_config"

    config = {"aspect": "square", "title": "Shilling trap", "speed": "fast", "target_duration": 45}
    with django_capture_on_commit_callbacks(execute=True):
        created = session_client.post(f"/api/analyses/{run.id}/videos/", config, format="json")
    assert created.status_code == 201, created.content
    video_id = created.json()["id"]
    assert created.json()["status"] == "queued" and created.json()["download_url"] is None
    with django_capture_on_commit_callbacks(execute=True):
        again = session_client.post(f"/api/analyses/{run.id}/videos/", config, format="json")
    assert again.status_code == 200 and again.json()["id"] == video_id  # deduplicated
    assert len(queued) == 1

    services.RenderExecutor().execute(video_id)
    detail = session_client.get(f"/api/videos/{video_id}/").json()
    assert detail["status"] == "completed" and detail["stage"] == "done"
    assert detail["progress"]["frames_done"] == detail["progress"]["frames_total"] > 0
    assert detail["file_size"] > 1000 and detail["expires_at"]
    assert str(media) not in str(detail)  # no storage paths leak

    response = session_client.get(detail["download_url"])
    assert response.status_code == 200 and response["Content-Type"] == "video/mp4"
    assert response["Content-Disposition"] == 'attachment; filename="chesslens-shilling-trap-square.mp4"'
    content = body(response)
    assert content[4:8] == b"ftyp" and len(content) == detail["file_size"]
    ranged = session_client.get(detail["file_url"], HTTP_RANGE="bytes=0-99")
    assert ranged.status_code == 206 and ranged["Content-Range"] == f"bytes 0-99/{len(content)}"
    assert body(ranged) == content[:100]
    assert session_client.get(detail["file_url"], HTTP_RANGE="bytes=999999999-").status_code == 416

    # Same config after completion: the finished file is reused instead of rendering again.
    reuse = session_client.post(f"/api/analyses/{run.id}/videos/", config, format="json")
    assert reuse.status_code == 200 and reuse.json()["id"] == video_id

    # Other users cannot see, download, start or delete it.
    intruder = APIClient()
    intruder.force_login(other_user)
    assert intruder.get(f"/api/videos/{video_id}/").status_code == 404
    assert intruder.get(detail["download_url"]).status_code == 404
    assert intruder.post(f"/api/analyses/{run.id}/videos/", config, format="json").status_code == 404
    assert intruder.delete(f"/api/videos/{video_id}/").status_code == 404
    assert APIClient().get(detail["download_url"]).status_code == 401

    # Expiry: the file is purged and the link answers 410.
    VideoRender.objects.filter(id=video_id).update(expires_at=timezone.now() - timedelta(seconds=1))
    assert services.purge_expired() == {"files": 1, "jobs": 0, "orphans": 0}
    assert session_client.get(f"/api/videos/{video_id}/file/").status_code == 410
    assert session_client.get(f"/api/videos/{video_id}/").json()["expired"] is True
    assert not list(media.glob("videos/*.mp4"))

    assert session_client.delete(f"/api/videos/{video_id}/").status_code == 204
    assert not VideoRender.objects.filter(id=video_id).exists()


@pytest.mark.engine
@pytest.mark.django_db
def test_cancel_limits_and_failures(
    user: Any, session_client: APIClient, media: Path, queued: list[VideoRender], settings: Any
) -> None:
    run = analyse(user)
    settings.VIDEO_MAX_ACTIVE_PER_USER = 1
    first = session_client.post(f"/api/analyses/{run.id}/videos/", {"aspect": "square"}, format="json").json()
    limited = session_client.post(f"/api/analyses/{run.id}/videos/", {"aspect": "portrait"}, format="json")
    assert limited.status_code == 409 and limited.json()["error"]["code"] == "too_many_active_videos"

    cancelled = session_client.post(f"/api/videos/{first['id']}/cancel/").json()
    assert cancelled["status"] == "cancelled"
    services.RenderExecutor().execute(first["id"])  # a late worker does nothing
    assert VideoRender.objects.get(id=first["id"]).status == JobStatus.CANCELLED

    # Cancellation while rendering stops at the next progress report and removes the partial file.
    second = session_client.post(f"/api/analyses/{run.id}/videos/", {"aspect": "portrait"}, format="json").json()
    calls = {"n": 0}
    original = services.RenderExecutor._report

    def cancel_midway(video: VideoRender, frames_done: int) -> None:
        calls["n"] += 1
        VideoRender.objects.filter(id=video.id).update(cancel_requested=True)
        original(video, frames_done)

    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(services, "PROGRESS_INTERVAL_S", 0.0)
        mp.setattr(services.RenderExecutor, "_report", staticmethod(cancel_midway))
        services.RenderExecutor().execute(second["id"])
    assert VideoRender.objects.get(id=second["id"]).status == JobStatus.CANCELLED and calls["n"] == 1
    assert not list(media.rglob("*.mp4"))

    # A broken encoder is reported with a safe, generic message (no paths, no exception text).
    third = session_client.post(f"/api/analyses/{run.id}/videos/", {"aspect": "landscape"}, format="json").json()
    with override_settings(FFMPEG_PATH="/nonexistent/ffmpeg"):
        services.RenderExecutor().execute(third["id"])
    failed = session_client.get(f"/api/videos/{third['id']}/").json()
    assert failed["status"] == "failed" and failed["error"]["code"] == "encoder_failed"
    assert "/nonexistent" not in str(failed)
    assert not list(media.rglob("*.mp4"))


@pytest.mark.django_db
def test_video_requires_completed_owned_analysis(
    user: Any, other_user: Any, session_client: APIClient, queued: list[VideoRender]
) -> None:
    game = create_game_from_parsed(user, parse_pgn(fx.SHILLING_TRAP, max_games=1, max_plies=600).games[0])
    run, _ = AnalysisService().start(game=game, user=user, preset="quick")
    pending = session_client.post(f"/api/analyses/{run.id}/videos/", {}, format="json")
    assert pending.status_code == 409 and pending.json()["error"]["code"] == "analysis_not_ready"
    intruder = APIClient()
    intruder.force_login(other_user)
    assert intruder.post(f"/api/analyses/{run.id}/videos/plan/", {}, format="json").status_code == 404

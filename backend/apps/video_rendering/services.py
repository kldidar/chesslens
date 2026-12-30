"""Video jobs: build the scene input from stored analysis, plan, render, encode, store, expire.

Web tier: :class:`VideoService` validates a config (by planning it), deduplicates identical
requests and enqueues. Worker tier: :class:`RenderExecutor` renders frames straight into FFmpeg,
reporting real progress (frames encoded / frames planned) and honouring cancellation.
"""

from __future__ import annotations

import logging
import time
from dataclasses import replace
from datetime import timedelta
from pathlib import Path
from typing import Any

import chess
from celery.exceptions import SoftTimeLimitExceeded
from django.conf import settings
from django.core.files.storage import default_storage
from django.db import transaction
from django.utils import timezone

from apps.ai_coach import deterministic
from apps.ai_coach.context import EXPLAINABLE_CLASSES, EXPLAINABLE_FLAGS, EngineLineInfo, build_move_context
from apps.ai_coach.models import CoachExplanation, ExplanationSource
from apps.ai_coach.schemas import CoachExplanationContent
from apps.ai_coach.validation import validate_draft
from apps.chess_analysis.models import AnalysisRun, MoveAnalysis, PositionAnalysis
from apps.chess_analysis.services import build_boards
from apps.common.exceptions import ConflictError, DomainError
from apps.common.models import ACTIVE_JOB_STATUSES, FINAL_JOB_STATUSES, JobStatus

from .config import VideoConfig
from .encoder import EncoderError, Mp4Encoder
from .models import RenderStage, VideoRender, random_file_name
from .render import FrameRenderer, moment_label
from .scenes import LineDemo, Moment, MovePoint, Plan, PlanError, SideSummary, VideoInput, plan_video
from .storage import remove_stored_file

logger = logging.getLogger(__name__)

SECTION_TITLES = (
    ("why_mistake", "Why it's a mistake"),
    ("what_to_play", "What to play instead"),
    ("how_to_improve", "Takeaway"),
)
RESULT_LABELS = {"1-0": "1-0", "0-1": "0-1", "1/2-1/2": "½-½", "*": "Unfinished"}
PROGRESS_INTERVAL_S = 0.5
MAX_LESSONS = 3


# -- input ----------------------------------------------------------------------------------------------
def _line_demo(kind: str, fen: str, line: EngineLineInfo | None) -> LineDemo | None:
    """Engine line as UCI + SAN, replayed with python-chess (stops at the first illegal move)."""
    if line is None:
        return None
    board = chess.Board(fen)
    uci: list[str] = []
    san: list[str] = []
    for move_san in line.san:
        try:
            move = board.parse_san(move_san)
        except ValueError:
            break
        uci.append(move.uci())
        san.append(board.san(move))
        board.push(move)
    return LineDemo(kind, fen, uci, san) if uci else None  # type: ignore[arg-type]


def _explanation(move: MoveAnalysis, level: str, stored: dict[int, CoachExplanation]) -> tuple[
    CoachExplanationContent, str, bool, Any
]:
    """Text for a moment: a stored AI explanation that passed validation for these exact facts,
    otherwise the deterministic engine-based explanation (validated here as well)."""
    ctx = build_move_context(move)
    existing = stored.get(move.id)
    if (
        existing is not None and existing.status == JobStatus.COMPLETED and existing.engine_checked
        and existing.source == ExplanationSource.AI and existing.facts_hash == ctx.fingerprint() and existing.content
    ):
        return CoachExplanationContent.model_validate(existing.content), "ai", True, ctx
    content = deterministic.explain(ctx, level)  # type: ignore[arg-type]
    return content, "engine", validate_draft(content, ctx).ok, ctx


def _subtitle(run: AnalysisRun) -> str:
    game = run.game
    parts = [game.event, game.date.replace("??", "").strip(".") if game.date else "", game.opening]
    return " · ".join(p.strip() for p in parts if p and p.strip() not in ("", "?"))


def build_video_input(run: AnalysisRun, config: VideoConfig) -> VideoInput:
    game = run.game
    boards = build_boards(game)
    analyses = list(run.moves.select_related("game_move__game").order_by("ply"))
    positions = {p.ply: p for p in PositionAnalysis.objects.filter(run=run)}

    def white_win(ply: int) -> tuple[float, str]:
        position = positions.get(ply)
        if position is None:
            return 50.0, ""
        evaluation = position.evaluation
        return evaluation.win_percent(chess.WHITE), evaluation.format()

    moves: list[MovePoint] = []
    for move in analyses:
        win, label = white_win(move.ply)
        moves.append(MovePoint(
            ply=move.ply, san=move.played_san, uci=move.played_uci, fen_before=boards[move.ply - 1].fen(),
            fen_after=boards[move.ply].fen(), classification=move.classification, white_win=win, eval_label=label,
        ))
    candidates = [
        m for m in analyses
        if m.classification in EXPLAINABLE_CLASSES or EXPLAINABLE_FLAGS & set(m.flags or [])
    ]
    stored = {
        e.move_id: e for e in CoachExplanation.objects.filter(move__in=candidates, level=config.level)
    }
    moments: list[Moment] = []
    for move in candidates:
        content, source, checked, ctx = _explanation(move, config.level, stored)
        moments.append(Moment(
            ply=move.ply,
            move_label=f"{ctx.move_label} {ctx.played_san}",
            classification=move.classification,
            eval_before=ctx.eval_before.format(),
            eval_after=ctx.eval_after.format(),
            win_loss=move.win_loss,
            flags=list(move.flags or []),
            headline=content.headline,
            sections=[(title, getattr(content, field)) for field, title in SECTION_TITLES],
            source=source,
            checked=checked,
            reply=_line_demo("reply", ctx.fen_after, ctx.reply_line),
            best=_line_demo("best", ctx.fen_before, ctx.principal_best_line),
        ))

    def side(color: str) -> SideSummary:
        data = (run.summary or {}).get(color) or {}
        return SideSummary(
            name=getattr(game, color) or color.title(),
            elo=getattr(game, f"{color}_elo"),
            accuracy=data.get("accuracy"),
            counts=dict(data.get("counts") or {}),
        )

    white_start, _ = white_win(0)
    orientation_white = game.user_color != "black" if config.orientation == "auto" else config.orientation == "white"
    return VideoInput(
        title=config.title or f"{game.white or 'White'} vs {game.black or 'Black'}",
        subtitle=_subtitle(run),
        result=RESULT_LABELS.get(game.result, game.result),
        initial_fen=game.initial_fen,
        initial_white_win=white_start,
        moves=moves,
        moments=moments,
        white=side("white"),
        black=side("black"),
        lessons=[],
        credit=f"Analysis: {run.engine_name}" if run.engine_name else "Engine analysis",
        orientation_white=orientation_white,
    )


def prepare(run: AnalysisRun, config: VideoConfig) -> tuple[VideoInput, Plan]:
    """Input + plan for a config. Raises DomainError when the config cannot be satisfied."""
    data = build_video_input(run, config)
    try:
        plan = plan_video(data, config, settings.VIDEO_FPS, settings.VIDEO_MAX_DURATION_SECONDS)
    except PlanError as exc:
        raise DomainError(str(exc), code="invalid_video_config") from exc
    featured = sorted((m for m in data.moments if m.ply in plan.moments), key=lambda m: m.priority, reverse=True)
    lessons: list[str] = []
    for moment in featured:
        lesson = dict(moment.sections).get("Takeaway", "")
        if lesson and lesson not in lessons:
            lessons.append(lesson)
    return replace(data, lessons=lessons[:MAX_LESSONS]), plan


def plan_payload(data: VideoInput, plan: Plan) -> dict[str, Any]:
    by_ply = {m.ply: m for m in data.moments}
    return {
        **plan.to_dict(),
        "featured": [
            {"ply": p, "label": by_ply[p].move_label, "kind": moment_label(by_ply[p]), "source": by_ply[p].source}
            for p in plan.moments
        ],
    }


def candidates_payload(data: VideoInput) -> list[dict[str, Any]]:
    return [
        {
            "ply": m.ply, "label": m.move_label, "classification": m.classification, "kind": moment_label(m),
            "win_loss": round(m.win_loss, 1), "headline": m.headline,
        }
        for m in sorted(data.moments, key=lambda m: m.ply)
    ]


# -- web tier -------------------------------------------------------------------------------------------
def _ensure_ready(run: AnalysisRun) -> None:
    if run.status != JobStatus.COMPLETED:
        raise ConflictError("The analysis is not finished yet.", code="analysis_not_ready",
                            details={"status": run.status})


def file_available(video: VideoRender) -> bool:
    return bool(
        video.status == JobStatus.COMPLETED and video.file_name and not video.is_expired
        and default_storage.exists(video.file_name)
    )


class VideoService:
    def preview(self, run: AnalysisRun, config: VideoConfig) -> dict[str, Any]:
        _ensure_ready(run)
        data = build_video_input(run, config)
        try:
            plan = plan_video(data, config, settings.VIDEO_FPS, settings.VIDEO_MAX_DURATION_SECONDS)
            plan_info: dict[str, Any] | None = plan_payload(data, plan)
            error = None
        except PlanError as exc:
            plan_info, error = None, {"code": "invalid_video_config", "message": str(exc)}
        return {
            "plan": plan_info,
            "error": error,
            "candidates": candidates_payload(data),
            "max_duration_seconds": settings.VIDEO_MAX_DURATION_SECONDS,
        }

    def start(self, *, user: Any, run: AnalysisRun, config: VideoConfig) -> tuple[VideoRender, bool]:
        _ensure_ready(run)
        fps = settings.VIDEO_FPS
        fingerprint = config.fingerprint(str(run.id), fps)
        with transaction.atomic():
            AnalysisRun.objects.select_for_update().filter(pk=run.pk).first()  # serialise concurrent starts
            same = VideoRender.objects.filter(owner=user, fingerprint=fingerprint)
            active = same.filter(status__in=ACTIVE_JOB_STATUSES).first()
            if active is not None:
                return active, False
            for done in same.filter(status=JobStatus.COMPLETED):
                if file_available(done):
                    return done, False
            running = VideoRender.objects.filter(owner=user, status__in=ACTIVE_JOB_STATUSES).count()
            if running >= settings.VIDEO_MAX_ACTIVE_PER_USER:
                raise ConflictError(
                    f"You already have {running} videos rendering. Wait for one to finish or cancel it.",
                    code="too_many_active_videos",
                )
            data, plan = prepare(run, config)
            width, height = config.size
            video = VideoRender.objects.create(
                owner=user, run=run, config=config.model_dump(mode="json"), fingerprint=fingerprint, fps=fps,
                width=width, height=height, frames_total=plan.total_frames, plan=plan_payload(data, plan),
                duration_seconds=round(plan.duration, 2),
            )
            transaction.on_commit(lambda: enqueue_render(video))
        return video, True

    def cancel(self, video: VideoRender) -> VideoRender:
        if video.status in FINAL_JOB_STATUSES:
            return video
        video.cancel_requested = True
        if video.status == JobStatus.QUEUED:
            video.status = JobStatus.CANCELLED
            video.finished_at = timezone.now()
        video.save(update_fields=["cancel_requested", "status", "finished_at", "updated_at"])
        return video

    def delete(self, video: VideoRender) -> None:
        if video.status in ACTIVE_JOB_STATUSES:
            self.cancel(video)  # a running executor notices the missing row and cleans up
        video.delete()  # the file goes once the delete commits (signals.py), as for a cascade


def enqueue_render(video: VideoRender) -> None:
    from .tasks import render_video

    # Generous bound: ~40 ms per 1080p frame plus encoder start-up and finalisation.
    soft_limit = int(video.frames_total * 0.04 * 3 + 180)
    try:
        result = render_video.apply_async(args=[str(video.id)], soft_time_limit=soft_limit,
                                          time_limit=soft_limit + 60)
    except Exception:
        logger.exception("Could not enqueue video %s", video.id)
        video.mark_failed("queue_unavailable", "The video queue is unavailable. Please try again shortly.")
        return
    VideoRender.objects.filter(id=video.id).update(celery_task_id=result.id or "")


# -- worker tier ----------------------------------------------------------------------------------------
class RenderCancelledError(Exception):
    pass


class RenderExecutor:
    def execute(self, video_id: str) -> None:
        video = VideoRender.objects.select_related("run__game").filter(id=video_id).first()
        if video is None or video.status in FINAL_JOB_STATUSES:
            return
        if video.cancel_requested:
            self._finish_cancelled(video)
            return
        now = timezone.now()
        video.status = JobStatus.RUNNING
        video.stage = RenderStage.PREPARING
        video.started_at = video.started_at or now
        video.heartbeat_at = now
        video.frames_done = 0
        video.save(update_fields=["status", "stage", "started_at", "heartbeat_at", "frames_done", "updated_at"])
        try:
            self._render(video)
        except RenderCancelledError:
            if VideoRender.objects.filter(id=video.id).exists():
                self._finish_cancelled(video)
        except DomainError as exc:
            video.mark_failed(exc.code, exc.message)
        except EncoderError as exc:
            video.mark_failed("encoder_failed", str(exc))
        except SoftTimeLimitExceeded:
            video.mark_failed("timeout", "Rendering took too long and was stopped. Try a shorter video.")
        except Exception:
            logger.exception("Video %s failed", video.id)
            video.mark_failed("internal_error", "The video could not be rendered. Please try again.")

    def _render(self, video: VideoRender) -> None:
        config = VideoConfig.model_validate(video.config)
        data, plan = prepare(video.run, config)
        if plan.fps != video.fps:
            raise DomainError("The server's video settings changed; request the video again.", code="stale_config")
        video.frames_total = plan.total_frames
        video.plan = plan_payload(data, plan)
        video.stage = RenderStage.RENDERING
        video.file_name = random_file_name()
        video.save(update_fields=["frames_total", "plan", "stage", "file_name", "updated_at"])

        destination = Path(default_storage.path(video.file_name))
        renderer = FrameRenderer(data, plan, config)
        last_report = time.monotonic()
        with Mp4Encoder(destination, video.width, video.height, plan.fps) as encoder:
            for frame in renderer.frames():
                encoder.write(frame)
                if time.monotonic() - last_report >= PROGRESS_INTERVAL_S:
                    last_report = time.monotonic()
                    self._report(video, encoder.frames)
            self._report(video, encoder.frames)
            VideoRender.objects.filter(id=video.id).update(stage=RenderStage.FINALIZING, updated_at=timezone.now())
            size = encoder.finish()
        now = timezone.now()
        # One statement checks that the row still exists and completes it. If the video, its game, its
        # analysis or its owner was deleted meanwhile, the file has no row left to clean it up (BF-2).
        completed = VideoRender.objects.filter(id=video.id).update(
            status=JobStatus.COMPLETED, stage=RenderStage.DONE, frames_done=plan.total_frames, file_size=size,
            duration_seconds=round(plan.duration, 2), finished_at=now, heartbeat_at=now,
            expires_at=now + timedelta(days=settings.VIDEO_RETENTION_DAYS), updated_at=now,
        )
        if not completed:  # deleted while finalising
            destination.unlink(missing_ok=True)
            return
        logger.info("Video %s rendered: %s frames, %s bytes", video.id, plan.total_frames, size)

    @staticmethod
    def _report(video: VideoRender, frames_done: int) -> None:
        """Persist progress + heartbeat; raise RenderCancelledError if the job was cancelled or deleted."""
        now = timezone.now()
        updated = VideoRender.objects.filter(id=video.id, cancel_requested=False).update(
            frames_done=frames_done, heartbeat_at=now, updated_at=now
        )
        if not updated:
            raise RenderCancelledError

    @staticmethod
    def _finish_cancelled(video: VideoRender) -> None:
        VideoRender.objects.filter(id=video.id).update(
            status=JobStatus.CANCELLED, finished_at=timezone.now(), updated_at=timezone.now()
        )


# -- retention ------------------------------------------------------------------------------------------
def purge_expired(now: Any = None) -> dict[str, int]:
    """Delete files past their retention date, old failed/cancelled jobs, and files no row refers to."""
    now = now or timezone.now()
    counts = {"files": 0, "jobs": 0, "orphans": 0}
    for video in VideoRender.objects.filter(status=JobStatus.COMPLETED, expires_at__lte=now).exclude(file_name=""):
        remove_stored_file(video.file_name, video_id=str(video.id))
        video.file_name = ""
        video.save(update_fields=["file_name", "updated_at"])
        counts["files"] += 1
    stale = now - timedelta(days=settings.VIDEO_RETENTION_DAYS)
    counts["jobs"], _ = VideoRender.objects.filter(
        status__in=[JobStatus.FAILED, JobStatus.CANCELLED], updated_at__lt=stale
    ).delete()
    folder = Path(default_storage.path("videos"))
    if folder.is_dir():
        cutoff = time.time() - 24 * 3600
        # Temporary files left by a worker that was killed mid-encode.
        for tmp in folder.glob(".render-*.mp4"):
            if tmp.stat().st_mtime < cutoff:
                tmp.unlink(missing_ok=True)
        # Files whose row is gone: left by deletes before Day 08 (BF-2). A render's name is saved on its row
        # before encoding starts, so a file of a live render always has a row; the day's grace is a margin.
        known = set(VideoRender.objects.exclude(file_name="").values_list("file_name", flat=True))
        for path in folder.glob("*.mp4"):
            if path.name.startswith(".") or f"videos/{path.name}" in known or path.stat().st_mtime >= cutoff:
                continue
            path.unlink(missing_ok=True)
            counts["orphans"] += 1
    return counts


# -- serialisation --------------------------------------------------------------------------------------
def video_payload(video: VideoRender) -> dict[str, Any]:
    available = file_available(video)
    total = video.frames_total or 0
    return {
        "id": str(video.id),
        "run_id": str(video.run_id),
        "game_id": str(video.run.game_id),
        "status": video.status,
        "stage": video.stage,
        "progress": {
            "frames_done": video.frames_done,
            "frames_total": total,
            "percent": round(100 * video.frames_done / total, 1) if total else 0.0,
        },
        "config": video.config,
        "plan": video.plan,
        "width": video.width,
        "height": video.height,
        "fps": video.fps,
        "duration_seconds": video.duration_seconds,
        "file_size": video.file_size if available else None,
        "error": {"code": video.error_code, "message": video.error_message} if video.error_code else None,
        "created_at": video.created_at.isoformat(),
        "finished_at": video.finished_at.isoformat() if video.finished_at else None,
        "expires_at": video.expires_at.isoformat() if video.expires_at else None,
        "expired": video.status == JobStatus.COMPLETED and not available,
        "file_url": f"/api/videos/{video.id}/file/" if available else None,
        "download_url": f"/api/videos/{video.id}/file/?download=1" if available else None,
    }

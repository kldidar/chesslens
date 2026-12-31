"""Public game sharing: explicit, revocable, read-only links. Private by default.

The public payload is built from an allow-list of fields, so nothing the owner did not choose to share
leaks out: no owner identity, no raw PGN headers, no other games, and with ``hide_names`` no player names.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from django.db import transaction
from django.db.models import F
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.ai_coach.models import CoachExplanation
from apps.ai_coach.services import explanation_payload
from apps.chess_analysis.models import AnalysisRun
from apps.chess_analysis.serializers import analysis_report
from apps.common.exceptions import ConflictError, DomainError, NotFoundError, field_errors
from apps.common.models import JobStatus
from apps.common.permissions import owned_or_404
from apps.games.models import Game
from apps.video_rendering.models import VideoRender
from apps.video_rendering.services import file_available

from .models import ShareLink

MAX_LINKS_PER_USER = 100
EXPIRY_CHOICES_DAYS = (1, 7, 30)  # or None = until revoked
NOT_FOUND_MESSAGE = "This link does not exist, has expired or was turned off by its owner."

# Game fields that may appear on a public page. Player names and ratings are added separately.
_PUBLIC_GAME_FIELDS = (
    "event", "site", "round", "date", "result", "termination", "final_status", "eco", "opening",
    "time_control", "initial_fen", "ply_count", "has_clock_data",
)
# Fields that often identify the players (a lichess/chess.com URL, a club event name): blanked with hide_names.
_IDENTIFYING_FIELDS = ("event", "site", "round")


def share_path(share: ShareLink) -> str:
    return f"/s/{share.token}"


def owner_payload(share: ShareLink) -> dict[str, Any]:
    """What the owner sees in their list of links."""
    video = share.video
    return {
        "id": str(share.id),
        "token": share.token,
        "path": share_path(share),
        "game_id": str(share.game_id),
        "game_title": f"{share.game.white} vs {share.game.black}",
        "run_id": str(share.run_id),
        "preset": share.run.preset,
        "video_id": str(video.id) if video else None,
        "video_available": bool(video and file_available(video)),
        "hide_names": share.hide_names,
        "expires_at": share.expires_at.isoformat() if share.expires_at else None,
        "expired": share.is_expired,
        "view_count": share.view_count,
        "last_viewed_at": share.last_viewed_at.isoformat() if share.last_viewed_at else None,
        "created_at": share.created_at.isoformat(),
    }


class ShareService:
    def create(
        self,
        *,
        owner: Any,
        game_id: Any,
        run_id: Any = None,
        video_id: Any = None,
        hide_names: bool = False,
        expires_in_days: int | None = None,
    ) -> ShareLink:
        game = owned_or_404(Game, owner, id=game_id)
        run = self._run(game, run_id)
        video = self._video(owner, run, video_id, hide_names=hide_names)
        if expires_in_days is not None and expires_in_days not in EXPIRY_CHOICES_DAYS:
            raise DomainError("Unsupported expiry.", code="validation_error",
                              details=field_errors(("expires_in_days", _("Choose 1, 7 or 30 days, or none."))))
        with transaction.atomic():
            if ShareLink.objects.select_for_update().filter(owner=owner).count() >= MAX_LINKS_PER_USER:
                raise ConflictError(
                    f"You already have {MAX_LINKS_PER_USER} public links. Turn some off before creating more.",
                    code="share_limit_reached",
                )
            return ShareLink.objects.create(
                owner=owner, game=game, run=run, video=video, hide_names=hide_names,
                expires_at=timezone.now() + timedelta(days=expires_in_days) if expires_in_days else None,
            )

    @staticmethod
    def _run(game: Game, run_id: Any) -> AnalysisRun:
        runs = AnalysisRun.objects.filter(game=game, status=JobStatus.COMPLETED)
        run = runs.filter(id=run_id).first() if run_id else runs.order_by("-finished_at").first()
        if run is None:
            raise ConflictError(
                "Only an analysed game can be shared. Finish an analysis first.", code="analysis_not_ready"
            )
        return run

    @staticmethod
    def _video(owner: Any, run: AnalysisRun, video_id: Any, *, hide_names: bool) -> VideoRender | None:
        if not video_id:
            return None
        if hide_names:
            # Rendered frames show the players' names; hiding them on the page alone would be misleading.
            raise DomainError(
                "A video shows the players' names, so it cannot be attached to a link that hides them.",
                code="validation_error",
                details=field_errors(("video_id", _("Remove the video or show the names."))),
            )
        video = VideoRender.objects.filter(id=video_id, owner=owner, run=run).first()
        if video is None or not file_available(video):
            raise DomainError(
                "That video is not available for this analysis.", code="validation_error",
                details=field_errors(("video_id", _("Choose a finished video of this analysis."))),
            )
        return video

    @staticmethod
    def resolve(token: str) -> ShareLink:
        """The active link for ``token``. Unknown, revoked and expired links are indistinguishable."""
        share = (
            ShareLink.objects.select_related("game", "run", "video").filter(token=token).first()
            if 16 <= len(token) <= 32 else None
        )
        if share is None or share.is_expired or share.run.status != JobStatus.COMPLETED:
            raise NotFoundError(NOT_FOUND_MESSAGE, code="share_not_found")
        return share

    @staticmethod
    def record_view(share: ShareLink) -> None:
        ShareLink.objects.filter(id=share.id).update(view_count=F("view_count") + 1, last_viewed_at=timezone.now())


def public_payload(share: ShareLink) -> dict[str, Any]:
    game = share.game
    white, black = ("White", "Black") if share.hide_names else (game.white, game.black)
    video = share.video
    explanations = (
        CoachExplanation.objects.select_related("move")
        .filter(move__run=share.run, status=JobStatus.COMPLETED, content__isnull=False)
        .order_by("move__ply", "level")
    )
    report = analysis_report(share.run)
    for internal in ("id", "game_id", "cache_hits"):
        report.pop(internal, None)
    game_fields = {field: getattr(game, field) for field in _PUBLIC_GAME_FIELDS}
    if share.hide_names:
        game_fields.update(dict.fromkeys(_IDENTIFYING_FIELDS, ""))
    return {
        "share": {
            "hide_names": share.hide_names,
            "created_at": share.created_at.isoformat(),
            "expires_at": share.expires_at.isoformat() if share.expires_at else None,
        },
        "game": {
            **game_fields,
            "white": white,
            "black": black,
            "white_elo": None if share.hide_names else game.white_elo,
            "black_elo": None if share.hide_names else game.black_elo,
            "moves": list(game.moves.values("ply", "san", "uci", "fen_after", "clock_seconds")),
        },
        "report": report,
        "explanations": [_public_explanation(e) for e in explanations],
        "video": (
            {"width": video.width, "height": video.height, "duration_seconds": video.duration_seconds}
            if video and file_available(video) else None
        ),
    }


def _public_explanation(explanation: CoachExplanation) -> dict[str, Any]:
    payload = explanation_payload(explanation)
    payload.pop("id", None)
    if payload.get("fallback_reason") == "ai_not_configured":
        # Whether the owner's server has an AI key configured is not the viewer's business.
        payload["fallback_message"] = None
    return payload

"""Ownership rules that span tables, which no single foreign key or check constraint can enforce.

Two tables carry an ``owner`` column copied from the game (videos and share links), and several rows point
at two parents that must agree. The services keep these rules when they create rows. This module states
them as queries, so a test can prove they hold, and ``manage.py check_ownership`` can check a live
database after an import, a restore or an admin edit. See docs/database/SCHEMA.md, "Ownership".
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from django.db.models import F, Q, QuerySet


def ownership_rules() -> dict[str, Callable[[], QuerySet[Any]]]:
    """Rule name → a query for the rows that break it."""
    from apps.chess_analysis.models import AnalysisRun, MoveAnalysis
    from apps.games.models import Game
    from apps.sharing.models import ShareLink
    from apps.video_rendering.models import VideoRender

    return {
        "game_import_has_another_owner": lambda: Game.objects.filter(source_import__isnull=False).exclude(
            source_import__owner=F("owner")
        ),
        "run_requested_by_someone_else": lambda: AnalysisRun.objects.filter(requested_by__isnull=False).exclude(
            requested_by=F("game__owner")
        ),
        "move_analysis_of_another_game": lambda: MoveAnalysis.objects.exclude(game_move__game=F("run__game")),
        "video_owner_is_not_game_owner": lambda: VideoRender.objects.exclude(owner=F("run__game__owner")),
        "share_owner_is_not_game_owner": lambda: ShareLink.objects.exclude(owner=F("game__owner")),
        "share_run_of_another_game": lambda: ShareLink.objects.exclude(run__game=F("game")),
        "share_video_of_another_run": lambda: ShareLink.objects.filter(video__isnull=False).exclude(
            Q(video__run=F("run")) & Q(video__owner=F("owner"))
        ),
    }


def ownership_violations() -> dict[str, int]:
    """Rule name → number of rows that break it. All zeros means the database is consistent."""
    return {name: query().count() for name, query in ownership_rules().items()}

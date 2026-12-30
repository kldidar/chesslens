from __future__ import annotations

import secrets

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.chess_analysis.models import AnalysisRun
from apps.common.models import TimeStampedModel, UUIDModel
from apps.games.models import Game
from apps.video_rendering.models import VideoRender


def new_share_token() -> str:
    """URL token for a public link: 144 random bits, so links cannot be guessed or enumerated."""
    return secrets.token_urlsafe(18)


class ShareLink(UUIDModel, TimeStampedModel):
    """An explicit, revocable public link to one analysed game.

    Nothing is public unless the owner creates a link. Revoking deletes the row, so the token stops
    working immediately. The link is pinned to the analysis run (and optional video) the owner chose.
    """

    # Denormalised from game.owner for the owner's list; indexed by share_owner_created_idx.
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="share_links", db_index=False
    )
    game = models.ForeignKey(Game, on_delete=models.CASCADE, related_name="share_links")
    run = models.ForeignKey(AnalysisRun, on_delete=models.CASCADE, related_name="share_links")
    video = models.ForeignKey(
        VideoRender, on_delete=models.SET_NULL, null=True, blank=True, related_name="share_links"
    )
    token = models.CharField(max_length=32, unique=True, default=new_share_token, editable=False)
    hide_names = models.BooleanField(default=False)
    expires_at = models.DateTimeField(null=True, blank=True)
    view_count = models.PositiveIntegerField(default=0)
    last_viewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["owner", "-created_at"], name="share_owner_created_idx")]

    def __str__(self) -> str:
        return f"Share of {self.game_id}"

    @property
    def is_expired(self) -> bool:
        return self.expires_at is not None and self.expires_at <= timezone.now()

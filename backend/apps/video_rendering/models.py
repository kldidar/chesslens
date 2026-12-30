from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.chess_analysis.models import AnalysisRun
from apps.common.models import JobStatus, TimeStampedModel, UUIDModel, one_of


class RenderStage(models.TextChoices):
    QUEUED = "queued", "Queued"
    PREPARING = "preparing", "Preparing scenes"
    RENDERING = "rendering", "Rendering frames"
    FINALIZING = "finalizing", "Finalizing the MP4"
    DONE = "done", "Done"


def random_file_name() -> str:
    """Storage name for a render. Random so it cannot be guessed; never derived from user input."""
    return f"videos/{uuid.uuid4().hex}.mp4"


class VideoRender(UUIDModel, TimeStampedModel):
    # Denormalised from run.game.owner so the library and the limits need no joins (docs/database/SCHEMA.md).
    # Indexed by video_owner_created_idx, whose first column is the owner.
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="video_renders", db_index=False
    )
    run = models.ForeignKey(AnalysisRun, on_delete=models.CASCADE, related_name="videos")
    config = models.JSONField()  # canonical VideoConfig
    fingerprint = models.CharField(max_length=64)  # renderer version + run + fps + config
    status = models.CharField(max_length=10, choices=JobStatus.choices, default=JobStatus.QUEUED)
    stage = models.CharField(max_length=12, choices=RenderStage.choices, default=RenderStage.QUEUED)
    fps = models.PositiveSmallIntegerField()
    width = models.PositiveSmallIntegerField()
    height = models.PositiveSmallIntegerField()
    frames_total = models.PositiveIntegerField(default=0)
    frames_done = models.PositiveIntegerField(default=0)
    plan = models.JSONField(default=dict, blank=True)  # duration, featured moments, degradations
    file_name = models.CharField(max_length=80, blank=True)
    file_size = models.PositiveBigIntegerField(null=True, blank=True)
    duration_seconds = models.FloatField(null=True, blank=True)
    error_code = models.CharField(max_length=50, blank=True)
    error_message = models.CharField(max_length=300, blank=True)
    celery_task_id = models.CharField(max_length=64, blank=True)
    cancel_requested = models.BooleanField(default=False)
    attempts = models.PositiveSmallIntegerField(default=0)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    heartbeat_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["owner", "-created_at"], name="video_owner_created_idx"),
            models.Index(fields=["owner", "fingerprint"], name="video_owner_fingerprint_idx"),  # reuse a render
            models.Index(fields=["heartbeat_at"], condition=Q(status="running"), name="video_running_heartbeat_idx"),
            # The retention purge: completed renders that still have a file.
            models.Index(
                fields=["expires_at"],
                condition=Q(status="completed") & ~Q(file_name=""),
                name="video_expiring_file_idx",
            ),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["owner", "fingerprint"],
                condition=Q(status__in=["queued", "running"]),
                name="uniq_active_video_per_config",
            ),
            one_of("status", JobStatus.values, name="video_status_valid"),
            one_of("stage", RenderStage.values, name="video_stage_valid"),
        ]

    @property
    def is_expired(self) -> bool:
        return self.expires_at is not None and self.expires_at <= timezone.now()

    def mark_failed(self, code: str, message: str) -> None:
        """Mark failed. Uses a queryset update so a row deleted meanwhile is not an error."""
        self.status = JobStatus.FAILED
        self.error_code = code
        self.error_message = message[:300]
        self.finished_at = timezone.now()
        type(self).objects.filter(id=self.id).update(
            status=self.status, error_code=code, error_message=self.error_message, finished_at=self.finished_at,
            updated_at=self.finished_at,
        )

from __future__ import annotations

from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.chess_analysis.models import MoveAnalysis
from apps.common.models import JobStatus, TimeStampedModel, UUIDModel, one_of
from apps.users.models import ExplanationLevel


class ExplanationSource(models.TextChoices):
    AI = "ai", "AI coach"
    ENGINE = "engine", "Engine-based"


class CoachExplanation(UUIDModel, TimeStampedModel):
    """One explanation of one analysed move at one reader level."""

    # Indexed by uniq_explanation_move_level, whose first column is the move.
    move = models.ForeignKey(MoveAnalysis, on_delete=models.CASCADE, related_name="explanations", db_index=False)
    level = models.CharField(max_length=12, choices=ExplanationLevel.choices)
    status = models.CharField(max_length=10, choices=JobStatus.choices, default=JobStatus.QUEUED)
    source = models.CharField(max_length=8, choices=ExplanationSource.choices, blank=True)
    provider = models.CharField(max_length=16, blank=True)
    model_name = models.CharField(max_length=64, blank=True)
    prompt_version = models.CharField(max_length=16)
    facts_hash = models.CharField(max_length=64)
    content = models.JSONField(null=True, blank=True)
    validation = models.JSONField(default=dict, blank=True)
    # True only when the stored content passed every check in ai_coach.validation.
    engine_checked = models.BooleanField(default=False)
    attempts = models.PositiveSmallIntegerField(default=0)
    fallback_reason = models.CharField(max_length=32, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["move", "level"], name="uniq_explanation_move_level"),
            one_of("status", JobStatus.values, name="explanation_status_valid"),
            one_of("level", ExplanationLevel.values, name="explanation_level_valid"),
            one_of("source", ExplanationSource.values, blank=True, name="explanation_source_valid"),
            # "Checked against the engine" is claimed only for stored content of a finished explanation.
            models.CheckConstraint(
                condition=Q(engine_checked=False) | Q(status=JobStatus.COMPLETED, content__isnull=False),
                name="explanation_checked_has_content",
            ),
        ]

    def mark_running(self) -> None:
        self.status = JobStatus.RUNNING
        self.started_at = timezone.now()
        self.save(update_fields=["status", "started_at", "updated_at"])

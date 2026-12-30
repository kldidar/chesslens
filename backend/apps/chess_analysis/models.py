from __future__ import annotations

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.common.models import JobStatus, TimeStampedModel, UUIDModel, one_of
from apps.games.models import Game, GameMove

from .domain.classification import Classification, Phase
from .domain.evaluation import Evaluation


def evaluation_check(prefix: str, *, name: str) -> models.CheckConstraint:
    """The database form of ``Evaluation``'s invariants for the columns ``<prefix>_cp/_mate/_winner``.

    Exactly one of cp and mate is set. A winner goes with a mate score only, and agrees with its sign;
    mate 0 is a checkmate on the board, whose winner is stored. So no stored evaluation contradicts itself.
    """
    cp, mate, winner = f"{prefix}_cp", f"{prefix}_mate", f"{prefix}_winner"
    condition = (
        Q(**{f"{cp}__isnull": False, f"{mate}__isnull": True, winner: ""})
        | Q(**{f"{cp}__isnull": True, f"{mate}__gt": 0, winner: "white"})
        | Q(**{f"{cp}__isnull": True, f"{mate}__lt": 0, winner: "black"})
        | Q(**{f"{cp}__isnull": True, mate: 0, f"{winner}__in": ["black", "white"]})
    )
    return models.CheckConstraint(condition=condition, name=name)


class EvalFieldsMixin:
    """Helpers for models that store a White-relative evaluation as (cp, mate, winner)."""

    @staticmethod
    def eval_kwargs(evaluation: Evaluation, prefix: str = "eval") -> dict[str, object]:
        data = evaluation.to_dict()
        return {f"{prefix}_cp": data["cp"], f"{prefix}_mate": data["mate"], f"{prefix}_winner": data["winner"] or ""}


class AnalysisRun(UUIDModel, TimeStampedModel):
    game = models.ForeignKey(Game, on_delete=models.CASCADE, related_name="analysis_runs", db_index=False)
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    status = models.CharField(max_length=10, choices=JobStatus.choices, default=JobStatus.QUEUED)
    preset = models.CharField(max_length=20)
    config = models.JSONField()  # frozen engine settings + thresholds + algorithm version
    config_hash = models.CharField(max_length=64)  # looked up per game only: analysis_game_created_idx
    engine_name = models.CharField(max_length=100, blank=True)
    positions_total = models.PositiveIntegerField(default=0)
    positions_done = models.PositiveIntegerField(default=0)
    cache_hits = models.PositiveIntegerField(default=0)
    summary = models.JSONField(default=dict, blank=True)
    error_code = models.CharField(max_length=50, blank=True)
    error_message = models.CharField(max_length=300, blank=True)
    celery_task_id = models.CharField(max_length=64, blank=True)
    cancel_requested = models.BooleanField(default=False)
    attempts = models.PositiveSmallIntegerField(default=0)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    heartbeat_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["game", "-created_at"], name="analysis_game_created_idx"),
            # The stale-job reaper's query; only running jobs are in it, so it stays tiny.
            models.Index(fields=["heartbeat_at"], condition=Q(status="running"), name="analysis_running_heartbeat_idx"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["game", "config_hash"],
                condition=Q(status__in=["queued", "running"]),
                name="uniq_active_analysis_per_config",
            ),
            one_of("status", JobStatus.values, name="analysis_status_valid"),
        ]

    def mark_failed(self, code: str, message: str) -> None:
        self.status = JobStatus.FAILED
        self.error_code = code
        self.error_message = message[:300]
        self.finished_at = timezone.now()
        self.save(update_fields=["status", "error_code", "error_message", "finished_at", "updated_at"])


class PositionEvaluation(models.Model):
    """Global engine cache keyed by position (EPD) and engine configuration.

    EPD excludes move counters; positions that are repetitions or near the 50-move rule are not
    cached because their value depends on history (see services.py).
    """

    epd = models.CharField(max_length=100)
    config_hash = models.CharField(max_length=64)
    engine_name = models.CharField(max_length=100)
    lines = models.JSONField()  # [{"cp", "mate", "winner", "pv": [uci...], "depth"}] White-relative
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["epd", "config_hash"], name="uniq_position_eval")]


class PositionAnalysis(models.Model):
    """Evaluation of the position after ``ply`` half-moves (ply 0 = initial position)."""

    run = models.ForeignKey(AnalysisRun, on_delete=models.CASCADE, related_name="positions", db_index=False)
    ply = models.PositiveSmallIntegerField()
    fen = models.CharField(max_length=100)
    eval_cp = models.IntegerField(null=True, blank=True)
    eval_mate = models.SmallIntegerField(null=True, blank=True)
    eval_winner = models.CharField(max_length=5, blank=True)
    best_move_uci = models.CharField(max_length=5, blank=True)
    depth = models.PositiveSmallIntegerField(null=True, blank=True)
    terminal = models.CharField(max_length=32, blank=True)
    from_cache = models.BooleanField(default=False)

    class Meta:
        ordering = ["ply"]
        constraints = [
            models.UniqueConstraint(fields=["run", "ply"], name="uniq_run_position_ply"),
            evaluation_check("eval", name="position_eval_valid"),
        ]

    @property
    def evaluation(self) -> Evaluation:
        return Evaluation.from_fields(self.eval_cp, self.eval_mate, self.eval_winner or None)


class PrincipalVariation(models.Model):
    position = models.ForeignKey(PositionAnalysis, on_delete=models.CASCADE, related_name="lines", db_index=False)
    rank = models.PositiveSmallIntegerField()  # 1 = best
    eval_cp = models.IntegerField(null=True, blank=True)
    eval_mate = models.SmallIntegerField(null=True, blank=True)
    eval_winner = models.CharField(max_length=5, blank=True)
    moves_uci = models.JSONField()
    moves_san = models.JSONField()
    depth = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        ordering = ["rank"]
        constraints = [
            models.UniqueConstraint(fields=["position", "rank"], name="uniq_pv_rank"),
            models.CheckConstraint(condition=Q(rank__gte=1), name="pv_rank_positive"),
            evaluation_check("eval", name="pv_eval_valid"),
        ]

    @property
    def evaluation(self) -> Evaluation:
        return Evaluation.from_fields(self.eval_cp, self.eval_mate, self.eval_winner or None)


class MoveAnalysis(models.Model):
    run = models.ForeignKey(AnalysisRun, on_delete=models.CASCADE, related_name="moves", db_index=False)
    game_move = models.ForeignKey(GameMove, on_delete=models.CASCADE, related_name="analyses")
    ply = models.PositiveSmallIntegerField()
    color = models.CharField(max_length=5)
    played_uci = models.CharField(max_length=5)
    played_san = models.CharField(max_length=12)
    best_uci = models.CharField(max_length=5, blank=True)
    best_san = models.CharField(max_length=12, blank=True)
    before_cp = models.IntegerField(null=True, blank=True)
    before_mate = models.SmallIntegerField(null=True, blank=True)
    before_winner = models.CharField(max_length=5, blank=True)
    after_cp = models.IntegerField(null=True, blank=True)
    after_mate = models.SmallIntegerField(null=True, blank=True)
    after_winner = models.CharField(max_length=5, blank=True)
    played_eval_source = models.CharField(max_length=16)
    win_before = models.FloatField()
    win_after = models.FloatField()
    win_loss = models.FloatField()
    cp_loss = models.IntegerField(null=True, blank=True)
    accuracy = models.FloatField()
    classification = models.CharField(max_length=12, choices=[(c.value, c.value) for c in Classification])
    flags = models.JSONField(default=list, blank=True)
    phase = models.CharField(max_length=12, choices=[(p.value, p.value) for p in Phase])

    class Meta:
        ordering = ["ply"]
        constraints = [
            models.UniqueConstraint(fields=["run", "ply"], name="uniq_run_move_ply"),
            models.CheckConstraint(condition=Q(ply__gte=1), name="move_ply_positive"),
            one_of("color", ["white", "black"], name="move_color_valid"),
            one_of("classification", [c.value for c in Classification], name="move_classification_valid"),
            one_of("phase", [p.value for p in Phase], name="move_phase_valid"),
            evaluation_check("before", name="move_before_eval_valid"),
            evaluation_check("after", name="move_after_eval_valid"),
        ]
        indexes = [models.Index(fields=["run", "classification"], name="move_run_class_idx")]

    @property
    def eval_before(self) -> Evaluation:
        return Evaluation.from_fields(self.before_cp, self.before_mate, self.before_winner or None)

    @property
    def eval_after(self) -> Evaluation:
        return Evaluation.from_fields(self.after_cp, self.after_mate, self.after_winner or None)


class TacticalAnnotation(models.Model):
    move = models.ForeignKey(MoveAnalysis, on_delete=models.CASCADE, related_name="annotations")
    motif = models.CharField(max_length=32)
    line = models.CharField(max_length=8)  # played | best
    confidence = models.CharField(max_length=20)  # engine_confirmed | heuristic
    description = models.TextField()
    squares = models.JSONField(default=list)
    arrows = models.JSONField(default=list)
    evidence = models.JSONField(default=dict)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order"]
        constraints = [
            one_of("line", ["played", "best"], name="annotation_line_valid"),
            one_of("confidence", ["engine_confirmed", "heuristic"], name="annotation_confidence_valid"),
        ]

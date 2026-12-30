"""Coach orchestration: request, generate (LLM with validation, else deterministic), serialise."""

from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.chess_analysis.models import AnalysisRun, MoveAnalysis
from apps.common.exceptions import ConflictError, NotFoundError
from apps.common.models import ACTIVE_JOB_STATUSES, JobStatus

from . import deterministic
from .context import EXPLAINABLE_FLAGS, MoveContext, build_move_context
from .models import CoachExplanation, ExplanationSource
from .prompts import PROMPT_VERSION, SYSTEM_PROMPT, user_prompt
from .providers import ProviderError, get_provider, provider_status
from .schemas import CoachExplanationContent, Level
from .validation import validate_draft

logger = logging.getLogger(__name__)

MAX_BATCH = 40
FALLBACK_MESSAGES = {
    "ai_not_configured": "No AI provider is configured, so this explanation is built directly from the "
    "engine analysis.",
    "ai_validation_failed": "The AI draft cited moves, lines or numbers that the engine analysis does not support, "
    "so it was replaced by an engine-based explanation.",
    "queue_unavailable": "The AI queue was unavailable, so this explanation is built from the engine analysis.",
    "ai_stalled": "The AI coach did not answer in time, so this explanation is built from the engine analysis.",
}
PROVIDER_FALLBACK = (
    "The AI provider could not produce an answer, so this explanation is built from the engine analysis."
)


def job_time_limit() -> int:
    return int(settings.AI_TIMEOUT_SECONDS * 3 * max(1, settings.AI_MAX_ATTEMPTS) + 30)


# -- generation ---------------------------------------------------------------------------------------
def _finish(
    explanation: CoachExplanation,
    content: CoachExplanationContent,
    *,
    source: ExplanationSource,
    report: dict[str, Any],
    attempts: list[dict[str, Any]],
    fallback_reason: str = "",
) -> CoachExplanation:
    explanation.content = content.model_dump()
    explanation.source = source
    explanation.validation = {**report, "attempts": attempts}
    explanation.engine_checked = bool(report.get("ok"))
    explanation.attempts = len(attempts)
    explanation.fallback_reason = fallback_reason
    explanation.status = JobStatus.COMPLETED
    explanation.finished_at = timezone.now()
    explanation.save()
    return explanation


def _deterministic(
    explanation: CoachExplanation, ctx: MoveContext, reason: str, attempts: list[dict[str, Any]]
) -> CoachExplanation:
    content = deterministic.explain(ctx, explanation.level)  # type: ignore[arg-type]
    report = validate_draft(content, ctx)
    if not report.ok:  # a bug in the templates — keep the text but never mark it as checked
        logger.error("Deterministic explanation failed validation for move %s: %s", explanation.move_id, report.issues)
    explanation.provider = ""
    explanation.model_name = ""
    explanation.facts_hash = ctx.fingerprint()
    explanation.prompt_version = deterministic.TEMPLATE_VERSION
    return _finish(explanation, content, source=ExplanationSource.ENGINE, report=report.to_dict(),
                   attempts=attempts, fallback_reason=reason)


def generate(explanation: CoachExplanation) -> CoachExplanation:
    """Produce the content for ``explanation`` (blocking). Never raises for provider problems."""
    ctx = build_move_context(explanation.move)
    explanation.facts_hash = ctx.fingerprint()
    explanation.prompt_version = PROMPT_VERSION
    provider = get_provider()
    if provider is None:
        return _deterministic(explanation, ctx, "ai_not_configured", [])

    explanation.provider = provider.name
    explanation.model_name = provider.model
    attempts: list[dict[str, Any]] = []
    feedback: list[str] | None = None
    reason = "ai_validation_failed"
    for attempt in range(1, max(1, settings.AI_MAX_ATTEMPTS) + 1):
        try:
            draft = provider.generate(SYSTEM_PROMPT, user_prompt(ctx, explanation.level, feedback))
        except ProviderError as exc:
            logger.warning("AI coach attempt %s failed for move %s: %s", attempt, explanation.move_id, exc.code)
            attempts.append({"attempt": attempt, "error": exc.code})
            reason = exc.code
            if exc.retryable:
                continue
            break
        report = validate_draft(draft, ctx)
        attempts.append({"attempt": attempt, "issues": report.issues})
        if report.ok:
            difficulty, why = deterministic.compute_difficulty(ctx)
            content = CoachExplanationContent(**draft.model_dump(), difficulty=difficulty, difficulty_reason=why)
            return _finish(explanation, content, source=ExplanationSource.AI, report=report.to_dict(),
                           attempts=attempts)
        logger.info("AI draft rejected for move %s: %s", explanation.move_id, [i["code"] for i in report.issues])
        feedback = [issue["detail"] for issue in report.issues]
        reason = "ai_validation_failed"
    return _deterministic(explanation, ctx, reason, attempts)


def execute(explanation_id: str) -> None:
    """Celery entry point."""
    explanation = CoachExplanation.objects.select_related("move__game_move__game").filter(id=explanation_id).first()
    if explanation is None or explanation.status not in ACTIVE_JOB_STATUSES:
        return
    explanation.mark_running()
    try:
        generate(explanation)
    except Exception:
        logger.exception("Coach explanation %s crashed", explanation_id)
        explanation.status = JobStatus.FAILED
        explanation.finished_at = timezone.now()
        explanation.save(update_fields=["status", "finished_at", "updated_at"])


def enqueue(explanation: CoachExplanation) -> None:
    from .tasks import explain_move

    limit = job_time_limit()
    try:
        explain_move.apply_async(args=[str(explanation.id)], soft_time_limit=limit, time_limit=limit + 30)
    except Exception:
        logger.exception("Could not enqueue coach explanation %s", explanation.id)
        ctx = build_move_context(explanation.move)
        _deterministic(explanation, ctx, "queue_unavailable", [])


def _is_fresh(explanation: CoachExplanation, ctx: MoveContext) -> bool:
    """Reusable only for identical engine facts, the current wording version, and the current AI setup."""
    if explanation.facts_hash != ctx.fingerprint():
        return False
    if explanation.source == ExplanationSource.AI:
        return explanation.prompt_version == PROMPT_VERSION and provider_status().configured
    if explanation.prompt_version != deterministic.TEMPLATE_VERSION:
        return False
    # An engine fallback written because no AI was configured is replaced once an AI provider is set up.
    return not (explanation.fallback_reason == "ai_not_configured" and provider_status().configured)


# -- requests -----------------------------------------------------------------------------------------
class CoachService:
    def _move(self, run: AnalysisRun, ply: int) -> MoveAnalysis:
        if run.status != JobStatus.COMPLETED:
            raise ConflictError("The analysis has not finished yet.", code="analysis_not_ready")
        move = (
            MoveAnalysis.objects.select_related("game_move__game", "run")
            .prefetch_related("annotations")
            .filter(run=run, ply=ply)
            .first()
        )
        if move is None:
            raise NotFoundError("That move is not part of this analysis.")
        return move

    def get(self, run: AnalysisRun, ply: int, level: Level) -> CoachExplanation | None:
        move = self._move(run, ply)
        explanation = CoachExplanation.objects.filter(move=move, level=level).first()
        if explanation is not None:
            self.recover_if_stalled(explanation)
        return explanation

    def request(
        self, run: AnalysisRun, ply: int, level: Level, *, force: bool = False
    ) -> tuple[CoachExplanation, bool]:
        move = self._move(run, ply)
        ctx = build_move_context(move)
        if not ctx.is_explainable:
            raise ConflictError(
                "Explanations are available for inaccuracies, mistakes, blunders and missed wins.",
                code="not_explainable",
            )
        return self._request(move, ctx, level, force=force)

    def _request(
        self, move: MoveAnalysis, ctx: MoveContext, level: Level, *, force: bool
    ) -> tuple[CoachExplanation, bool]:
        with transaction.atomic():
            explanation, created = CoachExplanation.objects.select_for_update().get_or_create(
                move=move, level=level,
                defaults={"prompt_version": PROMPT_VERSION, "facts_hash": ctx.fingerprint()},
            )
            if not created:
                if explanation.status in ACTIVE_JOB_STATUSES and not self._stalled(explanation):
                    return explanation, False
                if explanation.status == JobStatus.COMPLETED and _is_fresh(explanation, ctx) and not force:
                    return explanation, False
            # A queued job has no result yet. Clear the previous one, so the row never presents old text as
            # checked against the engine while it is being redone (constraint explanation_checked_has_content).
            explanation.status = JobStatus.QUEUED
            explanation.content = None
            explanation.engine_checked = False
            explanation.validation = {}
            explanation.source = ""
            explanation.fallback_reason = ""
            explanation.started_at = None
            explanation.finished_at = None
            explanation.save()

        if not provider_status().configured:
            # Deterministic explanations are fast; answer synchronously.
            explanation.move = move
            return _deterministic(explanation, ctx, "ai_not_configured", []), True
        transaction.on_commit(lambda: enqueue(explanation))
        return explanation, True

    def request_batch(self, run: AnalysisRun, level: Level) -> list[CoachExplanation]:
        if run.status != JobStatus.COMPLETED:
            raise ConflictError("The analysis has not finished yet.", code="analysis_not_ready")
        moves = (
            MoveAnalysis.objects.select_related("game_move__game", "run")
            .prefetch_related("annotations")
            .filter(run=run)
            .order_by("-win_loss")
        )
        selected = [m for m in moves if m.classification in ("mistake", "blunder")
                    or EXPLAINABLE_FLAGS & set(m.flags or [])][:MAX_BATCH]
        out = []
        for move in sorted(selected, key=lambda m: m.ply):
            explanation, _ = self._request(move, build_move_context(move), level, force=False)
            out.append(explanation)
        return out

    # -- stalled jobs (e.g. no worker consuming the ``ai`` queue) -------------------------------------
    @staticmethod
    def _stalled(explanation: CoachExplanation) -> bool:
        if explanation.status not in ACTIVE_JOB_STATUSES:
            return False
        limit = timedelta(seconds=job_time_limit() + 60)
        return explanation.updated_at < timezone.now() - limit

    def recover_if_stalled(self, explanation: CoachExplanation) -> None:
        if self._stalled(explanation):
            ctx = build_move_context(explanation.move)
            _deterministic(explanation, ctx, "ai_stalled", [])


# -- serialisation -------------------------------------------------------------------------------------
def explanation_payload(explanation: CoachExplanation) -> dict[str, Any]:
    validation = explanation.validation or {}
    reason = explanation.fallback_reason
    return {
        "id": str(explanation.id),
        "ply": explanation.move.ply,
        "level": explanation.level,
        "status": explanation.status,
        "source": explanation.source or None,
        "provider": explanation.provider or None,
        "model": explanation.model_name or None,
        "content": explanation.content,
        "engine_checked": explanation.engine_checked,
        "checks": {
            "moves": len(validation.get("moves_checked", [])),
            "lines": validation.get("lines_checked", 0),
            "numbers": validation.get("numbers_checked", 0),
            "rejected_drafts": sum(1 for a in validation.get("attempts", []) if a.get("issues")),
        },
        "fallback_reason": reason or None,
        "fallback_message": (FALLBACK_MESSAGES.get(reason, PROVIDER_FALLBACK) if reason else None),
        "updated_at": explanation.updated_at.isoformat(),
    }


"""Periodic maintenance: recover jobs whose worker disappeared.

Celery's ``acks_late`` + ``reject_on_worker_lost`` re-deliver tasks whose worker crashed, but a
job can still be orphaned (e.g. broker restart with an un-persisted queue). Any running job without
a heartbeat for ``JOB_STALE_AFTER_SECONDS`` is re-enqueued once, then failed with a clear message.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from datetime import timedelta
from typing import Any

from celery import shared_task
from django.conf import settings
from django.utils import timezone

from .models import JobStatus

logger = logging.getLogger(__name__)
MAX_ATTEMPTS = 2


@shared_task(name="common.reap_stale_jobs")
def reap_stale_jobs() -> dict[str, int]:
    from apps.chess_analysis.models import AnalysisRun
    from apps.chess_analysis.services import enqueue_analysis
    from apps.video_rendering.models import VideoRender
    from apps.video_rendering.services import enqueue_render

    cutoff = timezone.now() - timedelta(seconds=settings.JOB_STALE_AFTER_SECONDS)
    counts = {"requeued": 0, "failed": 0}
    jobs: tuple[tuple[Any, Callable[[Any], None]], ...] = (
        (AnalysisRun, enqueue_analysis),
        (VideoRender, enqueue_render),
    )
    for model, enqueue in jobs:
        stale = model.objects.filter(status=JobStatus.RUNNING, heartbeat_at__lt=cutoff)
        for job in stale:
            if job.attempts < MAX_ATTEMPTS:
                job.attempts += 1
                job.status = JobStatus.QUEUED
                job.save(update_fields=["attempts", "status", "updated_at"])
                enqueue(job)
                counts["requeued"] += 1
            else:
                job.mark_failed("stale", "The job stopped responding and was cancelled. Please try again.")
                counts["failed"] += 1
    if any(counts.values()):
        logger.warning("Stale job reaper: %s", counts)
    return counts

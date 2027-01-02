"""Celery application.

Queues:
  analysis — Stockfish work; its worker runs without `-c` and so gets ENGINE_MAX_PROCESSES processes.
  ai       — LLM calls (I/O bound).
  video    — frame rendering + FFmpeg (CPU bound, low concurrency).

Health checks (docker-compose.yml): a worker answers ``celery inspect ping`` addressed to its own node
name; beat answers no ping, so it touches a file on every pass of its loop (``HeartbeatScheduler``).
"""

import os
from pathlib import Path
from typing import Any

from celery import Celery
from celery.beat import PersistentScheduler
from celery.signals import worker_process_shutdown

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("chesslens")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()


class HeartbeatScheduler(PersistentScheduler):
    """Beat's usual scheduler, which also touches ``BEAT_HEARTBEAT_FILE`` (when set) on every pass.

    A pass happens at least every ``CELERY_BEAT_MAX_LOOP_INTERVAL`` seconds, so a file older than a few
    of those means beat has stopped scheduling, even though its process is still there.
    """

    def tick(self, *args: Any, **kwargs: Any) -> float:
        interval: float = super().tick(*args, **kwargs)
        from django.conf import settings

        if settings.BEAT_HEARTBEAT_FILE:
            Path(settings.BEAT_HEARTBEAT_FILE).touch()
        return interval


@worker_process_shutdown.connect
def _shutdown_engine(**_: object) -> None:
    """Let this worker process's Stockfish leave by itself; a killed process's engine is ended by the kernel."""
    from apps.chess_analysis.engine import shutdown_engine

    shutdown_engine()

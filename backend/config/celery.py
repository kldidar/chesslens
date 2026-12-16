"""Celery application.

Queues:
  analysis — Stockfish work; worker concurrency == maximum concurrent engine processes.
  ai       — LLM calls (I/O bound).
  video    — frame rendering + FFmpeg (CPU bound, low concurrency).
"""

import os

from celery import Celery
from celery.signals import worker_process_shutdown

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("chesslens")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()


@worker_process_shutdown.connect
def _shutdown_engine(**_: object) -> None:
    """Terminate this worker process's Stockfish instance cleanly."""
    from apps.chess_analysis.engine import shutdown_engine

    shutdown_engine()

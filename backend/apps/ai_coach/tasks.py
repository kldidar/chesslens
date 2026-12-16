"""Celery entry points for the ``ai`` queue (routed by the ``ai_coach.*`` task-name prefix)."""

from celery import shared_task

from . import services


@shared_task(name="ai_coach.explain_move", acks_late=True, reject_on_worker_lost=True)
def explain_move(explanation_id: str) -> None:
    services.execute(explanation_id)

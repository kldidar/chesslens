"""Celery entry points for the ``analysis`` queue. Thin wrappers around the services."""

from celery import shared_task

from .services import AnalysisExecutor, run_probe


@shared_task(name="chess_analysis.analyse_game", acks_late=True, reject_on_worker_lost=True)
def analyse_game(run_id: str) -> None:
    AnalysisExecutor().execute(run_id)


@shared_task(name="chess_analysis.probe_position", acks_late=True, reject_on_worker_lost=True)
def probe_position(fen: str) -> None:
    run_probe(fen)

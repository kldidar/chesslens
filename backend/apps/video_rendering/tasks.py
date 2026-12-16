"""Celery entry points for the ``video`` queue. Thin wrappers around the services."""

from celery import shared_task

from .services import RenderExecutor, purge_expired


@shared_task(name="video_rendering.render_video", acks_late=True, reject_on_worker_lost=True)
def render_video(video_id: str) -> None:
    RenderExecutor().execute(video_id)


@shared_task(name="video_rendering.purge_expired")
def purge_expired_videos() -> dict[str, int]:
    return purge_expired()

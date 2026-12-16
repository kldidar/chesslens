from celery import shared_task

from .services import purge_expired_imports


@shared_task(name="games.purge_expired_imports")
def purge_expired_imports_task() -> int:
    return purge_expired_imports()

"""Account background tasks. They run on the ``default`` queue (``CELERY_TASK_DEFAULT_QUEUE``)."""

from __future__ import annotations

from smtplib import SMTPException

from celery import shared_task

from . import services


@shared_task(
    name="users.send_password_reset",
    autoretry_for=(OSError, SMTPException),  # mail server unreachable or refusing for a moment
    retry_backoff=30,
    max_retries=3,
    ignore_result=True,
)
def send_password_reset(email: str, language: str) -> None:
    services.send_password_reset_email(email, language)

"""Shared abstract models and enums."""

from __future__ import annotations

import uuid
from collections.abc import Iterable

from django.db import models
from django.db.models import Q


class UUIDModel(models.Model):
    """Primary key is a random UUID so object IDs in URLs are not enumerable."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    class Meta:
        abstract = True


class TimeStampedModel(models.Model):
    # No index of its own: every list is per owner or per parent, and is served by a composite index
    # (owner, -created_at) or (game, -created_at) declared on the model (docs/database/SCHEMA.md).
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class JobStatus(models.TextChoices):
    QUEUED = "queued", "Queued"
    RUNNING = "running", "Running"
    COMPLETED = "completed", "Completed"
    FAILED = "failed", "Failed"
    CANCELLED = "cancelled", "Cancelled"


ACTIVE_JOB_STATUSES = (JobStatus.QUEUED, JobStatus.RUNNING)
FINAL_JOB_STATUSES = (JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED)


def one_of(
    field: str, values: Iterable[str], *, name: str, blank: bool = False, null: bool = False
) -> models.CheckConstraint:
    """A database check that ``field`` holds one of ``values``.

    Choices are enforced by serializers only, but workers write status fields with ``update()``. The check
    makes the database refuse a misspelt value. Adding a value to the enum changes the check, so
    ``makemigrations --check`` in CI fails until a migration records it.
    """
    allowed = sorted({*values, *([""] if blank else [])})
    condition = Q(**{f"{field}__in": allowed})
    if null:
        condition |= Q(**{f"{field}__isnull": True})
    return models.CheckConstraint(condition=condition, name=name)


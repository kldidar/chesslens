"""Keep stored MP4 files in step with their rows.

A render's row can disappear in many ways: the owner deletes the video, or deletes the game, the analysis
or the account, and the database cascades. Only the first path calls the service, so the file is removed
here, for every path. Removal waits for the transaction to commit: if the delete is rolled back, the file
must still be there (BF-2).
"""

from __future__ import annotations

from typing import Any

from django.db import transaction
from django.db.models.signals import post_delete
from django.dispatch import receiver

from .models import VideoRender
from .storage import remove_stored_file


@receiver(post_delete, sender=VideoRender, dispatch_uid="video_rendering.remove_file_on_delete")
def remove_file_on_delete(sender: type[VideoRender], instance: VideoRender, **kwargs: Any) -> None:
    name = instance.file_name
    if name:
        transaction.on_commit(lambda: remove_stored_file(name, video_id=str(instance.id)))

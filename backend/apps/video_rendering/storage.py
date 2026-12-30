from __future__ import annotations

import logging

from django.core.files.storage import default_storage

logger = logging.getLogger(__name__)


def remove_stored_file(name: str, *, video_id: str) -> None:
    """Delete a rendered file. A missing file is not an error; a storage failure is logged, not raised."""
    try:
        default_storage.delete(name)
    except OSError:
        logger.warning("Could not delete video file for %s", video_id)

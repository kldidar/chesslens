from __future__ import annotations

from django.apps import AppConfig


class VideoRenderingConfig(AppConfig):
    name = "apps.video_rendering"
    label = "video_rendering"

    def ready(self) -> None:
        from . import signals  # noqa: F401 - connects the receivers

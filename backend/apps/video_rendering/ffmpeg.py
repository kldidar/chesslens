"""Locate the FFmpeg binary: ``FFMPEG_PATH`` if configured, else the static build from imageio-ffmpeg."""

from __future__ import annotations

from django.conf import settings


def resolve_ffmpeg() -> str:
    if settings.FFMPEG_PATH:
        return str(settings.FFMPEG_PATH)
    import imageio_ffmpeg

    return str(imageio_ffmpeg.get_ffmpeg_exe())

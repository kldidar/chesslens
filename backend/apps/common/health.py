"""Liveness and readiness probes.

``/api/health/live``  — process is up (no dependencies touched).
``/api/health/ready`` — PostgreSQL, Redis, Stockfish and FFmpeg are usable. Stockfish is started to find out, but
at most once an hour while it works (``apps.chess_analysis.engine.engine_is_ready``).
Component details never include filesystem paths or exception text.
"""

from __future__ import annotations

import os
import shutil
from typing import Any

import redis
from django.conf import settings
from django.db import connection
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView


def _check_database() -> bool:
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            return cursor.fetchone() == (1,)
    except Exception:  # noqa: BLE001
        return False


def _check_redis() -> bool:
    try:
        client = redis.Redis.from_url(settings.CELERY_BROKER_URL, socket_timeout=2)
        return bool(client.ping())
    except Exception:  # noqa: BLE001
        return False


def _check_executable(path: str) -> bool:
    resolved = shutil.which(path) if os.sep not in path else path
    if not resolved:
        return False
    return os.path.isfile(resolved) and os.access(resolved, os.X_OK)


def _check_engine() -> bool:
    from apps.chess_analysis.engine import engine_is_ready

    try:
        return engine_is_ready()
    except Exception:  # noqa: BLE001
        return False


def _check_ffmpeg() -> bool:
    from apps.video_rendering.ffmpeg import resolve_ffmpeg

    try:
        return _check_executable(resolve_ffmpeg())
    except Exception:  # noqa: BLE001
        return False


class LivenessView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list[type] = []
    throttle_classes: list[type] = []

    def get(self, request: Request) -> Response:
        return Response({"status": "ok"})


class ReadinessView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list[type] = []
    throttle_classes: list[type] = []

    def get(self, request: Request) -> Response:
        components: dict[str, Any] = {
            "database": _check_database(),
            "redis": _check_redis(),
            "engine": _check_engine(),
            "ffmpeg": _check_ffmpeg(),
        }
        critical_ok = components["database"] and components["redis"]
        body = {
            "status": "ok" if all(components.values()) else ("degraded" if critical_ok else "down"),
            "components": {k: "ok" if v else "unavailable" for k, v in components.items()},
            "ai_provider": settings.AI_PROVIDER if settings.AI_PROVIDER != "none" else "deterministic",
        }
        return Response(body, status=200 if critical_ok else 503)

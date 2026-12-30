from __future__ import annotations

import re
import uuid
from collections.abc import Iterator
from typing import IO, Any

from django.core.files.storage import default_storage
from django.http import HttpRequest, HttpResponse, JsonResponse, StreamingHttpResponse
from django.http.response import HttpResponseBase
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from django.views.decorators.http import require_GET
from pydantic import ValidationError
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import BaseThrottle
from rest_framework.views import APIView

from apps.chess_analysis.models import AnalysisRun
from apps.common.api import current_user, paginated_response
from apps.common.authentication import AUTH_CHALLENGE
from apps.common.exceptions import DomainError, error_body, field_errors

from .config import VideoConfig
from .models import VideoRender
from .services import VideoService, file_available, video_payload

CHUNK = 256 * 1024
RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")


def parse_config(data: Any) -> VideoConfig:
    if not isinstance(data, dict):
        raise DomainError("Video options must be a JSON object.", code="validation_error")
    try:
        return VideoConfig.model_validate(data)
    except ValidationError as exc:
        details = field_errors(*((".".join(str(p) for p in err["loc"]), err["msg"]) for err in exc.errors()))
        raise DomainError("Some video options are invalid.", code="validation_error", details=details) from exc


def owned_run(request: Request, run_id: uuid.UUID) -> AnalysisRun:
    return get_object_or_404(AnalysisRun.objects.select_related("game"), id=run_id, game__owner=request.user)


def owned_video(request: Request | HttpRequest, video_id: uuid.UUID) -> VideoRender:
    return get_object_or_404(VideoRender.objects.select_related("run"), id=video_id, owner=request.user)


class AnalysisVideosView(APIView):
    def get_throttles(self) -> list[BaseThrottle]:
        self.throttle_scope = "video" if self.request.method == "POST" else ""
        return super().get_throttles()

    def get(self, request: Request, run_id: uuid.UUID) -> Response:
        run = owned_run(request, run_id)
        videos = VideoRender.objects.filter(run=run, owner=current_user(request)).select_related("run")
        return paginated_response(request, self, videos.order_by("-created_at", "-id"), video_payload)

    def post(self, request: Request, run_id: uuid.UUID) -> Response:
        run = owned_run(request, run_id)
        config = parse_config(request.data)
        video, created = VideoService().start(user=current_user(request), run=run, config=config)
        return Response(video_payload(video), status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class VideoPlanView(APIView):
    """Dry run: what a config would produce (duration, featured moments) plus the selectable moments."""

    def post(self, request: Request, run_id: uuid.UUID) -> Response:
        run = owned_run(request, run_id)
        return Response(VideoService().preview(run, parse_config(request.data)))


class VideoListView(APIView):
    def get(self, request: Request) -> Response:
        videos = VideoRender.objects.filter(owner=current_user(request)).select_related("run")
        return paginated_response(request, self, videos.order_by("-created_at", "-id"), video_payload)


class VideoDetailView(APIView):
    def get(self, request: Request, video_id: uuid.UUID) -> Response:
        return Response(video_payload(owned_video(request, video_id)))

    def delete(self, request: Request, video_id: uuid.UUID) -> Response:
        VideoService().delete(owned_video(request, video_id))
        return Response(status=status.HTTP_204_NO_CONTENT)


class VideoCancelView(APIView):
    def post(self, request: Request, video_id: uuid.UUID) -> Response:
        return Response(video_payload(VideoService().cancel(owned_video(request, video_id))))


def _stream(handle: IO[bytes], start: int, length: int) -> Iterator[bytes]:
    try:
        handle.seek(start)
        remaining = length
        while remaining > 0:
            chunk = handle.read(min(CHUNK, remaining))
            if not chunk:
                break
            remaining -= len(chunk)
            yield chunk
    finally:
        handle.close()


def download_name(video: VideoRender) -> str:
    title = str((video.config or {}).get("title") or "")
    if not title:
        game = video.run.game
        title = f"{game.white} vs {game.black}"
    slug = slugify(title)[:60] or "game"
    return f"chesslens-{slug}-{video.config.get('aspect', 'video')}.mp4"


@require_GET
def video_file(request: HttpRequest, video_id: uuid.UUID) -> HttpResponseBase:
    """Owner-only MP4 stream (see ``serve_video_file``)."""
    if not request.user.is_authenticated:
        response = JsonResponse(error_body("not_authenticated", "Sign in to access this video."), status=401)
        response["WWW-Authenticate"] = AUTH_CHALLENGE
        return response
    video = get_object_or_404(VideoRender.objects.select_related("run__game"), id=video_id, owner=request.user)
    return serve_video_file(request, video, download_name(video))


def serve_video_file(request: HttpRequest, video: VideoRender, filename: str) -> HttpResponseBase:
    """Stream a finished render. Supports single byte ranges (for seeking in <video>); ``?download=1``
    serves it as an attachment. Callers do the access check; the storage path is never revealed."""
    if not file_available(video):
        if video.status == "completed":
            return JsonResponse(error_body("video_expired", "This video has expired. Render it again."), status=410)
        return JsonResponse(error_body("video_not_ready", "This video is not ready yet."), status=409)
    size = default_storage.size(video.file_name)
    start, end = 0, size - 1
    partial = False
    header = request.headers.get("Range", "")
    if header:
        match = RANGE_RE.match(header.strip())
        if match is None or (not match.group(1) and not match.group(2)):
            return _unsatisfiable(size)
        if match.group(1):
            start = int(match.group(1))
            end = min(int(match.group(2)), size - 1) if match.group(2) else size - 1
        else:  # suffix range: the last N bytes
            start = max(0, size - int(match.group(2)))
        if start > end or start >= size:
            return _unsatisfiable(size)
        partial = True
    length = end - start + 1
    response = StreamingHttpResponse(
        _stream(default_storage.open(video.file_name, "rb"), start, length),
        status=206 if partial else 200, content_type="video/mp4",
    )
    response["Content-Length"] = str(length)
    response["Accept-Ranges"] = "bytes"
    if partial:
        response["Content-Range"] = f"bytes {start}-{end}/{size}"
    disposition = "attachment" if request.GET.get("download") == "1" else "inline"
    response["Content-Disposition"] = f'{disposition}; filename="{filename}"'
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


def _unsatisfiable(size: int) -> HttpResponse:
    response = HttpResponse(status=416)
    response["Content-Range"] = f"bytes */{size}"
    return response

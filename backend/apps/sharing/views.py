from __future__ import annotations

import uuid
from typing import Any

from django.http import HttpRequest, JsonResponse
from django.http.response import HttpResponseBase
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from django.views.decorators.http import require_GET
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.api import current_user, paginated_response
from apps.common.exceptions import NotFoundError, error_body
from apps.video_rendering.views import serve_video_file

from .models import ShareLink
from .services import EXPIRY_CHOICES_DAYS, NOT_FOUND_MESSAGE, ShareService, owner_payload, public_payload


class CreateShareSerializer(serializers.Serializer[Any]):
    game_id = serializers.UUIDField()
    run_id = serializers.UUIDField(required=False, allow_null=True)
    video_id = serializers.UUIDField(required=False, allow_null=True)
    hide_names = serializers.BooleanField(default=False)
    expires_in_days = serializers.ChoiceField(choices=EXPIRY_CHOICES_DAYS, required=False, allow_null=True)


def _no_store(response: HttpResponseBase) -> HttpResponseBase:
    # Revoking a link must take effect at once, so public responses are never cached.
    response["Cache-Control"] = "private, no-store"
    response["X-Robots-Tag"] = "noindex, nofollow"
    return response


class ShareListView(APIView):
    """The owner's public links (optionally for one game); POST creates one."""

    def get(self, request: Request) -> Response:
        shares = ShareLink.objects.filter(owner=current_user(request)).select_related("game", "run", "video")
        game_id = request.query_params.get("game")
        if game_id:
            try:
                shares = shares.filter(game_id=uuid.UUID(game_id))
            except ValueError as exc:
                raise NotFoundError("Game not found.") from exc
        return paginated_response(request, self, shares.order_by("-created_at", "-id"), owner_payload)

    def post(self, request: Request) -> Response:
        body = CreateShareSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        share = ShareService().create(
            owner=current_user(request), game_id=data["game_id"], run_id=data.get("run_id"),
            video_id=data.get("video_id"), hide_names=data["hide_names"],
            expires_in_days=data.get("expires_in_days"),
        )
        return Response(owner_payload(share), status=status.HTTP_201_CREATED)


class ShareDetailView(APIView):
    def delete(self, request: Request, share_id: uuid.UUID) -> Response:
        """Revoke: the row is deleted, so the token stops working immediately."""
        get_object_or_404(ShareLink, id=share_id, owner=current_user(request)).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PublicShareView(APIView):
    """Read-only, anonymous view of one shared game. Access is by token only; no session is read."""

    authentication_classes: list[Any] = []
    permission_classes = [AllowAny]
    throttle_scope = "public_share"

    def get(self, request: Request, token: str) -> Response:
        service = ShareService()
        share = service.resolve(token)
        service.record_view(share)
        response = Response(public_payload(share))
        _no_store(response)
        return response


@require_GET
def public_share_video(request: HttpRequest, token: str) -> HttpResponseBase:
    """The video attached to a public link, if any (byte ranges supported for seeking)."""
    try:
        share = ShareService.resolve(token)
    except NotFoundError:
        share = None
    if share is None or share.video is None:
        return _no_store(JsonResponse(error_body("share_not_found", NOT_FOUND_MESSAGE), status=404))
    title = "game" if share.hide_names else f"{share.game.white} vs {share.game.black}"
    return _no_store(serve_video_file(request, share.video, f"chesslens-{slugify(title)[:60] or 'game'}.mp4"))

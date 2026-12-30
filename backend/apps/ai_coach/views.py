from __future__ import annotations

import uuid
from typing import Any

from rest_framework import serializers, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import BaseThrottle
from rest_framework.views import APIView

from apps.chess_analysis.models import AnalysisRun
from apps.common.api import current_user
from apps.common.exceptions import NotFoundError
from apps.common.permissions import owned_or_404
from apps.users.models import ExplanationLevel

from .models import CoachExplanation
from .providers import provider_status
from .services import CoachService, explanation_payload


class LevelQuerySerializer(serializers.Serializer[Any]):
    level = serializers.ChoiceField(choices=ExplanationLevel.choices, required=False)


class ExplainSerializer(LevelQuerySerializer):
    force = serializers.BooleanField(default=False)


def _owned_run(request: Request, run_id: uuid.UUID) -> AnalysisRun:
    return owned_or_404(AnalysisRun, request.user, owner="game__owner", id=run_id)


def _level(request: Request, data: dict[str, Any]) -> Any:
    return data.get("level") or current_user(request).explanation_level


class _ThrottledPost(APIView):
    def get_throttles(self) -> list[BaseThrottle]:
        self.throttle_scope = "ai" if self.request.method == "POST" else ""
        return super().get_throttles()


class CoachStatusView(APIView):
    def get(self, request: Request) -> Response:
        return Response(provider_status().to_dict())


class MoveExplanationView(_ThrottledPost):
    def get(self, request: Request, run_id: uuid.UUID, ply: int) -> Response:
        run = _owned_run(request, run_id)
        query = LevelQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        explanation = CoachService().get(run, ply, _level(request, query.validated_data))
        if explanation is None:
            raise NotFoundError("No explanation has been generated for this move yet.", code="not_generated")
        return Response(explanation_payload(explanation))

    def post(self, request: Request, run_id: uuid.UUID, ply: int) -> Response:
        run = _owned_run(request, run_id)
        body = ExplainSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        explanation, created = CoachService().request(
            run, ply, _level(request, body.validated_data), force=body.validated_data["force"]
        )
        return Response(explanation_payload(explanation),
                        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class RunExplanationsView(_ThrottledPost):
    def get(self, request: Request, run_id: uuid.UUID) -> Response:
        run = _owned_run(request, run_id)
        query = LevelQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        items = (
            CoachExplanation.objects.select_related("move")
            .filter(move__run=run, level=_level(request, query.validated_data))
            .order_by("move__ply")
        )
        return Response([explanation_payload(e) for e in items])

    def post(self, request: Request, run_id: uuid.UUID) -> Response:
        run = _owned_run(request, run_id)
        body = LevelQuerySerializer(data=request.data)
        body.is_valid(raise_exception=True)
        items = CoachService().request_batch(run, _level(request, body.validated_data))
        return Response([explanation_payload(e) for e in items], status=status.HTTP_202_ACCEPTED)

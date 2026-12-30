from __future__ import annotations

import uuid
from typing import Any

from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import BaseThrottle
from rest_framework.views import APIView

from apps.common.api import paginated_response
from apps.common.exceptions import ConflictError
from apps.common.models import JobStatus
from apps.games.models import Game

from .models import AnalysisRun
from .presets import get_presets
from .serializers import analysis_brief, analysis_report
from .services import AnalysisService, ProbeService


class StartAnalysisSerializer(serializers.Serializer[Any]):
    preset = serializers.ChoiceField(choices=list(get_presets()), default="standard")
    force = serializers.BooleanField(default=False)


class ProbeSerializer(serializers.Serializer[Any]):
    fen = serializers.CharField(max_length=100)


def owned_run(request: Request, run_id: uuid.UUID) -> AnalysisRun:
    return get_object_or_404(AnalysisRun.objects.select_related("game"), id=run_id, game__owner=request.user)


class PresetListView(APIView):
    def get(self, request: Request) -> Response:
        return Response([{"name": name, **cfg} for name, cfg in get_presets().items()])


class GameAnalysesView(APIView):
    def get_throttles(self) -> list[BaseThrottle]:
        self.throttle_scope = "analysis" if self.request.method == "POST" else ""
        return super().get_throttles()

    def get(self, request: Request, game_id: uuid.UUID) -> Response:
        game = get_object_or_404(Game, id=game_id, owner=request.user)
        runs = game.analysis_runs.order_by("-created_at", "-id")
        return paginated_response(request, self, runs, analysis_brief)

    def post(self, request: Request, game_id: uuid.UUID) -> Response:
        game = get_object_or_404(Game, id=game_id, owner=request.user)
        serializer = StartAnalysisSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        run, created = AnalysisService().start(
            game=game, user=request.user, preset=serializer.validated_data["preset"],
            force=serializer.validated_data["force"],
        )
        return Response(analysis_brief(run), status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class AnalysisDetailView(APIView):
    def get(self, request: Request, run_id: uuid.UUID) -> Response:
        return Response(analysis_brief(owned_run(request, run_id)))


class AnalysisCancelView(APIView):
    def post(self, request: Request, run_id: uuid.UUID) -> Response:
        run = AnalysisService().cancel(owned_run(request, run_id))
        return Response(analysis_brief(run))


class AnalysisReportView(APIView):
    def get(self, request: Request, run_id: uuid.UUID) -> Response:
        run = owned_run(request, run_id)
        if run.status != JobStatus.COMPLETED:
            raise ConflictError("The analysis is not finished yet.", code="analysis_not_ready",
                                details={"status": run.status})
        return Response(analysis_report(run))


class EngineProbeView(APIView):
    """POST starts (or returns) an evaluation of an explored position; GET polls it."""

    def get_throttles(self) -> list[BaseThrottle]:
        self.throttle_scope = "engine_probe" if self.request.method == "POST" else ""
        return super().get_throttles()

    def post(self, request: Request) -> Response:
        serializer = ProbeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(ProbeService().evaluate(serializer.validated_data["fen"]))

    def get(self, request: Request) -> Response:
        serializer = ProbeSerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        return Response(ProbeService().evaluate(serializer.validated_data["fen"]))

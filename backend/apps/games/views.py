from __future__ import annotations

import uuid

from django.conf import settings
from django.db.models import F, Prefetch, Q, QuerySet, Value
from django.db.models.functions import Replace
from rest_framework import mixins, status, viewsets
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.serializers import BaseSerializer
from rest_framework.views import APIView

from apps.chess_analysis.models import AnalysisRun
from apps.common.api import current_user

from .models import Game
from .serializers import (
    GameDetailSerializer,
    GameFilterSerializer,
    GameListSerializer,
    GameUpdateSerializer,
    ImportCommitSerializer,
    ImportTextSerializer,
    preview_game_dict,
)
from .services import PgnImportService


class ImportPreviewView(APIView):
    """POST a PGN file (multipart ``file``) or text (JSON ``pgn``) → parsed preview."""

    parser_classes = [MultiPartParser, JSONParser]
    throttle_scope = "pgn_import"

    def post(self, request: Request) -> Response:
        upload = request.FILES.get("file")
        text = None
        if upload is None:
            serializer = ImportTextSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            text = serializer.validated_data["pgn"]
        preview = PgnImportService().preview(owner=request.user, text=text, upload=upload)
        return Response(
            {
                "import_id": str(preview.pgn_import.id),
                "filename": preview.pgn_import.original_filename,
                "games": [preview_game_dict(g, preview.in_library.get(g.index)) for g in preview.result.games],
                "truncated": preview.result.truncated,
                "max_games": settings.PGN_MAX_GAMES_PER_IMPORT,
            },
            status=status.HTTP_201_CREATED,
        )


class ImportCommitView(APIView):
    def post(self, request: Request, import_id: uuid.UUID) -> Response:
        serializer = ImportCommitSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        results = PgnImportService().commit(
            owner=request.user, import_id=import_id, indices=serializer.validated_data["indices"]
        )
        games = list({r.game.id: r.game for r in results}.values())  # an identical pair in a file is one game
        return Response(
            {
                "games": GameListSerializer(games, many=True).data,
                "results": [
                    {"index": r.index, "game_id": str(r.game.id), "created": r.created} for r in results
                ],
            },
            status=status.HTTP_201_CREATED,
        )


class GameViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet[Game]
):
    lookup_value_regex = "[0-9a-f-]{36}"

    def get_queryset(self) -> QuerySet[Game]:
        queryset = Game.objects.filter(owner=current_user(self.request)).prefetch_related(
            Prefetch("analysis_runs", queryset=AnalysisRun.objects.order_by("-created_at"), to_attr="recent_runs")
        )
        if self.action == "retrieve":
            queryset = queryset.prefetch_related("moves")
        query = self.request.query_params.get("q", "").strip()[:100]
        if query:
            queryset = queryset.filter(
                Q(title__icontains=query) | Q(white__icontains=query) | Q(black__icontains=query)
                | Q(event__icontains=query) | Q(opening__icontains=query)
            )
        return self._filtered(queryset) if self.action == "list" else queryset

    def _filtered(self, queryset: QuerySet[Game]) -> QuerySet[Game]:
        sent = {name: value for name, value in self.request.query_params.items() if str(value).strip()}
        serializer = GameFilterSerializer(data=sent)
        serializer.is_valid(raise_exception=True)
        filters = serializer.validated_data
        if "result" in filters:
            queryset = queryset.filter(result=filters["result"])
        if "date_from" in filters or "date_to" in filters:
            # A PGN date may be known only to the month or year ("1858.??.??"). Such a game matches when some day
            # it can stand for is in the range: "??" reads as 00 for its earliest day and as 99 for its latest.
            # The form is fixed (game_date_valid), so text compares like a date. An unknown date never matches.
            queryset = queryset.exclude(date="").alias(
                earliest=Replace(F("date"), Value("??"), Value("00")),
                latest=Replace(F("date"), Value("??"), Value("99")),
            )
            if "date_from" in filters:
                queryset = queryset.filter(latest__gte=f"{filters['date_from']:%Y.%m.%d}")
            if "date_to" in filters:
                queryset = queryset.filter(earliest__lte=f"{filters['date_to']:%Y.%m.%d}")
        return queryset

    def get_serializer_class(self) -> type[BaseSerializer[Game]]:
        return GameDetailSerializer if self.action == "retrieve" else GameListSerializer

    def partial_update(self, request: Request, pk: str | None = None) -> Response:
        game = self.get_object()
        serializer = GameUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        for field, value in serializer.validated_data.items():
            setattr(game, field, value)
        game.save(update_fields=[*serializer.validated_data, "updated_at"])
        return Response(GameDetailSerializer(game).data)

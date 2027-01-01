from __future__ import annotations

import uuid
from typing import Any

from django.utils.translation import gettext
from rest_framework import serializers

from apps.chess_analysis.models import AnalysisRun
from apps.chess_analysis.serializers import analysis_brief

from .models import Game, GameMove, GameResult, Side
from .normalise import game_tags
from .pgn import ParsedGame


def preview_game_dict(parsed: ParsedGame, in_library: uuid.UUID | None = None) -> dict[str, Any]:
    """One game of a preview, with the values it would be stored with (``normalise.game_tags``)."""
    tags = game_tags(parsed.headers)
    return {
        "index": parsed.index,
        "white": tags.white,
        "black": tags.black,
        "white_elo": tags.white_elo,
        "black_elo": tags.black_elo,
        "event": tags.event,
        "site": tags.site,
        "date": tags.date,
        "result": tags.result,
        "eco": tags.eco,
        "opening": tags.opening,
        "time_control": tags.time_control,
        "ply_count": len(parsed.moves),
        "final_status": parsed.final_status,
        "has_clock": parsed.has_clock,
        "is_valid": parsed.is_valid,
        "issues": [i.to_dict() for i in parsed.issues],
        "preview_san": [m.san for m in parsed.moves[:16]],
        "in_library": str(in_library) if in_library else None,
    }


class ImportTextSerializer(serializers.Serializer[Any]):
    pgn = serializers.CharField(trim_whitespace=False, allow_blank=False)


class ImportCommitSerializer(serializers.Serializer[Any]):
    indices = serializers.ListField(
        child=serializers.IntegerField(min_value=0), allow_empty=False, max_length=200
    )


class GameMoveSerializer(serializers.ModelSerializer[GameMove]):
    class Meta:
        model = GameMove
        fields = ["ply", "san", "uci", "fen_after", "clock_seconds", "comment", "nags"]


class GameListSerializer(serializers.ModelSerializer[Game]):
    latest_analysis = serializers.SerializerMethodField()

    class Meta:
        model = Game
        fields = [
            "id", "title", "white", "black", "white_elo", "black_elo", "result", "event", "site", "date",
            "eco", "opening", "time_control", "ply_count", "final_status", "user_color",
            "created_at", "latest_analysis",
        ]

    def get_latest_analysis(self, game: Game) -> dict[str, Any] | None:
        runs = getattr(game, "recent_runs", None)  # prefetched by the list view
        if runs is None:
            return self._brief(game.analysis_runs.order_by("-created_at").first())
        return self._brief(runs[0] if runs else None)

    @staticmethod
    def _brief(run: AnalysisRun | None) -> dict[str, Any] | None:
        return analysis_brief(run) if run else None


class GameDetailSerializer(GameListSerializer):
    moves = GameMoveSerializer(many=True, read_only=True)

    class Meta(GameListSerializer.Meta):
        fields = [
            *GameListSerializer.Meta.fields,
            "round", "termination", "initial_fen", "headers", "has_clock_data", "intro_comment", "pgn", "moves",
        ]


class GameUpdateSerializer(serializers.Serializer[Any]):
    """What an owner may change: the name they gave the game and the side they played. Only fields sent change."""

    title = serializers.CharField(max_length=120, allow_blank=True, required=False)
    user_color = serializers.ChoiceField(choices=Side.choices, allow_null=True, required=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError(gettext("Send a title or a side to change."))
        return attrs


class GameFilterSerializer(serializers.Serializer[Any]):
    """Query parameters of the game list. Blank ones are dropped by the view."""

    result = serializers.ChoiceField(choices=GameResult.choices, required=False)
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if "date_from" in attrs and "date_to" in attrs and attrs["date_from"] > attrs["date_to"]:
            raise serializers.ValidationError({"date_to": gettext("The end date is before the start date.")})
        return attrs

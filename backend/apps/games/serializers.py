from __future__ import annotations

from typing import Any

from rest_framework import serializers

from apps.chess_analysis.models import AnalysisRun
from apps.chess_analysis.serializers import analysis_brief

from .models import Game, GameMove, Side
from .pgn import ParsedGame


def preview_game_dict(parsed: ParsedGame) -> dict[str, Any]:
    return {
        "index": parsed.index,
        "white": parsed.header("White") or "White",
        "black": parsed.header("Black") or "Black",
        "white_elo": parsed.elo("White"),
        "black_elo": parsed.elo("Black"),
        "event": parsed.header("Event"),
        "site": parsed.header("Site"),
        "date": parsed.header("Date"),
        "result": parsed.result,
        "eco": parsed.header("ECO"),
        "opening": parsed.header("Opening"),
        "time_control": parsed.header("TimeControl"),
        "ply_count": len(parsed.moves),
        "final_status": parsed.final_status,
        "has_clock": parsed.has_clock,
        "is_valid": parsed.is_valid,
        "issues": [i.to_dict() for i in parsed.issues],
        "preview_san": [m.san for m in parsed.moves[:16]],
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
        fields = ["ply", "san", "uci", "fen_after", "clock_seconds"]


class GameListSerializer(serializers.ModelSerializer[Game]):
    latest_analysis = serializers.SerializerMethodField()

    class Meta:
        model = Game
        fields = [
            "id", "white", "black", "white_elo", "black_elo", "result", "event", "site", "date",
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
            "round", "termination", "initial_fen", "headers", "has_clock_data", "pgn", "moves",
        ]


class GameUpdateSerializer(serializers.Serializer[Any]):
    user_color = serializers.ChoiceField(choices=Side.choices, allow_null=True)

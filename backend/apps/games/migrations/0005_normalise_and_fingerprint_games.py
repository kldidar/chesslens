# Data migration for ADR-0020, between the new columns (0004) and their constraints (0006).
#
# For every existing game: the tag columns are read again from `headers` with the rules new imports use
# (apps/games/normalise.py), the fingerprint is computed, and `pgn` is written again from the stored rows
# (apps/games/pgn.export_pgn), so the documented copies agree for old games too. Comments and annotation
# symbols were not stored before, so old games have none.
#
# When one user already holds identical games, the oldest keeps the fingerprint and the others keep NULL:
# nothing is deleted, and the unique constraint holds.
#
# Reverse: the fingerprints are cleared (0004's reverse then drops the column). The tag columns and `pgn` stay
# in their standard form; `headers` still holds every tag as written.

from typing import Any

from django.db import migrations

from apps.games.normalise import game_fingerprint, game_tags
from apps.games.pgn import export_pgn

TAG_COLUMNS = ("white", "black", "white_elo", "black_elo", "event", "site", "round", "date", "played_on",
               "result", "termination", "eco", "opening", "time_control")
BATCH = 500


def normalise_and_fingerprint(apps: Any, schema_editor: Any) -> None:
    Game = apps.get_model("games", "Game")
    GameMove = apps.get_model("games", "GameMove")
    seen: set[tuple[Any, str]] = set()
    changed: list[Any] = []
    for game in Game.objects.order_by("owner_id", "created_at", "id").iterator(chunk_size=BATCH):
        tags = game_tags(game.headers or {})
        for column in TAG_COLUMNS:
            setattr(game, column, getattr(tags, column))
        moves = list(GameMove.objects.filter(game_id=game.id).order_by("ply").values_list("uci", flat=True))
        fingerprint = game_fingerprint(tags, game.initial_fen, moves)
        game.fingerprint = None if (game.owner_id, fingerprint) in seen else fingerprint
        seen.add((game.owner_id, fingerprint))
        game.pgn = export_pgn(game.headers or {}, ((uci, "", ()) for uci in moves))
        changed.append(game)
        if len(changed) >= BATCH:
            Game.objects.bulk_update(changed, [*TAG_COLUMNS, "fingerprint", "pgn"])
            changed = []
    Game.objects.bulk_update(changed, [*TAG_COLUMNS, "fingerprint", "pgn"])


def clear_fingerprints(apps: Any, schema_editor: Any) -> None:
    apps.get_model("games", "Game").objects.update(fingerprint=None)


class Migration(migrations.Migration):

    dependencies = [
        ("games", "0004_move_annotations_and_fingerprint"),
    ]

    operations = [
        migrations.RunPython(normalise_and_fingerprint, clear_fingerprints),
    ]

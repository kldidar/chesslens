"""Use-cases for importing and managing games."""

from __future__ import annotations

import os
import re
import uuid
from dataclasses import dataclass
from datetime import timedelta
from typing import Any

from django.conf import settings
from django.core.files.uploadedfile import UploadedFile
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext

from apps.common.exceptions import DomainError, NotFoundError

from .models import Game, GameMove, PgnImport
from .pgn import ParsedGame, PgnDecodeError, PgnParseResult, decode_pgn_bytes, normalize_newlines, parse_pgn

ALLOWED_EXTENSIONS = {".pgn", ".txt"}
_UNSAFE_FILENAME_CHARS = re.compile(r"[^A-Za-z0-9 ._\-()]+")
NO_GAMES_MESSAGE = (
    "We couldn't find a chess game in this text. A PGN usually starts with tags such as "
    '[White "…"] followed by moves like 1. e4 e5 2. Nf3.'
)


def sanitize_filename(name: str) -> str:
    """Display-only name. Stored files always get random names; this is never used as a path."""
    base = os.path.basename(name.replace("\\", "/")).strip()
    base = _UNSAFE_FILENAME_CHARS.sub("_", base)[:120]
    return base or "upload.pgn"


@dataclass(frozen=True)
class ImportPreview:
    pgn_import: PgnImport
    result: PgnParseResult


class PgnImportService:
    def preview(
        self, *, owner: Any, text: str | None = None, upload: UploadedFile[bytes] | None = None
    ) -> ImportPreview:
        if (text is None) == (upload is None):
            raise DomainError("Provide either a PGN file or pasted PGN text.", code="invalid_input")
        max_bytes: int = settings.PGN_MAX_UPLOAD_BYTES
        too_large = DomainError(
            f"The PGN is too large (maximum {max_bytes // 1000} KB).", code="file_too_large"
        )

        if upload is not None:
            filename = sanitize_filename(upload.name or "")
            if os.path.splitext(filename)[1].lower() not in ALLOWED_EXTENSIONS:
                raise DomainError("Unsupported file type. Please upload a .pgn file.", code="unsupported_format")
            if upload.size is not None and upload.size > max_bytes:
                raise too_large
            data = upload.read(max_bytes + 1)
            if len(data) > max_bytes:
                raise too_large
            try:
                decoded = decode_pgn_bytes(data)
            except PgnDecodeError as exc:
                raise DomainError(str(exc), code="unreadable_file") from exc
            source = PgnImport.Source.UPLOAD
        else:
            assert text is not None
            filename = ""
            if len(text.encode("utf-8")) > max_bytes:
                raise too_large
            if "\x00" in text:
                raise DomainError("The text contains binary data.", code="unreadable_file")
            decoded = normalize_newlines(text)
            source = PgnImport.Source.PASTE

        if not decoded.strip():
            raise DomainError("The PGN is empty.", code="empty_pgn")

        result = parse_pgn(
            decoded, max_games=settings.PGN_MAX_GAMES_PER_IMPORT, max_plies=settings.ANALYSIS_MAX_PLIES
        )
        if not result.games:
            raise DomainError(NO_GAMES_MESSAGE, code="no_games_found")
        pgn_import = PgnImport.objects.create(
            owner=owner, source=source, original_filename=filename, raw_text=decoded,
            game_count=len(result.games),
        )
        return ImportPreview(pgn_import=pgn_import, result=result)

    def commit(self, *, owner: Any, import_id: uuid.UUID, indices: list[int]) -> list[Game]:
        """Create games for the selected indices. Idempotent per (import, index)."""
        if not indices:
            raise DomainError("Select at least one game to import.", code="empty_selection")
        with transaction.atomic():
            pgn_import = (
                PgnImport.objects.select_for_update().filter(id=import_id, owner=owner).first()
            )
            if pgn_import is None:
                raise NotFoundError("This import was not found or has expired. Please upload the PGN again.")
            result = parse_pgn(
                pgn_import.raw_text,
                max_games=settings.PGN_MAX_GAMES_PER_IMPORT,
                max_plies=settings.ANALYSIS_MAX_PLIES,
            )
            by_index = {g.index: g for g in result.games}
            problems: dict[str, str] = {}
            for index in indices:
                parsed = by_index.get(index)
                if parsed is None:
                    problems[str(index)] = gettext("There is no game with this number in the file.")
                elif not parsed.is_valid:
                    problems[str(index)] = next(i.message for i in parsed.issues if i.severity == "error")
            if problems:
                raise DomainError("Some selected games cannot be imported.", code="invalid_selection",
                                  details=problems)

            committed: dict[str, str] = dict(pgn_import.committed)
            games: list[Game] = []
            for index in sorted(set(indices)):
                existing_id = committed.get(str(index))
                existing = Game.objects.filter(id=existing_id, owner=owner).first() if existing_id else None
                if existing is not None:
                    games.append(existing)
                    continue
                game = create_game_from_parsed(owner, by_index[index], pgn_import)
                committed[str(index)] = str(game.id)
                games.append(game)
            pgn_import.committed = committed
            pgn_import.save(update_fields=["committed", "updated_at"])
        return games


def detect_user_color(owner: Any, white: str, black: str) -> str | None:
    is_white, is_black = owner.matches_player(white), owner.matches_player(black)
    if is_white and not is_black:
        return "white"
    if is_black and not is_white:
        return "black"
    return None


def assign_sides_from_aliases(owner: Any) -> int:
    """Fill in the user's side for games where it is still unknown, using the current aliases.

    Sides chosen by hand are never overwritten. Returns the number of games updated.
    """
    updated = []
    for game in Game.objects.filter(owner=owner, user_color__isnull=True).only("id", "white", "black"):
        side = detect_user_color(owner, game.white, game.black)
        if side:
            game.user_color = side
            updated.append(game)
    Game.objects.bulk_update(updated, ["user_color"])
    return len(updated)


def create_game_from_parsed(owner: Any, parsed: ParsedGame, pgn_import: PgnImport | None = None) -> Game:
    white = parsed.header("White") or "White"
    black = parsed.header("Black") or "Black"
    game = Game.objects.create(
        owner=owner,
        source_import=pgn_import,
        source_index=parsed.index,
        white=white[:200],
        black=black[:200],
        white_elo=parsed.elo("White"),
        black_elo=parsed.elo("Black"),
        event=parsed.header("Event")[:200],
        site=parsed.header("Site")[:200],
        round=parsed.header("Round")[:50],
        date=parsed.header("Date")[:10],
        played_on=parsed.played_on,
        result=parsed.result,
        termination=parsed.header("Termination")[:120],
        final_status=parsed.final_status,
        eco=parsed.header("ECO")[:3],
        opening=parsed.header("Opening")[:200],
        time_control=parsed.header("TimeControl")[:50],
        initial_fen=parsed.initial_fen,
        ply_count=len(parsed.moves),
        pgn=parsed.normalized_pgn,
        headers=parsed.headers,
        has_clock_data=parsed.has_clock,
        user_color=detect_user_color(owner, white, black),
    )
    GameMove.objects.bulk_create(
        GameMove(game=game, ply=m.ply, san=m.san, uci=m.uci, fen_after=m.fen_after, clock_seconds=m.clock_seconds)
        for m in parsed.moves
    )
    return game


def purge_expired_imports() -> int:
    now = timezone.now()
    deleted, _ = PgnImport.objects.filter(
        Q(committed={}, created_at__lt=now - timedelta(hours=24)) | Q(created_at__lt=now - timedelta(days=7))
    ).delete()
    return deleted

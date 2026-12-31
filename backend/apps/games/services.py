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
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext

from apps.common.exceptions import DomainError, NotFoundError

from .models import Game, GameMove, PgnImport
from .normalise import game_fingerprint, game_tags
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
    in_library: dict[int, uuid.UUID]  # preview index → the owner's game that is the same game


@dataclass(frozen=True)
class CommittedGame:
    index: int
    game: Game
    created: bool  # False: the game was already in the library (an earlier commit, another import, this file)


def fingerprint_of(parsed: ParsedGame) -> str:
    return game_fingerprint(game_tags(parsed.headers), parsed.initial_fen, (m.uci for m in parsed.moves))


def games_in_library(owner: Any, games: list[ParsedGame]) -> dict[int, uuid.UUID]:
    """Which valid games of a file the owner already has, by fingerprint. Never looks at other users' games."""
    prints = {g.index: fingerprint_of(g) for g in games if g.is_valid}
    found = dict(
        Game.objects.filter(owner=owner, fingerprint__in=set(prints.values())).values_list("fingerprint", "id")
    )
    return {index: found[fp] for index, fp in prints.items() if fp in found}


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
        return ImportPreview(pgn_import=pgn_import, result=result, in_library=games_in_library(owner, result.games))

    def commit(self, *, owner: Any, import_id: uuid.UUID, indices: list[int]) -> list[CommittedGame]:
        """Store the selected games, one result per index, in index order.

        A game the owner already has is returned instead of copied: committed before from this import, the
        same game from another import (same fingerprint), or an identical game earlier in this file.
        """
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
            results: list[CommittedGame] = []
            for index in sorted(set(indices)):
                existing_id = committed.get(str(index))
                existing = Game.objects.filter(id=existing_id, owner=owner).first() if existing_id else None
                if existing is None:
                    game, created = store_game(owner, by_index[index], pgn_import)
                else:
                    game, created = existing, False
                committed[str(index)] = str(game.id)
                results.append(CommittedGame(index=index, game=game, created=created))
            pgn_import.committed = committed
            pgn_import.save(update_fields=["committed", "updated_at"])
        return results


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


def store_game(owner: Any, parsed: ParsedGame, pgn_import: PgnImport | None = None) -> tuple[Game, bool]:
    """The owner's copy of this game: the one already stored if there is one, otherwise a new one."""
    fingerprint = fingerprint_of(parsed)
    existing = find_game(owner, fingerprint)
    if existing is not None:
        return existing, False
    try:
        with transaction.atomic():  # a savepoint: losing a race to a concurrent import of the same game
            return create_game_from_parsed(owner, parsed, pgn_import, fingerprint=fingerprint), True
    except IntegrityError:
        return Game.objects.get(owner=owner, fingerprint=fingerprint), False


def find_game(owner: Any, fingerprint: str) -> Game | None:
    return Game.objects.filter(owner=owner, fingerprint=fingerprint).first()


def create_game_from_parsed(
    owner: Any, parsed: ParsedGame, pgn_import: PgnImport | None = None, *, fingerprint: str | None = None
) -> Game:
    """Store a valid parsed game with its moves. Imports go through ``store_game``, which avoids copies."""
    tags = game_tags(parsed.headers)
    game = Game.objects.create(
        owner=owner,
        source_import=pgn_import,
        source_index=parsed.index,
        white=tags.white,
        black=tags.black,
        white_elo=tags.white_elo,
        black_elo=tags.black_elo,
        event=tags.event,
        site=tags.site,
        round=tags.round,
        date=tags.date,
        played_on=tags.played_on,
        result=tags.result,
        termination=tags.termination,
        final_status=parsed.final_status,
        eco=tags.eco,
        opening=tags.opening,
        time_control=tags.time_control,
        initial_fen=parsed.initial_fen,
        ply_count=len(parsed.moves),
        pgn=parsed.normalized_pgn,
        headers=parsed.headers,
        intro_comment=parsed.comment,
        fingerprint=fingerprint or fingerprint_of(parsed),
        has_clock_data=parsed.has_clock,
        user_color=detect_user_color(owner, tags.white, tags.black),
    )
    GameMove.objects.bulk_create(
        GameMove(game=game, ply=m.ply, san=m.san, uci=m.uci, fen_after=m.fen_after, clock_seconds=m.clock_seconds,
                 comment=m.comment, nags=list(m.nags))
        for m in parsed.moves
    )
    return game


def purge_expired_imports() -> int:
    now = timezone.now()
    deleted, _ = PgnImport.objects.filter(
        Q(committed={}, created_at__lt=now - timedelta(hours=24)) | Q(created_at__lt=now - timedelta(days=7))
    ).delete()
    return deleted

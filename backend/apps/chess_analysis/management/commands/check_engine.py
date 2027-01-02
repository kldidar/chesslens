"""``manage.py check_engine``: is the configured chess engine usable, and if not, why?"""

from __future__ import annotations

import time
from typing import Any

import chess
from django.core.management.base import BaseCommand, CommandError

from apps.chess_analysis.engine import (
    EngineUnavailableError,
    SearchLimits,
    configured_engine,
    resolve_engine_path,
)

# A mate in one (Rd8#), so the answer can be checked whatever the version.
POSITION, ANSWER = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", "d1d8"


class Command(BaseCommand):
    help = "Starts the configured Stockfish, checks its version and resources, and has it solve a position."
    requires_system_checks: list[str] = []  # works before the database exists

    def handle(self, *args: Any, **options: Any) -> None:
        engine = configured_engine()
        try:
            began = time.monotonic()
            engine.ensure_started()
            started = time.monotonic() - began
            lines = engine.analyse(chess.Board(POSITION), SearchLimits(depth=6, time_s=2, multipv=1))
        except EngineUnavailableError as exc:
            raise CommandError(exc.detail) from exc
        finally:
            engine.close()
        if not lines or lines[0].pv[:1] != (ANSWER,):
            raise CommandError(f"{engine.name} starts but did not find a mate in one.")
        self.stdout.write(
            f"{engine.name} at {resolve_engine_path(engine.path)}: {engine.applied['Threads']} thread(s), "
            f"{engine.applied['Hash']} MB hash, started in {started:.1f} s"
        )

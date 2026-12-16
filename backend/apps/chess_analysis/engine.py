"""Stockfish adapter (UCI via python-chess).

* One engine process per worker process (Celery prefork child); concurrency is therefore bounded
  by the ``analysis`` worker's ``--concurrency`` (== ENGINE_MAX_PROCESSES in docker-compose).
* Every search has a hard time cap in addition to the depth limit, so a pathological position
  cannot occupy a worker indefinitely.
* A crashed engine is restarted once per search; persistent failure raises
  ``EngineUnavailableError`` which the service turns into a user-facing job failure.
"""

from __future__ import annotations

import concurrent.futures
import contextlib
import logging
import threading
from dataclasses import dataclass

import chess
import chess.engine
from django.conf import settings

from .domain.classification import EngineLine
from .domain.evaluation import Evaluation

logger = logging.getLogger(__name__)


class EngineUnavailableError(RuntimeError):
    """The engine could not be started or keeps failing."""


@dataclass(frozen=True)
class SearchLimits:
    depth: int | None
    time_s: float | None
    multipv: int


class StockfishEngine:
    def __init__(self, path: str, *, threads: int, hash_mb: int, startup_timeout: float) -> None:
        self.path = path
        self.threads = threads
        self.hash_mb = hash_mb
        self.startup_timeout = startup_timeout
        self._engine: chess.engine.SimpleEngine | None = None
        self.name = ""

    def _start(self) -> None:
        try:
            engine = chess.engine.SimpleEngine.popen_uci(self.path, timeout=self.startup_timeout)
        except (OSError, chess.engine.EngineError, TimeoutError) as exc:
            logger.error("Could not start chess engine: %s", type(exc).__name__)
            raise EngineUnavailableError("The chess engine could not be started.") from exc
        try:
            engine.configure({"Threads": self.threads, "Hash": self.hash_mb})
        except chess.engine.EngineError:
            logger.warning("Engine rejected Threads/Hash options; using engine defaults")
        self.name = str(engine.id.get("name", "UCI engine"))
        self._engine = engine

    def ensure_started(self) -> None:
        if self._engine is None:
            self._start()

    def analyse(self, board: chess.Board, limits: SearchLimits, *, game_token: object = None) -> list[EngineLine]:
        """Analyse ``board`` (its move stack is sent too, so repetitions are known to the engine)."""
        legal = board.legal_moves.count()
        if legal == 0:
            return []
        multipv = max(1, min(limits.multipv, legal))
        limit = chess.engine.Limit(depth=limits.depth, time=limits.time_s)
        infos: list[chess.engine.InfoDict] = []
        for attempt in (1, 2):
            self.ensure_started()
            assert self._engine is not None
            try:
                infos = self._engine.analyse(board, limit, multipv=multipv, game=game_token)
                break
            except (chess.engine.EngineTerminatedError, chess.engine.EngineError, TimeoutError,
                    concurrent.futures.CancelledError) as exc:
                logger.warning("Engine failure on attempt %s: %s", attempt, type(exc).__name__)
                self.close()
                if attempt == 2:
                    raise EngineUnavailableError("The chess engine failed repeatedly.") from exc
        lines: list[EngineLine] = []
        for info in infos:
            score = info.get("score")
            if score is None:
                continue
            pv = info.get("pv") or []
            lines.append(EngineLine(eval=Evaluation.from_pov_score(score),
                                    pv=tuple(move.uci() for move in pv), depth=info.get("depth")))
        return lines

    def close(self) -> None:
        if self._engine is not None:
            # The engine may already be dead; closing must never raise.
            with contextlib.suppress(Exception):
                self._engine.quit()
            self._engine = None


_engine: StockfishEngine | None = None
_lock = threading.Lock()


def get_engine() -> StockfishEngine:
    global _engine
    with _lock:
        if _engine is None:
            _engine = StockfishEngine(
                settings.STOCKFISH_PATH,
                threads=settings.ENGINE_THREADS,
                hash_mb=settings.ENGINE_HASH_MB,
                startup_timeout=settings.ENGINE_STARTUP_TIMEOUT,
            )
        _engine.ensure_started()
        return _engine


def shutdown_engine() -> None:
    global _engine
    with _lock:
        if _engine is not None:
            _engine.close()
            _engine = None

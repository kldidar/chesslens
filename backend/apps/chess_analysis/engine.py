"""The engine runner: starts, checks, asks and stops one Stockfish process over UCI (ADR-0022).

* One engine process per worker process (Celery prefork child); concurrency is therefore bounded
  by the ``analysis`` worker's ``--concurrency``.
* An engine is used only after it has answered as a supported Stockfish and taken the configured threads and
  hash. Otherwise ``EngineUnavailableError`` says why: ``reason`` is a stable code, ``detail`` is for operators
  and may hold paths, so neither it nor the exception's cause goes into an API answer.
* Every search has a hard time cap in addition to the depth limit, so a pathological position
  cannot occupy a worker indefinitely.
* A crashed or frozen engine is replaced once per search; persistent failure raises
  ``EngineUnavailableError``, which the service turns into a user-facing job failure.
* Stopping an engine ends its process, whatever state it is in.
"""

from __future__ import annotations

import asyncio
import concurrent.futures
import contextlib
import logging
import os
import re
import shutil
import subprocess
import threading
import time
from dataclasses import dataclass
from typing import Any, Literal

import chess
import chess.engine
from django.conf import settings

from .domain.classification import EngineLine
from .domain.evaluation import Evaluation

logger = logging.getLogger(__name__)

# The oldest version the test suite runs against (CI, Ubuntu 24.04). The shipped one is in backend/Dockerfile.
MIN_STOCKFISH = 16
QUIT_TIMEOUT = 2.0  # seconds an engine gets to leave by itself before its process is ended
_VERSION = re.compile(r"Stockfish (?:(?P<release>\d+)(?:\.\d+)?|dev\b)")

Reason = Literal[
    "not_found", "not_executable", "not_responding", "crashed", "not_stockfish", "too_old", "bad_setting", "no_result"
]


class EngineUnavailableError(RuntimeError):
    """The engine could not be started or keeps failing."""

    def __init__(self, reason: Reason, detail: str) -> None:
        super().__init__(detail)
        self.reason = reason
        self.detail = detail


@dataclass(frozen=True)
class SearchLimits:
    depth: int | None
    time_s: float  # always set: it also bounds the wait for an engine that stops answering
    multipv: int


def resolve_engine_path(path: str) -> str:
    """The file ``path`` stands for: a path, or a command looked up on ``PATH``."""
    found = path if os.sep in path else shutil.which(path) if path else None
    if not found or not os.path.exists(found):
        raise EngineUnavailableError(
            "not_found",
            f"No chess engine at {path!r}. Install Stockfish {MIN_STOCKFISH} or later, or set STOCKFISH_PATH.",
        )
    if not os.path.isfile(found) or not os.access(found, os.X_OK):
        raise EngineUnavailableError("not_executable", f"{found} is not a program that can be run (STOCKFISH_PATH).")
    return found


def _end_process(process: subprocess.Popen[bytes]) -> None:
    """Kill the engine if it still runs, and collect it so that it does not stay as a zombie."""
    process.kill()  # does nothing when it has already ended
    try:
        process.wait(timeout=QUIT_TIMEOUT)
    except subprocess.TimeoutExpired:
        logger.error("Engine process %s did not end after SIGKILL", process.pid)


class StockfishEngine:
    def __init__(self, path: str, *, threads: int, hash_mb: int, startup_timeout: float) -> None:
        self.path = path
        self.threads = threads
        self.hash_mb = hash_mb
        self.startup_timeout = startup_timeout
        self._engine: chess.engine.SimpleEngine | None = None
        self._process: subprocess.Popen[bytes] | None = None
        self.name = ""
        self.applied: dict[str, int] = {}

    @property
    def pid(self) -> int | None:
        return self._process.pid if self._process else None

    def _start(self) -> None:
        try:
            self._launch()
            self._check_identity()
            self._apply_resources()
        except EngineUnavailableError as exc:
            self.close(graceful=False)
            logger.error("Chess engine unavailable (%s): %s", exc.reason, exc.detail)
            raise
        except BaseException:  # a task's time limit, for one, can interrupt the wait
            self.close(graceful=False)
            raise

    def _launch(self) -> None:
        runner = self
        path = resolve_engine_path(self.path)

        class Protocol(chess.engine.UciProtocol):
            """Notes the process at once: python-chess returns nothing to stop when the handshake fails."""

            @classmethod
            async def popen(  # type: ignore[override]  # the same call; python-chess types it per protocol
                cls, command: str | list[str], **options: Any
            ) -> tuple[asyncio.SubprocessTransport, chess.engine.UciProtocol]:
                transport, protocol = await super().popen(command, **options)
                runner._process = transport.get_extra_info("subprocess")
                return transport, protocol

        try:
            self._engine = chess.engine.SimpleEngine.popen(Protocol, path, timeout=self.startup_timeout)
        except OSError as exc:
            if isinstance(exc, TimeoutError):
                raise EngineUnavailableError(
                    "not_responding", f"{path} did not answer as a UCI engine within {self.startup_timeout:g} s."
                ) from exc
            raise EngineUnavailableError("not_executable", f"{path} could not be run: {exc.strerror}.") from exc
        except chess.engine.EngineError as exc:
            raise EngineUnavailableError("crashed", f"{path} ended or failed while starting: {exc}.") from exc

    def _check_identity(self) -> None:
        assert self._engine is not None
        self.name = str(self._engine.id.get("name", ""))
        version = _VERSION.match(self.name)
        if version is None:
            raise EngineUnavailableError("not_stockfish", f"{self.path} is {self.name!r}, not Stockfish.")
        if version["release"] and int(version["release"]) < MIN_STOCKFISH:
            raise EngineUnavailableError(
                "too_old", f"{self.path} is {self.name}; ChessLens needs Stockfish {MIN_STOCKFISH} or later."
            )

    def _apply_resources(self) -> None:
        assert self._engine is not None
        wanted = {"Threads": ("ENGINE_THREADS", self.threads), "Hash": ("ENGINE_HASH_MB", self.hash_mb)}
        for option_name, (setting, value) in wanted.items():
            option = self._engine.options.get(option_name)
            low, high = (option.min or 0, option.max) if option else (0, None)
            if option is None or high is None or not low <= value <= high:
                raise EngineUnavailableError(
                    "bad_setting", f"{setting}={value} is not accepted by {self.name}, which takes {low} to {high}."
                )
        values = {option_name: value for option_name, (_, value) in wanted.items()}
        try:
            self._engine.configure(values)
            self._engine.ping()  # an engine that cannot reserve its memory ends here and not in the first search
        except (chess.engine.EngineError, TimeoutError) as exc:
            raise EngineUnavailableError(
                "crashed", f"{self.name} failed with ENGINE_THREADS={self.threads}, ENGINE_HASH_MB={self.hash_mb}."
            ) from exc
        self.applied = values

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
                self.close(graceful=False)
                if attempt == 2:
                    raise EngineUnavailableError("crashed", f"{self.name} failed twice on one position.") from exc
        lines: list[EngineLine] = []
        for info in infos:
            score = info.get("score")
            if score is None:
                continue
            pv = info.get("pv") or []
            lines.append(EngineLine(eval=Evaluation.from_pov_score(score),
                                    pv=tuple(move.uci() for move in pv), depth=info.get("depth")))
        return lines

    def close(self, *, graceful: bool = True) -> None:
        """Stop the engine. Never raises and never leaves the process behind, also when it no longer answers."""
        engine, self._engine = self._engine, None
        process, self._process = self._process, None
        if engine is not None:
            if graceful:
                engine.timeout = QUIT_TIMEOUT
                with contextlib.suppress(Exception):
                    engine.quit()
            with contextlib.suppress(Exception):
                engine.close()  # ends python-chess's background thread too
        if process is not None:
            _end_process(process)


_engine: StockfishEngine | None = None
_lock = threading.Lock()


def configured_engine() -> StockfishEngine:
    """A new engine, not yet started, with the resources from the settings."""
    return StockfishEngine(
        settings.STOCKFISH_PATH,
        threads=settings.ENGINE_THREADS,
        hash_mb=settings.ENGINE_HASH_MB,
        startup_timeout=settings.ENGINE_STARTUP_TIMEOUT,
    )


def get_engine() -> StockfishEngine:
    """This process's engine, started if it is not running."""
    global _engine
    with _lock:
        if _engine is None:
            _engine = configured_engine()
        _engine.ensure_started()
        return _engine


def shutdown_engine() -> None:
    global _engine
    with _lock:
        if _engine is not None:
            _engine.close()
            _engine = None


# --- readiness ---------------------------------------------------------------------------------------
# The readiness endpoint is public, so it may not start an engine per request. The answer is kept for as long as the
# file stays the same: an hour when the engine works, a minute when it does not.
CHECK_OK_SECONDS = 3600.0
CHECK_FAILED_SECONDS = 60.0


@dataclass(frozen=True)
class _EngineCheck:
    file: tuple[str, int, int]  # path, modification time, size
    ok: bool
    at: float


_check: _EngineCheck | None = None
_check_lock = threading.Lock()


def engine_is_ready() -> bool:
    """Whether the configured engine starts and is supported. Starts one now and then; see above."""
    global _check
    try:
        path = resolve_engine_path(settings.STOCKFISH_PATH)
        stat = os.stat(path)
    except (EngineUnavailableError, OSError):
        return False
    file = (path, stat.st_mtime_ns, stat.st_size)
    last = _check
    if last is not None and last.file != file:
        last = None
    if last is not None and time.monotonic() - last.at < (CHECK_OK_SECONDS if last.ok else CHECK_FAILED_SECONDS):
        return last.ok
    if not _check_lock.acquire(blocking=False):
        return last.ok if last is not None else True  # another request is asking; the file at least can be run
    try:
        engine = configured_engine()
        try:
            engine.ensure_started()
            ok = True
        except EngineUnavailableError:
            ok = False
        finally:
            engine.close()
        _check = _EngineCheck(file, ok, time.monotonic())
        return ok
    finally:
        _check_lock.release()


def forget_engine_check() -> None:
    global _check
    _check = None

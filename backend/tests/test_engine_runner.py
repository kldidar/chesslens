"""The engine runner: what starts, what is refused and why, and that no process is left behind (ADR-0022).

Broken engines are small shell scripts, so these cases are the same on every machine. Tests that need the real
Stockfish carry the ``engine`` marker.
"""

from __future__ import annotations

import os
import signal
import time
from collections.abc import Iterator
from io import StringIO
from pathlib import Path
from typing import Any

import chess
import pytest
from django.conf import settings
from django.core.management import CommandError, call_command
from rest_framework.test import APIClient

from apps.chess_analysis import engine as runner
from apps.chess_analysis.engine import EngineUnavailableError, SearchLimits, StockfishEngine

LIMITS = SearchLimits(depth=6, time_s=1, multipv=1)
# Answers the handshake like an engine; the name and the options are filled in per test. It notes every start.
FAKE = """#!/bin/sh
echo $$ >> "$0.pids"
while read -r line; do
  case "$line" in
    uci) printf 'id name {name}\\n{options}uciok\\n' ;;
    isready) echo readyok ;;
    quit) exit 0 ;;
  esac
done
"""
OPTIONS = "option name Threads type spin default 1 min 1 max 4\\noption name Hash type spin default 16 min 1 max 1024\\n"


@pytest.fixture(autouse=True)
def _fresh_health() -> Iterator[None]:
    runner.forget_engine_check()
    yield
    runner.forget_engine_check()


def script(folder: Path, text: str, *, mode: int = 0o755) -> Path:
    path = folder / "engine"
    path.write_text(text)
    path.chmod(mode)
    return path


def fake(folder: Path, name: str = "Stockfish 17.1", options: str = OPTIONS) -> Path:
    return script(folder, FAKE.format(name=name, options=options))


def starts(path: Path) -> list[int]:
    pids = Path(f"{path}.pids")
    return [int(pid) for pid in pids.read_text().split()] if pids.exists() else []


def gone(pid: int) -> bool:
    """Neither running nor a zombie waiting to be collected."""
    for _ in range(50):
        try:
            os.kill(pid, 0)
        except ProcessLookupError:
            return True
        time.sleep(0.02)
    return False


def build(path: object, **changes: Any) -> StockfishEngine:
    options: dict[str, Any] = {"threads": 1, "hash_mb": 16, "startup_timeout": 5.0, **changes}
    return StockfishEngine(str(path), **options)


def refusal(engine: StockfishEngine) -> EngineUnavailableError:
    with pytest.raises(EngineUnavailableError) as caught:
        engine.ensure_started()
    return caught.value


# --- refused at start, with the reason ------------------------------------------------------------------


def test_a_missing_engine_is_named_as_missing(tmp_path: Path) -> None:
    for path in (tmp_path / "nothing-here", "no-such-command-on-the-path", ""):
        error = refusal(build(path))
        assert error.reason == "not_found" and "STOCKFISH_PATH" in error.detail


def test_a_file_that_cannot_run_is_told_apart_from_a_missing_one(tmp_path: Path) -> None:
    plain = script(tmp_path, "not a program", mode=0o644)
    assert refusal(build(plain)).reason == "not_executable"
    assert refusal(build(tmp_path)).reason == "not_executable"
    plain.chmod(0o755)  # may run, but the system cannot: no program format
    assert refusal(build(plain)).reason == "not_executable"


def test_a_program_that_ends_at_once_is_reported(tmp_path: Path) -> None:
    assert refusal(build(script(tmp_path, "#!/bin/sh\nexit 3\n"))).reason == "crashed"


def test_a_silent_program_is_stopped_after_the_start_up_timeout(tmp_path: Path) -> None:
    path = script(tmp_path, '#!/bin/sh\necho $$ >> "$0.pids"\nexec sleep 60\n')
    began = time.monotonic()
    assert refusal(build(path, startup_timeout=0.5)).reason == "not_responding"
    assert time.monotonic() - began < 5
    assert gone(starts(path)[0])


@pytest.mark.parametrize(
    ("name", "reason"),
    [("Fairy-Stockfish 14", "not_stockfish"), ("Some Engine 3", "not_stockfish"), ("Stockfish 15.1", "too_old")],
)
def test_another_engine_or_an_old_one_is_refused(tmp_path: Path, name: str, reason: str) -> None:
    path = fake(tmp_path, name)
    error = refusal(build(path))
    assert error.reason == reason and name in error.detail
    assert gone(starts(path)[0])


@pytest.mark.parametrize("name", ["Stockfish 16", "Stockfish 17.1", "Stockfish dev-20260101-abcdef12"])
def test_supported_versions_start(tmp_path: Path, name: str) -> None:
    engine = build(fake(tmp_path, name))
    engine.ensure_started()
    assert engine.name == name
    engine.close()


@pytest.mark.parametrize(
    ("changes", "setting"),
    [({"threads": 5}, "ENGINE_THREADS"), ({"threads": 0}, "ENGINE_THREADS"), ({"hash_mb": 4096}, "ENGINE_HASH_MB")],
)
def test_a_resource_setting_the_engine_cannot_take_is_refused(
    tmp_path: Path, changes: dict[str, int], setting: str
) -> None:
    """The engine used to run with its own defaults instead, and only a log line said so (F-18-2)."""
    path = fake(tmp_path)
    error = refusal(build(path, **changes))
    assert error.reason == "bad_setting" and setting in error.detail
    assert gone(starts(path)[0])


# --- stopped without leaving a process ------------------------------------------------------------------


@pytest.mark.engine
def test_closing_ends_the_process_even_when_the_engine_is_frozen() -> None:
    """A frozen engine used to outlive ``close()``: one more process for every failure (F-18-1)."""
    for frozen in (False, True):
        engine = build(settings.STOCKFISH_PATH)
        engine.ensure_started()
        pid = engine.pid
        assert pid is not None
        if frozen:
            os.kill(pid, signal.SIGSTOP)
        began = time.monotonic()
        engine.close()
        assert time.monotonic() - began < 4
        assert gone(pid) and engine.pid is None
        engine.close()  # closing twice is harmless


@pytest.mark.engine
def test_an_engine_that_freezes_during_a_search_is_replaced() -> None:
    engine = build(settings.STOCKFISH_PATH, startup_timeout=1.5)
    engine.ensure_started()
    first = engine.pid
    assert first is not None
    os.kill(first, signal.SIGSTOP)
    assert engine.analyse(chess.Board(), LIMITS)
    assert gone(first) and engine.pid not in (None, first)
    engine.close()


@pytest.mark.engine
def test_the_configured_resources_reach_the_engine() -> None:
    engine = build(settings.STOCKFISH_PATH, threads=2, hash_mb=32)
    engine.ensure_started()
    assert engine.applied == {"Threads": 2, "Hash": 32}
    engine.close()


# --- health check and command ---------------------------------------------------------------------------


def engine_health() -> str:
    state: str = APIClient().get("/api/health/ready/").json()["components"]["engine"]
    return state


@pytest.mark.django_db
def test_readiness_asks_the_engine_and_not_only_the_file(tmp_path: Path, settings: Any) -> None:
    settings.STOCKFISH_PATH = str(fake(tmp_path, "Some Engine 3"))
    assert engine_health() == "unavailable"
    settings.STOCKFISH_PATH = str(tmp_path / "missing")
    assert engine_health() == "unavailable"


@pytest.mark.django_db
def test_readiness_does_not_start_an_engine_for_every_request(tmp_path: Path, settings: Any) -> None:
    """The endpoint is public, so a request must not be a way to start processes."""
    path = fake(tmp_path)
    settings.STOCKFISH_PATH = str(path)
    assert [engine_health() for _ in range(5)] == ["ok"] * 5
    assert len(starts(path)) == 1 and gone(starts(path)[0])
    fake(tmp_path, "Stockfish 15.1 after a downgrade")  # a changed file is checked again
    assert engine_health() == "unavailable" and engine_health() == "unavailable"
    assert len(starts(path)) == 2


@pytest.mark.engine
def test_the_command_reports_a_working_engine() -> None:
    out = StringIO()
    call_command("check_engine", stdout=out)
    assert "Stockfish" in out.getvalue() and settings.STOCKFISH_PATH in out.getvalue()


def test_the_command_says_what_is_wrong(tmp_path: Path, settings: Any) -> None:
    settings.STOCKFISH_PATH = str(tmp_path / "missing")
    with pytest.raises(CommandError, match="STOCKFISH_PATH"):
        call_command("check_engine", stdout=StringIO())

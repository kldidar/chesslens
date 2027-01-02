"""Bounds on engine work (ADR-0023): how many engines run, how much they take, and that none outlives its worker."""

from __future__ import annotations

import os
import resource
import signal
import subprocess
import sys
import threading
import time
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import chess
import pytest
from django.conf import settings as django_settings

from apps.chess_analysis import engine as runner
from apps.chess_analysis.engine import EngineUnavailableError, SearchLimits, StockfishEngine

BACKEND = Path(__file__).resolve().parent.parent
linux_only = pytest.mark.skipif(sys.platform != "linux", reason="the kernel features used are Linux's")


def state(pid: int) -> str:
    """The process state letter, or ``""`` when there is no such process."""
    try:
        return Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()[0]
    except (FileNotFoundError, ProcessLookupError):
        return ""


def wait_until(condition: Any, seconds: float = 15) -> bool:
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if condition():
            return True
        time.sleep(0.05)
    return bool(condition())


def build(slots: Path | None = None, **changes: Any) -> StockfishEngine:
    options: dict[str, Any] = {"threads": 1, "hash_mb": 16, "startup_timeout": 5.0, **changes}
    return StockfishEngine(django_settings.STOCKFISH_PATH, slot_dir=slots, **options)


# --- how many -------------------------------------------------------------------------------------------


@pytest.mark.engine
def test_no_more_engines_start_than_there_are_slots(tmp_path: Path) -> None:
    engines = [build(tmp_path / "slots", max_processes=2, startup_timeout=1.0) for _ in range(3)]
    try:
        engines[0].ensure_started()
        engines[1].ensure_started()
        with pytest.raises(EngineUnavailableError) as refused:
            engines[2].ensure_started()
        assert refused.value.reason == "too_many" and "ENGINE_MAX_PROCESSES" in refused.value.detail
        engines[0].close()
        engines[2].ensure_started()  # the slot is free as soon as its engine has ended
    finally:
        for engine in engines:
            engine.close()


@pytest.mark.engine
def test_a_start_waits_for_an_engine_that_is_just_ending(tmp_path: Path) -> None:
    """A worker that restarts may ask for its engine before the old one has left."""
    first = build(tmp_path / "slots", max_processes=1)
    second = build(tmp_path / "slots", max_processes=1)
    first.ensure_started()
    timer = threading.Timer(0.7, first.close)
    timer.start()
    second.ensure_started()
    timer.join()
    assert second.pid
    second.close()


@pytest.mark.engine
def test_a_slot_is_held_by_the_engine_itself(tmp_path: Path) -> None:
    """Counting in the worker would lose the engine when the worker dies, or keep the place of a dead one."""
    first = build(tmp_path / "slots", max_processes=1)
    second = build(tmp_path / "slots", max_processes=1, startup_timeout=2.0)
    first.ensure_started()
    assert first.pid
    os.kill(first.pid, signal.SIGKILL)
    second.ensure_started()
    second.close()
    first.close()


def test_a_worker_gets_as_many_processes_as_engines_are_allowed() -> None:
    """Without this, a worker started without ``-c`` runs one engine per processor core."""
    from config.celery import app

    assert app.conf.worker_concurrency == django_settings.ENGINE_MAX_PROCESSES


@pytest.mark.engine
def test_the_workers_engine_takes_a_slot(tmp_path: Path, settings: Any) -> None:
    runner.shutdown_engine()
    settings.ENGINE_SLOT_DIR, settings.ENGINE_MAX_PROCESSES = tmp_path / "slots", 1
    settings.ENGINE_STARTUP_TIMEOUT = 1.0
    runner.get_engine()
    try:
        with pytest.raises(EngineUnavailableError, match="ENGINE_MAX_PROCESSES"):
            build(tmp_path / "slots", max_processes=1, startup_timeout=0.5).ensure_started()
    finally:
        runner.shutdown_engine()


# --- how much -------------------------------------------------------------------------------------------


@linux_only
@pytest.mark.engine
def test_the_engine_runs_under_a_memory_limit() -> None:
    engine = build(hash_mb=32, threads=2)
    engine.ensure_started()
    assert engine.pid
    soft, hard = resource.prlimit(engine.pid, resource.RLIMIT_AS)
    engine.close()
    assert soft == hard == runner.memory_limit_mb(hash_mb=32, threads=2) * 1024 * 1024
    assert 32 < runner.memory_limit_mb(hash_mb=32, threads=2) < 1024


@linux_only
@pytest.mark.engine
def test_an_engine_that_wants_more_memory_is_reported(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(runner, "memory_limit_mb", lambda **_: 400)
    with pytest.raises(EngineUnavailableError) as failed:
        build(hash_mb=1024).ensure_started()
    assert failed.value.reason == "crashed" and "ENGINE_HASH_MB=1024" in failed.value.detail


@pytest.mark.engine
def test_a_search_cut_off_by_the_tasks_time_limit_does_not_go_on(monkeypatch: pytest.MonkeyPatch) -> None:
    """The engine used to keep a processor busy until the search ended by itself (F-19-2)."""

    class TimeLimitError(Exception):
        pass

    def interrupt(*_: object) -> None:
        raise TimeLimitError

    engine = build()
    engine.ensure_started()
    pid = engine.pid
    assert pid
    previous = signal.signal(signal.SIGALRM, interrupt)
    try:
        signal.setitimer(signal.ITIMER_REAL, 0.5)
        with pytest.raises(TimeLimitError):
            engine.analyse(chess.Board(), SearchLimits(depth=None, time_s=30, multipv=1))
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, previous)
    assert wait_until(lambda: not state(pid), 2)
    assert engine.analyse(chess.Board(), SearchLimits(depth=4, time_s=1, multipv=1))  # and a new one starts
    engine.close()


# --- no longer than its worker --------------------------------------------------------------------------


@pytest.mark.engine
def test_a_process_that_forgets_to_stop_its_engine_still_exits(tmp_path: Path) -> None:
    """python-chess's thread used to keep such a process, and its engine, for ever (R-12)."""
    code = (
        "import django; django.setup()\n"
        "from django.conf import settings\n"
        f"settings.ENGINE_SLOT_DIR = __import__('pathlib').Path({str(tmp_path)!r})\n"
        "from apps.chess_analysis.engine import get_engine\n"
        "print(get_engine().pid, flush=True)\n"
    )
    done = subprocess.run(  # noqa: S603 - fixed code and a temporary path
        [sys.executable, "-c", code], cwd=BACKEND, capture_output=True, text=True, timeout=20,
        env={**os.environ, "DJANGO_SETTINGS_MODULE": "config.settings"},
    )
    assert done.returncode == 0, done.stderr
    assert wait_until(lambda: not state(int(done.stdout)), 3)


class Worker:
    """A real Celery worker with two processes, and the engines its tasks started."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder
        (folder / "control").mkdir()
        self.env = {**os.environ, "TEST_BROKER_DIR": str(folder), "PYTHONPATH": str(BACKEND)}
        self.log = (folder / "log").open("w")
        self.process = subprocess.Popen(
            [sys.executable, "-m", "celery", "-A", "tests.engine_worker", "worker", "-c", "2", "-Q", "engine-test",
             "--without-gossip", "--without-mingle", "--without-heartbeat", "-n", "engine-test@%h"],
            cwd=BACKEND, env=self.env, stdout=self.log, stderr=subprocess.STDOUT,
        )

    def send(self, seconds: float, **options: Any) -> None:
        code = f"from tests.engine_worker import hold_engine; hold_engine.apply_async(args=[{seconds}], **{options!r})"
        subprocess.run(  # noqa: S603 - fixed code and the test's own numbers
            [sys.executable, "-c", code], cwd=BACKEND, env=self.env, check=True, timeout=30
        )

    def engines(self) -> list[tuple[int, int]]:
        file = self.folder / "engines"
        rows = file.read_text().splitlines() if file.exists() else []
        return [(int(engine), int(worker)) for engine, worker in (row.split() for row in rows)]

    def started(self, count: int = 1) -> list[tuple[int, int]]:
        assert wait_until(lambda: len(self.engines()) >= count, 30), (self.folder / "log").read_text()
        return self.engines()

    def stop(self) -> None:
        if self.process.poll() is None:
            self.process.terminate()
            try:
                self.process.wait(20)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait()
        self.log.close()
        for pids in self.engines():  # only what a failed test has left behind
            for pid in pids:
                if state(pid):
                    os.kill(pid, signal.SIGKILL)


@pytest.fixture
def worker(tmp_path: Path) -> Iterator[Worker]:
    running = Worker(tmp_path)
    yield running
    running.stop()


@pytest.mark.engine
def test_a_worker_that_restarts_takes_its_engines_along(worker: Worker) -> None:
    worker.send(0.5)
    worker.send(0.5)
    engines = worker.started(2)
    worker.process.terminate()
    assert worker.process.wait(20) == 0
    assert not [pid for pid, _ in engines if state(pid)]


@linux_only
@pytest.mark.engine
def test_a_killed_worker_process_leaves_no_engine_even_a_frozen_one(worker: Worker) -> None:
    """An engine notices a closed pipe only while it still reads; a frozen one used to stay (F-19-1)."""
    worker.send(60)
    engine, process = worker.started()[0]
    os.kill(engine, signal.SIGSTOP)
    os.kill(process, signal.SIGKILL)
    assert wait_until(lambda: not state(engine), 5)


@linux_only
@pytest.mark.engine
def test_the_hard_time_limit_ends_the_engine_too(worker: Worker) -> None:
    worker.send(60, time_limit=2)
    engine, process = worker.started()[0]
    os.kill(engine, signal.SIGSTOP)
    assert wait_until(lambda: not state(engine) and not state(process), 15)


@linux_only
@pytest.mark.engine
def test_a_killed_worker_leaves_nothing_once_its_task_is_over(worker: Worker) -> None:
    worker.send(3)
    engine, process = worker.started()[0]
    worker.process.kill()
    worker.process.wait()
    assert wait_until(lambda: not state(engine) and not state(process), 15)

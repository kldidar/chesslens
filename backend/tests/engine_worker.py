"""The project's Celery application with one extra task, for ``test_engine_limits.py``. Not a test module.

It uses a broker in a folder of its own (``TEST_BROKER_DIR``), so it neither takes tasks from a development
worker nor gives it any.
"""

from __future__ import annotations

import os
from pathlib import Path

import chess

from config.celery import app

FOLDER = Path(os.environ["TEST_BROKER_DIR"])
app.conf.update(
    broker_url="filesystem://",
    broker_transport_options={
        "data_folder_in": str(FOLDER), "data_folder_out": str(FOLDER), "control_folder": str(FOLDER / "control"),
    },
    task_default_queue="engine-test",
    task_routes={},
)


@app.task(name="tests.hold_engine")
def hold_engine(seconds: float) -> None:
    """Starts this process's engine, notes ``<engine pid> <worker process pid>`` and searches."""
    from django.conf import settings

    from apps.chess_analysis.engine import SearchLimits, get_engine

    settings.ENGINE_SLOT_DIR = FOLDER / "slots"
    engine = get_engine()
    with (FOLDER / "engines").open("a") as file:
        file.write(f"{engine.pid} {os.getpid()}\n")
    engine.analyse(chess.Board(), SearchLimits(depth=None, time_s=seconds, multipv=1))

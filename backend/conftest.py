"""Shared pytest fixtures."""

from __future__ import annotations

import os
from collections.abc import Iterator
from typing import Any

import pytest
from django.conf import settings
from django.utils import translation
from rest_framework.test import APIClient


def _engine_available() -> bool:
    path = settings.STOCKFISH_PATH
    return os.path.isfile(path) and os.access(path, os.X_OK)


def pytest_collection_modifyitems(config: Any, items: list[Any]) -> None:
    if _engine_available():
        return
    skip = pytest.mark.skip(reason="Stockfish binary not available (set STOCKFISH_PATH)")
    for item in items:
        if "engine" in item.keywords:
            item.add_marker(skip)


@pytest.fixture(scope="session", autouse=True)
def _shutdown_engine_at_exit() -> Any:
    """python-chess runs the engine I/O loop in a non-daemon thread; quit it so pytest can exit."""
    yield
    from apps.chess_analysis.engine import shutdown_engine

    shutdown_engine()


@pytest.fixture(autouse=True)
def _default_language() -> Iterator[None]:
    """LocaleMiddleware activates a request's language in the test's thread and leaves it there; without this, a
    test that sends `Accept-Language: ru` would turn every later test's messages Russian."""
    translation.deactivate()
    yield
    translation.deactivate()


@pytest.fixture
def user(db: Any) -> Any:
    from apps.users.models import User

    return User.objects.create_user(email="player@example.com", password="correct-horse-battery")


@pytest.fixture
def other_user(db: Any) -> Any:
    from apps.users.models import User

    return User.objects.create_user(email="other@example.com", password="correct-horse-battery")


@pytest.fixture
def api_client() -> APIClient:
    return APIClient()


@pytest.fixture
def auth_client(user: Any) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client

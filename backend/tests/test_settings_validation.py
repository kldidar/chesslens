"""Settings refuse to start a production process that is missing what it needs.

Each case loads ``config.settings`` in a fresh interpreter, because settings are read once per process.
Variables are passed explicitly, even when empty, so a developer's ``.env`` cannot fill them in.
"""

from __future__ import annotations

import os
import subprocess
import sys

import pytest
from django.conf import settings

PRODUCTION = {
    "DJANGO_DEBUG": "false",
    "DJANGO_SECRET_KEY": "a-long-random-secret-for-this-test-only",
    "DJANGO_ALLOWED_HOSTS": "chesslens.example",
    "LOG_FORMAT": "json",
}


def load_settings(**overrides: str) -> subprocess.CompletedProcess[str]:
    env = {**os.environ, **PRODUCTION, **overrides, "DJANGO_SETTINGS_MODULE": "config.settings"}
    code = "import django; django.setup(); from django.conf import settings; print(settings.ALLOWED_HOSTS)"
    return subprocess.run(  # noqa: S603 - fixed interpreter and code, no user input
        [sys.executable, "-c", code], cwd=settings.BASE_DIR, env=env, capture_output=True, text=True, timeout=60,
    )


def test_a_complete_production_environment_loads() -> None:
    result = load_settings()
    assert result.returncode == 0, result.stderr
    assert "chesslens.example" in result.stdout


@pytest.mark.parametrize(
    ("overrides", "message"),
    [
        ({"DJANGO_SECRET_KEY": ""}, "DJANGO_SECRET_KEY must be set"),
        ({"DJANGO_ALLOWED_HOSTS": ""}, "DJANGO_ALLOWED_HOSTS must name"),
        ({"DJANGO_ALLOWED_HOSTS": ","}, "DJANGO_ALLOWED_HOSTS must name"),
        ({"LOG_FORMAT": "xml"}, "LOG_FORMAT must be"),
    ],
)
def test_a_missing_or_invalid_value_stops_the_process(overrides: dict[str, str], message: str) -> None:
    result = load_settings(**overrides)
    assert result.returncode != 0
    assert "ImproperlyConfigured" in result.stderr and message in result.stderr


def test_debug_still_runs_without_production_values() -> None:
    result = load_settings(DJANGO_DEBUG="true", DJANGO_SECRET_KEY="", DJANGO_ALLOWED_HOSTS="")
    assert result.returncode == 0, result.stderr

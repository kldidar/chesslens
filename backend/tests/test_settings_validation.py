"""Settings refuse to start a production process that is missing what it needs.

Each case loads ``config.settings`` in a fresh interpreter, because settings are read once per process.
Variables are passed explicitly, even when empty, so a developer's ``.env`` cannot fill them in.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys

import pytest
from django.conf import settings

PRODUCTION = {
    "DJANGO_DEBUG": "false",
    "DJANGO_SECRET_KEY": "a-long-random-secret-for-this-test-only",
    "DJANGO_ALLOWED_HOSTS": "chesslens.example",
    "LOG_FORMAT": "json",
    "SECURE_COOKIES": "true",
    # Optional email: off unless EMAIL_URL is set (ADR-0013).
    "EMAIL_URL": "",
    "PUBLIC_BASE_URL": "",
    "DEFAULT_FROM_EMAIL": "",
}
EMAIL = {
    "EMAIL_URL": "smtp+tls://mailer:app-password@smtp.example.com:587",
    "PUBLIC_BASE_URL": "https://chesslens.example/",
    "DEFAULT_FROM_EMAIL": "ChessLens <no-reply@chesslens.example>",
}


def load_settings(show: str = "ALLOWED_HOSTS", **overrides: str) -> subprocess.CompletedProcess[str]:
    """Load the settings with ``overrides`` and print the setting named ``show``."""
    env = {**os.environ, **PRODUCTION, **overrides, "DJANGO_SETTINGS_MODULE": "config.settings"}
    code = f"import django; django.setup(); from django.conf import settings; print(repr(settings.{show}))"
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
        # The template once shipped this value; a copied .env must not run production with it (F-12-2).
        ({"DJANGO_SECRET_KEY": "change-me-to-a-long-random-string"}, "DJANGO_SECRET_KEY is a placeholder"),
        ({"DJANGO_SECRET_KEY": "dev-insecure-key-never-use-in-production"}, "DJANGO_SECRET_KEY is a placeholder"),
        ({"DJANGO_SECRET_KEY": "django-insecure-abc"}, "DJANGO_SECRET_KEY is a placeholder"),
        ({"DJANGO_ALLOWED_HOSTS": ""}, "DJANGO_ALLOWED_HOSTS must name"),
        ({"DJANGO_ALLOWED_HOSTS": ","}, "DJANGO_ALLOWED_HOSTS must name"),
        ({"LOG_FORMAT": "xml"}, "LOG_FORMAT must be"),
        ({"EMAIL_URL": EMAIL["EMAIL_URL"]}, "EMAIL_URL is set, so PUBLIC_BASE_URL and DEFAULT_FROM_EMAIL must"),
        ({**EMAIL, "DEFAULT_FROM_EMAIL": ""}, "EMAIL_URL is set, so DEFAULT_FROM_EMAIL must"),
        ({"PUBLIC_BASE_URL": "chesslens.example"}, "PUBLIC_BASE_URL must start with"),
        ({"TRUSTED_PROXY_COUNT": "-1"}, "TRUSTED_PROXY_COUNT must be 0 or more"),
        ({"ENGINE_THREADS": "0"}, "ENGINE_THREADS must be positive"),
        ({"ENGINE_MAX_PROCESSES": "0"}, "ENGINE_MAX_PROCESSES must be positive"),
        ({"ENGINE_HASH_MB": "-64"}, "ENGINE_HASH_MB must be positive"),
        ({"ENGINE_STARTUP_TIMEOUT": "0"}, "ENGINE_STARTUP_TIMEOUT must be positive"),
        ({"ENGINE_MAX_SECONDS_PER_POSITION": "0"}, "ENGINE_MAX_SECONDS_PER_POSITION must be positive"),
        ({"LOGIN_FAILURE_LIMIT": "0"}, "LOGIN_FAILURE_LIMIT and LOGIN_FAILURE_WINDOW_SECONDS must be positive"),
    ],
)
def test_a_missing_or_invalid_value_stops_the_process(overrides: dict[str, str], message: str) -> None:
    result = load_settings(**overrides)
    assert result.returncode != 0
    assert "ImproperlyConfigured" in result.stderr and message in result.stderr


def test_the_image_build_step_satisfies_the_checks() -> None:
    """The Dockerfile runs ``collectstatic`` with production settings while building the image.

    Its placeholder variables must pass every start-up check; on Day 06 a new check broke the image build
    in CI, where Docker runs, and nowhere else.
    """
    dockerfile = (settings.BASE_DIR / "Dockerfile").read_text(encoding="utf-8").replace("\\\n", " ")
    step = next(line for line in dockerfile.splitlines() if "collectstatic" in line)
    build_vars = dict(re.findall(r"\b([A-Z][A-Z0-9_]+)=(\S+)", step))
    assert "DJANGO_SECRET_KEY" in build_vars, step
    result = load_settings(**{"DJANGO_SECRET_KEY": "", "DJANGO_ALLOWED_HOSTS": "", **build_vars})
    assert result.returncode == 0, result.stderr


def test_debug_still_runs_without_production_values() -> None:
    result = load_settings(DJANGO_DEBUG="true", DJANGO_SECRET_KEY="", DJANGO_ALLOWED_HOSTS="")
    assert result.returncode == 0, result.stderr


@pytest.mark.parametrize(
    ("overrides", "show", "expected"),
    [
        ({}, "PASSWORD_RESET_ENABLED", "False"),  # email is optional; without it reset is off
        (EMAIL, "PASSWORD_RESET_ENABLED", "True"),
        (EMAIL, "EMAIL_HOST", "'smtp.example.com'"),
        (EMAIL, "PUBLIC_BASE_URL", "'https://chesslens.example'"),  # no trailing slash in links
        ({}, "SESSION_COOKIE_NAME", "'__Host-sessionid'"),  # Secure in production, so the prefix is allowed
        ({"SECURE_COOKIES": "false"}, "SESSION_COOKIE_NAME", "'sessionid'"),
        ({}, "REST_FRAMEWORK['NUM_PROXIES']", "0"),  # rate limits ignore a forged X-Forwarded-For
        ({"TRUSTED_PROXY_COUNT": "1"}, "REST_FRAMEWORK['NUM_PROXIES']", "1"),
    ],
)
def test_account_security_settings(overrides: dict[str, str], show: str, expected: str) -> None:
    result = load_settings(show, **overrides)
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == expected

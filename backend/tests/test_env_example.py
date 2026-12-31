"""`.env.example` must stay loadable: it is copied verbatim to `.env`, which settings read at import."""

from __future__ import annotations

import re
from pathlib import Path

from django.conf import settings

ENV_EXAMPLE = Path(settings.REPO_ROOT) / ".env.example"
# Active (`NAME=value`) and commented-out (`# NAME=value`) assignments alike: people uncomment them.
ASSIGNMENT = re.compile(r"^#?\s*([A-Z][A-Z0-9_]*)=(.*)$")


def assignments() -> list[tuple[str, str]]:
    return [(m[1], m[2]) for line in ENV_EXAMPLE.read_text().splitlines() if (m := ASSIGNMENT.match(line))]


def test_env_example_has_no_inline_comments() -> None:
    # django-environ keeps everything after `=`, so `X=1  # note` would set X to "1  # note".
    offenders = [name for name, value in assignments() if "#" in value or value != value.strip()]
    assert not offenders, f"move these comments onto their own line: {offenders}"


def test_env_example_log_format_is_valid() -> None:
    values = dict(assignments())
    assert values["LOG_FORMAT"] in {"plain", "json"}


def test_env_example_contains_no_real_secrets() -> None:
    values = dict(assignments())
    assert values["DJANGO_SECRET_KEY"] == "", "the template must not offer a key that could reach production"
    for name in ("ANTHROPIC_API_KEY", "OPENAI_API_KEY"):
        assert values.get(name, "") == "", f"{name} must stay empty in the example"

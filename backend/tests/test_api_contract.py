"""docs/api/API_CONTRACT.md must describe the API that actually exists.

The contract is written for people, but two parts of it are checked against the code so that it cannot
drift silently:

* the endpoint index: every ``/api/`` route with its HTTP methods, in both directions;
* the error catalogue: every error code the backend can put in ``error.code``.
"""

from __future__ import annotations

import re
from collections.abc import Iterator
from pathlib import Path
from typing import Any

from django.conf import settings
from django.urls import URLPattern, URLResolver, get_resolver

CONTRACT = Path(settings.REPO_ROOT) / "docs" / "api" / "API_CONTRACT.md"
APPS = Path(settings.BASE_DIR) / "apps"
HTTP_METHODS = ("get", "post", "put", "patch", "delete")

# Plain Django views have no method metadata to introspect; each is decorated with @require_GET.
# A new function view must be added here deliberately, after checking which methods it accepts.
FUNCTION_VIEWS = {"video_file": {"GET"}, "public_share_video": {"GET"}}

INDEX_ROW = re.compile(r"^\|\s*([A-Z]+(?:\s*,\s*[A-Z]+)*)\s*\|\s*`(/api/[^`]*)`", re.MULTILINE)
PARAMETER = re.compile(r"\{[^}]*\}|<[^>]+>|\(\?P<[^>]+>[^)]*\)")
CODE_IN_CATALOGUE = re.compile(r"^\|\s*`([a-z_]+)`\s*\|", re.MULTILINE)
CODE_IN_JOB_LIST = re.compile(r"`([a-z_]+)`")
CODE_SOURCES = (
    re.compile(r"""\bcode\s*=\s*["']([a-z_]+)["']"""),  # DomainError(..., code="x")
    re.compile(r"""\berror_body\(\s*["']([a-z_]+)["']"""),  # plain Django views
    re.compile(r"""\bdefault_code(?:\s*:\s*\w+)?\s*=\s*["']([a-z_]+)["']"""),  # DomainError subclasses
    re.compile(r"""drf_exceptions\.\w+\s*:\s*["']([a-z_]+)["']"""),  # DRF exception mapping
    re.compile(r"""\bmark_failed\(\s*["']([a-z_]+)["']"""),  # job error codes
)


def normalise(path: str) -> str:
    """``/api/games/{game_id}/``, ``api/games/<uuid:game_id>/`` and router regexes → ``/api/games/{}/``."""
    path = path.replace("^", "").replace("$", "")
    path = PARAMETER.sub("{}", path)
    return path if path.startswith("/") else "/" + path


def view_methods(pattern: URLPattern) -> set[str]:
    callback: Any = pattern.callback
    actions = getattr(callback, "actions", None)  # DRF ViewSet routed by a router
    if actions:
        # DRF adds "head" to this shared dict on the first GET request, so the raw keys depend on which
        # tests ran before. HEAD and OPTIONS follow from the documented methods and are not listed.
        return {method.upper() for method in actions if method in HTTP_METHODS}
    view_class = getattr(callback, "view_class", None) or getattr(callback, "cls", None)
    if view_class is not None:
        return {method.upper() for method in HTTP_METHODS if callable(getattr(view_class, method, None))}
    name = callback.__name__
    assert name in FUNCTION_VIEWS, f"Unknown function view {name}: add its methods to FUNCTION_VIEWS"
    return FUNCTION_VIEWS[name]


def walk(patterns: list[Any], prefix: str = "") -> Iterator[tuple[str, URLPattern]]:
    for entry in patterns:
        if isinstance(entry, URLResolver):
            yield from walk(entry.url_patterns, prefix + str(entry.pattern))
        elif isinstance(entry, URLPattern):
            yield prefix + str(entry.pattern), entry


def routes() -> dict[str, set[str]]:
    found: dict[str, set[str]] = {}
    for raw, pattern in walk(get_resolver().url_patterns):
        if raw.startswith("api/"):
            found.setdefault(normalise(raw), set()).update(view_methods(pattern))
    return found


def documented_routes(text: str) -> dict[str, set[str]]:
    documented: dict[str, set[str]] = {}
    for methods, path in INDEX_ROW.findall(text):
        key = normalise(path)
        assert key not in documented, f"{path} is listed twice in the endpoint index"
        documented[key] = {m.strip() for m in methods.split(",")}
    return documented


def backend_error_codes() -> set[str]:
    codes: set[str] = set()
    for source in APPS.rglob("*.py"):
        if "migrations" in source.parts:
            continue
        text = source.read_text(encoding="utf-8")
        for pattern in CODE_SOURCES:
            codes.update(pattern.findall(text))
    return codes


def catalogue_codes(text: str) -> set[str]:
    section = text.split("## 4. Error catalogue", 1)[1].split("## 5.", 1)[0]
    table = set(CODE_IN_CATALOGUE.findall(section))
    jobs = section.split("**Job error codes**", 1)[1] if "**Job error codes**" in section else ""
    return table | set(CODE_IN_JOB_LIST.findall(jobs))


def test_normalise_treats_every_parameter_style_alike() -> None:
    expected = "/api/games/{}/"
    assert normalise("/api/games/{game_id}/") == expected
    assert normalise("api/games/<uuid:game_id>/") == expected
    assert normalise("api/^games/(?P<pk>[0-9a-f-]{36})/$") == expected


def test_endpoint_index_matches_the_url_routes() -> None:
    actual = routes()
    documented = documented_routes(CONTRACT.read_text(encoding="utf-8"))
    assert len(actual) > 25, "route discovery found too little; the walker is broken"

    undocumented = sorted(set(actual) - set(documented))
    stale = sorted(set(documented) - set(actual))
    assert not undocumented, f"Routes missing from docs/api/API_CONTRACT.md: {undocumented}"
    assert not stale, f"The contract lists routes that do not exist: {stale}"
    wrong = {path: (sorted(documented[path]), sorted(methods))
             for path, methods in actual.items() if documented[path] != methods}
    assert not wrong, f"Documented vs actual methods differ: {wrong}"


def test_error_catalogue_lists_every_backend_error_code() -> None:
    codes = backend_error_codes()
    assert {"validation_error", "not_found", "share_not_found", "queue_unavailable"} <= codes, (
        "error-code discovery found too little; the patterns are broken"
    )
    missing = sorted(codes - catalogue_codes(CONTRACT.read_text(encoding="utf-8")))
    assert not missing, f"Error codes missing from the catalogue in docs/api/API_CONTRACT.md: {missing}"

"""API conventions decided on Day 06 (ADR-0012).

* Not signed in is 401 with a ``WWW-Authenticate`` challenge on every protected route (API-3).
* ``validation_error.details`` always maps a field to a list of messages (API-5).
* Every list endpoint is paginated as ``{count, next, previous, results}`` (API-2).
"""

from __future__ import annotations

import uuid
from typing import Any

import pytest
from rest_framework.test import APIClient

from apps.chess_analysis.models import AnalysisRun
from apps.common.authentication import AUTH_CHALLENGE
from apps.games.models import Game
from apps.games.pgn import parse_pgn
from apps.games.services import create_game_from_parsed
from apps.video_rendering.models import VideoRender
from tests import pgn_fixtures as fx

pytestmark = pytest.mark.django_db

PROTECTED = [
    ("GET", "/api/auth/me/"),
    ("GET", "/api/games/"),
    ("GET", f"/api/games/{uuid.uuid4()}/analyses/"),
    ("GET", "/api/videos/"),
    ("GET", f"/api/videos/{uuid.uuid4()}/file/"),  # a plain Django view, not DRF
    ("GET", "/api/shares/"),
    ("GET", "/api/analytics/report/"),
    ("POST", "/api/imports/preview/"),
]


def a_game(user: Any) -> Game:
    return create_game_from_parsed(user, parse_pgn(fx.SHILLING_TRAP, max_games=1, max_plies=600).games[0])


@pytest.mark.parametrize(("method", "path"), PROTECTED)
def test_not_signed_in_is_401_with_a_challenge(method: str, path: str) -> None:
    response = APIClient().generic(method, path)
    assert response.status_code == 401, (path, response.status_code)
    assert response.json()["error"]["code"] == "not_authenticated"
    assert response["WWW-Authenticate"] == AUTH_CHALLENGE


def test_a_csrf_failure_of_a_signed_in_user_stays_403(user: Any) -> None:
    # Day 07 (ADR-0013) gave the failure its own code, csrf_failed, so clients can retry with a fresh token.
    client = APIClient(enforce_csrf_checks=True)
    client.force_login(user)
    response = client.post("/api/auth/logout/")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "csrf_failed"
    assert "WWW-Authenticate" not in response
    assert client.get("/api/auth/me/").status_code == 200  # the rejected logout did not sign the user out


def test_validation_details_map_fields_to_lists_of_messages(user: Any, auth_client: APIClient) -> None:
    filters = auth_client.get("/api/analytics/report/?color=green&last=7").json()["error"]
    assert filters["code"] == "validation_error"
    assert set(filters["details"]) == {"color", "last"}
    assert all(isinstance(m, list) and m and isinstance(m[0], str) for m in filters["details"].values())

    run = AnalysisRun.objects.create(game=a_game(user), requested_by=user, preset="quick", config={},
                                     config_hash="h", status="completed")
    video = auth_client.post(f"/api/analyses/{run.id}/videos/", {"aspect": "cinema"}, format="json").json()
    assert video["error"]["code"] == "validation_error"
    assert list(video["error"]["details"]) == ["aspect"]
    assert isinstance(video["error"]["details"]["aspect"][0], str)


def test_every_list_is_paginated(user: Any, auth_client: APIClient) -> None:
    game = a_game(user)
    runs = [
        AnalysisRun.objects.create(game=game, requested_by=user, preset="quick", config={}, config_hash=f"h{i}")
        for i in range(23)
    ]
    for i in range(3):
        VideoRender.objects.create(owner=user, run=runs[0], config={}, fingerprint=f"f{i}", fps=30,
                                   width=640, height=360)

    lists = [f"/api/games/{game.id}/analyses/", f"/api/analyses/{runs[0].id}/videos/", "/api/videos/",
             "/api/shares/"]
    for path in lists:
        body = auth_client.get(path).json()
        assert set(body) == {"count", "next", "previous", "results"}, path

    first = auth_client.get(f"/api/games/{game.id}/analyses/").json()
    assert first["count"] == 23 and len(first["results"]) == 20 and first["previous"] is None
    second = auth_client.get(first["next"]).json()
    assert len(second["results"]) == 3 and second["next"] is None
    seen = [r["id"] for r in first["results"] + second["results"]]
    assert sorted(seen) == sorted(str(r.id) for r in runs)  # nothing repeated, nothing skipped

    page = auth_client.get("/api/videos/?page_size=2").json()
    assert page["count"] == 3 and len(page["results"]) == 2
    beyond = auth_client.get(f"/api/games/{game.id}/analyses/?page=9")
    assert beyond.status_code == 404 and beyond.json()["error"]["code"] == "not_found"

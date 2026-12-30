"""Day 07 acceptance, on every route of the API: anonymous users reach nothing private, and user A can neither
read nor change user B's data.

The routes come from Django's resolver and their access level ("public" or "owner") from the endpoint index
in docs/api/API_CONTRACT.md, which test_api_contract.py keeps in step with the code. A new route is checked
here without editing this file: if it is private and takes an identifier, it must answer a stranger with
404 and leave the owner's data as it was.
"""

from __future__ import annotations

import json
import re
import uuid
from typing import Any

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.ai_coach.models import CoachExplanation
from apps.chess_analysis.models import AnalysisRun
from apps.common.authentication import AUTH_CHALLENGE
from apps.common.models import JobStatus
from apps.games.models import Game, PgnImport
from apps.games.pgn import parse_pgn
from apps.games.services import PgnImportService, create_game_from_parsed
from apps.sharing.models import ShareLink
from apps.video_rendering.models import VideoRender
from tests import pgn_fixtures as fx
from tests.test_api_contract import CONTRACT, normalise, routes

pytestmark = pytest.mark.django_db

INDEX_ROW = re.compile(r"^\|\s*[A-Z]+(?:\s*,\s*[A-Z]+)*\s*\|\s*`(/api/[^`]*)`\s*\|\s*(\w+)\s*\|", re.MULTILINE)
PARAMETER = re.compile(r"\{(\w+)\}")

# Private routes that take no identifier, and why a stranger's data cannot reach them. A new one must be
# added here deliberately; those that return data are checked in test_lists_and_reports_show_only_your_own.
NO_IDENTIFIER = {
    "/api/auth/logout/": "ends the caller's own session",
    "/api/auth/me/": "the caller's own profile",
    "/api/auth/password/": "the caller's own password",
    "/api/imports/preview/": "creates an import owned by the caller",
    "/api/games/": "the caller's games only",
    "/api/analysis/presets/": "server configuration",
    "/api/engine/evaluate/": "a position given in the request",
    "/api/coach/status/": "server configuration",
    "/api/videos/": "the caller's renders only",
    "/api/analytics/report/": "the caller's games only",
    "/api/shares/": "the caller's links only; creating one checks the game's owner",
}
# Bodies for routes that validate their input before they look the object up.
BODIES = {("POST", "/api/imports/{import_id}/commit/"): {"indices": [0]}}


def contract_index() -> dict[str, tuple[str, str]]:
    """Normalised path → (documented path with parameter names, access level)."""
    text = CONTRACT.read_text(encoding="utf-8")
    return {normalise(path): (path, access) for path, access in INDEX_ROW.findall(text)}


def endpoints(access: str) -> list[tuple[str, str]]:
    """``(method, documented path)`` for every route with this access level, from Django's own route list."""
    index = contract_index()
    found: list[tuple[str, str]] = []
    for key, methods in sorted(routes().items()):
        path, level = index[key]
        if level == access:
            found.extend((method, path) for method in sorted(methods))
    return found


def fill(path: str, values: dict[str, str]) -> str:
    return PARAMETER.sub(lambda match: values[match[1]], path)


def call(client: APIClient, method: str, path: str, values: dict[str, str]) -> Any:
    """Send ``method`` to the documented ``path`` filled with ``values``, with a valid body if it needs one."""
    body = BODIES.get((method, path), {}) if method in {"POST", "PATCH"} else None
    data = None if body is None else json.dumps(body)
    return client.generic(method, fill(path, values), data=data, content_type="application/json")


def session_client(user: Any) -> APIClient:
    """A real session, so plain Django views (the video file) see the user as DRF views do."""
    client = APIClient()
    client.force_login(user)
    return client


ANY_IDS = {
    "game_id": str(uuid.uuid4()), "import_id": str(uuid.uuid4()), "run_id": str(uuid.uuid4()),
    "video_id": str(uuid.uuid4()), "share_id": str(uuid.uuid4()), "ply": "1", "token": "no-such-token",
}


def test_the_index_uses_two_access_levels() -> None:
    assert {access for _, access in contract_index().values()} == {"public", "owner"}


@pytest.mark.parametrize(("method", "path"), endpoints("owner"))
def test_anonymous_users_reach_no_private_route(method: str, path: str) -> None:
    url = fill(path, ANY_IDS)
    response = APIClient().generic(method, url, data="{}", content_type="application/json")
    assert response.status_code == 401, (method, url, response.status_code)
    assert response.json()["error"]["code"] == "not_authenticated"
    assert response["WWW-Authenticate"] == AUTH_CHALLENGE


@pytest.mark.parametrize(("method", "path"), endpoints("public"))
def test_public_routes_answer_without_a_session(method: str, path: str) -> None:
    response = APIClient().generic(method, fill(path, ANY_IDS), data="{}", content_type="application/json")
    assert response.status_code not in {401, 403}, (method, path, response.status_code)


# --------------------------------------------------------------------------------------------
# User A against user B's data
# --------------------------------------------------------------------------------------------
@pytest.fixture
def strangers(other_user: Any) -> dict[str, Any]:
    """User B's game, pending import, completed analysis, queued render and share link."""
    game = create_game_from_parsed(other_user, parse_pgn(fx.SHILLING_TRAP, max_games=1, max_plies=600).games[0])
    Game.objects.filter(id=game.id).update(user_color="white")
    pgn_import = PgnImportService().preview(owner=other_user, text=fx.OPERA_GAME).pgn_import
    run = AnalysisRun.objects.create(
        game=game, requested_by=other_user, status=JobStatus.COMPLETED, preset="quick", config={},
        config_hash="0" * 64, finished_at=timezone.now(),
    )
    video = VideoRender.objects.create(
        owner=other_user, run=run, config={}, fingerprint="0" * 64, fps=30, width=1280, height=720
    )
    share = ShareLink.objects.create(owner=other_user, game=game, run=run)
    return {"user": other_user, "game": game, "import": pgn_import, "run": run, "video": video, "share": share}


def snapshot(data: dict[str, Any]) -> dict[str, Any]:
    """Everything a stranger's request could change about user B's data."""
    owner = data["user"]
    game = Game.objects.filter(id=data["game"].id).values("user_color", "white", "black").first()
    run = AnalysisRun.objects.filter(id=data["run"].id).values("status", "cancel_requested").first()
    video = VideoRender.objects.filter(id=data["video"].id).values("status", "cancel_requested").first()
    share = ShareLink.objects.filter(id=data["share"].id).values("token", "expires_at").first()
    return {
        "game": game, "run": run, "video": video, "share": share,
        "import": PgnImport.objects.filter(id=data["import"].id).exists(),
        "counts": (
            Game.objects.filter(owner=owner).count(),
            AnalysisRun.objects.filter(game__owner=owner).count(),
            VideoRender.objects.filter(owner=owner).count(),
            ShareLink.objects.filter(owner=owner).count(),
            CoachExplanation.objects.filter(move__run__game__owner=owner).count(),
        ),
    }


def ids_of(data: dict[str, Any]) -> dict[str, str]:
    return {
        "game_id": str(data["game"].id), "import_id": str(data["import"].id), "run_id": str(data["run"].id),
        "video_id": str(data["video"].id), "share_id": str(data["share"].id), "ply": "1",
    }


IDENTIFIED = [(m, p) for m, p in endpoints("owner") if PARAMETER.search(p)]


@pytest.mark.parametrize(("method", "path"), IDENTIFIED)
def test_a_stranger_gets_404_and_changes_nothing(
    method: str, path: str, user: Any, strangers: dict[str, Any]
) -> None:
    before = snapshot(strangers)
    response = call(session_client(user), method, path, ids_of(strangers))
    assert response.status_code == 404, (method, path, response.status_code, response.content[:200])
    assert response.json()["error"]["code"] == "not_found"
    assert snapshot(strangers) == before
    # Nothing was created for the stranger from the owner's data either.
    assert not Game.objects.filter(owner=user).exists()
    assert not VideoRender.objects.filter(owner=user).exists()


def test_the_owner_reaches_the_same_objects(strangers: dict[str, Any]) -> None:
    """The 404s above come from ownership, not from bad identifiers: the owner gets the objects."""
    owner = session_client(strangers["user"])
    ids = ids_of(strangers)
    for path in ("/api/games/{game_id}/", "/api/analyses/{run_id}/", "/api/videos/{video_id}/"):
        assert owner.get(fill(path, ids)).status_code == 200, path
    # The video file is a plain Django view: for the owner it gets past the ownership check and reports
    # that this queued render has no file yet.
    assert owner.get(fill("/api/videos/{video_id}/file/", ids)).json()["error"]["code"] == "video_not_ready"


def test_every_private_route_without_an_identifier_is_accounted_for() -> None:
    assert {path for _, path in endpoints("owner") if not PARAMETER.search(path)} == set(NO_IDENTIFIER)


def test_lists_and_reports_show_only_your_own(auth_client: APIClient, strangers: dict[str, Any]) -> None:
    for path in ("/api/games/", "/api/videos/", "/api/shares/"):
        assert auth_client.get(path).json()["count"] == 0, path
    report = auth_client.get("/api/analytics/report/").json()
    assert report["sample"]["games"] == 0
    assert str(strangers["game"].id) not in str(report)
    assert auth_client.get("/api/auth/me/").json()["email"] == "player@example.com"

    owner = APIClient()
    owner.force_authenticate(strangers["user"])
    assert owner.get("/api/games/").json()["count"] == 1  # the data is there for its owner
    assert owner.get("/api/analytics/report/").json()["sample"]["games"] == 1


def test_a_link_cannot_be_made_to_a_strangers_game(auth_client: APIClient, strangers: dict[str, Any]) -> None:
    before = snapshot(strangers)
    response = auth_client.post(
        "/api/shares/",
        {"game_id": str(strangers["game"].id), "run_id": str(strangers["run"].id)},
        format="json",
    )
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"
    assert snapshot(strangers) == before
    assert not ShareLink.objects.exclude(owner=strangers["user"]).exists()

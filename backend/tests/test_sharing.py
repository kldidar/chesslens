"""Public game sharing: explicit, private by default, revocable, and leak-free (real Stockfish analysis)."""

from __future__ import annotations

import json
from datetime import timedelta
from pathlib import Path
from typing import Any

import pytest
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.ai_coach import services as coach_services
from apps.ai_coach.services import CoachService
from apps.chess_analysis.models import AnalysisRun, MoveAnalysis
from apps.chess_analysis.services import AnalysisExecutor, AnalysisService
from apps.common.models import JobStatus
from apps.games.pgn import parse_pgn
from apps.games.services import create_game_from_parsed
from apps.sharing.models import ShareLink
from apps.video_rendering import services as video_services
from apps.video_rendering.models import VideoRender
from tests import pgn_fixtures as fx

pytestmark = [pytest.mark.engine, pytest.mark.django_db]
FAST = "quick:depth=10,multipv=2"


@pytest.fixture(autouse=True)
def _no_broker(monkeypatch: Any) -> list[VideoRender]:
    renders: list[VideoRender] = []
    monkeypatch.setattr("apps.chess_analysis.services.enqueue_analysis", lambda run: None)
    monkeypatch.setattr("apps.ai_coach.services.enqueue", lambda explanation: None)
    monkeypatch.setattr("apps.video_rendering.services.enqueue_render", renders.append)
    return renders


@pytest.fixture
def media(tmp_path: Path, settings: Any) -> Path:
    settings.STORAGES = {
        **settings.STORAGES,
        "default": {"BACKEND": "django.core.files.storage.FileSystemStorage",
                    "OPTIONS": {"location": str(tmp_path), "base_url": None}},
    }
    settings.VIDEO_FPS = 4
    return tmp_path


def analyse(user: Any, pgn: str = fx.SHILLING_TRAP) -> AnalysisRun:
    game = create_game_from_parsed(user, parse_pgn(pgn, max_games=1, max_plies=600).games[0])
    with override_settings(ANALYSIS_PRESET_OVERRIDES=FAST):
        run, _ = AnalysisService().start(game=game, user=user, preset="quick")
    AnalysisExecutor().execute(str(run.id))
    run.refresh_from_db()
    assert run.status == JobStatus.COMPLETED
    return run


def share(client: APIClient, run: AnalysisRun, **options: Any) -> Any:
    return client.post("/api/shares/", {"game_id": str(run.game_id), **options}, format="json")


def public(token: str) -> Any:
    return APIClient().get(f"/api/public/shares/{token}/")


def test_the_owners_comments_stay_private(user: Any, auth_client: APIClient) -> None:
    """Comments and annotation symbols are the owner's notes; a public link shows the moves only."""
    notes = fx.SHILLING_TRAP.replace("4. Nxe5 {[%clk 0:04:40]}", "4. Nxe5 $2 {[%clk 0:04:40] my private note}")
    run = analyse(user, notes.replace("\n\n1. e4", "\n\n{ Played at the club. } 1. e4"))
    assert run.game.intro_comment == "Played at the club." and run.game.moves.get(ply=7).nags == [2]
    payload = public(share(auth_client, run).json()["token"]).json()
    text = json.dumps(payload)
    assert "private note" not in text and "Played at the club" not in text
    assert all(set(m) == {"ply", "san", "uci", "fen_after", "clock_seconds"} for m in payload["game"]["moves"])
    assert "intro_comment" not in payload["game"] and "pgn" not in payload["game"]


def test_sharing_is_explicit_and_revocable(user: Any, auth_client: APIClient) -> None:
    run = analyse(user)
    worst = MoveAnalysis.objects.filter(run=run).order_by("-win_loss").first()
    assert worst is not None
    explanation, _ = CoachService().request(run, worst.ply, "beginner")
    coach_services.execute(str(explanation.id))

    # Private by default: analysing a game creates no public link.
    assert not ShareLink.objects.exists()
    assert APIClient().get("/api/shares/").status_code == 401

    created = share(auth_client, run)
    assert created.status_code == 201, created.content
    link = created.json()
    assert link["path"] == f"/s/{link['token']}" and len(link["token"]) >= 22
    assert link["hide_names"] is False and link["expires_at"] is None and link["view_count"] == 0

    response = public(link["token"])
    assert response.status_code == 200, response.content
    assert response["Cache-Control"] == "private, no-store"
    assert "noindex" in response["X-Robots-Tag"]
    data = response.json()
    assert data["game"]["white"] == "Alice" and data["game"]["ply_count"] == len(data["game"]["moves"])
    assert len(data["report"]["moves"]) == run.moves.count()
    assert data["report"]["summary"] == run.summary
    # Only allow-listed fields: no owner identity, internal ids, raw PGN or headers.
    text = json.dumps(data)
    assert user.email not in text and str(run.id) not in text and str(run.game_id) not in text
    assert "pgn" not in data["game"] and "headers" not in data["game"] and "user_color" not in data["game"]
    assert [e["ply"] for e in data["explanations"]] == [worst.ply]
    assert "id" not in data["explanations"][0] and data["explanations"][0]["content"]["headline"]
    assert data["video"] is None

    listed = auth_client.get("/api/shares/", {"game": str(run.game_id)}).json()["results"]
    assert [s["id"] for s in listed] == [link["id"]] and listed[0]["view_count"] == 1

    # Revoking deletes the link; the token then looks exactly like one that never existed.
    assert auth_client.delete(f"/api/shares/{link['id']}/").status_code == 204
    gone, unknown = public(link["token"]), public("x" * 24)
    assert gone.status_code == unknown.status_code == 404
    assert gone.json() == unknown.json()
    assert public("short").status_code == 404


def test_other_users_cannot_share_list_or_revoke(user: Any, other_user: Any, auth_client: APIClient) -> None:
    run = analyse(user)
    link = share(auth_client, run).json()
    intruder = APIClient()
    intruder.force_login(other_user)
    assert share(intruder, run).status_code == 404
    assert intruder.get("/api/shares/").json()["count"] == 0
    assert intruder.delete(f"/api/shares/{link['id']}/").status_code == 404
    assert APIClient().delete(f"/api/shares/{link['id']}/").status_code == 401
    assert public(link["token"]).status_code == 200  # still active


def test_hidden_names_leave_no_trace(user: Any, auth_client: APIClient) -> None:
    run = analyse(user)
    created = share(auth_client, run, hide_names=True)
    assert created.status_code == 201
    data = public(created.json()["token"]).json()
    game = data["game"]
    assert (game["white"], game["black"], game["white_elo"], game["black_elo"]) == ("White", "Black", None, None)
    assert game["event"] == game["site"] == game["round"] == ""
    text = json.dumps(data)
    for leak in ("Alice", "Bob", "London", "Casual Game"):
        assert leak not in text


def test_validation_expiry_and_unanalysed_games(user: Any, auth_client: APIClient) -> None:
    run = analyse(user)
    bad_expiry = share(auth_client, run, expires_in_days=3)
    assert bad_expiry.status_code == 400
    details = bad_expiry.json()["error"]["details"]  # one shape: field -> list of messages (API-5)
    assert list(details) == ["expires_in_days"] and isinstance(details["expires_in_days"][0], str)
    no_video = share(auth_client, run, video_id="00000000-0000-0000-0000-000000000000")
    assert no_video.status_code == 400
    assert no_video.json()["error"]["details"] == {"video_id": ["Choose a finished video of this analysis."]}

    link = share(auth_client, run, expires_in_days=1).json()
    assert link["expires_at"] is not None
    assert public(link["token"]).status_code == 200
    ShareLink.objects.filter(id=link["id"]).update(expires_at=timezone.now() - timedelta(seconds=1))
    assert public(link["token"]).status_code == 404
    assert auth_client.get("/api/shares/").json()["results"][0]["expired"] is True

    fresh = create_game_from_parsed(user, parse_pgn(fx.in_round(fx.SHILLING_TRAP, 2), max_games=1, max_plies=600).games[0])
    pending = auth_client.post("/api/shares/", {"game_id": str(fresh.id)}, format="json")
    assert pending.status_code == 409 and pending.json()["error"]["code"] == "analysis_not_ready"

    # Deleting the game removes its links.
    run.game.delete()
    assert not ShareLink.objects.filter(id=link["id"]).exists()


def test_shared_video_streams_publicly_until_revoked(
    user: Any, auth_client: APIClient, media: Path, django_capture_on_commit_callbacks: Any,
) -> None:
    run = analyse(user)
    with django_capture_on_commit_callbacks(execute=True):
        created = auth_client.post(f"/api/analyses/{run.id}/videos/",
                                   {"aspect": "square", "speed": "fast", "target_duration": 45}, format="json")
    assert created.status_code == 201, created.content
    video_id = created.json()["id"]
    video_services.RenderExecutor().execute(video_id)

    hidden = share(auth_client, run, video_id=video_id, hide_names=True)
    assert hidden.status_code == 400  # rendered frames show the names

    no_video = share(auth_client, run).json()
    assert APIClient().get(f"/api/public/shares/{no_video['token']}/video/").status_code == 404

    link = share(auth_client, run, video_id=video_id).json()
    assert link["video_available"] is True
    data = public(link["token"]).json()
    assert data["video"]["width"] > 0 and data["video"]["duration_seconds"] > 0
    assert str(media) not in json.dumps(data)

    url = f"/api/public/shares/{link['token']}/video/"
    full = APIClient().get(url)
    assert full.status_code == 200 and full["Content-Type"] == "video/mp4"
    assert full["Cache-Control"] == "private, no-store"
    content = b"".join(full.streaming_content)
    assert content[4:8] == b"ftyp"
    ranged = APIClient().get(url, HTTP_RANGE="bytes=0-99")
    assert ranged.status_code == 206 and b"".join(ranged.streaming_content) == content[:100]

    assert auth_client.delete(f"/api/shares/{link['id']}/").status_code == 204
    assert APIClient().get(url).status_code == 404

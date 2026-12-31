"""Import / game / analysis HTTP API, including ownership isolation."""

from __future__ import annotations

from typing import Any

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APIClient

from apps.chess_analysis.models import AnalysisRun
from tests import pgn_fixtures as fx

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def _no_broker(monkeypatch: Any) -> list[Any]:
    started: list[Any] = []
    monkeypatch.setattr("apps.chess_analysis.services.enqueue_analysis", started.append)
    return started


def preview(client: APIClient, pgn: str) -> Any:
    return client.post("/api/imports/preview/", {"pgn": pgn}, format="json")


def import_game(client: APIClient, pgn: str = fx.SHILLING_TRAP, index: int = 0) -> dict[str, Any]:
    p = preview(client, pgn).json()
    response = client.post(f"/api/imports/{p['import_id']}/commit/", {"indices": [index]}, format="json")
    assert response.status_code == 201, response.content
    return response.json()["games"][0]


def test_preview_multi_game_file(auth_client: APIClient) -> None:
    response = preview(auth_client, fx.MULTI)
    assert response.status_code == 201
    body = response.json()
    assert len(body["games"]) == 4
    assert [g["is_valid"] for g in body["games"]] == [True, False, False, True]
    assert body["games"][0]["white"] == "Alice" and body["games"][0]["ply_count"] == 14
    assert body["games"][1]["issues"][0]["severity"] == "error"


def test_commit_creates_game_with_moves_and_is_idempotent(auth_client: APIClient) -> None:
    p = preview(auth_client, fx.MULTI).json()
    first = auth_client.post(f"/api/imports/{p['import_id']}/commit/", {"indices": [0, 3]}, format="json")
    again = auth_client.post(f"/api/imports/{p['import_id']}/commit/", {"indices": [3]}, format="json")
    assert first.status_code == 201 and again.status_code == 201
    assert again.json()["games"][0]["id"] == first.json()["games"][1]["id"]
    detail = auth_client.get(f"/api/games/{first.json()['games'][1]['id']}/").json()
    assert detail["white"] == "Paul Morphy" and len(detail["moves"]) == 33
    assert detail["moves"][-1]["san"] == "Rd8#" and detail["final_status"] == "checkmate"


def test_commit_rejects_invalid_selection(auth_client: APIClient) -> None:
    p = preview(auth_client, fx.MULTI).json()
    response = auth_client.post(f"/api/imports/{p['import_id']}/commit/", {"indices": [1, 9]}, format="json")
    assert response.status_code == 400
    error = response.json()["error"]
    assert error["code"] == "invalid_selection" and set(error["details"]) == {"1", "9"}


def test_preview_issues_carry_a_code_and_follow_the_request_language(auth_client: APIClient) -> None:
    english = preview(auth_client, fx.MULTI).json()["games"][1]["issues"][0]
    assert english == {
        "code": "illegal_move", "severity": "error", "ply": 9, "params": {"move": "5.", "san": "Ke3"},
        "message": "Move 5. 'Ke3' is not a legal move in that position.",
    }
    response = auth_client.post("/api/imports/preview/", {"pgn": fx.MULTI}, format="json", HTTP_ACCEPT_LANGUAGE="ru")
    russian = response.json()["games"][1]["issues"][0]
    assert {k: v for k, v in russian.items() if k != "message"} == {k: v for k, v in english.items() if k != "message"}
    assert russian["message"] == "Ход 5. «Ke3» невозможен в этой позиции."


def test_commit_details_follow_the_request_language(auth_client: APIClient) -> None:
    p = preview(auth_client, fx.MULTI).json()
    response = auth_client.post(
        f"/api/imports/{p['import_id']}/commit/", {"indices": [1, 9]}, format="json", HTTP_ACCEPT_LANGUAGE="ru"
    )
    error = response.json()["error"]
    assert error["message"] == "Some selected games cannot be imported."  # the envelope stays English (ADR-0009)
    assert error["details"] == {
        "1": "Ход 5. «Ke3» невозможен в этой позиции.", "9": "В файле нет партии с таким номером.",
    }


def test_upload_file_and_validation(auth_client: APIClient) -> None:
    ok = auth_client.post("/api/imports/preview/", {"file": SimpleUploadedFile(
        "../../etc/My Game.pgn", fx.OPERA_GAME.encode(), content_type="application/x-chess-pgn")},
        format="multipart")
    assert ok.status_code == 201 and ok.json()["filename"] == "My Game.pgn"

    wrong_type = auth_client.post("/api/imports/preview/", {"file": SimpleUploadedFile("x.exe", b"MZ")},
                                  format="multipart")
    assert wrong_type.json()["error"]["code"] == "unsupported_format"

    binary = auth_client.post("/api/imports/preview/", {"file": SimpleUploadedFile("x.pgn", b"\x00\x01\x02")},
                              format="multipart")
    assert binary.json()["error"]["code"] == "unreadable_file"

    with override_settings(PGN_MAX_UPLOAD_BYTES=100):
        big = preview(auth_client, fx.OPERA_GAME)
    assert big.status_code == 400 and big.json()["error"]["code"] == "file_too_large"

    nothing = preview(auth_client, "   ")
    assert nothing.status_code == 400


def test_no_games_found_message(auth_client: APIClient) -> None:
    response = preview(auth_client, '[Event "Only headers"]')
    assert response.status_code in (201, 400)
    if response.status_code == 201:
        assert not response.json()["games"][0]["is_valid"]


def test_ownership_isolation(auth_client: APIClient, other_user: Any) -> None:
    game = import_game(auth_client)
    intruder = APIClient()
    intruder.force_authenticate(other_user)
    assert intruder.get(f"/api/games/{game['id']}/").status_code == 404
    assert intruder.delete(f"/api/games/{game['id']}/").status_code == 404
    assert intruder.post(f"/api/games/{game['id']}/analyses/", {"preset": "quick"}, format="json").status_code == 404
    assert intruder.get("/api/games/").json()["count"] == 0
    p = preview(auth_client, fx.OPERA_GAME).json()
    assert intruder.post(f"/api/imports/{p['import_id']}/commit/", {"indices": [0]}, format="json").status_code == 404


def test_user_color_detection_and_update(auth_client: APIClient, user: Any) -> None:
    user.player_aliases = ["bob"]
    user.save()
    game = import_game(auth_client)
    assert game["user_color"] == "black"
    updated = auth_client.patch(f"/api/games/{game['id']}/", {"user_color": "white"}, format="json")
    assert updated.json()["user_color"] == "white"
    bad = auth_client.patch(f"/api/games/{game['id']}/", {"user_color": "purple"}, format="json")
    assert bad.status_code == 400


def test_search_and_delete(auth_client: APIClient) -> None:
    game = import_game(auth_client)
    import_game(auth_client, fx.OPERA_GAME)
    assert auth_client.get("/api/games/?q=morphy").json()["count"] == 1
    assert auth_client.delete(f"/api/games/{game['id']}/").status_code == 204
    assert auth_client.get("/api/games/").json()["count"] == 1


def test_start_analysis_dedup_and_report_not_ready(
    auth_client: APIClient, _no_broker: list[Any], django_capture_on_commit_callbacks: Any
) -> None:
    game = import_game(auth_client)
    with django_capture_on_commit_callbacks(execute=True):
        first = auth_client.post(f"/api/games/{game['id']}/analyses/", {"preset": "quick"}, format="json")
        second = auth_client.post(f"/api/games/{game['id']}/analyses/", {"preset": "quick"}, format="json")
    assert first.status_code == 201 and second.status_code == 200
    assert first.json()["id"] == second.json()["id"]
    assert len(_no_broker) == 1
    run_id = first.json()["id"]
    report = auth_client.get(f"/api/analyses/{run_id}/report/")
    assert report.status_code == 409 and report.json()["error"]["code"] == "analysis_not_ready"
    cancel = auth_client.post(f"/api/analyses/{run_id}/cancel/")
    assert cancel.json()["status"] == "cancelled"
    assert AnalysisRun.objects.get(id=run_id).cancel_requested


def test_invalid_preset_and_probe_validation(auth_client: APIClient) -> None:
    game = import_game(auth_client)
    bad = auth_client.post(f"/api/games/{game['id']}/analyses/", {"preset": "ultra"}, format="json")
    assert bad.status_code == 400
    probe = auth_client.post("/api/engine/evaluate/", {"fen": "not a fen"}, format="json")
    assert probe.status_code == 400 and probe.json()["error"]["code"] == "invalid_fen"
    illegal = auth_client.post("/api/engine/evaluate/", {"fen": "8/8/8/8/8/8/8/8 w - - 0 1"}, format="json")
    assert illegal.json()["error"]["code"] == "illegal_position"
    mate = auth_client.post("/api/engine/evaluate/",
                            {"fen": "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3"}, format="json")
    assert mate.json()["status"] == "completed" and mate.json()["terminal"] == "checkmate"

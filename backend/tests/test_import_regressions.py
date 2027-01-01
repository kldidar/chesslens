"""Special moves through the whole import: preview, commit, the database, and the game read back (Day 17).

``test_pgn_fixtures.py`` checks what the parser makes of each game. These tests check that nothing is lost after it.
The final positions were worked out by hand. ``e2e/import.spec.ts`` uploads the same file through the browser.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import chess
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from apps.games.models import Game

pytestmark = pytest.mark.django_db

FIXTURES = Path(__file__).parent / "fixtures" / "pgn"

# index in special_moves.pgn: (ply of the move in question, its SAN and UCI, final placement, final status)
SAVED = {
    0: (14, "O-O-O", "e8c8", "2kr2nr/pppq1ppp/2np4/2b1p3/2B1P1b1/P1NP1N2/1PP2PPP/R1BQ1RK1", "ongoing"),
    1: (6, "exd3", "e4d3", "rnbqkbnr/pppp1ppp/8/8/8/P2p3P/1PP1PPP1/RNBQKBNR", "ongoing"),
    2: (9, "hxg8=Q", "h7g8q", "rnbqkbQr/1ppppp2/8/p7/8/8/PPPPPPP1/RNBQKBNR", "ongoing"),
    3: (4, "Qh4#", "d8h4", "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR", "checkmate"),
    4: (19, "Qe6", "c8e6", "5bnr/4p1pq/4Qpkr/7p/7P/4P3/PPPP1PP1/RNB1KBNR", "stalemate"),
}


def upload(client: APIClient, name: str) -> Any:
    file = SimpleUploadedFile(name, (FIXTURES / name).read_bytes(), content_type="application/x-chess-pgn")
    response = client.post("/api/imports/preview/", {"file": file}, format="multipart")
    assert response.status_code == 201, response.content
    return response.json()


def commit(client: APIClient, preview: Any, indices: list[int]) -> Any:
    return client.post(f"/api/imports/{preview['import_id']}/commit/", {"indices": indices}, format="json")


def test_special_moves_are_read_back_as_they_were_played(auth_client: APIClient) -> None:
    response = commit(auth_client, upload(auth_client, "special_moves.pgn"), list(SAVED))
    assert response.status_code == 201, response.content
    for saved in response.json()["results"]:
        ply, san, uci, placement, status = SAVED[saved["index"]]
        game = auth_client.get(f"/api/games/{saved['game_id']}/").json()
        move = game["moves"][ply - 1]
        assert (move["san"], move["uci"]) == (san, uci)
        assert game["moves"][-1]["fen_after"].split()[0] == placement
        assert game["final_status"] == status
        board = chess.Board(game["initial_fen"])
        for played in game["moves"]:
            board.push_san(played["san"])
            assert board.fen() == played["fen_after"]


@pytest.mark.parametrize(("name", "bad"), [("special_moves.pgn", [5, 6, 7]), ("notation.pgn", list(range(9)))])
def test_a_game_with_an_invalid_move_is_never_saved(auth_client: APIClient, name: str, bad: list[int]) -> None:
    preview = upload(auth_client, name)
    assert [g["index"] for g in preview["games"] if not g["is_valid"]] == bad
    for index in bad:
        response = commit(auth_client, preview, [index])
        assert response.status_code == 400 and response.json()["error"]["code"] == "invalid_selection"
    assert not Game.objects.exists()


def test_only_the_chosen_games_are_saved(auth_client: APIClient) -> None:
    assert commit(auth_client, upload(auth_client, "special_moves.pgn"), [1, 3]).status_code == 201
    assert sorted(Game.objects.values_list("white", flat=True)) == ["Fool", "Passer"]

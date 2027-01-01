"""The game library: filters, pagination, renaming and deleting (Day 16)."""

from __future__ import annotations

from typing import Any

import pytest
from rest_framework.test import APIClient

from apps.games.models import Game

pytestmark = pytest.mark.django_db


def pgn(white: str, date: str, result: str) -> str:
    return f'[Event "Club"]\n[White "{white}"]\n[Black "Opponent"]\n[Date "{date}"]\n[Result "{result}"]\n\n1. e4 e5 {result}\n'


LIBRARY = [
    ("Full", "1858.06.21", "1-0"),
    ("Month", "1858.07.??", "0-1"),
    ("Year", "1858.??.??", "1/2-1/2"),
    ("Later", "2024.03.05", "1-0"),
    ("Undated", "????.??.??", "*"),
]


@pytest.fixture
def library(auth_client: APIClient) -> APIClient:
    text = "\n".join(pgn(*game) for game in LIBRARY)
    preview = auth_client.post("/api/imports/preview/", {"pgn": text}, format="json").json()
    done = auth_client.post(
        f"/api/imports/{preview['import_id']}/commit/", {"indices": list(range(len(LIBRARY)))}, format="json"
    )
    assert done.status_code == 201
    return auth_client


def names(client: APIClient, **params: str) -> set[str]:
    response = client.get("/api/games/", params)
    assert response.status_code == 200, response.content
    return {game["white"] for game in response.json()["results"]}


@pytest.mark.parametrize(
    ("result", "expected"),
    [("1-0", {"Full", "Later"}), ("0-1", {"Month"}), ("1/2-1/2", {"Year"}), ("*", {"Undated"})],
)
def test_filter_by_result(library: APIClient, result: str, expected: set[str]) -> None:
    assert names(library, result=result) == expected


@pytest.mark.parametrize(
    ("bounds", "expected"),
    [
        ({"date_from": "1858-06-21", "date_to": "1858-06-21"}, {"Full", "Year"}),
        ({"date_from": "1858-07-15"}, {"Month", "Year", "Later"}),
        ({"date_to": "1858-06-30"}, {"Full", "Year"}),
        ({"date_from": "1859-01-01"}, {"Later"}),
        ({"date_to": "1857-12-31"}, set()),
    ],
)
def test_a_partly_known_date_matches_any_day_it_can_be(
    library: APIClient, bounds: dict[str, str], expected: set[str]
) -> None:
    assert names(library, **bounds) == expected


def test_filters_combine_with_the_search(library: APIClient) -> None:
    assert names(library, q="full", result="1-0", date_to="1900-01-01") == {"Full"}
    assert names(library, q="later", date_to="1900-01-01") == set()


@pytest.mark.parametrize(
    ("params", "field"),
    [
        ({"result": "2-0"}, "result"),
        ({"date_from": "yesterday"}, "date_from"),
        ({"date_from": "2024-02-01", "date_to": "2024-01-01"}, "date_to"),
    ],
)
def test_a_filter_that_makes_no_sense_is_refused(library: APIClient, params: dict[str, str], field: str) -> None:
    response = library.get("/api/games/", params)
    assert response.status_code == 400
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert field in error["details"]


def test_a_long_history_is_read_a_page_at_a_time(library: APIClient, django_assert_max_num_queries: Any) -> None:
    with django_assert_max_num_queries(6):
        first = library.get("/api/games/", {"page_size": "2"}).json()
    assert first["count"] == 5 and len(first["results"]) == 2
    assert library.get("/api/games/", {"page_size": "2", "page": "3"}).json()["next"] is None


def test_the_owner_names_a_game_and_finds_it_by_that_name(library: APIClient) -> None:
    game = Game.objects.get(white="Full")
    before = (game.pgn, game.headers, game.fingerprint)
    url = f"/api/games/{game.id}/"
    renamed = library.patch(url, {"title": "  My first win  "}, format="json")
    assert renamed.status_code == 200 and renamed.json()["title"] == "My first win"
    assert names(library, q="first WIN") == {"Full"}
    game.refresh_from_db()
    assert (game.pgn, game.headers, game.fingerprint) == before  # the PGN keeps its own tags
    assert library.patch(url, {"title": ""}, format="json").json()["title"] == ""


def test_an_update_changes_only_the_fields_it_names(library: APIClient) -> None:
    url = f"/api/games/{Game.objects.get(white='Full').id}/"
    library.patch(url, {"user_color": "white"}, format="json")
    assert library.patch(url, {"title": "Kept"}, format="json").json()["user_color"] == "white"
    assert library.patch(url, {"user_color": None}, format="json").json()["title"] == "Kept"
    assert library.patch(url, {}, format="json").status_code == 400
    assert library.patch(url, {"title": "x" * 121}, format="json").status_code == 400


def test_another_user_can_neither_find_rename_nor_delete_a_game(library: APIClient, other_user: Any) -> None:
    game = Game.objects.get(white="Full")
    intruder = APIClient()
    intruder.force_login(other_user)
    assert intruder.get("/api/games/", {"result": "1-0", "date_from": "1800-01-01"}).json()["count"] == 0
    assert intruder.patch(f"/api/games/{game.id}/", {"title": "Mine"}, format="json").status_code == 404
    assert intruder.delete(f"/api/games/{game.id}/").status_code == 404
    game.refresh_from_db()
    assert game.title == ""

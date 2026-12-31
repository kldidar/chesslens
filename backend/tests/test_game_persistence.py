"""Day 14: imported games are stored, reopened unchanged, never copied twice, and never shown to someone else.

Every importable game of the Day 13 fixtures goes through the real API (preview, commit, detail) and is
compared with what the parser read. ADR-0020 describes the rules tested here.
"""

from __future__ import annotations

import importlib
from pathlib import Path
from typing import Any

import chess
import pytest
from django.apps import apps as django_apps
from django.db import IntegrityError, transaction
from rest_framework.test import APIClient

from apps.games import services
from apps.games.models import Game, GameMove, PgnImport
from apps.games.normalise import clean, game_fingerprint, game_tags, pgn_date
from apps.games.pgn import ParsedGame, export_pgn, parse_pgn
from apps.games.services import create_game_from_parsed, store_game
from tests import pgn_fixtures as fx

pytestmark = pytest.mark.django_db

FIXTURES = Path(__file__).parent / "fixtures" / "pgn"
LIMITS = {"max_games": 50, "max_plies": 600}
FILES = sorted(p.name for p in FIXTURES.glob("*.pgn"))


def preview(client: APIClient, pgn: str) -> dict[str, Any]:
    response = client.post("/api/imports/preview/", {"pgn": pgn}, format="json")
    assert response.status_code == 201, response.content
    body: dict[str, Any] = response.json()
    return body


def commit(client: APIClient, import_id: str, indices: list[int]) -> Any:
    return client.post(f"/api/imports/{import_id}/commit/", {"indices": indices}, format="json")


def valid_indices(body: dict[str, Any]) -> list[int]:
    return [g["index"] for g in body["games"] if g["is_valid"]]


def parsed_games(text: str) -> dict[int, ParsedGame]:
    return {g.index: g for g in parse_pgn(text, **LIMITS).games}


# -- stored and reopened -----------------------------------------------------------------------------------
@pytest.mark.parametrize("name", FILES)
def test_every_importable_fixture_game_is_stored_and_reopened_unchanged(auth_client: APIClient, name: str) -> None:
    text = (FIXTURES / name).read_text()
    body = preview(auth_client, text)
    indices = valid_indices(body)
    response = commit(auth_client, body["import_id"], indices)
    assert response.status_code == 201
    results = response.json()["results"]
    assert [r["index"] for r in results] == indices and all(r["created"] for r in results)

    parsed = parsed_games(text)
    for result in results:
        source = parsed[result["index"]]
        detail = auth_client.get(f"/api/games/{result['game_id']}/").json()
        moves = detail["moves"]
        # The moves, with their comments, symbols and clocks, are those the parser read.
        assert [(m["ply"], m["san"], m["uci"], m["fen_after"], m["clock_seconds"], m["comment"], m["nags"])
                for m in moves] == [(m.ply, m.san, m.uci, m.fen_after, m.clock_seconds, m.comment, list(m.nags))
                                    for m in source.moves]
        assert detail["ply_count"] == len(moves) and detail["intro_comment"] == source.comment
        # The positions follow from the moves alone.
        board = chess.Board(detail["initial_fen"])
        for move in moves:
            assert board.san(chess.Move.from_uci(move["uci"])) == move["san"]
            board.push_uci(move["uci"])
            assert board.fen() == move["fen_after"]
        # The stored PGN is the stored rows written out, and reads back to the same game.
        rows = [(m["uci"], m["comment"], m["nags"]) for m in moves]
        assert detail["pgn"] == export_pgn(detail["headers"], rows, detail["intro_comment"])
        again = parse_pgn(detail["pgn"], **LIMITS).games[0]
        assert again.is_valid
        assert [(m.uci, m.comment, list(m.nags)) for m in again.moves] == rows
        assert again.comment == detail["intro_comment"] and again.headers == detail["headers"]
        # Its identity can be computed again from what is stored.
        game = Game.objects.get(id=result["game_id"])
        assert game.fingerprint == game_fingerprint(game_tags(game.headers), game.initial_fen,
                                                    game.moves.values_list("uci", flat=True))


def test_the_preview_shows_the_values_the_game_is_stored_with(auth_client: APIClient) -> None:
    text = (FIXTURES / "multiple.pgn").read_text()
    body = preview(auth_client, text)
    games = commit(auth_client, body["import_id"], valid_indices(body)).json()["games"]
    shown = {g["index"]: g for g in body["games"]}
    for index, stored in zip(valid_indices(body), games, strict=True):
        for field in ("white", "black", "white_elo", "black_elo", "event", "site", "date", "result", "eco",
                      "opening", "time_control", "ply_count", "final_status"):
            assert shown[index][field] == stored[field], field


# -- several games in one file ------------------------------------------------------------------------------
def test_a_file_with_several_games_stores_each_selected_game(auth_client: APIClient) -> None:
    body = preview(auth_client, (FIXTURES / "multiple.pgn").read_text())
    assert len(body["games"]) == 4 and valid_indices(body) == [0, 1, 2, 3]
    response = commit(auth_client, body["import_id"], [0, 1, 2, 3])
    payload = response.json()
    assert len(payload["games"]) == 4 and len({r["game_id"] for r in payload["results"]}) == 4
    assert auth_client.get("/api/games/").json()["count"] == 4


def test_a_selection_with_an_invalid_game_stores_nothing_and_names_every_problem(auth_client: APIClient) -> None:
    body = preview(auth_client, (FIXTURES / "malformed.pgn").read_text())
    invalid = [g["index"] for g in body["games"] if not g["is_valid"]]
    chosen = [*valid_indices(body)[:2], *invalid[:2], 99]
    response = commit(auth_client, body["import_id"], chosen)
    assert response.status_code == 400
    assert set(response.json()["error"]["details"]) == {str(i) for i in [*invalid[:2], 99]}
    assert Game.objects.count() == 0  # all or nothing: no valid game of the selection was stored either


def test_games_left_out_of_a_commit_can_be_committed_later(auth_client: APIClient) -> None:
    body = preview(auth_client, (FIXTURES / "multiple.pgn").read_text())
    first = commit(auth_client, body["import_id"], [0]).json()["results"]
    later = commit(auth_client, body["import_id"], [0, 2]).json()["results"]
    assert later[0] == {**first[0], "created": False} and later[1]["created"] is True
    assert Game.objects.count() == 2


# -- the same game again --------------------------------------------------------------------------------------
def test_importing_a_file_again_finds_its_games_instead_of_copying_them(auth_client: APIClient) -> None:
    text = (FIXTURES / "multiple.pgn").read_text()
    first = preview(auth_client, text)
    stored = commit(auth_client, first["import_id"], valid_indices(first)).json()["results"]
    second = preview(auth_client, text)
    assert [g["in_library"] for g in second["games"]] == [r["game_id"] for r in stored]
    again = commit(auth_client, second["import_id"], valid_indices(second)).json()["results"]
    assert [(r["game_id"], r["created"]) for r in again] == [(r["game_id"], False) for r in stored]
    assert Game.objects.count() == len(stored)


def test_comments_clocks_and_ratings_do_not_make_another_game(user: Any) -> None:
    plain = """[Event "Paris"]\n[Site "Paris FRA"]\n[Date "1858.??.??"]\n[White "Paul  Morphy"]
[Black "duke karl / count isouard"]\n[Result "1-0"]\n\n""" + fx.OPERA_GAME.split("\n\n", 1)[1]
    annotated = fx.OPERA_GAME.replace("1. e4", "{ A famous game. } 1. e4 { [%clk 0:10:00] Best by test } $1")
    annotated = annotated.replace("[ECO", '[WhiteElo "2500"]\n[ECO')
    first, created = store_game(user, parse_pgn(annotated, **LIMITS).games[0])
    second, created_again = store_game(user, parse_pgn(plain, **LIMITS).games[0])
    assert created and not created_again and second.id == first.id
    assert first.moves.get(ply=1).comment == "Best by test" and first.intro_comment == "A famous game."


@pytest.mark.parametrize("change", [
    ('[Date "1858.??.??"]', '[Date "1858.11.02"]'),
    ('[Site "Paris FRA"]', '[Site "Paris"]'),
    ('[Event "Paris"]', '[Event "Paris Opera"]'),
    ('[White "Paul Morphy"]', '[White "P. Morphy"]'),
    ("17. Rd8# 1-0", "17. Rd8+ 1-0"),  # the same move written differently is still the same game
])
def test_what_tells_two_games_apart(user: Any, change: tuple[str, str]) -> None:
    first, _ = store_game(user, parse_pgn(fx.OPERA_GAME, **LIMITS).games[0])
    other, created = store_game(user, parse_pgn(fx.OPERA_GAME.replace(*change), **LIMITS).games[0])
    same_game = change[0].startswith("17.")
    assert created is not same_game and (other.id == first.id) is same_game
    assert store_game(user, parse_pgn(fx.in_round(fx.OPERA_GAME, 2), **LIMITS).games[0])[1]  # another round


def test_an_identical_pair_in_one_file_is_stored_once_and_reported_twice(auth_client: APIClient) -> None:
    body = preview(auth_client, f"{fx.OPERA_GAME}\n\n{fx.OPERA_GAME}")
    payload = commit(auth_client, body["import_id"], [0, 1]).json()
    first, second = payload["results"]
    assert first["created"] and not second["created"] and first["game_id"] == second["game_id"]
    assert [g["id"] for g in payload["games"]] == [first["game_id"]]


def test_the_database_refuses_a_second_copy_and_a_lost_race_returns_the_first(user: Any, monkeypatch: Any) -> None:
    parsed = parse_pgn(fx.OPERA_GAME, **LIMITS).games[0]
    create_game_from_parsed(user, parsed)
    with pytest.raises(IntegrityError), transaction.atomic():
        create_game_from_parsed(user, parsed)  # uniq_game_owner_fingerprint
    Game.objects.all().delete()

    twins: list[Game] = []

    def another_request_stores_it_first(owner: Any, fingerprint: str) -> Game | None:
        # The check finds nothing; another request then stores the same game before this one inserts it.
        twins.append(create_game_from_parsed(owner, parsed, fingerprint=fingerprint))
        return None

    monkeypatch.setattr(services, "find_game", another_request_stores_it_first)
    game, created = store_game(user, parsed)
    assert not created and game.id == twins[0].id and Game.objects.count() == 1


# -- other users ---------------------------------------------------------------------------------------------
def test_another_users_copy_is_neither_found_nor_shown(auth_client: APIClient, other_user: Any) -> None:
    theirs, _ = store_game(other_user, parse_pgn(fx.OPERA_GAME, **LIMITS).games[0])
    body = preview(auth_client, fx.OPERA_GAME)
    assert body["games"][0]["in_library"] is None
    mine = commit(auth_client, body["import_id"], [0]).json()["results"][0]
    assert mine["created"] and mine["game_id"] != str(theirs.id)
    assert auth_client.get(f"/api/games/{theirs.id}/").status_code == 404
    assert [g["id"] for g in auth_client.get("/api/games/").json()["results"]] == [mine["game_id"]]


def test_a_commit_of_another_users_preview_is_not_found(auth_client: APIClient, other_user: Any) -> None:
    theirs = PgnImport.objects.create(owner=other_user, source="paste", raw_text=fx.OPERA_GAME, game_count=1)
    response = commit(auth_client, str(theirs.id), [0])
    assert response.status_code == 404 and Game.objects.count() == 0


# -- tags ------------------------------------------------------------------------------------------------------
@pytest.mark.parametrize(("raw", "expected"), [
    ("2024.03.05", ("2024.03.05", "2024-03-05")),
    ("2024-03-05", ("2024.03.05", "2024-03-05")),
    ("2024/03/05", ("2024.03.05", "2024-03-05")),
    ("2024.??.??", ("2024.??.??", None)),
    ("2024.03.??", ("2024.03.??", None)),
    ("2023.02.30", ("2023.02.??", None)),
    ("2024.13.05", ("2024.??.??", None)),
    ("2024.03.41", ("2024.03.??", None)),
    ("????.??.??", ("", None)),
    ("????.03.05", ("", None)),
    ("5 March 2024", ("", None)),
    ("", ("", None)),
])
def test_dates_take_one_form(raw: str, expected: tuple[str, str | None]) -> None:
    text, day = pgn_date(raw)
    assert (text, str(day) if day else None) == expected


def test_tags_are_stored_in_one_form_and_kept_as_written(user: Any) -> None:
    headers = {"White": "  Paul   Morphy ", "Black": "?", "Event": "-", "Site": "??", "Round": "-",
               "Date": "????.??.??", "UTCDate": "1858.11.02", "ECO": "c41", "WhiteElo": "2690", "BlackElo": "x",
               "TimeControl": "-", "Result": "1-0", "Termination": "  Normal "}
    tags = game_tags(headers)
    assert (tags.white, tags.black, tags.event, tags.site, tags.round, tags.time_control) == (
        "Paul Morphy", "Black", "", "", "", "")
    assert (tags.date, str(tags.played_on), tags.eco, tags.white_elo, tags.black_elo, tags.termination) == (
        "1858.11.02", "1858-11-02", "C41", 2690, None, "Normal")
    assert game_tags({"ECO": "Z99"}).eco == "" and game_tags({"Result": "2-0"}).result == "*"
    assert clean(" a \t b ") == "a b" and clean(" ?? ") == ""

    pgn = "\n".join(f'[{k} "{v}"]' for k, v in headers.items()) + "\n\n1. e4 e5 1-0"
    game, _ = store_game(user, parse_pgn(pgn, **LIMITS).games[0])
    assert (game.white, game.date, game.eco) == ("Paul Morphy", "1858.11.02", "C41")
    assert game.headers["White"] == "  Paul   Morphy " and game.headers["ECO"] == "c41"  # as written


# -- the migration for games stored before Day 14 ----------------------------------------------------------------
def test_the_migration_normalises_old_games_and_keeps_old_twins(user: Any) -> None:
    migration = importlib.import_module("apps.games.migrations.0005_normalise_and_fingerprint_games")
    parsed = parse_pgn(fx.OPERA_GAME.replace('[ECO "C41"]', '[ECO "c41"]\n[UTCDate "1858.11.02"]'), **LIMITS)
    olds = []
    for _ in range(2):  # before Day 14 nothing prevented a second copy
        game = create_game_from_parsed(user, parsed.games[0])
        Game.objects.filter(id=game.id).update(fingerprint=None, eco="", date="1858.??.??", pgn="old export")
        olds.append(game.id)

    migration.normalise_and_fingerprint(django_apps, None)
    first, second = (Game.objects.get(id=i) for i in olds)
    assert first.fingerprint and second.fingerprint is None  # the oldest is the one found from now on
    assert (first.eco, first.date, second.eco) == ("C41", "1858.??.??", "C41")  # a partial Date beats UTCDate
    moves = list(GameMove.objects.filter(game=first).values_list("uci", "comment", "nags"))
    assert first.pgn == export_pgn(first.headers, moves) == second.pgn
    migration.clear_fingerprints(django_apps, None)
    assert not Game.objects.exclude(fingerprint=None).exists()

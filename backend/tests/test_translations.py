"""Server messages in the request's language (ADR-0009, ADR-0017).

Validation details follow ``Accept-Language``: Django's and DRF's messages come translated with those
packages, ChessLens's own come from ``locale/ru``. The envelope's ``message`` stays English (ADR-0009 §4).
"""

from __future__ import annotations

import ast
import re
from pathlib import Path
from typing import Any

import pytest
from rest_framework.test import APIClient

from apps.users.serializers import EMAIL_TAKEN
from apps.users.services import WRONG_CURRENT_PASSWORD
from tools import compile_messages
from tools.compile_messages import PoError, compile_mo, parse_po

BACKEND = Path(__file__).resolve().parents[1]
RU_PO = BACKEND / "locale" / "ru" / "LC_MESSAGES" / "django.po"
MARKERS = {"_", "gettext", "gettext_lazy", "gettext_noop"}
CYRILLIC = re.compile(r"[А-Яа-яЁё]")
PLACEHOLDER = re.compile(r"\{\w*\}|%\(\w+\)[sd]")


def marked_messages() -> dict[str, str]:
    """Every string literal passed to a gettext function in the apps, with the file it is in."""
    found: dict[str, str] = {}
    for path in sorted((BACKEND / "apps").rglob("*.py")):
        if "migrations" in path.parts or "tests" in path.parts:
            continue
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if (
                isinstance(node, ast.Call)
                and isinstance(node.func, ast.Name)
                and node.func.id in MARKERS
                and node.args
                and isinstance(node.args[0], ast.Constant)
                and isinstance(node.args[0].value, str)
            ):
                found[node.args[0].value] = str(path.relative_to(BACKEND))
    return found


def ru() -> dict[str, str]:
    return parse_po(RU_PO.read_text(encoding="utf-8"))


# --- the catalogue -------------------------------------------------------------------------------------


def test_the_compiled_catalogue_matches_its_source() -> None:
    assert compile_messages.main(["--check"]) == 0, "run `uv run python tools/compile_messages.py`"


def test_every_marked_message_has_a_russian_translation() -> None:
    marked = marked_messages()
    assert len(marked) >= 10  # the scan finds the messages, so an empty result cannot pass
    missing = {message: where for message, where in marked.items() if message not in ru()}
    assert not missing, f"add these to {RU_PO.relative_to(BACKEND)}: {missing}"


@pytest.mark.parametrize("message", sorted(marked_messages()))
def test_a_translation_is_russian_and_keeps_the_placeholders(message: str) -> None:
    russian = ru()[message]
    assert CYRILLIC.search(russian)
    assert sorted(PLACEHOLDER.findall(russian)) == sorted(PLACEHOLDER.findall(message))


def test_the_catalogue_has_no_message_the_code_no_longer_uses() -> None:
    assert set(ru()) - {""} == set(marked_messages())


def test_the_compiler_writes_what_python_gettext_reads(tmp_path: Path) -> None:
    import gettext

    mo = tmp_path / "x.mo"
    mo.write_bytes(compile_mo(parse_po(RU_PO.read_text(encoding="utf-8"))))
    with mo.open("rb") as handle:
        catalog = gettext.GNUTranslations(handle)
    assert catalog.gettext("The current password is incorrect.") == "Текущий пароль указан неверно."
    assert catalog.gettext("Not in the catalogue.") == "Not in the catalogue."


@pytest.mark.parametrize(
    "source",
    [
        'msgid "a"\nmsgid_plural "as"\nmsgstr[0] "b"\n',  # plural forms are not supported
        'msgctxt "menu"\nmsgid "a"\nmsgstr "b"\n',
        'msgid "a"\nmsgstr "b"\n\nmsgid "a"\nmsgstr "c"\n',  # the same message twice
        'msgid "a"\n',  # no translation line
        '"stray"\n',
    ],
)
def test_the_compiler_refuses_what_it_does_not_understand(source: str) -> None:
    with pytest.raises(PoError):
        parse_po(source)


def test_the_compiler_reads_continuation_lines_and_escapes() -> None:
    catalog = parse_po('msgid ""\n"Say \\"hi\\"\\n"\nmsgstr "Скажи "\n"\\"привет\\"\\n"\n\nmsgid "empty"\nmsgstr ""\n')
    assert catalog == {'Say "hi"\n': 'Скажи "привет"\n'}  # an untranslated entry is left out


# --- the API ---------------------------------------------------------------------------------------------


def register(language: str | None, **body: Any) -> Any:
    headers = {"HTTP_ACCEPT_LANGUAGE": language} if language else {}
    return APIClient().post("/api/auth/register/", body, format="json", **headers)


@pytest.mark.django_db
def test_field_messages_follow_the_request_language_and_the_envelope_stays_english(user: Any) -> None:
    weak = register("ru", email="new@example.com", password="123")
    assert weak.status_code == 400
    error = weak.json()["error"]
    assert error["code"] == "validation_error"
    assert error["message"] == "Some of the submitted data is invalid."
    assert all(CYRILLIC.search(text) for text in error["details"]["password"])  # Django's password rules
    assert weak["Content-Language"] == "ru"
    assert "Accept-Language" in weak["Vary"]

    taken = register("ru-RU,ru;q=0.9,en;q=0.5", email="player@example.com", password="another-long-passphrase")
    assert taken.json()["error"]["details"]["email"] == ["Аккаунт с этим адресом уже существует."]


@pytest.mark.django_db
@pytest.mark.parametrize("language", [None, "en-GB", "de", "zz"])
def test_any_other_language_gets_english(user: Any, language: str | None) -> None:
    taken = register(language, email="player@example.com", password="another-long-passphrase")
    assert taken.json()["error"]["details"]["email"] == [EMAIL_TAKEN]


@pytest.mark.django_db
def test_chesslens_own_messages_are_translated(auth_client: APIClient) -> None:
    wrong = auth_client.post(
        "/api/auth/password/",
        {"current_password": "not-it", "new_password": "a-brand-new-passphrase"},
        format="json",
        HTTP_ACCEPT_LANGUAGE="ru",
    )
    assert wrong.json()["error"]["details"]["current_password"] == ["Текущий пароль указан неверно."]
    assert WRONG_CURRENT_PASSWORD == "The current password is incorrect."

    too_long = auth_client.patch(
        "/api/auth/me/", {"player_aliases": ["x" * 65]}, format="json", HTTP_ACCEPT_LANGUAGE="ru"
    )
    assert too_long.json()["error"]["details"]["player_aliases"] == ["Слишком длинное имя. Максимальная длина: 64."]

    filters = auth_client.get("/api/analytics/report/?last=7", HTTP_ACCEPT_LANGUAGE="ru")
    assert filters.json()["error"]["details"]["last"] == ["Укажите 10, 25, 50 или all."]


@pytest.mark.django_db
def test_drf_own_errors_keep_an_english_message(auth_client: APIClient) -> None:
    anonymous = APIClient().get("/api/auth/me/", HTTP_ACCEPT_LANGUAGE="ru")
    assert anonymous.status_code == 401
    assert anonymous.json()["error"] == {
        "code": "not_authenticated",
        "message": "Authentication credentials were not provided.",
    }
    wrong_method = auth_client.put("/api/auth/csrf/", {}, format="json", HTTP_ACCEPT_LANGUAGE="ru")
    assert wrong_method.status_code == 405
    assert wrong_method.json()["error"]["message"] == 'Method "PUT" not allowed.'
    missing = auth_client.get("/api/games/00000000-0000-0000-0000-000000000000/", HTTP_ACCEPT_LANGUAGE="ru")
    assert missing.status_code == 404
    assert not CYRILLIC.search(missing.json()["error"]["message"])

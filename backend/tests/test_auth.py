"""Day 07 account security (ADR-0013): CSRF errors, sign-in limits, password reset and change."""

from __future__ import annotations

import re
from datetime import datetime, timedelta
from typing import Any
from unittest import mock

import pytest
from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.test import override_settings
from rest_framework.test import APIClient
from rest_framework.throttling import SimpleRateThrottle

from apps.users import services
from apps.users.emails import password_reset_email
from apps.users.models import User
from apps.users.serializers import RegisterSerializer
from apps.users.tasks import send_password_reset

pytestmark = pytest.mark.django_db

PASSWORD = "correct-horse-battery"  # the conftest users' password
NEW_PASSWORD = "a-brand-new-passphrase"


@pytest.fixture(autouse=True)
def _fresh_cache() -> Any:
    # Throttle and sign-in counters live in the cache, which outlives a single test in LocMemCache.
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def queued(monkeypatch: Any) -> list[dict[str, Any]]:
    """Capture reset emails queued for the worker instead of sending them to a broker."""
    calls: list[dict[str, Any]] = []
    monkeypatch.setattr(send_password_reset, "apply_async", lambda **kwargs: calls.append(kwargs))
    return calls


def run_queued(calls: list[dict[str, Any]]) -> None:
    for call in calls:
        send_password_reset.run(*call["args"])


def csrf_client() -> tuple[APIClient, str]:
    client = APIClient(enforce_csrf_checks=True)
    token = client.get("/api/auth/csrf/").json()["csrfToken"]
    return client, token


def sign_in(client: APIClient, email: str, password: str, **extra: Any) -> Any:
    return client.post("/api/auth/login/", {"email": email, "password": password}, format="json", **extra)


def link_parts(body: str) -> dict[str, str]:
    match = re.search(r"(\S+)/reset-password#uid=([\w-]+)&token=([\w-]+)", body)
    assert match, body
    return {"base": match[1], "uid": match[2], "token": match[3]}


# --------------------------------------------------------------------------------------------
# CSRF failures answer with the JSON envelope (API-4)
# --------------------------------------------------------------------------------------------
@pytest.mark.parametrize(
    "path",
    ["/api/auth/login/", "/api/auth/register/", "/api/auth/password-reset/", "/api/auth/password-reset/confirm/"],
)
def test_public_posts_without_a_csrf_token_get_the_json_envelope(path: str) -> None:
    response = APIClient(enforce_csrf_checks=True).post(path, {"email": "x@example.com"}, format="json")
    assert response.status_code == 403
    assert response["Content-Type"] == "application/json"
    assert response.json()["error"] == {
        "code": "csrf_failed",
        "message": "This page's security token is missing or out of date. Reload the page and try again.",
    }


def test_a_wrong_csrf_token_is_refused_like_a_missing_one(user: Any) -> None:
    client, _ = csrf_client()
    response = sign_in(client, user.email, PASSWORD, HTTP_X_CSRFTOKEN="not-the-token")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "csrf_failed"
    assert client.get("/api/auth/me/").status_code == 401


def test_pages_outside_the_api_keep_djangos_csrf_page() -> None:
    response = APIClient(enforce_csrf_checks=True).post("/django-admin/login/", {"username": "x"})
    assert response.status_code == 403
    assert "text/html" in response["Content-Type"]


def test_drf_csrf_failures_are_logged_with_the_reason(user: Any, caplog: Any) -> None:
    client = APIClient(enforce_csrf_checks=True)
    client.force_login(user)
    with caplog.at_level("WARNING", logger="django.security.csrf"):
        assert client.post("/api/auth/logout/").status_code == 403
    assert "Forbidden (CSRF Failed: CSRF cookie not set.): /api/auth/logout/" in caplog.text
    assert PASSWORD not in caplog.text


# --------------------------------------------------------------------------------------------
# Sign-in limits
# --------------------------------------------------------------------------------------------
@override_settings(LOGIN_FAILURE_LIMIT=3)
def test_sign_in_pauses_for_an_address_after_repeated_failures(user: Any) -> None:
    client = APIClient()
    for _ in range(3):
        assert sign_in(client, user.email, "wrong-password").json()["error"]["code"] == "invalid_credentials"

    paused = sign_in(client, user.email, PASSWORD)  # even the right password waits
    assert paused.status_code == 429
    error = paused.json()["error"]
    assert error["code"] == "rate_limited"
    assert "reset the password" in error["message"]
    assert 0 < error["details"]["retry_after"] <= 15 * 60
    assert int(paused["Retry-After"]) == error["details"]["retry_after"]

    # Other addresses are not affected, and the pause is per address, not per client.
    assert sign_in(APIClient(), "other@example.com", "wrong-password").status_code == 400
    assert sign_in(APIClient(), user.email.upper(), PASSWORD).status_code == 429


@override_settings(LOGIN_FAILURE_LIMIT=3)
def test_a_pause_on_an_unknown_address_looks_the_same(user: Any) -> None:
    client = APIClient()
    for email in ("nobody@example.com", user.email):
        for _ in range(3):
            sign_in(client, email, "wrong-password")
    unknown, known = sign_in(client, "nobody@example.com", "x"), sign_in(client, user.email, "x")
    assert unknown.status_code == known.status_code == 429
    assert unknown.json()["error"]["message"] == known.json()["error"]["message"]


@override_settings(LOGIN_FAILURE_LIMIT=3)
def test_a_successful_sign_in_clears_the_failures(user: Any) -> None:
    client = APIClient()
    for _ in range(2):
        sign_in(client, user.email, "wrong-password")
    assert sign_in(client, user.email, PASSWORD).status_code == 200
    for _ in range(2):
        sign_in(APIClient(), user.email, "wrong-password")
    assert sign_in(APIClient(), user.email, PASSWORD).status_code == 200


def test_a_forged_forwarded_for_header_does_not_escape_the_rate_limit(user: Any, monkeypatch: Any) -> None:
    # DRF binds the rates when it is imported, so the test edits the bound dict rather than the settings.
    monkeypatch.setitem(SimpleRateThrottle.THROTTLE_RATES, "auth", "2/min")
    codes = [
        sign_in(APIClient(), user.email, "wrong-password", HTTP_X_FORWARDED_FOR=f"203.0.113.{n}").status_code
        for n in range(3)
    ]
    assert codes == [400, 400, 429]


def test_behind_a_trusted_proxy_the_forwarded_address_is_the_client(user: Any, monkeypatch: Any) -> None:
    monkeypatch.setitem(SimpleRateThrottle.THROTTLE_RATES, "auth", "2/min")
    with override_settings(REST_FRAMEWORK={**settings.REST_FRAMEWORK, "NUM_PROXIES": 1}):
        codes = [
            sign_in(APIClient(), user.email, "wrong-password", HTTP_X_FORWARDED_FOR=f"203.0.113.{n}").status_code
            for n in range(3)
        ]
    assert codes == [400, 400, 400]  # three clients, each under its own limit


# --------------------------------------------------------------------------------------------
# Registration and sessions
# --------------------------------------------------------------------------------------------
def test_two_sign_ups_with_one_address_at_once_get_a_field_error(user: Any) -> None:
    # Skip the serializer's check, as when a second request passes it before the first one commits.
    with mock.patch.object(RegisterSerializer, "validate_email", lambda self, value: value.strip().lower()):
        response = APIClient().post(
            "/api/auth/register/", {"email": user.email, "password": "another-long-passphrase"}, format="json"
        )
    assert response.status_code == 400
    assert response.json()["error"]["details"] == {"email": ["An account with this email already exists."]}


def test_the_database_refuses_an_address_that_is_not_lower_case(user: Any) -> None:
    with pytest.raises(IntegrityError), transaction.atomic():
        User.objects.filter(pk=user.pk).update(email="Player@Example.com")


def test_signing_in_starts_a_new_session(user: Any) -> None:
    client, token = csrf_client()
    client.cookies["sessionid"] = "planted-by-someone-else"
    assert sign_in(client, user.email, PASSWORD, HTTP_X_CSRFTOKEN=token).status_code == 200
    assert client.cookies["sessionid"].value != "planted-by-someone-else"


# --------------------------------------------------------------------------------------------
# Password reset
# --------------------------------------------------------------------------------------------
def request_reset(email: str, language: str | None = None) -> Any:
    body = {"email": email} if language is None else {"email": email, "language": language}
    return APIClient().post("/api/auth/password-reset/", body, format="json")


def test_a_reset_email_carries_a_one_hour_link_in_the_fragment(user: Any, queued: list[dict[str, Any]]) -> None:
    response = request_reset("  PLAYER@example.com ")
    assert response.status_code == 202
    assert response.json() == {"status": "accepted"}
    assert len(queued) == 1
    assert "player@example.com" not in queued[0]["argsrepr"]  # kept out of Celery's logs

    run_queued(queued)
    assert len(mail.outbox) == 1
    message = mail.outbox[0]
    assert message.to == ["player@example.com"]
    assert message.subject == "Reset your ChessLens password"
    assert "within 60 minutes" in message.body
    assert link_parts(message.body)["base"] == "http://localhost:5173"
    assert "<" not in message.body  # plain text only


def test_the_answer_is_the_same_for_an_unknown_address(user: Any, queued: list[dict[str, Any]]) -> None:
    known, unknown = request_reset(user.email), request_reset("nobody@example.com")
    assert (known.status_code, known.json()) == (unknown.status_code, unknown.json())
    assert len(queued) == 2  # the same work for both: the worker looks the address up
    run_queued(queued)
    assert [m.to for m in mail.outbox] == [[user.email]]


def test_inactive_accounts_get_no_email(user: Any, queued: list[dict[str, Any]]) -> None:
    User.objects.filter(pk=user.pk).update(is_active=False)
    assert request_reset(user.email).status_code == 202
    run_queued(queued)
    assert mail.outbox == []


def test_the_email_follows_the_requested_language(user: Any, queued: list[dict[str, Any]]) -> None:
    request_reset(user.email, "ru")
    run_queued(queued)
    assert mail.outbox[0].subject == "Сброс пароля ChessLens"
    assert "в течение 60 минут " in mail.outbox[0].body
    assert request_reset(user.email, "de").json()["error"]["code"] == "validation_error"


@pytest.mark.parametrize(("minutes", "words"), [(1, "1 минуты"), (11, "11 минут"), (21, "21 минуты"), (60, "60 минут")])
def test_russian_minutes_agree_with_the_number(minutes: int, words: str) -> None:
    assert f"в течение {words} " in password_reset_email("ru", link="L", minutes=minutes)[1]


@override_settings(PASSWORD_RESET_EMAILS_PER_HOUR=2)
def test_an_inbox_gets_a_limited_number_of_reset_emails(user: Any, queued: list[dict[str, Any]]) -> None:
    answers = [request_reset(user.email).status_code for _ in range(4)]
    assert answers == [202, 202, 202, 202]  # the limit is invisible to the requester
    assert len(queued) == 2


@override_settings(PASSWORD_RESET_ENABLED=False)
def test_without_an_email_provider_reset_says_it_is_unavailable(user: Any, queued: list[dict[str, Any]]) -> None:
    response = request_reset(user.email)
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "password_reset_unavailable"
    assert queued == []


def test_a_queue_outage_is_reported_not_hidden(user: Any, monkeypatch: Any) -> None:
    def broken(**_: Any) -> None:
        raise ConnectionError("broker down")

    monkeypatch.setattr(send_password_reset, "apply_async", broken)
    response = request_reset("nobody@example.com")  # the same answer for any address
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "service_unavailable"
    assert "broker" not in response.json()["error"]["message"]


def confirm(uid: str, token: str, password: str = NEW_PASSWORD) -> Any:
    return APIClient().post(
        "/api/auth/password-reset/confirm/", {"uid": uid, "token": token, "password": password}, format="json"
    )


def emailed_link(user: Any, queued: list[dict[str, Any]]) -> dict[str, str]:
    request_reset(user.email)
    run_queued(queued)
    return link_parts(mail.outbox[-1].body)


def test_a_reset_link_sets_the_password_once_and_ends_other_sessions(
    user: Any, queued: list[dict[str, Any]]
) -> None:
    elsewhere = APIClient()
    elsewhere.force_login(user)
    link = emailed_link(user, queued)

    assert confirm(link["uid"], link["token"]).status_code == 204
    assert elsewhere.get("/api/auth/me/").status_code == 401  # signed out everywhere
    assert sign_in(APIClient(), user.email, PASSWORD).status_code == 400
    assert sign_in(APIClient(), user.email, NEW_PASSWORD).status_code == 200

    again = confirm(link["uid"], link["token"], "yet-another-passphrase")
    assert again.status_code == 400
    assert again.json()["error"]["code"] == "invalid_reset_link"


def test_every_bad_link_gets_the_same_answer(user: Any, other_user: Any, queued: list[dict[str, Any]]) -> None:
    link = emailed_link(user, queued)
    other_uid = link_parts(services.reset_link(other_user))["uid"]
    answers = [
        confirm(link["uid"], "1-bad"),
        confirm("not-base64!", link["token"]),
        confirm("OTk5OTk5", link["token"]),  # base64 of an id that does not exist
        confirm(other_uid, link["token"]),  # another account's id with this token
    ]
    assert {(a.status_code, a.json()["error"]["code"], a.json()["error"]["message"]) for a in answers} == {
        (400, "invalid_reset_link", "This reset link is invalid or has expired. Request a new one."),
    }
    assert sign_in(APIClient(), user.email, PASSWORD).status_code == 200  # nothing changed


def test_a_link_expires_after_an_hour(user: Any, monkeypatch: Any) -> None:
    monkeypatch.setattr(default_token_generator, "_now", lambda: datetime.now() - timedelta(minutes=61))
    stale = link_parts(services.reset_link(user))
    monkeypatch.undo()
    assert confirm(stale["uid"], stale["token"]).json()["error"]["code"] == "invalid_reset_link"


def test_a_reset_rejects_a_weak_password(user: Any, queued: list[dict[str, Any]]) -> None:
    link = emailed_link(user, queued)
    response = confirm(link["uid"], link["token"], "12345678")
    assert response.status_code == 400
    assert set(response.json()["error"]["details"]) == {"password"}
    assert confirm(link["uid"], link["token"]).status_code == 204  # the link still works after a weak try


@override_settings(LOGIN_FAILURE_LIMIT=2)
def test_a_reset_lifts_a_sign_in_pause(user: Any, queued: list[dict[str, Any]]) -> None:
    for _ in range(2):
        sign_in(APIClient(), user.email, "wrong-password")
    assert sign_in(APIClient(), user.email, PASSWORD).status_code == 429
    link = emailed_link(user, queued)
    assert confirm(link["uid"], link["token"]).status_code == 204
    assert sign_in(APIClient(), user.email, NEW_PASSWORD).status_code == 200


# --------------------------------------------------------------------------------------------
# Password change
# --------------------------------------------------------------------------------------------
def change(client: APIClient, current: str, new: str) -> Any:
    return client.post("/api/auth/password/", {"current_password": current, "new_password": new}, format="json")


def test_changing_the_password_keeps_this_session_and_ends_the_others(user: Any) -> None:
    here, elsewhere = APIClient(), APIClient()
    here.force_login(user)
    elsewhere.force_login(user)

    assert change(here, PASSWORD, NEW_PASSWORD).status_code == 204
    assert here.get("/api/auth/me/").status_code == 200
    assert elsewhere.get("/api/auth/me/").status_code == 401
    assert sign_in(APIClient(), user.email, NEW_PASSWORD).status_code == 200


def test_a_password_change_checks_the_current_password_and_the_new_one(user: Any) -> None:
    client = APIClient()
    client.force_login(user)
    wrong = change(client, "not-my-password", NEW_PASSWORD)
    assert wrong.status_code == 400
    assert wrong.json()["error"]["details"] == {"current_password": ["The current password is incorrect."]}
    weak = change(client, PASSWORD, "password")
    assert set(weak.json()["error"]["details"]) == {"new_password"}
    assert change(APIClient(), PASSWORD, NEW_PASSWORD).status_code == 401


@override_settings(LOGIN_FAILURE_LIMIT=2)
def test_guessing_through_the_change_form_counts_as_failed_sign_ins(user: Any) -> None:
    client = APIClient()
    client.force_login(user)
    for _ in range(2):
        assert change(client, "a-guess", NEW_PASSWORD).status_code == 400
    assert change(client, PASSWORD, NEW_PASSWORD).status_code == 429
    assert sign_in(APIClient(), user.email, PASSWORD).status_code == 429

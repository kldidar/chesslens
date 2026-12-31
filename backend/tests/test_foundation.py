"""Foundation: health probes, error envelope, session auth with CSRF."""

from __future__ import annotations

from typing import Any

import pytest
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db


def test_liveness() -> None:
    response = APIClient().get("/api/health/live/")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert response["X-Request-ID"]


def test_readiness_reports_components_without_paths() -> None:
    response = APIClient().get("/api/health/ready/")
    body = response.json()
    assert set(body["components"]) == {"database", "redis", "engine", "ffmpeg"}
    assert body["components"]["database"] == "ok"
    assert "/" not in str(body)  # never leak filesystem paths


def test_protected_endpoint_requires_auth_with_error_envelope() -> None:
    response = APIClient().get("/api/auth/me/")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "not_authenticated"


def test_unknown_api_route_returns_json_404() -> None:
    response = APIClient().get("/api/definitely-not-here/")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_register_login_logout_flow_enforces_csrf() -> None:
    client = APIClient(enforce_csrf_checks=True)
    payload = {"email": "New@Example.com", "password": "a-very-long-passphrase", "display_name": "Magnus"}

    # Without a CSRF token the request is rejected even for anonymous users (login CSRF).
    assert client.post("/api/auth/register/", payload, format="json").status_code == 403

    token = client.get("/api/auth/csrf/").json()["csrfToken"]
    response = client.post("/api/auth/register/", payload, format="json", HTTP_X_CSRFTOKEN=token)
    assert response.status_code == 201, response.content
    assert response.json()["email"] == "new@example.com"

    me = client.get("/api/auth/me/")
    assert me.status_code == 200

    token = client.get("/api/auth/csrf/").json()["csrfToken"]
    assert client.post("/api/auth/logout/", HTTP_X_CSRFTOKEN=token).status_code == 204
    assert client.get("/api/auth/me/").status_code == 401

    token = client.get("/api/auth/csrf/").json()["csrfToken"]
    bad = client.post(
        "/api/auth/login/", {"email": "new@example.com", "password": "wrong-password"},
        format="json", HTTP_X_CSRFTOKEN=token,
    )
    assert bad.status_code == 400
    assert bad.json()["error"]["code"] == "invalid_credentials"
    good = client.post(
        "/api/auth/login/", {"email": "NEW@example.com", "password": "a-very-long-passphrase"},
        format="json", HTTP_X_CSRFTOKEN=token,
    )
    assert good.status_code == 200


def test_register_rejects_weak_password_and_duplicate_email(user: Any) -> None:
    client = APIClient()
    weak = client.post("/api/auth/register/", {"email": "x@example.com", "password": "123"}, format="json")
    assert weak.status_code == 400
    assert weak.json()["error"]["code"] == "validation_error"
    # Next to the field, where the sign-up form shows it (F-11-2).
    assert list(weak.json()["error"]["details"]) == ["password"]
    common = client.post(
        "/api/auth/register/", {"email": "y@example.com", "password": "password1234"}, format="json"
    )
    assert common.json()["error"]["details"]["password"] == ["This password is too common."]
    dup = client.post(
        "/api/auth/register/", {"email": "PLAYER@example.com", "password": "another-long-passphrase"},
        format="json",
    )
    assert dup.status_code == 400
    assert "email" in dup.json()["error"]["details"]


def test_profile_aliases_are_cleaned(auth_client: APIClient) -> None:
    response = auth_client.patch(
        "/api/auth/me/", {"player_aliases": [" MagnusC ", "magnusc", "", "DrNykterstein"]}, format="json"
    )
    assert response.status_code == 200
    assert response.json()["player_aliases"] == ["MagnusC", "DrNykterstein"]


def test_a_new_account_has_no_language_until_one_is_chosen(auth_client: APIClient) -> None:
    # Blank means the device decides, so accounts made before the setting existed keep their language.
    assert auth_client.get("/api/auth/me/").json()["language"] == ""
    response = auth_client.patch("/api/auth/me/", {"language": "ru"}, format="json")
    assert response.status_code == 200
    assert response.json()["language"] == "ru"
    assert auth_client.get("/api/auth/me/").json()["language"] == "ru"


def test_the_account_language_must_be_one_the_interface_speaks(auth_client: APIClient) -> None:
    for value in ("de", "RU", "ru-RU", 7):
        response = auth_client.patch("/api/auth/me/", {"language": value}, format="json")
        assert response.status_code == 400, value
        assert "language" in response.json()["error"]["details"]


def test_registration_keeps_the_language_the_visitor_signed_up_in() -> None:
    client = APIClient()
    payload = {"email": "ru@example.com", "password": "a-very-long-passphrase", "language": "ru"}
    response = client.post("/api/auth/register/", payload, format="json")
    assert response.status_code == 201, response.content
    assert response.json()["language"] == "ru"
    other = APIClient().post(
        "/api/auth/register/", {"email": "any@example.com", "password": "a-very-long-passphrase"}, format="json"
    )
    assert other.json()["language"] == ""
    bad = APIClient().post(
        "/api/auth/register/",
        {"email": "de@example.com", "password": "a-very-long-passphrase", "language": "de"},
        format="json",
    )
    assert bad.status_code == 400
    assert "language" in bad.json()["error"]["details"]


def test_the_database_refuses_an_unknown_language(user: Any) -> None:
    from django.db import IntegrityError, transaction

    from apps.users.models import User

    with pytest.raises(IntegrityError), transaction.atomic():
        User.objects.filter(pk=user.pk).update(language="de")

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
    assert response.status_code == 403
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
    assert client.get("/api/auth/me/").status_code == 403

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

"""Session authentication that answers 401 when nobody is signed in."""

from __future__ import annotations

import logging

from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import PermissionDenied, Throttled
from rest_framework.request import Request

# The challenge sent with every 401. Plain Django views (the video file) send it too.
AUTH_CHALLENGE = 'Session realm="ChessLens"'

# Django's own CSRF rejections are logged here; DRF's are not, so this class adds them.
csrf_logger = logging.getLogger("django.security.csrf")

CSRF_FAILED_MESSAGE = "This page's security token is missing or out of date. Reload the page and try again."


class CsrfFailed(PermissionDenied):
    """The CSRF check rejected a request from a signed-in user (DRF's path; ADR-0013)."""

    default_detail = CSRF_FAILED_MESSAGE
    default_code = "csrf_failed"


class LoginPaused(Throttled):
    """Too many failed sign-ins for one email address; answered as ``rate_limited`` (ADR-0013)."""

    message = "Too many failed sign-in attempts for this account. Wait a few minutes or reset the password."


class ChallengeSessionAuthentication(SessionAuthentication):
    """DRF's session authentication with a ``WWW-Authenticate`` challenge and a typed CSRF error.

    DRF turns ``NotAuthenticated`` into 403 when the first authenticator offers no challenge, so "not
    signed in" looked like "forbidden" on every endpoint except the video file (API-3). With a challenge
    DRF answers 401 and sends this header. ``Session`` is not a scheme browsers act on, so no login dialog
    appears.

    A CSRF failure is still 403, because the user is known and the request is not allowed. Its code is
    ``csrf_failed`` (ADR-0013), the same code Django's own check answers on login and register, so a
    client can fetch a fresh token and retry instead of treating it as a missing permission.
    """

    def authenticate_header(self, request: Request) -> str:
        return AUTH_CHALLENGE

    def enforce_csrf(self, request: Request) -> None:
        try:
            super().enforce_csrf(request)
        except PermissionDenied as exc:
            # The reason ("CSRF token missing.", "Origin checking failed - …") names no secret and is what
            # an operator needs to fix CSRF_TRUSTED_ORIGINS.
            csrf_logger.warning("Forbidden (%s): %s", exc.detail, request.path)
            raise CsrfFailed from exc

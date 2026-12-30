"""Session authentication that answers 401 when nobody is signed in."""

from __future__ import annotations

from rest_framework.authentication import SessionAuthentication
from rest_framework.request import Request

# The challenge sent with every 401. Plain Django views (the video file) send it too.
AUTH_CHALLENGE = 'Session realm="ChessLens"'


class ChallengeSessionAuthentication(SessionAuthentication):
    """DRF's session authentication with a ``WWW-Authenticate`` challenge.

    DRF turns ``NotAuthenticated`` into 403 when the first authenticator offers no challenge, so "not
    signed in" looked like "forbidden" on every endpoint except the video file (API-3). With a challenge
    DRF answers 401 and sends this header. ``Session`` is not a scheme browsers act on, so no login dialog
    appears. A CSRF failure is still 403 ``permission_denied``: the user is known, the request is not
    allowed.
    """

    def authenticate_header(self, request: Request) -> str:
        return AUTH_CHALLENGE

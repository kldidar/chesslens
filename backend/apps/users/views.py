"""Session-based authentication endpoints for the same-origin SPA (ADR-0006, ADR-0013)."""

from __future__ import annotations

from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.db import IntegrityError, transaction
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.utils.translation import gettext
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.api import current_user
from apps.common.exceptions import DomainError, field_errors
from apps.games.services import assign_sides_from_aliases

from . import services
from .serializers import (
    EMAIL_TAKEN,
    LoginSerializer,
    PasswordChangeSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RegisterSerializer,
    UserSerializer,
)


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(APIView):
    """Sets the CSRF cookie; the SPA calls this once on boot."""

    permission_classes = [AllowAny]

    def get(self, request: Request) -> Response:
        return Response({"csrfToken": get_token(request._request)})


# The public views below enforce CSRF themselves: DRF checks it only for signed-in users, and a forged
# anonymous POST could otherwise sign a victim in to an attacker's account (login CSRF). A failure answers
# 403 ``csrf_failed`` through ``CSRF_FAILURE_VIEW``.


@method_decorator(csrf_protect, name="dispatch")
class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def post(self, request: Request) -> Response:
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                user = serializer.save()
        except IntegrityError as exc:
            # Two sign-ups with one address at the same moment: the database's unique email decides.
            raise DomainError(
                "Some of the submitted data is invalid.", code="validation_error",
                details=field_errors(("email", gettext(EMAIL_TAKEN))),
            ) from exc
        login(request._request, user, backend="django.contrib.auth.backends.ModelBackend")
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def post(self, request: Request) -> Response:
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = services.normalise_email(serializer.validated_data["email"])
        services.check_login_allowed(email)
        # Django's backend hashes the password even for an unknown address, so timing does not tell them
        # apart, and it refuses inactive accounts with the same answer.
        user = authenticate(request._request, username=email, password=serializer.validated_data["password"])
        if user is None:
            services.record_login_failure(email)
            raise DomainError("Email or password is incorrect.", code="invalid_credentials")
        services.clear_login_failures(email)
        login(request._request, user)  # a new session key, so a planted one is never reused
        return Response(UserSerializer(user).data)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        logout(request._request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(UserSerializer(current_user(request)).data)

    def patch(self, request: Request) -> Response:
        serializer = UserSerializer(current_user(request), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        if "player_aliases" in serializer.validated_data:
            # New names may identify the user's side in games imported before they were added.
            assign_sides_from_aliases(user)
        return Response(serializer.data)


class PasswordChangeView(APIView):
    """Change the password of the signed-in user. This session stays signed in; all others end."""

    permission_classes = [IsAuthenticated]
    throttle_scope = "auth"

    def post(self, request: Request) -> Response:
        serializer = PasswordChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = current_user(request)
        services.change_password(
            user, serializer.validated_data["current_password"], serializer.validated_data["new_password"]
        )
        update_session_auth_hash(request._request, user)
        return Response(status=status.HTTP_204_NO_CONTENT)


@method_decorator(csrf_protect, name="dispatch")
class PasswordResetRequestView(APIView):
    """Email a reset link. The answer is the same whether or not an account uses the address."""

    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def post(self, request: Request) -> Response:
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.request_password_reset(serializer.validated_data["email"], serializer.validated_data["language"])
        return Response({"status": "accepted"}, status=status.HTTP_202_ACCEPTED)


@method_decorator(csrf_protect, name="dispatch")
class PasswordResetConfirmView(APIView):
    """Set a new password from a reset link. The user then signs in with it."""

    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def post(self, request: Request) -> Response:
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.confirm_password_reset(
            serializer.validated_data["uid"], serializer.validated_data["token"], serializer.validated_data["password"]
        )
        return Response(status=status.HTTP_204_NO_CONTENT)

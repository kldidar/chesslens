"""Account services: the per-account sign-in pause, password reset and password change (ADR-0013)."""

from __future__ import annotations

import logging
import time

from django.conf import settings
from django.contrib.auth import password_validation
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.utils.crypto import salted_hmac
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.utils.translation import gettext, gettext_noop

from apps.common.authentication import LoginPaused
from apps.common.exceptions import DomainError, ServiceUnavailableError, field_errors

from .emails import password_reset_email
from .models import User

logger = logging.getLogger("chesslens.auth")

INVALID_RESET_LINK = "This reset link is invalid or has expired. Request a new one."
WRONG_CURRENT_PASSWORD = gettext_noop("The current password is incorrect.")


def normalise_email(email: str) -> str:
    return email.strip().lower()


def _key(kind: str, email: str) -> str:
    # Keys hold an HMAC of the address, not the address, so a cache dump does not list who signed in.
    digest = salted_hmac("chesslens.auth", normalise_email(email)).hexdigest()
    return f"auth:{kind}:{digest}"


# --------------------------------------------------------------------------------------------
# Sign-in pause: failed sign-ins per email address, from any client
# --------------------------------------------------------------------------------------------
def check_login_allowed(email: str) -> None:
    """Raise ``LoginPaused`` (429 ``rate_limited``) while the address has used up its failures.

    It is checked before the password, so a correct password does not get through a pause either, and it
    applies to unknown addresses too, so a pause says nothing about whether an account exists.
    """
    key = _key("login-failures", email)
    if (cache.get(key) or 0) < settings.LOGIN_FAILURE_LIMIT:
        return
    since = cache.get(f"{key}:since")
    window = settings.LOGIN_FAILURE_WINDOW_SECONDS
    wait = window if since is None else max(1, round(float(since) + window - time.time()))
    raise LoginPaused(wait=wait)


def record_login_failure(email: str) -> None:
    key = _key("login-failures", email)
    window = settings.LOGIN_FAILURE_WINDOW_SECONDS
    if cache.add(key, 1, timeout=window):  # the first failure opens a fixed window
        cache.set(f"{key}:since", time.time(), timeout=window)
        return
    try:
        cache.incr(key)
    except ValueError:  # the window closed between add() and incr()
        cache.add(key, 1, timeout=window)


def clear_login_failures(email: str) -> None:
    key = _key("login-failures", email)
    cache.delete_many([key, f"{key}:since"])


# --------------------------------------------------------------------------------------------
# Passwords
# --------------------------------------------------------------------------------------------
def _validate_new_password(password: str, user: User, field: str) -> None:
    try:
        password_validation.validate_password(password, user)
    except DjangoValidationError as exc:
        raise DomainError(
            "Some of the submitted data is invalid.", code="validation_error", details={field: list(exc.messages)}
        ) from exc


def change_password(user: User, current_password: str, new_password: str) -> None:
    """Set a new password after checking the current one.

    A wrong current password counts as a failed sign-in for the account, so a stolen session cannot be
    used to guess the password faster than the sign-in form allows. Changing the password signs out the
    user's other sessions: Django ties each session to a hash of the password.
    """
    check_login_allowed(user.email)
    if not user.check_password(current_password):
        record_login_failure(user.email)
        raise DomainError(
            "Some of the submitted data is invalid.", code="validation_error",
            details=field_errors(("current_password", gettext(WRONG_CURRENT_PASSWORD))),
        )
    _validate_new_password(new_password, user, "new_password")
    user.set_password(new_password)
    user.save(update_fields=["password"])
    clear_login_failures(user.email)
    logger.info("Password changed for user %s", user.pk)


# --------------------------------------------------------------------------------------------
# Password reset by email
# --------------------------------------------------------------------------------------------
def request_password_reset(email: str, language: str) -> None:
    """Queue a reset email for ``email``. The caller answers the same way whether or not it exists.

    The worker looks the address up, so this request does the same work for every address and its timing
    reveals nothing either. Each address gets at most ``PASSWORD_RESET_EMAILS_PER_HOUR`` emails, so the
    form cannot be used to flood someone's inbox; requests over the limit are dropped silently.
    """
    if not settings.PASSWORD_RESET_ENABLED:
        raise ServiceUnavailableError(
            "Password reset by email is not set up on this server. Ask its administrator to reset your password.",
            code="password_reset_unavailable",
        )
    email = normalise_email(email)
    key = _key("reset-emails", email)
    cache.add(key, 0, timeout=60 * 60)
    try:
        sent = cache.incr(key)
    except ValueError:
        cache.add(key, 1, timeout=60 * 60)
        sent = 1
    if sent > settings.PASSWORD_RESET_EMAILS_PER_HOUR:
        logger.info("Password reset email not queued: the hourly limit for this address is reached")
        return

    from .tasks import send_password_reset

    try:
        # argsrepr keeps the address out of Celery's logs and monitoring.
        send_password_reset.apply_async(args=[email, language], argsrepr=f"('<address>', {language!r})")
    except Exception as exc:
        logger.exception("Could not queue a password reset email")
        raise ServiceUnavailableError(
            "The email could not be sent right now. Please try again in a few minutes."
        ) from exc


def reset_link(user: User) -> str:
    """The SPA address that sets a new password.

    The user id and token are in the fragment (after ``#``), which browsers never send to a server, so
    they cannot leak through access logs or the ``Referer`` header.
    """
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    return f"{settings.PUBLIC_BASE_URL}/reset-password#uid={uid}&token={token}"


def send_password_reset_email(email: str, language: str) -> bool:
    """Send the reset email if an active account uses ``email``. Runs in a worker; returns whether it sent."""
    user = User.objects.filter(email=normalise_email(email), is_active=True).first()
    if user is None or not user.has_usable_password():
        return False
    subject, body = password_reset_email(
        language, link=reset_link(user), minutes=settings.PASSWORD_RESET_TIMEOUT // 60
    )
    send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [user.email])
    logger.info("Password reset email sent for user %s", user.pk)
    return True


def _user_from_uid(uid: str) -> User | None:
    try:
        pk = int(force_str(urlsafe_base64_decode(uid)))
    except (TypeError, ValueError, OverflowError):
        return None
    return User.objects.filter(pk=pk, is_active=True).first()


def confirm_password_reset(uid: str, token: str, password: str) -> User:
    """Set a new password from a reset link.

    Django's token generator signs the token with the secret key over the user's password hash, last
    sign-in and email, so a token stops working once it has been used, after ``PASSWORD_RESET_TIMEOUT``,
    or when the account changes. Every bad link gets the same answer. The new password signs out every
    existing session.
    """
    user = _user_from_uid(uid)
    if user is None or not default_token_generator.check_token(user, token):
        raise DomainError(INVALID_RESET_LINK, code="invalid_reset_link")
    _validate_new_password(password, user, "password")
    user.set_password(password)
    user.save(update_fields=["password"])
    clear_login_failures(user.email)
    logger.info("Password reset completed for user %s", user.pk)
    return user

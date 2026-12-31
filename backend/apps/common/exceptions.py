"""Error model shared by every API endpoint.

All errors are returned as ``{"error": {"code": str, "message": str, "details": ...}}``.
Internal exception text, stack traces and file paths are never sent to clients.
"""

from __future__ import annotations

import logging
from typing import Any

from django.http import Http404, HttpRequest, HttpResponse, JsonResponse
from django.utils import translation
from django.views.csrf import csrf_failure as django_csrf_failure
from rest_framework import exceptions as drf_exceptions
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

# authentication.py must not import this module: DRF loads it while ``rest_framework.views`` is initialising.
from .authentication import CSRF_FAILED_MESSAGE, CsrfFailed

logger = logging.getLogger("chesslens.api")


class DomainError(Exception):
    """An expected, user-facing failure raised by the service layer."""

    status_code: int = status.HTTP_400_BAD_REQUEST
    default_code: str = "invalid_request"

    def __init__(self, message: str, *, code: str | None = None, details: Any = None) -> None:
        super().__init__(message)
        self.message = message
        self.code = code or self.default_code
        self.details = details


class NotFoundError(DomainError):
    status_code = status.HTTP_404_NOT_FOUND
    default_code = "not_found"


class ConflictError(DomainError):
    status_code = status.HTTP_409_CONFLICT
    default_code = "conflict"


class ServiceUnavailableError(DomainError):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_code = "service_unavailable"


def field_errors(*pairs: tuple[str, str]) -> dict[str, list[str]]:
    """``validation_error`` details in the API's one shape: field name → list of messages (API-5).

    It is the shape DRF serializers already produce, so clients need one parser. An error that belongs to
    no single field goes under ``non_field_errors``, as in DRF.
    """
    out: dict[str, list[str]] = {}
    for field, message in pairs:
        out.setdefault(field or "non_field_errors", []).append(message)
    return out


def error_body(code: str, message: str, details: Any = None) -> dict[str, Any]:
    body: dict[str, Any] = {"code": code, "message": message}
    if details is not None:
        body["details"] = details
    return {"error": body}


_DRF_CODES: dict[type[Exception], str] = {
    CsrfFailed: "csrf_failed",  # before PermissionDenied, its parent
    drf_exceptions.ValidationError: "validation_error",
    drf_exceptions.NotAuthenticated: "not_authenticated",
    drf_exceptions.AuthenticationFailed: "authentication_failed",
    drf_exceptions.PermissionDenied: "permission_denied",
    drf_exceptions.NotFound: "not_found",
    drf_exceptions.MethodNotAllowed: "method_not_allowed",
    drf_exceptions.UnsupportedMediaType: "unsupported_media_type",
    drf_exceptions.Throttled: "rate_limited",
    drf_exceptions.ParseError: "malformed_request",
}


def api_exception_handler(exc: Exception, context: dict[str, Any]) -> Response | None:
    if isinstance(exc, DomainError):
        return Response(error_body(exc.code, exc.message, exc.details), status=exc.status_code)

    if isinstance(exc, Http404):
        exc = drf_exceptions.NotFound()

    response = drf_exception_handler(exc, context)
    if response is None:
        logger.exception("Unhandled API exception", exc_info=exc)
        return Response(
            error_body("internal_error", "Something went wrong on our side. Please try again."),
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    code = next((c for t, c in _DRF_CODES.items() if isinstance(exc, t)), "error")
    if isinstance(exc, drf_exceptions.ValidationError):
        response.data = error_body(code, "Some of the submitted data is invalid.", response.data)
    elif isinstance(exc, drf_exceptions.Throttled):
        message = getattr(exc, "message", "Too many requests. Please slow down.")
        response.data = error_body(code, message, {"retry_after": getattr(exc, "wait", None)})
    elif isinstance(exc, drf_exceptions.APIException):
        response.data = error_body(code, _english_message(exc, context))
    return response


def _english_message(exc: drf_exceptions.APIException, context: dict[str, Any]) -> str:
    """The envelope's message, in English whatever the request's language (ADR-0009 §4).

    DRF writes an exception's text in the active language when the exception is raised, so a request in
    Russian would get a Russian message. Clients show ``code``, never this text; it is for logs and
    developers. Field messages in ``details`` do follow the request (ADR-0017).
    """
    if (translation.get_language() or "en").startswith("en"):
        return str(exc.detail)
    request = context.get("request")
    with translation.override("en"):
        template = str(exc.default_detail)
    return template.format(
        method=getattr(request, "method", ""), media_type=getattr(request, "content_type", "")
    )


def csrf_failure(request: HttpRequest, reason: str = "") -> HttpResponse:
    """``CSRF_FAILURE_VIEW``: Django calls it when its own CSRF check rejects a request.

    That check guards login and register, where DRF skips CSRF because nobody is signed in yet. API paths
    get the JSON envelope with ``csrf_failed`` (API-4); other paths, such as the admin, keep Django's page.
    Django has already logged ``reason`` to ``django.security.csrf``.
    """
    if request.path.startswith("/api/"):
        return JsonResponse(error_body("csrf_failed", CSRF_FAILED_MESSAGE), status=403)
    return django_csrf_failure(request, reason=reason)


def handler404(request: HttpRequest, exception: Exception | None = None) -> JsonResponse:
    return JsonResponse(error_body("not_found", "Not found."), status=404)


def handler500(request: HttpRequest) -> JsonResponse:
    return JsonResponse(
        error_body("internal_error", "Something went wrong on our side. Please try again."),
        status=500,
    )

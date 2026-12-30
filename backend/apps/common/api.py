"""Shared DRF building blocks."""

from __future__ import annotations

from collections.abc import Callable, Sequence
from typing import Any, cast

from django.contrib.auth.base_user import AbstractBaseUser
from django.db.models import QuerySet
from rest_framework.pagination import PageNumberPagination
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView


class DefaultPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


def paginated_response(
    request: Request,
    view: APIView,
    items: QuerySet[Any] | Sequence[Any],
    serialize: Callable[[Any], dict[str, Any]],
) -> Response:
    """Every list endpoint answers ``{count, next, previous, results}`` (API-2).

    ``?page`` and ``?page_size`` (at most 100) work as on the game list. Querysets must be ordered, so a
    page never repeats or skips a row.
    """
    paginator = DefaultPagination()
    page = paginator.paginate_queryset(items, request, view=view) or []
    return paginator.get_paginated_response([serialize(item) for item in page])


def current_user(request: Request) -> Any:
    """Typed accessor for the authenticated user (views are IsAuthenticated by default)."""
    return cast(AbstractBaseUser, request.user)

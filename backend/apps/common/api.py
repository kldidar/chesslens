"""Shared DRF building blocks."""

from __future__ import annotations

from typing import Any, cast

from django.contrib.auth.base_user import AbstractBaseUser
from rest_framework.pagination import PageNumberPagination
from rest_framework.request import Request


class DefaultPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


def current_user(request: Request) -> Any:
    """Typed accessor for the authenticated user (views are IsAuthenticated by default)."""
    return cast(AbstractBaseUser, request.user)

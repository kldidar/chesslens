from __future__ import annotations

from typing import cast

from django.utils.translation import gettext as _
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.api import current_user
from apps.common.exceptions import DomainError, field_errors

from .services import ColorFilter, player_report

LAST_CHOICES = {"10": 10, "25": 25, "50": 50, "all": None}


class PlayerReportView(APIView):
    """GET /api/analytics/report/?color=white|black&last=10|25|50|all — the user's own games only."""

    def get(self, request: Request) -> Response:
        color = request.query_params.get("color") or None
        last = request.query_params.get("last") or "all"
        problems: list[tuple[str, str]] = []
        if color not in (None, "white", "black"):
            problems.append(("color", _("Use 'white' or 'black', or leave it out.")))
        if last not in LAST_CHOICES:
            problems.append(("last", _("Use 10, 25, 50 or all.")))
        if problems:
            raise DomainError("Invalid filters.", code="validation_error", details=field_errors(*problems))
        report = player_report(current_user(request), color=cast(ColorFilter, color), last=LAST_CHOICES[last])
        return Response(report)

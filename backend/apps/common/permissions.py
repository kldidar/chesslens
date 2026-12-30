"""Access to private objects goes through their owner.

Every object in ChessLens belongs to one user. Views fetch it with :func:`owned_or_404`, which looks it up
through the owner, so another user's object is indistinguishable from a missing one: both are 404
``not_found``, never 403 (API contract, "Ownership"). ``tests/test_access_control.py`` checks every
private route against this rule.
"""

from __future__ import annotations

from typing import Any

from django.db.models import Model, QuerySet
from django.http import Http404
from django.shortcuts import get_object_or_404


def owned_or_404[M: Model](
    queryset: QuerySet[M] | type[M], user: Any, *, owner: str = "owner", **lookup: Any
) -> M:
    """Return the object matching ``lookup`` only if ``user`` owns it; otherwise raise ``Http404``.

    ``owner`` is the lookup path from the object to the owning user, for example ``"game__owner"`` for
    an analysis run. An anonymous user owns nothing. Views are ``IsAuthenticated`` by default, so this is
    defence in depth for function views and future mistakes.
    """
    if not getattr(user, "is_authenticated", False):
        raise Http404
    return get_object_or_404(queryset, **{owner: user}, **lookup)

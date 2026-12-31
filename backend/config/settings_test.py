"""Settings for the automated test suite.

Uses the real PostgreSQL + Stockfish (tests that need the engine are marked ``engine``) but an
in-process cache so throttles and probes never leak between tests.
"""

import os
from typing import cast

os.environ.setdefault("DJANGO_DEBUG", "true")
os.environ.setdefault("DJANGO_SECRET_KEY", "test-secret-key-not-for-production")

from .settings import *
from .settings import REST_FRAMEWORK

CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
# Django's test runner turns DEBUG off, so WhiteNoise would index STATIC_ROOT once per test client and
# warn that it is missing: tests never run collectstatic. Looking files up per request avoids that.
WHITENOISE_AUTOREFRESH = True
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]  # speed only
CELERY_TASK_ALWAYS_EAGER = False
REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    "DEFAULT_THROTTLE_RATES": {k: "10000/min" for k in cast(dict[str, str], REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"])},
}
AI_PROVIDER = "none"

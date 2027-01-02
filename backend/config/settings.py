"""ChessLens Django settings.

Every deployment-specific value comes from the environment (see docs/environment.md).
Defaults are chosen so that a developer can run the stack locally with
``scripts/dev-services.sh`` and no further configuration.
"""

from __future__ import annotations

import shutil
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import environ
from django.core.exceptions import ImproperlyConfigured
from django.utils.csp import CSP

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BASE_DIR.parent

env = environ.Env()
_dotenv = REPO_ROOT / ".env"
if _dotenv.is_file():
    environ.Env.read_env(str(_dotenv), overwrite=False)

# ---------------------------------------------------------------------------
# Core
# ---------------------------------------------------------------------------
DEBUG: bool = env.bool("DJANGO_DEBUG", default=False)
SECRET_KEY: str = env.str("DJANGO_SECRET_KEY", default="")
if not SECRET_KEY:
    if DEBUG:
        SECRET_KEY = "dev-insecure-key-never-use-in-production"  # noqa: S105 - dev only
    else:
        raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set when DJANGO_DEBUG is false.")
# Values everyone can read (an old template's placeholder, the debug key, Django's own) sign nothing safely.
_PUBLIC_KEY_PREFIXES = ("change-me", "dev-insecure-", "django-insecure-")
if not DEBUG and SECRET_KEY.startswith(_PUBLIC_KEY_PREFIXES):
    raise ImproperlyConfigured(
        "DJANGO_SECRET_KEY is a placeholder. Generate one with: "
        'python3 -c "import secrets; print(secrets.token_urlsafe(50))"'
    )

ALLOWED_HOSTS: list[str] = [
    host for host in env.list("DJANGO_ALLOWED_HOSTS", default=["localhost", "127.0.0.1"] if DEBUG else [])
    if host
]
if not DEBUG and not ALLOWED_HOSTS:
    # Without it Django starts, then answers every request with 400 and no hint why.
    raise ImproperlyConfigured("DJANGO_ALLOWED_HOSTS must name the site's host(s) when DJANGO_DEBUG is false.")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "corsheaders",
    "apps.common",
    "apps.users",
    "apps.games",
    "apps.chess_analysis",
    "apps.ai_coach",
    "apps.video_rendering",
    "apps.sharing",
    "apps.analytics",
]

MIDDLEWARE = [
    "apps.common.middleware.RequestIdMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    # The request's language (Accept-Language) for the messages Django, DRF and ChessLens write into
    # validation details. The envelope's `message` stays English (ADR-0009 §4, ADR-0017).
    "django.middleware.locale.LocaleMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "django.middleware.csp.ContentSecurityPolicyMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
AUTH_USER_MODEL = "users.User"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]

# ---------------------------------------------------------------------------
# Data stores
# ---------------------------------------------------------------------------
DATABASES = {
    "default": env.db(
        "DATABASE_URL", default="postgres://chesslens@127.0.0.1:5433/chesslens"
    )
}
DATABASES["default"]["CONN_MAX_AGE"] = env.int("DB_CONN_MAX_AGE", default=60)
DATABASES["default"]["CONN_HEALTH_CHECKS"] = True

REDIS_URL: str = env.str("REDIS_URL", default="redis://127.0.0.1:6380/0")
# The cache lives in database 1 of the same Redis unless CACHE_URL says otherwise, so pointing
# REDIS_URL at another host (e.g. the compose `redis` service) moves the cache with it.
_cache_default = urlunsplit(urlsplit(REDIS_URL)._replace(path="/1"))
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.redis.RedisCache",
        "LOCATION": env.str("CACHE_URL", default=_cache_default),
        "TIMEOUT": 300,
    }
}

# ---------------------------------------------------------------------------
# Auth, sessions, security headers
# ---------------------------------------------------------------------------
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
     "OPTIONS": {"min_length": 10}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

_secure_cookies: bool = env.bool("SECURE_COOKIES", default=not DEBUG)
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
SESSION_COOKIE_SECURE = _secure_cookies
SESSION_COOKIE_AGE = 60 * 60 * 24 * 14
# Browsers accept a "__Host-" cookie only if it is Secure, host-only and on "/", so a sibling subdomain cannot
# plant a session of its own (ADR-0013). Plain-HTTP development keeps the bare name.
SESSION_COOKIE_NAME = "__Host-sessionid" if _secure_cookies else "sessionid"
# A rejected CSRF check on an /api/ path answers with the JSON error envelope, not Django's HTML (API-4).
CSRF_FAILURE_VIEW = "apps.common.exceptions.csrf_failure"
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SECURE = _secure_cookies
CSRF_COOKIE_HTTPONLY = False  # the SPA echoes it in X-CSRFToken (Django's documented SPA pattern)
CSRF_TRUSTED_ORIGINS: list[str] = env.list(
    "CSRF_TRUSTED_ORIGINS", default=["http://localhost:5173", "http://127.0.0.1:5173"] if DEBUG else []
)
CORS_ALLOWED_ORIGINS: list[str] = env.list("CORS_ALLOWED_ORIGINS", default=[])
CORS_ALLOW_CREDENTIALS = True

SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
SECURE_CROSS_ORIGIN_OPENER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"
SECURE_HSTS_SECONDS: int = env.int("SECURE_HSTS_SECONDS", default=0)
SECURE_SSL_REDIRECT: bool = env.bool("SECURE_SSL_REDIRECT", default=False)
if env.bool("TRUST_X_FORWARDED_PROTO", default=False):
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# Django 6 built-in Content-Security-Policy (applies to the SPA shell served by Django).
SECURE_CSP = {
    "default-src": [CSP.SELF],
    "script-src": [CSP.SELF],
    "style-src": [CSP.SELF, CSP.UNSAFE_INLINE],  # motion/react-chessboard set inline styles
    "img-src": [CSP.SELF, "data:", "blob:"],
    "media-src": [CSP.SELF, "blob:"],
    "font-src": [CSP.SELF, "data:"],
    "connect-src": [CSP.SELF],
    "frame-ancestors": [CSP.NONE],
    "base-uri": [CSP.SELF],
    "form-action": [CSP.SELF],
    "object-src": [CSP.NONE],
}

# Upload limits (PGN files are tiny; anything larger is rejected before parsing).
PGN_MAX_UPLOAD_BYTES: int = env.int("PGN_MAX_UPLOAD_BYTES", default=1_000_000)
PGN_MAX_GAMES_PER_IMPORT: int = env.int("PGN_MAX_GAMES_PER_IMPORT", default=50)
DATA_UPLOAD_MAX_MEMORY_SIZE = PGN_MAX_UPLOAD_BYTES + 256_000
FILE_UPLOAD_MAX_MEMORY_SIZE = PGN_MAX_UPLOAD_BYTES + 256_000
DATA_UPLOAD_MAX_NUMBER_FIELDS = 200

# ---------------------------------------------------------------------------
# Static files, SPA shell and private media
# ---------------------------------------------------------------------------
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
FRONTEND_DIST = Path(env.str("FRONTEND_DIST", default=str(REPO_ROOT / "frontend" / "dist")))
WHITENOISE_ROOT = FRONTEND_DIST if FRONTEND_DIST.is_dir() else None
PRIVATE_MEDIA_ROOT = Path(env.str("PRIVATE_MEDIA_ROOT", default=str(REPO_ROOT / "var" / "media")))
STORAGES = {
    # base_url=None: private files are never served by URL, only via authorized views.
    "default": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
        "OPTIONS": {"location": str(PRIVATE_MEDIA_ROOT), "base_url": None},
    },
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"
        if env.bool("STATIC_MANIFEST", default=not DEBUG)
        else "django.contrib.staticfiles.storage.StaticFilesStorage"
    },
}

LANGUAGE_CODE = "en"
# The interface languages (ADR-0009). A request in any other language gets English.
LANGUAGES = [("en", "English"), ("ru", "Russian")]
# ChessLens's own translations; compiled by tools/compile_messages.py (ADR-0017).
LOCALE_PATHS = [BASE_DIR / "locale"]
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

# ---------------------------------------------------------------------------
# Account security: sign-in limits, outbound email, password reset (ADR-0013)
# ---------------------------------------------------------------------------
# How many reverse proxies in front of Django append to X-Forwarded-For. 0 means none: rate limits use the
# connecting address and ignore the header. Docker Compose serves gunicorn directly, so 0 is right there.
TRUSTED_PROXY_COUNT: int = env.int("TRUSTED_PROXY_COUNT", default=0)
if TRUSTED_PROXY_COUNT < 0:
    raise ImproperlyConfigured("TRUSTED_PROXY_COUNT must be 0 or more.")

# Failed sign-ins for one email address, from any number of clients, before sign-in for that address pauses
# for the rest of the window. Counted whether or not the account exists, so the pause reveals nothing.
LOGIN_FAILURE_LIMIT: int = env.int("LOGIN_FAILURE_LIMIT", default=10)
LOGIN_FAILURE_WINDOW_SECONDS: int = env.int("LOGIN_FAILURE_WINDOW_SECONDS", default=15 * 60)
if LOGIN_FAILURE_LIMIT < 1 or LOGIN_FAILURE_WINDOW_SECONDS < 1:
    raise ImproperlyConfigured("LOGIN_FAILURE_LIMIT and LOGIN_FAILURE_WINDOW_SECONDS must be positive.")

# Email has one use: password-reset links. It is optional. Without EMAIL_URL, password reset is switched off
# and the API says so (503 password_reset_unavailable). Development prints the emails to the worker console.
EMAIL_URL: str = env.str("EMAIL_URL", default="consolemail://" if DEBUG else "")
for _name, _value in (environ.Env.email_url_config(EMAIL_URL) if EMAIL_URL else {}).items():
    if _value is not None:  # unset parts of the URL keep Django's defaults
        globals()[_name] = _value
PASSWORD_RESET_ENABLED = bool(EMAIL_URL)
_from_email: str = env.str("DEFAULT_FROM_EMAIL", default="")
DEFAULT_FROM_EMAIL = _from_email or "ChessLens <no-reply@localhost>"
# The site address that links in emails point to. Never taken from the request's Host header.
PUBLIC_BASE_URL: str = env.str("PUBLIC_BASE_URL", default="http://localhost:5173" if DEBUG else "").rstrip("/")
if PUBLIC_BASE_URL and urlsplit(PUBLIC_BASE_URL).scheme not in {"http", "https"}:
    raise ImproperlyConfigured("PUBLIC_BASE_URL must start with http:// or https://.")
if PASSWORD_RESET_ENABLED and not DEBUG:
    _missing = [name for name, value in (("PUBLIC_BASE_URL", PUBLIC_BASE_URL), ("DEFAULT_FROM_EMAIL", _from_email))
                if not value]
    if _missing:
        raise ImproperlyConfigured(f"EMAIL_URL is set, so {' and '.join(_missing)} must be set too.")
PASSWORD_RESET_TIMEOUT = 60 * 60  # a reset link works for one hour (Django's default is three days)
PASSWORD_RESET_EMAILS_PER_HOUR: int = env.int("PASSWORD_RESET_EMAILS_PER_HOUR", default=3)

# ---------------------------------------------------------------------------
# Django REST Framework
# ---------------------------------------------------------------------------
REST_FRAMEWORK = {
    # Session auth with a WWW-Authenticate challenge, so "not signed in" is 401 everywhere (API-3).
    "DEFAULT_AUTHENTICATION_CLASSES": ["apps.common.authentication.ChallengeSessionAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
        "rest_framework.throttling.ScopedRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": env.str("THROTTLE_ANON", default="120/min"),
        "user": env.str("THROTTLE_USER", default="1200/min"),
        "auth": env.str("THROTTLE_AUTH", default="20/min"),
        "pgn_import": env.str("THROTTLE_PGN_IMPORT", default="60/hour"),
        "analysis": env.str("THROTTLE_ANALYSIS", default="60/hour"),
        "engine_probe": env.str("THROTTLE_ENGINE_PROBE", default="600/hour"),
        "ai": env.str("THROTTLE_AI", default="200/hour"),
        "video": env.str("THROTTLE_VIDEO", default="30/hour"),
        "public_share": env.str("THROTTLE_PUBLIC_SHARE", default="120/min"),
    },
    # Rate limits key on the connecting address. X-Forwarded-For is read only through the proxies named
    # by TRUSTED_PROXY_COUNT; DRF's default would trust the whole header, which any client can forge.
    "NUM_PROXIES": TRUSTED_PROXY_COUNT,
    "EXCEPTION_HANDLER": "apps.common.exceptions.api_exception_handler",
    "DEFAULT_PAGINATION_CLASS": "apps.common.api.DefaultPagination",
    "PAGE_SIZE": 20,
    "TEST_REQUEST_DEFAULT_FORMAT": "json",
    "UNAUTHENTICATED_USER": "django.contrib.auth.models.AnonymousUser",
}

# ---------------------------------------------------------------------------
# Celery
# ---------------------------------------------------------------------------
CELERY_BROKER_URL: str = env.str("CELERY_BROKER_URL", default=REDIS_URL)
CELERY_TASK_IGNORE_RESULT = True  # job state lives in PostgreSQL, not in a result backend
CELERY_TASK_ACKS_LATE = True
CELERY_TASK_REJECT_ON_WORKER_LOST = True
CELERY_WORKER_PREFETCH_MULTIPLIER = 1
CELERY_WORKER_MAX_TASKS_PER_CHILD = env.int("CELERY_MAX_TASKS_PER_CHILD", default=100)
CELERY_BROKER_TRANSPORT_OPTIONS = {"visibility_timeout": 2 * 60 * 60}
CELERY_TASK_DEFAULT_QUEUE = "default"
CELERY_TASK_ROUTES = {
    "chess_analysis.*": {"queue": "analysis"},
    "ai_coach.*": {"queue": "ai"},
    "video_rendering.*": {"queue": "video"},
}
CELERY_TASK_ALWAYS_EAGER: bool = env.bool("CELERY_TASK_ALWAYS_EAGER", default=False)
CELERY_TASK_EAGER_PROPAGATES = True
CELERY_BEAT_SCHEDULE = {
    "reap-stale-jobs": {"task": "common.reap_stale_jobs", "schedule": 300.0},
    "purge-expired-imports": {"task": "games.purge_expired_imports", "schedule": 3600.0},
    "purge-expired-videos": {"task": "video_rendering.purge_expired", "schedule": 3600.0},
}
CELERY_BEAT_SCHEDULER = "config.celery:HeartbeatScheduler"
CELERY_BEAT_MAX_LOOP_INTERVAL = 60  # beat wakes at least once a minute, so its heartbeat stays fresh
# Touched by beat on every pass; the Compose health check reads its age. Empty: no file.
BEAT_HEARTBEAT_FILE: str = env.str("BEAT_HEARTBEAT_FILE", default="")

# ---------------------------------------------------------------------------
# Chess engine
# ---------------------------------------------------------------------------
_runtime_stockfish = REPO_ROOT / ".runtime" / "root" / "usr" / "games" / "stockfish"
STOCKFISH_PATH: str = env.str(
    "STOCKFISH_PATH",
    default=shutil.which("stockfish") or (str(_runtime_stockfish) if _runtime_stockfish.exists() else "stockfish"),
)
ENGINE_THREADS: int = env.int("ENGINE_THREADS", default=1)
ENGINE_HASH_MB: int = env.int("ENGINE_HASH_MB", default=64)
# Engines on this machine at the same time, and so also the processes of an analysis worker (ADR-0023).
ENGINE_MAX_PROCESSES: int = env.int("ENGINE_MAX_PROCESSES", default=2)
CELERY_WORKER_CONCURRENCY = ENGINE_MAX_PROCESSES  # for a worker started without `-c`; not one per core
ENGINE_SLOT_DIR = REPO_ROOT / "var" / "engine-slots"  # locked files; they hold nothing and may be deleted
ENGINE_MAX_SECONDS_PER_POSITION: float = env.float("ENGINE_MAX_SECONDS_PER_POSITION", default=3.0)
ENGINE_STARTUP_TIMEOUT: float = env.float("ENGINE_STARTUP_TIMEOUT", default=10.0)
for _name, _number in (
    ("ENGINE_THREADS", ENGINE_THREADS), ("ENGINE_HASH_MB", ENGINE_HASH_MB),
    ("ENGINE_MAX_PROCESSES", ENGINE_MAX_PROCESSES),
    ("ENGINE_MAX_SECONDS_PER_POSITION", ENGINE_MAX_SECONDS_PER_POSITION),
    ("ENGINE_STARTUP_TIMEOUT", ENGINE_STARTUP_TIMEOUT),
):
    if not _number > 0:
        raise ImproperlyConfigured(f"{_name} must be positive.")
ANALYSIS_MAX_PLIES: int = env.int("ANALYSIS_MAX_PLIES", default=600)
ANALYSIS_DEFAULT_PRESET: str = env.str("ANALYSIS_DEFAULT_PRESET", default="standard")
# Override presets (e.g. for deterministic E2E runs): ANALYSIS_PRESET_OVERRIDES=quick:depth=10
ANALYSIS_PRESET_OVERRIDES: str = env.str("ANALYSIS_PRESET_OVERRIDES", default="")
ENGINE_PROBE_DEPTH: int = env.int("ENGINE_PROBE_DEPTH", default=16)
ENGINE_PROBE_MULTIPV: int = env.int("ENGINE_PROBE_MULTIPV", default=3)
CLASSIFICATION_THRESHOLDS = {
    "excellent": env.float("CLASSIFY_EXCELLENT", default=2.0),
    "inaccuracy": env.float("CLASSIFY_INACCURACY", default=10.0),
    "mistake": env.float("CLASSIFY_MISTAKE", default=20.0),
    "blunder": env.float("CLASSIFY_BLUNDER", default=30.0),
    "critical_gap": env.float("CLASSIFY_CRITICAL_GAP", default=15.0),
    "swing": env.float("CLASSIFY_SWING", default=20.0),
}
JOB_STALE_AFTER_SECONDS: int = env.int("JOB_STALE_AFTER_SECONDS", default=15 * 60)

# ---------------------------------------------------------------------------
# AI coach
# ---------------------------------------------------------------------------
AI_PROVIDER: str = env.str("AI_PROVIDER", default="none")  # none | anthropic | openai
AI_MODEL: str = env.str("AI_MODEL", default="")
AI_TIMEOUT_SECONDS: float = env.float("AI_TIMEOUT_SECONDS", default=120.0)
AI_MAX_OUTPUT_TOKENS: int = env.int("AI_MAX_OUTPUT_TOKENS", default=16000)
AI_EFFORT: str = env.str("AI_EFFORT", default="medium")  # low | medium | high | xhigh | max
AI_MAX_ATTEMPTS: int = env.int("AI_MAX_ATTEMPTS", default=2)  # LLM drafts tried before the engine fallback
ANTHROPIC_API_KEY: str = env.str("ANTHROPIC_API_KEY", default="")
OPENAI_API_KEY: str = env.str("OPENAI_API_KEY", default="")
OPENAI_BASE_URL: str = env.str("OPENAI_BASE_URL", default="https://api.openai.com/v1")

# ---------------------------------------------------------------------------
# Video rendering
# ---------------------------------------------------------------------------
FFMPEG_PATH: str = env.str("FFMPEG_PATH", default="")
VIDEO_MAX_DURATION_SECONDS: int = env.int("VIDEO_MAX_DURATION_SECONDS", default=240)
VIDEO_FPS: int = env.int("VIDEO_FPS", default=30)
VIDEO_RETENTION_DAYS: int = env.int("VIDEO_RETENTION_DAYS", default=30)
VIDEO_MAX_ACTIVE_PER_USER: int = env.int("VIDEO_MAX_ACTIVE_PER_USER", default=2)

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
LOG_LEVEL: str = env.str("LOG_LEVEL", default="INFO")
LOG_FORMAT: str = env.str("LOG_FORMAT", default="plain")
if LOG_FORMAT not in {"plain", "json"}:
    raise ImproperlyConfigured(f"LOG_FORMAT must be 'plain' or 'json', not {LOG_FORMAT!r}.")

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {
        "request_id": {"()": "apps.common.logging.RequestIdFilter"},
        "redact": {"()": "apps.common.logging.RedactSecretsFilter"},
    },
    "formatters": {
        "plain": {"format": "%(asctime)s %(levelname)s %(name)s [%(request_id)s] %(message)s"},
        "json": {"()": "apps.common.logging.JsonFormatter"},
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": LOG_FORMAT,
            "filters": ["request_id", "redact"],
        }
    },
    "root": {"handlers": ["console"], "level": LOG_LEVEL},
    "loggers": {
        "django.db.backends": {"level": "WARNING"},
        "chess.engine": {"level": "WARNING"},
        "httpx": {"level": "WARNING"},
    },
}

# syntax=docker/dockerfile:1.7
# ChessLens backend image: Django web (gunicorn), Celery workers and beat share this image.
# The React build is copied in so a single container serves the SPA and the API.
# Build context is the repository root (see docker-compose.yml). Base images are the official Docker
# library images via the ECR Public mirror, which has no anonymous pull rate limit.

FROM public.ecr.aws/docker/library/node:22-bookworm-slim AS frontend
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
# The npm cache persists across builds (BuildKit cache mount), so a build interrupted by a dropped
# connection resumes with the packages it already downloaded instead of starting over.
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund --prefer-offline --fetch-retries=5 --maxsockets=8
COPY frontend/ ./
RUN npm run build

FROM public.ecr.aws/docker/library/python:3.12-slim-trixie AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    PATH="/opt/venv/bin:$PATH"

# stockfish: GPL-3.0 Debian package, version 17.1 (Debian numbers it 17-1; sources from Debian). The version is
# named so that another engine, and other evaluations, cannot arrive with a rebuild (ADR-0022). libcairo2 for SVG
# piece rasterising.
RUN apt-get update \
 && apt-get install -y --no-install-recommends "stockfish=17-1*" libcairo2 curl \
 && rm -rf /var/lib/apt/lists/*
ENV STOCKFISH_PATH=/usr/games/stockfish

COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv
WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-install-project
COPY backend/ ./
COPY --from=frontend /frontend/dist /app/frontend/dist

RUN useradd --system --uid 10001 --create-home chesslens \
 && mkdir -p /app/var/media /app/backend/staticfiles \
 && chown -R chesslens /app/var /app/backend/staticfiles
USER chesslens

ENV FRONTEND_DIST=/app/frontend/dist \
    PRIVATE_MEDIA_ROOT=/app/var/media \
    DJANGO_DEBUG=false
# Production settings refuse to load without a secret and a host (ADR-0012), so the build passes
# placeholders that exist only for this command; the runtime values come from the environment.
RUN DJANGO_SECRET_KEY=build-only-not-used-at-runtime DJANGO_ALLOWED_HOSTS=build.invalid \
    python manage.py collectstatic --noinput

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --start-interval=2s \
  CMD curl -fsS http://127.0.0.1:8000/api/health/live/ || exit 1
CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3", "--timeout", "60", "--access-logfile", "-"]

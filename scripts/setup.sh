#!/usr/bin/env bash
# First-time setup of a development checkout (docs/development.md). Safe to run again: it never overwrites
# .env, and installs exactly what backend/uv.lock and frontend/package-lock.json name.
#
#   scripts/setup.sh
#
# Needs uv, Node 22 (frontend/.nvmrc), and Docker or the rootless runtime for PostgreSQL and Redis.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

say() { printf '\n\033[1m== %s\033[0m\n' "$1"; }
fail() {
  echo "setup: $1" >&2
  exit 1
}

say "Tools"
command -v uv >/dev/null || fail "uv is missing: https://docs.astral.sh/uv/getting-started/installation/"
wanted_node="$(cat frontend/.nvmrc)"
command -v node >/dev/null && command -v npm >/dev/null || fail "Node $wanted_node with npm is missing: https://nodejs.org/"
[ "$(node --version | sed -E 's/^v([0-9]+).*/\1/')" = "$wanted_node" ] ||
  fail "Node $wanted_node is needed (frontend/.nvmrc); this machine has $(node --version)"
echo "$(uv --version), node $(node --version), npm $(npm --version)"

say "Backend dependencies (Python from backend/.python-version)"
(cd backend && uv sync --frozen)

say "Frontend dependencies"
(cd frontend && npm ci --no-audit --no-fund)

say "Configuration (.env)"
if [ -f .env ]; then
  echo ".env exists; left as it is"
else
  key="$(cd backend && uv run --frozen python -c 'import secrets; print(secrets.token_urlsafe(50))')"
  (umask 077 && cp .env.example .env)
  # A key of this checkout's own: development does not need one, the full Docker stack does.
  sed -i.bak "s|^DJANGO_SECRET_KEY=\$|DJANGO_SECRET_KEY=$key|" .env && rm -f .env.bak
  echo "created .env (readable by you only) with a new secret key"
fi

say "PostgreSQL and Redis"
scripts/dev-services.sh start

say "Database tables"
(cd backend && uv run --frozen python manage.py migrate --noinput)

say "Stockfish"
engine="$(cd backend && uv run --frozen python -c '
import os, django
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()
from django.conf import settings
print(settings.STOCKFISH_PATH)')"
if command -v "$engine" >/dev/null 2>&1; then
  echo "found: $engine"
else
  echo "Not found: $engine. Analysis needs it: install Stockfish (apt install stockfish, brew install" \
    "stockfish), or run scripts/bootstrap-runtime.sh, or set STOCKFISH_PATH in .env." >&2
fi

printf '\nReady.\n  scripts/dev.sh     start the app, then open http://127.0.0.1:5173\n'
printf '  scripts/check.sh   run the checks CI runs\n'

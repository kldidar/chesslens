#!/usr/bin/env bash
# The quality checks. CI runs this script (.github/workflows/ci.yml), so a green run here is a green run
# there, apart from the Docker image, which CI builds and starts as well.
#
#   scripts/check.sh            # backend, then frontend
#   scripts/check.sh backend    # needs PostgreSQL and Redis (scripts/dev-services.sh start) and Stockfish
#   scripts/check.sh frontend
#
# Dependencies must be installed first (scripts/setup.sh; CI runs `uv sync --frozen` and `npm ci`). The
# checks change no tracked file. The first failure stops the run.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export UV_FROZEN=1  # run with uv.lock as it is; "uv.lock matches pyproject.toml" checks it separately
PASSED=0
STARTED=$SECONDS

step() { # step "title" command [args...]
  local title="$1"
  shift
  if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::group::$title"; else printf '\n\033[1m== %s\033[0m\n' "$title"; fi
  local status=0
  "$@" || status=$?
  [ -n "${GITHUB_ACTIONS:-}" ] && echo "::endgroup::"
  if [ "$status" -ne 0 ]; then
    if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::error::$title failed (exit $status)"; fi
    printf '\nFAILED: %s (exit %s) after %s passed checks\n' "$title" "$status" "$PASSED" >&2
    exit "$status"
  fi
  PASSED=$((PASSED + 1))
}

backend() {
  cd "$ROOT/backend"
  step "backend: versions" sh -c 'uv --version && uv run python --version'
  step "backend: uv.lock matches pyproject.toml" uv lock --check
  step "backend: ruff" uv run ruff check .
  step "backend: mypy" uv run mypy .
  step "backend: migrations match the models" \
    env DJANGO_SETTINGS_MODULE=config.settings_test uv run python manage.py makemigrations --check --dry-run
  step "backend: pytest (any warning fails)" uv run pytest
  # Medium and high only: the low findings are type-narrowing asserts and the guarded development key.
  step "backend: bandit" uv run bandit -q -ll -r apps config tools
  step "backend: runtime licences (R-13)" uv run python tools/license_gate.py
  # Documented exceptions that expire on their own; any other finding fails (R-03).
  step "backend: dependency audit (R-03)" uv run python tools/pip_audit_gate.py
}

notices_shipped() { # the build fails on a copyleft package; this makes sure the notices file is there
  grep -q '^react@' dist/third-party-licenses.txt && grep -q '^@dnd-kit/core@' dist/third-party-licenses.txt
}

frontend() {
  cd "$ROOT/frontend"
  step "frontend: versions" sh -c 'echo "node $(node --version), npm $(npm --version)"'
  step "frontend: typecheck" npm run --silent typecheck
  step "frontend: lint" npm run --silent lint
  step "frontend: format" npm run --silent format:check
  step "frontend: unit tests" npm test --silent
  step "frontend: build" npm run --silent build
  step "frontend: licence notices shipped" notices_shipped
  step "frontend: npm audit (production, high)" npm audit --audit-level=high --omit=dev
}

case "${1:-all}" in
  backend) backend ;;
  frontend) frontend ;;
  all)
    backend
    frontend
    ;;
  *)
    echo "usage: $0 [backend|frontend|all]" >&2
    exit 2
    ;;
esac
printf '\nAll %s checks passed in %ss.\n' "$PASSED" "$((SECONDS - STARTED))"

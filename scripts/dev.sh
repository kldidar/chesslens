#!/usr/bin/env bash
# Run ChessLens for development in one terminal; Ctrl+C stops all of it (docs/development.md).
#
#   scripts/dev.sh
#
#   web    Django on 127.0.0.1:8000, the API (reloads when Python changes)
#   main   Celery worker for the default and ai queues, with beat for the scheduled clean-ups
#   engine Celery worker for the analysis queue: ENGINE_MAX_PROCESSES processes, each with one Stockfish
#   video  Celery worker for the video queue
#   vite   http://127.0.0.1:5173, the app to open; it sends /api to Django (reloads when the UI changes)
#
# It starts PostgreSQL and Redis and applies new migrations first. Workers do not reload: run it again
# after changing a task. The Docker stack runs one worker per queue and beat on its own (docker-compose.yml).
# Needs bash 4.3 or later.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export PYTHONUNBUFFERED=1 # log lines arrive as they are written, not when a buffer fills

"$ROOT/scripts/dev-services.sh" start
(cd "$ROOT/backend" && uv run python manage.py migrate --noinput)
mkdir -p "$ROOT/var"

PIDS=()
prefix() { # prefix <label>: tag every line of the input
  local tag line
  tag="$(printf '%-6s |' "$1")"
  while IFS= read -r line; do printf '%s %s\n' "$tag" "$line"; done
}
run() { # run <label> <directory> <command...>
  local label="$1" dir="$2"
  shift 2
  (cd "$ROOT/$dir" && exec "$@") > >(prefix "$label") 2>&1 &
  PIDS+=("$!")
}
stop() {
  trap - INT TERM EXIT
  trap '' INT TERM
  echo "stopping…" >&2
  if [ "$(ps -o pgid= -p $$ | tr -d ' ')" = "$$" ]; then
    kill -TERM -- "-$$" 2>/dev/null || true # the whole group, as when started from a terminal
  else
    kill -TERM "${PIDS[@]}" 2>/dev/null || true
  fi
  wait 2>/dev/null || true
}
trap stop INT TERM EXIT

run web backend uv run python manage.py runserver 127.0.0.1:8000
run main backend uv run celery -A config worker --beat --schedule "$ROOT/var/celerybeat-schedule" \
  -Q default,ai -c 2 -n main@%h --loglevel=INFO
run engine backend uv run celery -A config worker -Q analysis -n analysis@%h --loglevel=INFO
run video backend uv run celery -A config worker -Q video -c 1 -n video@%h --loglevel=INFO
run vite frontend npm run dev

status=0
wait -n "${PIDS[@]}" || status=$?
echo "a process stopped (exit $status); stopping the others" >&2
exit "$status"

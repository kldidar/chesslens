#!/usr/bin/env bash
# PostgreSQL on 127.0.0.1:5433 and Redis on 127.0.0.1:6380 for local development.
#
#   scripts/dev-services.sh [start|stop|status|pull]
#
# Two ways to provide them, with the same ports and credentials (.env.example works with both):
#   docker   docker-compose.dev.yml: the full stack's images and health checks (ADR-0018)
#   runtime  binaries from Ubuntu packages in .runtime/, without root or Docker (ADR-0007,
#            scripts/bootstrap-runtime.sh)
# DEV_SERVICES=docker or DEV_SERVICES=runtime chooses. Otherwise the runtime is used if it already holds a
# database, so an existing checkout keeps its data, and Docker if not.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
R="$ROOT/.runtime"
PGBIN="$R/root/usr/lib/postgresql/18/bin"
export PGPORT="${PGPORT:-5433}"
export REDIS_PORT="${REDIS_PORT:-6380}"

mode() {
  case "${DEV_SERVICES:-}" in
    docker | runtime) echo "$DEV_SERVICES" ;;
    "")
      if [ -f "$R/pgdata/PG_VERSION" ]; then
        echo runtime
      elif docker compose version >/dev/null 2>&1; then
        echo docker
      elif [ -x "$PGBIN/postgres" ]; then
        echo runtime
      else
        echo "Neither Docker Compose nor the rootless runtime is available." >&2
        echo "Install Docker, or run scripts/bootstrap-runtime.sh (Ubuntu/Debian)." >&2
        exit 1
      fi
      ;;
    *)
      echo "DEV_SERVICES must be 'docker' or 'runtime', not '$DEV_SERVICES'." >&2
      exit 2
      ;;
  esac
}

# -- Docker -------------------------------------------------------------------------------------------
compose() { docker compose -f "$ROOT/docker-compose.dev.yml" "$@"; }
# Registries refuse bursts from shared addresses (ECR Public answers "toomanyrequests" to busy CI runners)
# and `up` gives up at the first refusal, so missing images are pulled first, with retries.
docker_pull() {
  local try
  for try in 1 2 3 4 5; do
    compose pull --quiet --policy missing && return 0
    if [ "$try" -lt 5 ]; then
      echo "image pull refused; retrying in $((try * 15)) s" >&2
      sleep $((try * 15))
    fi
  done
  return 1
}
docker_start() { docker_pull && compose up --detach --wait --wait-timeout 180; }
docker_stop() { compose stop; }
docker_status() { compose ps; }

# -- rootless runtime ---------------------------------------------------------------------------------
runtime_env() {
  export LD_LIBRARY_PATH="$R/root/usr/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
  mkdir -p "$R/run" "$R/log"
}
runtime_start() {
  runtime_env
  if [ ! -f "$R/pgdata/PG_VERSION" ]; then
    # Trust on 127.0.0.1 only, so the password in DATABASE_URL is accepted and not needed.
    "$PGBIN/initdb" -D "$R/pgdata" -U chesslens --auth=trust -E UTF8 >/dev/null
  fi
  if ! "$PGBIN/pg_ctl" -D "$R/pgdata" status >/dev/null 2>&1; then
    "$PGBIN/pg_ctl" -D "$R/pgdata" -l "$R/log/postgres.log" \
      -o "-p $PGPORT -k $R/run -c listen_addresses=127.0.0.1" -w start >/dev/null
  fi
  "$PGBIN/psql" -h 127.0.0.1 -p "$PGPORT" -U chesslens -d postgres -tAc \
    "SELECT 1 FROM pg_database WHERE datname='chesslens'" | grep -q 1 ||
    "$PGBIN/createdb" -h 127.0.0.1 -p "$PGPORT" -U chesslens chesslens
  if ! "$R/root/usr/bin/redis-cli" -p "$REDIS_PORT" ping >/dev/null 2>&1; then
    "$R/root/usr/bin/redis-server" --port "$REDIS_PORT" --bind 127.0.0.1 --daemonize yes \
      --dir "$R/run" --logfile "$R/log/redis.log" --save "" --appendonly no
  fi
}
runtime_stop() {
  runtime_env
  "$PGBIN/pg_ctl" -D "$R/pgdata" stop -m fast >/dev/null 2>&1 || true
  "$R/root/usr/bin/redis-cli" -p "$REDIS_PORT" shutdown nosave >/dev/null 2>&1 || true
}
runtime_status() {
  runtime_env
  "$PGBIN/pg_ctl" -D "$R/pgdata" status | head -1
  printf 'redis: %s\n' "$("$R/root/usr/bin/redis-cli" -p "$REDIS_PORT" ping 2>&1)"
}

MODE="$(mode)"
case "${1:-start}" in
  start)
    "${MODE}_start"
    echo "$MODE: postgres 127.0.0.1:$PGPORT, redis 127.0.0.1:$REDIS_PORT"
    ;;
  stop)
    "${MODE}_stop"
    echo "$MODE: stopped"
    ;;
  status)
    echo "using: $MODE"
    "${MODE}_status"
    ;;
  pull)
    # Docker only: fetch the images without starting them (CI's docker job uses it for the full stack,
    # whose PostgreSQL and Redis are the same images).
    [ "$MODE" = docker ] || { echo "pull needs Docker (DEV_SERVICES=docker)" >&2; exit 1; }
    docker_pull
    ;;
  *)
    echo "usage: $0 [start|stop|status|pull]" >&2
    exit 1
    ;;
esac

#!/usr/bin/env bash
# Start/stop rootless local PostgreSQL + Redis from .runtime/ (used when Docker is unavailable).
# Binaries are extracted from Ubuntu .deb packages by scripts/bootstrap-runtime.sh.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
R="$ROOT/.runtime"
export LD_LIBRARY_PATH="$R/root/usr/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
PGBIN="$R/root/usr/lib/postgresql/18/bin"
PGPORT="${PGPORT:-5433}"
REDIS_PORT="${REDIS_PORT:-6380}"
mkdir -p "$R/run" "$R/log"

start() {
  if [ ! -f "$R/pgdata/PG_VERSION" ]; then
    "$PGBIN/initdb" -D "$R/pgdata" -U chesslens --auth=trust -E UTF8 >/dev/null
  fi
  if ! "$PGBIN/pg_ctl" -D "$R/pgdata" status >/dev/null 2>&1; then
    "$PGBIN/pg_ctl" -D "$R/pgdata" -l "$R/log/postgres.log" \
      -o "-p $PGPORT -k $R/run -c listen_addresses=127.0.0.1" -w start >/dev/null
  fi
  "$PGBIN/psql" -h 127.0.0.1 -p "$PGPORT" -U chesslens -d postgres -tAc \
    "SELECT 1 FROM pg_database WHERE datname='chesslens'" | grep -q 1 || \
    "$PGBIN/createdb" -h 127.0.0.1 -p "$PGPORT" -U chesslens chesslens
  if ! "$R/root/usr/bin/redis-cli" -p "$REDIS_PORT" ping >/dev/null 2>&1; then
    "$R/root/usr/bin/redis-server" --port "$REDIS_PORT" --bind 127.0.0.1 --daemonize yes \
      --dir "$R/run" --logfile "$R/log/redis.log" --save "" --appendonly no
  fi
  echo "postgres: 127.0.0.1:$PGPORT  redis: 127.0.0.1:$REDIS_PORT"
}
stop() {
  "$PGBIN/pg_ctl" -D "$R/pgdata" stop -m fast >/dev/null 2>&1 || true
  "$R/root/usr/bin/redis-cli" -p "$REDIS_PORT" shutdown nosave >/dev/null 2>&1 || true
  echo stopped
}
case "${1:-start}" in start) start;; stop) stop;; *) echo "usage: $0 [start|stop]"; exit 1;; esac

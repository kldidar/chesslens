#!/usr/bin/env bash
# Rootless local runtime (ADR-0007): download official Ubuntu packages for PostgreSQL, Redis and
# Stockfish with `apt download` (no root needed) and extract them into .runtime/root.
# Use this only when Docker is unavailable; Docker Compose is the primary way to run ChessLens.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
R="$ROOT/.runtime"
mkdir -p "$R/debs" "$R/root"
cd "$R/debs"

PACKAGES=(
  postgresql-18 postgresql-client-18 libpq5 liblzf1 libnuma1 liburing2
  redis-server redis-tools libjemalloc2
  stockfish
)

for pkg in "${PACKAGES[@]}"; do
  if ! ls "${pkg}"_*.deb >/dev/null 2>&1; then
    echo "downloading $pkg"
    apt download "$pkg"
  fi
done

for deb in ./*.deb; do
  dpkg -x "$deb" "$R/root"
done

echo "Runtime extracted to $R/root"
echo "Start services with: scripts/dev-services.sh start"

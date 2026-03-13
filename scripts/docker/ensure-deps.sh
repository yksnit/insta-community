#!/usr/bin/env sh
set -eu

LOCK_DIR="node_modules/.install-lock"
STORE_DIR="${PNPM_STORE_DIR:-/pnpm/store}"
HASH_FILE="node_modules/.pnpm-lock-cksum"
CURRENT_HASH="$(cksum pnpm-lock.yaml | awk '{print $1}')"
INSTALLED_HASH=""
LOCK_HELD="0"

cleanup() {
  if [ "$LOCK_HELD" = "1" ] && [ -d "$LOCK_DIR" ]; then
    rmdir "$LOCK_DIR" || true
  fi
}

mkdir -p node_modules

if [ -f "$HASH_FILE" ]; then
  INSTALLED_HASH="$(cat "$HASH_FILE")"
fi

if [ ! -d node_modules/.pnpm ] || [ "$INSTALLED_HASH" != "$CURRENT_HASH" ]; then
  while ! mkdir "$LOCK_DIR" 2>/dev/null; do
    echo "Waiting for another container to finish dependency install..."
    sleep 1
  done

  LOCK_HELD="1"
  trap cleanup EXIT INT TERM

  INSTALLED_HASH=""
  if [ -f "$HASH_FILE" ]; then
    INSTALLED_HASH="$(cat "$HASH_FILE")"
  fi

  if [ ! -d node_modules/.pnpm ] || [ "$INSTALLED_HASH" != "$CURRENT_HASH" ]; then
    echo "Installing workspace dependencies..."
    CI=true pnpm install --frozen-lockfile --store-dir="$STORE_DIR"
    printf "%s" "$CURRENT_HASH" > "$HASH_FILE"
  fi

  cleanup
  trap - EXIT INT TERM
  LOCK_HELD="0"
fi

exec "$@"

#!/usr/bin/env sh
set -eu

if [ ! -d node_modules/.pnpm ]; then
  echo "Installing workspace dependencies..."
  CI=true pnpm install --frozen-lockfile
fi

exec "$@"

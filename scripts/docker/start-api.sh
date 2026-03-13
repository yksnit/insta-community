#!/usr/bin/env sh
set -eu

./scripts/docker/ensure-deps.sh true

echo "Generating Prisma client..."
pnpm prisma generate

echo "Syncing Prisma schema with database..."
attempt=1
max_attempts=20

until pnpm prisma db push --skip-generate; do
  if [ "$attempt" -ge "$max_attempts" ]; then
    echo "Failed to sync Prisma schema after $max_attempts attempts."
    exit 1
  fi
  attempt=$((attempt + 1))
  echo "Database is not ready yet. Retrying in 2s..."
  sleep 2
done

exec pnpm nx serve api

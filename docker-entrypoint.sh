#!/bin/sh
# Container entrypoint: apply database migrations, optionally seed demo data,
# then start the application server (passed as CMD).
set -e

cd /app/backend

echo "[entrypoint] Applying database migrations (alembic upgrade head)..."
alembic upgrade head

if [ "${SEED_ON_STARTUP:-false}" = "true" ]; then
  echo "[entrypoint] Seeding demo stations/vehicles (idempotent)..."
  python -m app.seed
fi

echo "[entrypoint] Starting: $*"
exec "$@"
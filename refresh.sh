#!/bin/sh
# Pull the latest code, rebuild/restart the stack, apply migrations.
set -e
cd "$(dirname "$0")"

echo "[refresh] git pull..."
git pull origin main

echo "[refresh] rebuilding + restarting containers..."
docker compose up -d --build

echo "[refresh] applying migrations..."
docker compose exec -T app php artisan migrate --force

echo "[refresh] done."

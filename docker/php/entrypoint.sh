#!/bin/sh
# Mudaraba first-run bootstrap for the app container.
# Runs before php-fpm on every boot; all steps are idempotent.
set -e

cd /var/www/html

echo "[mudaraba] entrypoint: starting..."

# ---------------------------------------------------------------- .env
if [ ! -f .env ]; then
    cp .env.example .env
    echo "[mudaraba] created .env from .env.example"
fi
# DB_* real environment variables (set by docker-compose.yml) override the
# .env file, so SQLite defaults in .env.example never win inside Docker.

# ------------------------------------------------------- composer install
# vendor/ is a named volume (see docker-compose.yml) — it lives inside the
# Docker VM filesystem so the ~10k dependency files never cross the bind
# mount on every request. The volume mount point ALWAYS exists (docker
# creates it), even when empty, so check for the autoloader, not the dir.
if [ ! -f vendor/autoload.php ]; then
    echo "[mudaraba] installing composer dependencies (first run — a few minutes)..."
    composer install --no-interaction --prefer-dist --no-progress
    # Regenerate the package-discovery manifest deterministically (composer's
    # post-autoload-dump hook can race the vendor write on some setups).
    php artisan package:discover >/dev/null 2>&1 || true
fi

# ------------------------------------------------------------- APP_KEY
if ! grep -q '^APP_KEY=base64' .env; then
    echo "[mudaraba] generating APP_KEY..."
    php artisan key:generate --force
fi

# ------------------------------------------------------ wait for postgres
DB_HOST_WAIT="${DB_HOST:-postgres}"
DB_PORT_WAIT="${DB_PORT:-5432}"
echo "[mudaraba] waiting for PostgreSQL at ${DB_HOST_WAIT}:${DB_PORT_WAIT}..."
tries=0
while [ "$tries" -lt 30 ]; do
    if php -r '
        try {
            new PDO(
                sprintf("pgsql:host=%s;port=%s;dbname=%s", getenv("DB_HOST") ?: "postgres", getenv("DB_PORT") ?: "5432", getenv("DB_DATABASE") ?: "mudaraba"),
                getenv("DB_USERNAME") ?: "mudaraba",
                getenv("DB_PASSWORD") ?: "secret"
            );
        } catch (Throwable $e) {
            exit(1);
        }
    ' 2>/dev/null; then
        break
    fi
    tries=$((tries + 1))
    sleep 2
done
if [ "$tries" -ge 30 ]; then
    echo "[mudaraba] ERROR: PostgreSQL not reachable after 30 tries. Check: docker compose logs postgres" >&2
    exit 1
fi
echo "[mudaraba] PostgreSQL is up."

# --------------------------------------------- storage dirs + permissions
mkdir -p storage/app/public \
         storage/framework/cache/data \
         storage/framework/sessions \
         storage/framework/views \
         storage/framework/testing \
         storage/logs \
         bootstrap/cache
# chown can fail on Windows bind mounts (Docker Desktop) — perms are 0777
# there anyway, so treat it as best-effort.
chmod -R ug+rwX storage bootstrap/cache 2>/dev/null || true
chown -R www-data:www-data storage bootstrap/cache 2>/dev/null || true

# --------------------------------------------------------- storage:link
php artisan storage:link >/dev/null 2>&1 || true

# ------------------------------------------------------------- migrate
php artisan migrate --force

# ---------------------------------------------------------------- seed
# Seeds once (marker file). Default seeder = CleanStartSeeder (empty state,
# login + menus ready). For the canonical "July, 2026 For Sajid" demo data:
#   docker compose exec app php artisan db:seed --class=July2026Seeder --force
#   (or: make seed-demo)
if [ ! -f storage/app/.seeded ]; then
    echo "[mudaraba] seeding database (first run — CleanStartSeeder: empty state)..."
    php artisan db:seed --force
    touch storage/app/.seeded
fi

echo "[mudaraba] ready — login E0001 / Mudaraba@2026 (see README for the app URL)."

exec "$@"

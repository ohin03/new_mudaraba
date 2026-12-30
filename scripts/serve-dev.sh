#!/usr/bin/env bash
#
# serve-dev.sh — fast local PHP server for bare-metal development.
#
# WHY THIS EXISTS
# ---------------
# Plain `php artisan serve` is slow because PHP's CLI server:
#   1. Runs WITHOUT opcache by default (opcache.enable_cli=0) — so Laravel's
#      whole framework (thousands of files) is recompiled on EVERY request.
#      On Windows (antivirus scanning every file) this alone can add 1-3s
#      per page load.
#   2. Runs single-threaded — CSS/JS/image requests serialize behind each
#      other while one PHP worker handles them all.
#
# This script fixes both: it injects an opcache ini via PHP_INI_SCAN_DIR and
# enables parallel workers via PHP_CLI_SERVER_WORKERS, then starts the same
# `php artisan serve`. It is a drop-in — pass any artisan serve args through:
#
#   bash scripts/serve-dev.sh --port=8081
#   PORT=8081 bash scripts/serve-dev.sh
#
# Requires a PHP build with the opcache extension (standard everywhere:
# php.net Windows builds, Homebrew, distro packages, XAMPP, Laragon).

set -euo pipefail

PORT="${PORT:-8000}"
PHP_BIN="${PHP_BIN:-php}"

# ── 1. Enable opcache for the CLI server ─────────────────────────────────
# PHP_INI_SCAN_DIR=":$DIR" (leading colon) keeps the default scan dir and
# adds ours. The built-in server runs under the CLI SAPI, so both enable
# flags are set. If opcache is not compiled in, these lines are ignored.
SCAN_DIR="$(mktemp -d)"
trap 'rm -rf "$SCAN_DIR"' EXIT
cat > "$SCAN_DIR/99-mudaraba-dev-opcache.ini" <<'INI'
opcache.enable=1
opcache.enable_cli=1
opcache.validate_timestamps=1
opcache.revalidate_freq=1
opcache.memory_consumption=192
opcache.max_accelerated_files=20000
INI
export PHP_INI_SCAN_DIR="${PHP_INI_SCAN_DIR:-}:$SCAN_DIR"

# ── 2. Parallel request workers for the built-in server ──────────────────
export PHP_CLI_SERVER_WORKERS="${PHP_CLI_SERVER_WORKERS:-4}"

if [ "$#" -eq 0 ]; then
    set -- --port="$PORT"
fi

# Workers require --no-reload (Laravel's file-watcher only supports a single
# server process). Code edits still apply — opcache revalidates them each
# second — only .env changes then need a manual restart.
echo "Mudaraba dev server: opcache ON (CLI), workers=$PHP_CLI_SERVER_WORKERS"
exec "$PHP_BIN" artisan serve --no-reload "$@"

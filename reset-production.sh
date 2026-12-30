#!/bin/bash
# =============================================================================
# reset-production.sh — ONE-TIME reset of all business data on the VPS,
#                       keeping users/logins intact.
#
# Run this ON the VPS (SSH in first), from the app folder:
#   cd /var/www/inventoryos.com/mudaraba   (or wherever the app lives)
#   bash reset-production.sh
#
# What it does:
#   1. Pulls the latest code from GitHub (vps-pull-deploy.sh) so the reset
#      command exists — skips if already up to date
#   2. Backs up the database with pg_dump (custom format, kept on the server
#      in /root/mudaraba-backups/ AND in storage/app/private/backups/)
#   3. Runs php artisan mudaraba:reset-business-data (confirmed interactively)
#   4. Smoke-checks the site and prints what to verify in the browser
#
# The reset deletes: investors, sectors, directors, all transactions, all
# due-ledger balances, monthly profits, retained earnings, adjustments and
# the audit trail. It KEEPS: users (passwords unchanged), employees, menus
# and permissions.
# =============================================================================
set -euo pipefail

APP_DIR="$(pwd)"
BACKUP_DIR="/root/mudaraba-backups"
[ -w /root ] || BACKUP_DIR="/tmp/mudaraba-backups"

if [ ! -f artisan ]; then
    echo "ERROR: run this script from the mudaraba app root (artisan not found)."
    exit 1
fi

echo "==> 1/4 Syncing latest code (the reset command ships in the repo)..."
bash vps-pull-deploy.sh

STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"

echo "==> 2/4 Backing up the database..."
(
    cd "$APP_DIR"
    set -a && . ./.env && set +a
    pg_dump -Fc -h "${DB_HOST:-127.0.0.1}" -p "${DB_PORT:-5432}" -U "$DB_USERNAME" "$DB_DATABASE" \
        > "$BACKUP_DIR/pre-reset-$STAMP.dump"
)
echo "    Backup saved: $BACKUP_DIR/pre-reset-$STAMP.dump"
ls -lh "$BACKUP_DIR/pre-reset-$STAMP.dump"
echo "    (copy this file OFF the server if you want belt-and-braces: scp it to your laptop)"

echo "==> 3/4 Running the business-data reset..."
php artisan mudaraba:reset-business-data
# The command asks for confirmation; it aborts on "no" without changes.
# It also takes its own pg_dump copy into storage/app/private/backups/.

echo "==> 4/4 Smoke check..."
if curl -sf -o /dev/null "http://127.0.0.1/mudaraba/"; then
    echo "    Site responds OK."
else
    echo "    WARNING: local curl did not return 200 — check nginx/php-fpm."
fi

echo ""
echo "═══════════════════════════════════════════════════"
echo "  Done. Verify in the browser (hard-refresh):"
echo "    • Log in with your EXISTING credentials."
echo "    • Investors / Sectors / Directors lists are EMPTY."
echo "    • Dashboard totals are 0."
echo "  Backup location: $BACKUP_DIR/pre-reset-$STAMP.dump"
echo "  Restore if ever needed (scratch DB first!):"
echo "    pg_restore -Fc -d <db> $BACKUP_DIR/pre-reset-$STAMP.dump"
echo "═══════════════════════════════════════════════════"

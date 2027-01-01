<?php

use Database\Seeders\December2026Seeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Import the December 2026 master data (user-provided Excel lists):
 * 163 investors with their codes (i01–i156 MuDaraba, i501–i507 MuRabaha),
 * NID names, categories and opening balances, plus the 16 sectors with
 * s-codes — ৳165,483,500 on both sides, fully reconciled.
 *
 * Part 1 — three nullable columns store the new attributes:
 *   investors.nid_name  (official name as per NID)
 *   investors.category  (MuDaraba / MuRabaha)
 *   sectors.sector_code (s01 … s16)
 *
 * Part 2 — December2026Seeder imports the data. Idempotent and
 * non-destructive: existing investors (matched by investor_code) and
 * sectors (matched by name) are never modified, only missing rows are
 * created — so this is safe on every environment, including a VPS that
 * was already restored from a backup dump.
 *
 * The data import is SKIPPED in the testing environment: the Pest suite
 * asserts against empty databases and creates its own fixtures (the
 * columns above are still added). Run the seeder directly to test the
 * import itself: php artisan db:seed --class=December2026Seeder --force
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('investors', function (Blueprint $table) {
            $table->string('nid_name', 150)->nullable()->after('name');
            $table->string('category', 30)->nullable()->after('reference');
        });

        Schema::table('sectors', function (Blueprint $table) {
            $table->string('sector_code', 10)->nullable()->after('name');
        });

        if (app()->environment('testing')) {
            return;
        }

        (new December2026Seeder)->run();
    }

    public function down(): void
    {
        // Only the added columns are dropped — imported investor/sector
        // rows are real business records and are NEVER deleted by a
        // migration rollback.
        Schema::table('investors', function (Blueprint $table) {
            $table->dropColumn(['nid_name', 'category']);
        });

        Schema::table('sectors', function (Blueprint $table) {
            $table->dropColumn('sector_code');
        });
    }
};

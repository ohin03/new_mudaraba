<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Converts the investor ID (`investor_code`) to the user-facing "i-number"
 * format: i01, i02, i03 …
 *
 * The previous scheme stored bare numbers starting at 101 with a PostgreSQL
 * sequence default. This migration:
 *   1. Drops the unique index and the PostgreSQL sequence default (if any),
 *   2. Re-creates the column as a string,
 *   3. Renumbers every investor (soft-deleted rows included) in id order as
 *      i01, i02, i03 …,
 *   4. Re-applies the unique constraint.
 *
 * It is safe to run on top of the old numeric scheme (production) or the
 * fresh i-format scheme (new installs) — the renumber is idempotent.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('investors', function (Blueprint $table) {
            $table->dropUnique('investors_investor_code_unique');
        });

        // The old scheme used a PostgreSQL sequence as column default — remove
        // it before changing the column type (dropping the column drops its
        // owned sequence, but the default must go first on pgsql).
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE investors ALTER COLUMN investor_code DROP DEFAULT');
        }

        Schema::table('investors', function (Blueprint $table) {
            $table->dropColumn('investor_code');
        });

        Schema::table('investors', function (Blueprint $table) {
            $table->string('investor_code', 20)->nullable()->after('name');
        });

        // Renumber every investor (soft-deleted rows included, so codes stay
        // unique across all history) in id order: i01, i02, i03 …
        $rows = DB::table('investors')->orderBy('id')->get(['id']);
        foreach ($rows as $index => $row) {
            DB::table('investors')
                ->where('id', $row->id)
                ->update(['investor_code' => 'i'.str_pad((string) ($index + 1), 2, '0', STR_PAD_LEFT)]);
        }

        Schema::table('investors', function (Blueprint $table) {
            $table->string('investor_code', 20)->nullable(false)->change();
            $table->unique('investor_code', 'investors_investor_code_unique');
        });
    }

    public function down(): void
    {
        // Restore bare numeric codes (101, 102 …) — for environments that ran
        // the original numeric scheme. The pgsql sequence default is NOT
        // recreated; new codes are assigned in application code.
        $rows = DB::table('investors')->orderBy('id')->get(['id']);
        foreach ($rows as $index => $row) {
            DB::table('investors')
                ->where('id', $row->id)
                ->update(['investor_code' => (string) ($index + 101)]);
        }

        Schema::table('investors', function (Blueprint $table) {
            $table->string('investor_code', 20)->nullable(false)->change();
        });
    }
};

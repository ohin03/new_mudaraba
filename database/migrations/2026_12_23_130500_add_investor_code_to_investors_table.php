<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Adds the unique investor ID (`investor_code`) to the investors table.
 *
 * Format: "i" + zero-padded number, e.g. i01, i02, i03 — assigned in creation
 * (id) order. Existing rows are renumbered; new investors get the next free
 * number from Investor::nextCode() in application code (no DB sequence, so
 * this works identically on SQLite, MySQL, and PostgreSQL).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('investors', function (Blueprint $table) {
            $table->string('investor_code', 20)->nullable()->after('name');
        });

        // Assign existing investors sequential codes in ascending id order
        // (soft-deleted rows included, so codes stay unique across all history).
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
        Schema::table('investors', function (Blueprint $table) {
            $table->dropUnique('investors_investor_code_unique');
            $table->dropColumn('investor_code');
        });
    }
};

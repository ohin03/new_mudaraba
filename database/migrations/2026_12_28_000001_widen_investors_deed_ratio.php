<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Investors can now hold any deed ratio from 1 to 100 (drag slider on the
     * investor form instead of the fixed 100/80/60 tiers). Widen the DB-level
     * enum('60','80','100') constraint so any whole-percent value is storable.
     */
    public function up(): void
    {
        $driver = DB::connection()->getDriverName();

        if ($driver === 'pgsql') {
            // On Postgres, Laravel implements enum columns as VARCHAR plus a
            // CHECK constraint — dropping the constraint is enough to allow
            // any 1–100 value; the column type already accepts them.
            DB::statement('ALTER TABLE investors DROP CONSTRAINT IF EXISTS investors_deed_ratio_check');
        } elseif ($driver === 'sqlite') {
            // Local dev/testing only: rebuild the column via native change().
            Schema::table('investors', function (Blueprint $table) {
                $table->string('deed_ratio', 5)->default('100')->change();
            });
        } else {
            // MySQL / MariaDB
            DB::statement("ALTER TABLE investors MODIFY deed_ratio VARCHAR(5) NOT NULL DEFAULT '100'");
        }
    }

    public function down(): void
    {
        // Restoring the original enum is only safe when no custom tier values
        // were stored — otherwise keep the widened column to avoid data loss.
        if (DB::table('investors')->whereNotIn('deed_ratio', ['60', '80', '100'])->exists()) {
            return;
        }

        $driver = DB::connection()->getDriverName();

        if ($driver === 'pgsql') {
            DB::statement("ALTER TABLE investors ADD CONSTRAINT investors_deed_ratio_check CHECK (deed_ratio::text IN ('60', '80', '100'))");
        } elseif ($driver === 'sqlite') {
            Schema::table('investors', function (Blueprint $table) {
                $table->enum('deed_ratio', ['60', '80', '100'])->default('100')->change();
            });
        } else {
            DB::statement("ALTER TABLE investors MODIFY deed_ratio ENUM('60','80','100') NOT NULL DEFAULT '100'");
        }
    }
};

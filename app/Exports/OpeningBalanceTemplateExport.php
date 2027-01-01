<?php

namespace App\Exports;

use App\Models\Investor;
use Maatwebsite\Excel\Concerns\Export;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\WithColumnWidths;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithTitle;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

/**
 * OpeningBalanceTemplateExport — generates a 2-sheet Excel template for the
 * "Opening Balances → Investor Excel Import" feature.
 *
 * Sheets:
 *   1. Instructions — how to fill the file, how matching works
 *   2. Opening Balances — pre-filled with Investor ID (i01 …) + Name +
 *      current ledger values; blank: Capital Due, Profit Due
 *
 * Matching on upload: the Investor ID column is authoritative (normalized,
 * so "7", "I07" and "i 7" all match i07); the Name column is a fallback when
 * the ID cell is empty, and a cross-check (warning) otherwise.
 */
class OpeningBalanceTemplateExport implements Export, WithMultipleSheets
{
    public function sheets(): array
    {
        return [
            new OpeningInstructionsSheet,
            new OpeningInvestorsSheet,
        ];
    }
}

// ============================================================================
// Sheet 1: Instructions
// ============================================================================

class OpeningInstructionsSheet implements FromArray, WithColumnWidths, WithStyles, WithTitle
{
    public function title(): string
    {
        return 'Instructions';
    }

    public function array(): array
    {
        return [
            ['Mudaraba — Investor Opening Balances Import Template'],
            [''],
            ['HOW TO USE THIS TEMPLATE:'],
            ['1. Go to the "Opening Balances" sheet — every active investor is pre-filled with their Investor ID and Name.'],
            [''],
            ['2. Fill in ONLY these two columns:'],
            ['   - "Capital Due": the investor\'s opening capital balance (BDT)'],
            ['   - "Profit Due": the investor\'s opening profit balance (BDT) — optional'],
            ['   - Leave a cell BLANK to keep the existing value unchanged. Enter 0 to set it to zero.'],
            [''],
            ['3. Save the file and upload it via Opening Balances → Investors → Excel Import.'],
            [''],
            ['HOW INVESTORS ARE MATCHED:'],
            ['- The "Investor ID" column (i01, i02, i03 …) is the primary key. Each investor has a unique ID.'],
            ['- Variations like 7, i7, I 07 are understood as i07.'],
            ['- If the Investor ID cell is empty, the system matches by "Investor Name" (exact name).'],
            ['- If an ID matches a different name than the sheet, the ID wins and a warning is shown.'],
            ['- Rows whose ID and Name both fail to match are reported as errors and skipped.'],
            [''],
            ['IMPORTANT:'],
            ['- Do NOT change the "Investor ID", "Investor Name", "Current Capital" or "Current Profit" columns.'],
            ['- Do NOT rename the sheets.'],
            ['- Do NOT delete the header row. You may delete investors you do not want to update.'],
            ['- "Current Capital" / "Current Profit" show what is stored in the system right now (reference only).'],
        ];
    }

    public function columnWidths(): array
    {
        return ['A' => 95];
    }

    public function styles(Worksheet $sheet): array
    {
        return [
            1 => ['font' => ['bold' => true, 'size' => 14, 'color' => ['rgb' => '10B981']]],
            3 => ['font' => ['bold' => true, 'size' => 12]],
        ];
    }
}

// ============================================================================
// Sheet 2: Opening Balances
// ============================================================================

class OpeningInvestorsSheet implements FromArray, WithColumnWidths, WithStyles, WithTitle
{
    public function title(): string
    {
        return 'Opening Balances';
    }

    public function array(): array
    {
        $rows = [
            ['Investor ID', 'Investor Name', 'Capital Due', 'Profit Due', 'Current Capital', 'Current Profit'],
        ];

        $investors = Investor::with(['dueLedger', 'profitDueLedger'])
            ->where('status', '!=', 'closed')
            ->get()
            ->sortBy(fn (Investor $i) => (int) substr((string) $i->investor_code, 1))
            ->values();

        foreach ($investors as $inv) {
            $rows[] = [
                $inv->investor_code,
                $inv->name,
                null, // Capital Due — filled by the user
                null, // Profit Due — filled by the user
                (float) ($inv->dueLedger?->due ?? 0),
                (float) ($inv->profitDueLedger?->due ?? 0),
            ];
        }

        return $rows;
    }

    public function columnWidths(): array
    {
        return ['A' => 14, 'B' => 30, 'C' => 16, 'D' => 16, 'E' => 18, 'F' => 18];
    }

    public function styles(Worksheet $sheet): array
    {
        return [
            1 => [
                'font' => ['bold' => true, 'size' => 11, 'color' => ['rgb' => 'FFFFFF']],
                'fill' => ['fillType' => Fill::FILL_SOLID, 'color' => ['rgb' => '10B981']],
            ],
        ];
    }
}

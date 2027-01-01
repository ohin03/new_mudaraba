# Changelog

## 2027-01-01 — Profit distribution matches the legacy PHP app

The Laravel profit distribution no longer uses the Excel-derived 8-phase
engine with retained earnings. It now reproduces the legacy PHP app's
`SectorProfit::CreateData()` exactly, and the Investor Profit page is the
legacy **Profit Disbursement** report.

**Engine changes** (`ProfitCalculatorService`):
- Investment basis is each investor's **net investment up to the month**
  (signed `investment_transactions` with `transaction_month <= M`) — no
  longer the current due-ledger balance.
- Denominator is the sum over **eligible investors only**; every eligible
  investor gets a row (zero-investment rows are all zeros).
- `Profit as per deed %` (h) and `Advance Paid` (i) are rounded to **whole
  taka** (PHP `round()`, half away from zero); `Disbursement Profit` (e) and
  `Actual Profit` (f) are computed from full-precision intermediates.
- `M/Y profit = b − Σ h`.
- Ledgers: investor profit due += Advance Paid, sector profit due +=
  Adv. Profit, M/Y director due += M/Y; a monthly row is written for every
  investor and sector of the month (even 0).

**Retained earnings removed** — service, models, tables
(`retained_earnings`, `retained_earnings_distributions`), columns
(`retained_earnings_credit`, `net_settlement`, `total_investor_retained`,
`my_profit_ratio`), UI cards/columns, exports, seeders and docs (see
migration `2027_01_01_000001_remove_retained_earnings`).

**Report pages** — Investor Profit page is the legacy Profit Disbursement
report: Sl | Investor (with Inv (c) + Inv Ratio (d)) | Disbursement Profit |
Actual Profit | Deed % | Profit as per deed % | Advance Paid, totals row, and
the `*** Receivable From Investors ***` / `*** Payable To Investors ***`
block computed from the month's sector profit rows.

**Tests** — new `tests/Feature/LegacyProfitParityTest.php` reproduces the
legacy database dump's numbers (7 tests: November + December rows, whole-taka
rounding, till-month investment, zero-investment rows, ledger accumulation,
identities, page props).

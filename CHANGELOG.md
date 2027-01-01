# Changelog

## 2027-01-01 — Recovery command `mudaraba:restore-business-data`

The inverse of `mudaraba:reset-business-data` — non-destructive recovery of
business data (investors, sectors, directors, transactions, opening balances,
ledgers, monthly profits, adjustments, audit trail) after a reset or an
accidental wipe. Existing users, employees, menus and permissions are never
modified or deleted.

Two sources:

- **A pg_dump backup** (custom format — e.g. the pre-reset dump
  `reset-production.sh` keeps in `/root/mudaraba-backups/` or the reset
  command's own copy in `storage/app/private/backups/`):
  `php artisan mudaraba:restore-business-data <dump>`. The dump is restored
  into a scratch database and migrated forward to the current schema first,
  so backups from older schemas (with retained earnings) restore cleanly.
  `--with-users` additionally restores users/employees that are missing —
  e.g. after `migrate:fresh` wiped logins — with their original password
  hashes; existing logins are never overwritten.
- **The repo's January 2026 opening state** (no dump available, works on
  SQLite too): `--january` creates the 158 real investors, 16 sectors, M/Y
  director, transaction-backed opening balances and the finalized January
  profit rows — insert-missing only.

Safety rails: takes its own pre-restore safety backup and refuses without
one (`--skip-backup` to override), refuses non-empty business tables unless
`--force` (audit history never blocks), `--dry-run` inspects only, restores
write a `restore_business_data` audit entry with before/after counts, and
the E0001 login is verified/created at the end. **Sidebar repair** — the
menu tree (`menus` table) is seeded in both modes when it is empty (after
a wipe the sidebar renders only the hardcoded Dashboard item). Tests:
`tests/Feature/RestoreBusinessDataTest.php` (10 tests incl. real login after
restore, id-preserving copy from a scratch connection, original password
hash recovery, full sidebar menu tree). Suite: 63 passing.

## 2027-01-01 — Login repair command `mudaraba:ensure-superadmin`

Non-destructive recovery for the "Invalid username or password" case:
reports the user's login-relevant state (status/role/soft-delete), creates the
superadmin if the users table was wiped, and — only with explicit flags —
fixes a non-`Active` status (`--activate`), resets a forgotten password
(`--password=`), restores a soft-deleted user (`--restore`), or reports only
(`--dry-run`). Business data is never touched. See USAGE_GUIDE troubleshooting.
Tests: `tests/Feature/EnsureSuperadminTest.php` (7 tests incl. real login via
the route after repair). Suite: 53 passing.

## 2027-01-01 — Parity restored on main + transaction-backed opening balances

`main` briefly lost the legacy-parity profit distribution (a PR merge resolved
toward the pre-parity tree); it is restored by merging `5302fc85` back in.

- **Opening balances now create investment transactions** (`OpeningBalanceService`):
  saving investor capital manually or via Excel import reconciles the ledger
  to a balancing `add`/`withdraw` transaction dated to the investor's profit
  start month — the distribution engine reads transactions up to the month
  (legacy rule), so ledger-only capital would otherwise finalize as zero.
- **Finalize stops gracefully** when total investment is zero: `/profit/sector`
  now redirects with the actionable message instead of a 500; nothing is saved.
- **New command** `mudaraba:backfill-opening-transactions` (`--dry-run`,
  `--month=`) repairs existing ledger-only balances; it skips any investor
  that already has transactions and is safe to re-run.
- Tests: `tests/Feature/OpeningBalanceCapitalTest.php` (8 tests: reconcile,
  idempotency, delta transactions, import, graceful finalize failure,
  finalize-after-opening-balance, backfill, dry-run). Suite: 46 passing.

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

---
name: mudaraba-month-close
description: Verify, finalize, lock, unlock, or reset a profit month in the Mudaraba repo — the safe way. Encodes the month lifecycle (open → finalized → locked on monthly_profit_summary.status), the 8-phase engine as implemented in the profit services, every balancing identity and rounding rule that must hold, and the known weak points (rollback-before-transaction, unaudited bulk inserts, lock not re-checked on store). Use this skill whenever the user mentions month close, finalize, lock, unlock, month reset, month-end, profit calculation, retained earnings, advance adjustments, due ledgers, "For Sajid" numbers, or asks whether a month's numbers are right / safe to lock / why a number looks wrong — even vaguely ("check the mudaraba numbers before I lock"). Verification runs read-only and produces a sign-off report; finalize/lock/reset are user-gated destructive-adjacent actions that always require confirmation and a fresh DB backup first.
---

# Mudaraba month lifecycle & verification

A finalized month is a money promise to investors. The engine is mostly correct, but it has known weak spots (below) and nothing re-checks its arithmetic — so this skill's core job is **independent recomputation and identity checking before anything is locked**. All verification is read-only. State-changing actions (finalize, lock, unlock, reset) need explicit user confirmation AND a fresh database backup first (see `mudaraba-deploy` Mode D).

## The lifecycle (ground truth)

State lives on `monthly_profit_summary.status` (`open|finalized|locked`; a missing row = open). Sector rows have their own `draft|finalized`.

| Action | Where | Writes |
|---|---|---|
| Finalize | `SectorProfitController::store` with `finalize=1`, or `AutoCalcController::upload` | sector rows → finalized; engine `calculate()` upserts summary `status='finalized'` + all totals |
| Lock | `MonthStatusController::lock` (superadmin middleware) | `status='locked'`, `locked_by/locked_at` |
| Unlock | `MonthStatusController::unlock` (superadmin) | back to `finalized`, clears lock fields |
| Reset | `MonthResetController::destroy` (superadmin, DELETE, needs `confirm_text === "DELETE {Month YYYY}"`) | rollback ledger deltas, delete details/summary/RE, sector profits back to draft |

**Lock is leaky — verify around it:** the UI's `canEdit` respects the lock, but `SectorProfitController::store` does NOT re-check lock status, and AutoCalc upload, investment transactions, and profit adjustments ignore it entirely. A locked month can still be mutated through those paths. When asked about a locked month, check its `updated_at`/details for post-lock writes.

**Month Close checklist** (`MonthStatusController::index`, 4 required before lock): sectors entered ≥ active sectors; sectors finalized = entered; `investor_monthly_profit_details` count > 0; a `retained_earnings` row exists.

**Excel export happens BEFORE lock** (USAGE_GUIDE step 7) — if the user wants to lock, remind them the "For Sajid" export should already exist for that month.

## The 8 phases (as implemented — verify against THIS, not the docs)

Engine: `ProfitCalculatorService::calculate()`, Phases 5–7 in `RetainedEarningsService::allocate()`.

1. **Totals:** Z2 = Σ `monthly_sector_profit.estimated_profit`, X2 = Σ `actual_profit` (per month) → summary totals; Y2 = Z2 − X2.
2. **Ratio & share:** D181 = Σ `investor_due_ledger.due` over active investors whose window covers the month (`start_profit_month <= M <= end_profit_month`, NULLs pass, due ≤ 0 skipped); `investment_ratio = due/D181`; `primary_profit_share = ratio × Z2`; `actual_profit_at_full = ratio × X2`.
3. **Tier:** `actual_profit_due = actual_profit_at_full × deed_ratio/100` (deed_ratio is a per-investor value 1–100, default 100 — the old fixed {100, 80, 60} tiers were replaced by a drag slider in `2026_12_28_000001_widen_investors_deed_ratio`).
4. **Advance diff:** `advance_difference = primary_profit_share − actual_profit_due`.
5. **RE allocation:** RE row (total AI3, defaults 200000 / 71% / 29%); AJ4 = round(total × investor_pct/100, 2); per investor `retained_earnings_credit = round(AJ4 × ratio, 2)` → `retained_earnings_distributions` (with batch_uuid).
6. **Net settlement:** `net_settlement = advance_difference − retained_earnings_credit` (positive = investor owes M/Y; negative = M/Y owes investor).
7. **Aggregates:** summary `total_investor_retained` (AJ182) = Σ credits (round 2); `total_investor_advance_diff` (AH182) = Σ diffs (round 2); `total_investor_profit_due` (AG182) = Σ actual_profit_due (**not rounded before write**).
8. **M/Y profit:** `my_profit = X2 − AG182`; `my_profit_ratio = round(my_profit/X2×100, 2)` (0 if X2 ≤ 0).

**Order of operations matters:** Phase 1–4 loops → `LedgerUpdateService::rollback()` (**outside** any transaction) → transaction {delete + bulk-insert details, updateOrInsert summary} → RE allocate (own transaction) → ledger `apply()` (**no** surrounding transaction) → one `reconcile` audit entry.

## The identities (the verification checklist)

Run these as SQL (or recomputation from raw columns — **recompute from stored column values, not PHP intermediates**, since floats round at the DB decimal scale). Tolerance ±0.005 (the audit diff tolerance) unless noted.

Row-level, per `investor_monthly_profit_details` d:
- `advance_difference = primary_profit_share − actual_profit_due`
- `actual_profit_due = actual_profit_at_full × deed_ratio/100`
- `primary_profit_share = investment_ratio × Z2` ; `actual_profit_at_full = investment_ratio × X2`
- `net_settlement = advance_difference − retained_earnings_credit`
- `retained_earnings_credit ≈ AJ4 × investment_ratio` (round 2)
- `investment_ratio ≈ investment / D181` (Σ ratios ≈ 1 only if every active investor had due > 0 — investors with due ≤ 0 are excluded from details but still counted in D181: expect this gap, don't "fix" it)

Summary-level, `monthly_profit_summary` s:
- `total_estimated_profit` / `total_actual_profit` = Σ sector rows; `total_advance_difference = Z2 − X2`
- `total_investor_profit_due = Σ actual_profit_due` ; `total_investor_advance_diff = Σ advance_difference` ; `total_investor_retained = Σ retained_earnings_credit ≈ AJ4`
- `my_profit = total_actual_profit − total_investor_profit_due` (exact identity); `my_profit_ratio = round(my_profit/total_actual×100, 2)`
- `total_mudaraba_investment = Σ investor_due_ledger.due` (active investors in window)
- RE: `AJ4 + AK4 = AI3` (investor + M/Y portion = total)

Ledger continuity (delta-accumulation): for each entity, cumulative `*_due_ledger.due = opening balance + Σ monthly rows`. After one finalize: `investor_profit_monthly_due[inv, m] = advance_difference[inv]`, `sector_profit_monthly_due[sec, m] = estimated − actual[sec]`, `director_monthly_due[my_director, m] = my_profit`. Also `Σ sector variance = Z2 − X2`. Adjustments debit these ledgers (`profit_adjustments`: Fund A = Σinv − Σsec of `fund_a` rows; Fund B = +Σ of `fund_b`; Direct = untracked); deleting an adjustment reverses its delta.

## Rounding rules (a checker must replicate them exactly)

- All float math + `decimal` columns; **no bcmath**. Explicit `round(x,2)` only on: AH182, AJ182, `retained_earnings_credit`, `net_settlement`, distribution amounts, `my_profit_ratio`, and RE's AJ4/AK4. Everything else is written raw (DB scale rounds).
- `investment_ratio` stored at decimal(10,6) — recompute ratios from the stored column, not from re-division, when checking downstream rows.

## Known weak points (report them when relevant; fix only with the user's decision)

- `LedgerUpdateService::rollback()` runs **before** the details/summary transaction — a failure there leaves details present with reversed ledgers (inconsistent state).
- Ledger `apply()` has no surrounding transaction — midway failure = partially updated ledgers.
- Via AutoCalc upload there's **no outer transaction** around the whole flow (UI finalize is atomic; upload is not).
- Bulk detail inserts and summary `updateOrInsert` bypass Eloquent events → **no per-row audit rows and no summary audit**; only the single `reconcile` entry marks a run. RE and raw ledger upserts are unaudited.
- No pessimistic locking anywhere — two simultaneous finalizes can interleave.
- Advance-profit adjustments live in the unified `ProfitAdjustment` table; the `AdvanceProfitAdjustment*` models/tables are **legacy, unwritten** — don't build on them.

## The procedure

**Verification (read-only — the default):**
1. Confirm month, scope, and data source: live DB (SQL/tinker), a dump, or exports the user provides. No DB access here → produce the exact SQL/check script and the sign-off template, and say what data is needed.
2. Recompute all 8 phases independently from raw inputs (`monthly_sector_profit`, `investor_due_ledger` window, `retained_earnings`).
3. Check every identity above; compare recomputed values against stored `monthly_profit_summary` + details within tolerance.
4. Check ledger continuity (cumulative = opening + Σ monthly) and fund balances.
5. Check the lock-leak surface for locked months (post-lock writes via store/upload/adjustments).
6. Produce a **sign-off report**: each check with PASS/FAIL and the actual numbers, discrepancies grouped as rounding-drift vs real error, a verdict ("safe to lock" / "do not lock — reasons"), and recommended owner-side actions. Write nothing to the DB.

**Finalize / Lock / Unlock / Reset (user-gated):**
1. Run the full verification first; show the verdict. Refuse to proceed on failed identities without the user's informed, explicit decision.
2. Require: fresh DB backup (dump) taken now; Excel export exists (pre-lock); confirmation of the action by name; for Reset additionally the typed `DELETE {Month YYYY}` confirmation and a warning that it rolls back ledger deltas and deletes details/RE/summary for the month.
3. Execute via the app's own paths (UI endpoints / artisan tinker calling the same services — never reimplement the math), then re-run verification step 3–5 to confirm the stored numbers, and audit-trail spot check (`audit_logs`: `reconcile`, `lock`/`unlock`, `reset_month` entries present).

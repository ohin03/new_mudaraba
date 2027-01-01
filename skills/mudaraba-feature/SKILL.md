---
name: mudaraba-feature
description: Add a new feature, CRUD screen, model, or API-ish endpoint to the Mudaraba repo exactly the way its existing code does it — the full house chain (migration → model with Auditable/DueManager → permission-guarded route → MenuSeeder → controller → Inertia/React page → types) with every naming convention and trap encoded. Use this skill whenever the user asks to add, build, create, or extend anything in the mudaraba repo — a new page, screen, field, column, model, table, report, menu item, button, or endpoint — even if they say just "add X to mudaraba" with no detail. Also use it when the user asks "how should I add a feature here" or when a change touches routes/web.php, MenuSeeder, or resources/js/Pages. For month-calculation or deployment work use the dedicated skills instead; for small fixes that touch none of the chain files, mudaraba-session is enough.
---

# Mudaraba feature chain (the house way)

This repo is unusually consistent, and that consistency is load-bearing: permissions, menus, routes, and the sidebar are all keyed off the same token, and audit logging is automatic only if you wire the model correctly. Deviating from the chain doesn't just look off — it silently breaks guards or audit trails. Follow the steps in order; each cites the pattern's home in the code so you can imitate a real example.

## The chain, in order

### 1. Migration — `database/migrations/YYYY_MM_DD_HHMMSS_create_x_table.php`
Financial tables carry `created_by`, `updated_by`, `deleted_by` columns plus `softDeletes()` (see the `..._add_updated_by_deleted_by_to_financial_tables.php` migration). Monetary columns follow the existing decimal style — copy an existing money column's definition rather than inventing one.

### 2. Model — `app/Models/X.php`
- `use Auditable, SoftDeletes` traits (+ `DueManager` if it mutates a due ledger — see `SectorInvestment.php`).
- Fillable via the PHP attribute `#[Fillable([...])]` (Laravel 12 style), **not** a `$fillable` property.
- `creator()` → `BelongsTo User::class, 'created_by'`.
- Ledger-backed models implement `dueLedgerConfig(): array` returning `entity_column` + `cumulative_model` + `monthly_model`. Ledger pairs follow `{entity}_due_ledger` (cumulative) + `{entity}_monthly_due` (monthly).

### 3. Route — `routes/web.php`, inside the `Route::middleware('auth')` group
```php
Route::prefix('x')->name('x.')->group(function () {
    Route::get('/', [XController::class, 'index'])->middleware('permission:x.index')->name('index');
    Route::get('/new', [XController::class, 'create'])->middleware('permission:x.new')->name('new');
    // store, show, edit, update, destroy — same pattern
});
```
- The create form route is **`/new`, never `/create`**.
- Kebab-case prefix (`sector-investments.`); implicit model binding by camelCase param (`{investor}`, `{sector}`).
- Superadmin-only routes use the `superadmin` middleware alias instead of a permission token (see month-close lock/unlock, admin, month-reset).

### 4. Menu entry — `database/seeders/MenuSeeder.php`
Idempotent: parent group `Menu::firstOrCreate(['name' => 'X', 'is_parent' => true], ['icon' => 'LucideName', 'sort_order' => N])`, then `$this->createChild($group->id, 'Label', 'x.index', 'IconName', sort)`. **The `menus.route` value IS the permission token.**

> **Critical trap:** the `permission:` middleware **fails open** — an unknown token (no matching `menus.route` row) is *allowed*, not 403. If you add a guarded route but don't seed the menu, the guard is decorative. Re-run MenuSeeder (it's safe/idempotent) as part of the change, and say so in your summary. Non-superadmin grants happen at runtime via Admin → Permissions (`PUT admin/permissions/{user}/{menu}`), not in seeders.

### 5. Controller — `app/Http/Controllers/XController.php`
- `index()`: eager-load with column selects (`with(['sector:id,name', 'creator:id,username'])`), `paginate(20)->withQueryString()->through(fn ($m) => [...])`, return `Inertia::render('X/Index', [...props])`.
- `store()`: validate → `Model::create($validated + ['created_by' => $request->user()->id])` → ledger delta via `$model->updateDue(id, signedAmount, 'Y-m-d')` → `redirect()->back()->with('success', '৳...')`.
- `destroy()`: `$model->rollbackDue(...)` then `$model->delete()` → back with success.
- Complex/batch payloads get a FormRequest in `app/Http/Requests/` (`authorize(): true`); simple CRUD validates inline.
- Gate UI with `'canEdit' => $request->user()?->isSuperadmin() || $request->user()?->canEdit('x.index')` — and when the feature touches month data, `canEdit` must also respect the month lock (`status !== 'locked'`, see MonthStatusController).

### 6. Page — `resources/js/Pages/<Plural>/Index.tsx` (directory must mirror the Inertia render name)
- Wrap in `<AuthenticatedLayout title="X">` with `<Head title="X" />` and `<PageTransition>`; build with the shadcn-style primitives from `@/Components/ui` (Card, Button, Input, Table, Badge…), lucide-react icons, `formatBDT`/`cn` from `@/lib/utils`.
- Match the design-system tokens (`bg-primary-soft`, `text-muted`, `font-num`, `font-display`) — `/design-system` (public route) is the living style guide.
- Forms: `useForm` from `@inertiajs/react`, submit `post(route("x.store"), { preserveScroll: true, onSuccess: () => toast.success(...), onError: () => toast.error(...) })`; toasts via `sonner` (`<Toaster />` is global in `app.tsx`). Zod is only used on the login page — feature pages use HTML validation + Inertia server errors.
- `route()` imported from `ziggy-js` per file. Pagination rendered manually from `links` with `dangerouslySetInnerHTML`.
- Types: inline `interface Props` in the page file (`resources/js/types/index.d.ts` is only a stub — there is no central registry).

### 7. Audit logging — usually zero extra code
The `Auditable` trait (`app/Traits/Auditable.php`) auto-logs created/updating/updated/deleting/deleted and stamps `updated_by`/`deleted_by`. Plain CRUD needs **no** controller audit code — just get the trait on the model. Manual `AuditService::log(action: ..., model: ..., before: ..., after: ...)` (with the `ACTION_*` constants) is only for non-Eloquent events, and belongs **inside the same `DB::transaction` as the mutation it records**. Never wrap audit calls in try/catch — audit failure is deliberately fatal.

### 8. Transactions & money rules
Add `DB::transaction(fn () => ...)` only when one request writes multiple records/ledgers (see `ProfitAdjustmentController`, `SectorProfitController::store`), placed after validation. `DueManager::updateDue` wraps its own monthly+cumulative upserts. Money moves through the app as `(float)` with dates as `'Y-m-d'` strings — match that; don't introduce a different precision regime unilaterally (that's a user decision, see `mudaraba-session`).

### 9. Tests — part of the change
Create/extend Pest tests under `tests/` (`Tests\` namespace): at minimum the permission gate (signed-out → login; wrong-permission user → 403/redirect) and the happy-path store. Note the repo quirk: `MUDARABA_TESTING=1` disables CSRF in tests (documented in `bootstrap/app.php`) — don't "fix" it.

## Traps that have bitten before

- **Permission fails open** without a seeded menu row (see step 4).
- **`config/navigation.ts` is semi-legacy** — it mirrors the menu tree but the live sidebar renders DB `menus` from the shared Inertia prop. Updating navigation.ts alone changes nothing real.
- Enums go to the front end as `->value` with a `->label()` method (see `app/Enums`).
- Server flash uses the Bengali ৳ symbol; pages either surface `flash` via `usePage().props` or duplicate as client toasts — both patterns exist, copy the nearest example.

## Verify & close

`npm run lint` (tsc) and a real `npm run build` in every case; on a PHP-capable machine add Pest + Larastan over new services + Pint. State plainly what ran. Then hand the owner the post-deploy steps: pull, `php artisan migrate --force`, re-run MenuSeeder if menus changed, hard-refresh (assets are committed — `public/build`). Close per `mudaraba-session` Phase 4.

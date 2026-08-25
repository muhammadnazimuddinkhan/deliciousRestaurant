# Quickstart: 005-edit-order-pos

Run, verify, and manually QA the "edit existing order in current sale screen" feature.

## Prerequisites

```powershell
npm install          # also runs prisma generate
```

No database migration is needed — schema stays at v3 (feature 004). An existing `app.db` with seeded users/menu works as-is.

## Run the app

```powershell
npm run dev
```

Sign in as a CASHIER (e.g., the seeded cashier account). Discounts require MANAGER/ADMIN.

## Automated tests

```powershell
npx vitest run                                   # unit + integration only, fast loop
npx vitest run tests/unit/pos-edit-session.test.ts
npx vitest run tests/integration/order-edit-session.test.ts
npx playwright test tests/e2e/pos-edit-existing-order.e2e.spec.ts   # feature E2E
npm test                                         # full gate: vitest + all Playwright
npm run lint                                     # eslint + prettier — must stay clean
```

Expected new/changed specs:

- `tests/unit/pos-edit-session.test.ts` — snapshot/diff/isDirty helpers (new).
- `tests/integration/order-edit-session.test.ts` — load → mutate → discard restores stored order; Done preserves identity (new).
- `tests/e2e/pos-edit-existing-order.e2e.spec.ts` — acceptance journey (new).
- `tests/e2e/orders-page.e2e.spec.ts` — updated in lockstep: opening an editable order now lands in POS instead of the modal.

## Manual QA — acceptance journey (mirrors spec AC)

1. **Seed an order**: POS tab → tap 1× Burger + 2× Fries → set customer "Ali", table "T4" (edit session inputs) or confirm. Note the order number (this is your "#1500").
2. **Orders → search** that number in the search box.
3. **Open/Edit** on the order card → **expect**: no window/modal; app switches to POS tab; cart shows exactly the order's items/quantities/totals; banner reads **Editing order #N**; customer/table fields pre-filled.
4. **Modify**: add a drink, decrease fries to 1, update table to "T7" (MANAGER: apply a discount too) → totals update after each action.
5. **Save/Done** → cart returns to clean "New sale".
6. **Orders → search again** → same order number shows updated items/table/discount; **total order count unchanged** (no duplicate).
7. **Discard check**: reopen the order, remove an item, then **Discard changes** → confirm prompt → clean state; re-search: removed item is back — stored order identical to before the edit.
8. **Cancel check**: reopen, **Cancel order** → confirmation prompt → accept → Orders list shows CANCELLED for the same number within ~2 s; history intact.
9. **Payment check**: create a fresh order, reopen it via Open/Edit, add an item, **Pay Cash** → change calculated, receipt shows same order number, POS resets; Orders shows PAID once.
10. **Regression sweep**: brand-new DRAFT flow (tap item → Clear/Discard/Confirm/Pay) behaves exactly as before; finalized orders from Orders open read-only modal; KITCHEN role still sees Orders without POS.

## Edge cases to spot-check

- Two windows can't share one DB session here — simulate concurrency by editing the same order from a second login _after_ loading it in the first: first window's next mutation shows "Order was modified elsewhere" with Reload option.
- Order paid elsewhere mid-edit → next edit action reports it can no longer be edited; Discard exits cleanly.
- Save failure simulation (stop server via devtools pause) → error alert appears, edits remain on screen.

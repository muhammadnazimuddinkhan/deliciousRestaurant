# Quickstart: Orders Management Page & Kitchen UI Removal — 004-orders-management

**Date**: 2026-08-25

## Prerequisites

- Node.js 20 LTS, npm (dependencies already installed; `postinstall` runs `prisma generate`)
- Windows 10/11 desktop (Electron app)

## Run the app (dev)

```powershell
npm run dev
```

Launches Vite on `127.0.0.1:5173` + Electron pointed at it. First run bootstraps the database via the versioned-DDL service; an existing v2 database upgrades to v3 in place on next launch (two `ALTER TABLE Order ADD COLUMN` steps) — no manual migration command is used in this repo.

## Build & production smoke

```powershell
npm run build     # tsc -p tsconfig.electron.json && vite build
npm start         # electron . against dist-electron/ + dist/
```

## Tests

```powershell
npx vitest run                       # unit + integration only (fast loop)
npx playwright test                  # full E2E (launches Electron)
npm test                             # both suites
npm run lint                         # eslint . --ext .ts,.tsx && prettier --check .
```

Key suites for this feature:

| Suite                                      | Covers                                                         |
| ------------------------------------------ | -------------------------------------------------------------- |
| `tests/unit/order-status.test.ts`          | bucket mapping totals over all statuses, day range, search     |
| `tests/integration/order-day-list.test.ts` | day scoping, all-status inclusion, payload shape               |
| `tests/integration/order-editing.test.ts`  | editing matrix, setQuantity recompute, stale guard, audit rows |
| `tests/integration/orders.test.ts`         | lifecycle guards (lockstep-updated: confirmed-unpaid editable) |
| `tests/e2e/shell-launch.e2e.spec.ts`       | nav lists show **Orders**, never Kitchen (lockstep-updated)    |
| `tests/e2e/orders-page.e2e.spec.ts`        | full queue/search/details/edit/cancel/read-only journey        |

## Manual QA script (counter-realistic, ~10 min)

1. **Sidebar**: sign in as ADMIN → nav shows _Orders_, no _Kitchen_. Sign in as a KITCHEN-role user → lands on Orders.
2. **POS copy**: open POS → confirm button reads "Confirm order"; toolbar has an **Orders** button.
3. **Queue & summary**: create 4 orders (leave as draft / confirm / pay cash / cancel one via Orders page) → summary shows Total 4 with correct per-bucket counts; badges show exact stored statuses (`PAID` order sits in Completed).
4. **Live updates**: with Orders page open on a second window (same machine), confirm a draft there → within ~2 s the first window's counts/cards update without interaction.
5. **Search**: create orders with customer "Ali" (table "T4") and one without any → typing `#<id>`, `ali`, `T4` filters correctly (case-insensitive); garbage input shows the empty state; clearing restores all.
6. **Details**: click the paid order → modal shows number, date/time, items with unit prices and quantities, subtotal/discount/tax/total, payment rows, status; **no edit controls** (read-only), no cancel.
7. **Edit from POS**: POS → Orders → pick the confirmed order ("2 Biryanis + 1 Cold Drink") → set Biryani qty to 1, add another Cold Drink → totals update after each change → Save → reopen: same order number now holds 1 Biryani + 2 Cold Drinks; Reports → sales figures reflect the corrected total once paid.
8. **Cancel preserved**: cancelled order still listed today with Cancelled badge; details show original items/amounts untouched.
9. **Kitchen staff flow**: as KITCHEN user, advance the confirmed order QUEUED→PREPARING→READY→SERVED→COMPLETED from the Orders page card controls → Completed count increments; Dashboard "In kitchen" card still works.
10. **Regression sweep**: take one fresh sale end-to-end (add items → discount as manager → pay cash → receipt preview prints copies) — behavior identical to before this feature.

## Troubleshooting

- **"Order was modified elsewhere"** during save → expected concurrency guard; reload the order and reapply changes.
- **New columns missing** on an old dev database → delete the dev `app.db` or verify `db-init.service.ts` ran with `SCHEMA_VERSION = 3`; upgrade path applies only when the marker row exists at version < 3.
- **Playwright nav assertions fail** → ensure `shell-launch.e2e.spec.ts` lockstep edits are present (Kitchen→Orders); stale `dist-electron` build can also serve old markup — rerun `npm run build`.

# Quickstart: POS UI/UX Redesign — PKR & Dual-Copy Receipts

**Date**: 2026-08-24 | **Feature**: 003-pos-ui-redesign

## Prerequisites

- Node.js 20 LTS, npm 10+; Windows 10/11
- A Windows printer installed (any) to exercise the print dialog path; physical receipt paper optional for manual QA

## Setup & Run

```powershell
npm install
npm run dev        # Vite + Electron with redesigned shell
```

## Quality Gates (one command each)

```powershell
npm test           # vitest unit/integration + playwright e2e (existing suites must pass unchanged)
npm run lint       # eslint + prettier
npm run build      # tsc electron + vite production bundle
```

## Manual QA Scenarios (map to spec user stories)

1. **US1 POS / PKR**: sign in as cashier → POS shows category chips, item cards priced `Rs. X`; search filters instantly; add 3 items across 2 categories; step quantities ±; totals panel shows Subtotal/Discount/Tax/Total all `Rs.`-prefixed; unavailable item visibly disabled; Clear order asks confirmation. **Scan the screen: zero `$` symbols.**
2. **US2 Checkout**: Pay Cash → modal shows order number, lines, `Rs.` totals; tendered `Rs. 1,500` on a `Rs. 1,430` total shows Change `Rs. 70` before confirming; confirm records payment (values match legacy behavior). Card path completes without tendered/change fields.
3. **US3 Receipts**: after payment, preview opens ≤ 2 s showing **CASHIER COPY** banner and full field set in `Rs.`; switch to **CUSTOMER COPY** (same figures); Print Both Copies → two jobs submitted cashier-first (dialog appears twice unless silent configured); unplug printer → per-copy error toast, sale still recorded, Close/Skip resets POS cleanly.
4. **US4 Shell**: sign in as each role (ADMIN/MANAGER/CASHIER/KITCHEN/INVENTORY) → sidebar shows only permitted modules, active item highlights; top bar shows restaurant identity, user+role, status dot; Sign out returns to login.
5. **US5 Dashboard** (manager): with known seed orders → Today's Sales/Orders/AOV cards match those numbers in `Rs.`; drawer card matches open/closed + expected cash; pending kitchen count and low-stock list match reality; no fabricated values anywhere.
6. **US6 Kitchen**: confirm an order with notes → ticket shows New badge, elapsed time, items/qty, notes; advance through Preparing→Ready→Completed with one click each; board refreshes ~5 s without flicker.
7. **US7 Management**: menu add/edit/deactivate with confirmations (`Rs.` prices); inventory adjust-with-reason updates ledger + LOW/OUT badges; drawer close variance shown `Rs.` and audited; reports date-range figures unchanged vs pre-redesign run; users create/deactivate works (admin); System screen edits Restaurant Profile → new receipts show configured name/address/footer.

## Keyboard Spot-Checks

- `/` focuses POS search; Tab order reaches item cards → cart steppers → pay actions without mouse; Escape closes preview (with guard when required).

## Exit Criteria

All quality gates green; scenarios 1–7 pass at 1366×768; automated scan over renderer sources finds no `$`/`USD`/`EUR`/`GBP` in user-facing strings; existing test files' business assertions untouched.

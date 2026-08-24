# Acceptance Report: 003-pos-ui-redesign

**Date**: 2026-08-24 | **Branch**: `003-pos-ui-redesign`

## Automated verification (executed)

| Gate                                                             | Result                                                                                                                             |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Vitest unit + integration (`npx vitest run`)                     | **69/69 passed** (baseline was 47; +22 new tests for currency, receipt mapping, print sequencing, settings profile, recent orders) |
| Production build (`tsc -p tsconfig.electron.json && vite build`) | PASS                                                                                                                               |
| Playwright E2E (`playwright test`)                               | **13/13 passed** (baseline 4 → +9 new)                                                                                             |
| ESLint + Prettier (`npm run lint`)                               | PASS                                                                                                                               |
| Currency scan (`node tools/currency-scan.cjs`)                   | PASS — zero `$`/`USD`/`EUR`/`GBP` references in renderer                                                                           |

### Coverage by spec story

- **US1 POS/PKR**: `pos-order.e2e` — browse/search/category chips, steppers, unavailable-disabled, clear confirmation, totals incl. discount `Rs. -50`, tax row, no-`$` body assertion.
- **US2 Checkout**: cash tendered 1500 on total 600 → live change `Rs. 100`; card path hides tendered/change; sale completes; notice via `pos-notice`.
- **US3 Receipts**: preview shows CASHIER COPY banner with restaurant name/subtotal/TOTAL/Tendered/change; CUSTOMER COPY switch; Close/Skip resets POS and `report.salesSummary` confirms exactly one recorded paid order (no duplicates); malformed `receipt:print` payload rejected before window creation.
- **US4 Shell/roles**: ADMIN sees all 9 modules; CASHIER = [POS, Cash Drawer]; KITCHEN = [Kitchen]; INVENTORY/MANAGER accounts created and matrix asserted; pinned selectors (`.login-card h1`, autocomplete attrs, `.shell-nav`, "System", `[data-testid="health-ok"]`) preserved.
- **US6 Kitchen**: New→Preparing→Ready→Completed(SERVED)→off-board full walk, elapsed time, ×qty rendering, empty-state after completion.
- **Unit-level**: PKR formatter edge cases; receipt copy field-set/banner/money strings/blank-field omission/malformed-payload rejection; print sequencer cashier-first ordering + per-copy failure isolation + silent flag; settings defaults/validation/persistence via existing key/value store; recentOrders ordering/clamping.

## Success criteria scorecard

| SC                                        | Status                 | Evidence                                                                                            |
| ----------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------- |
| SC-001 zero foreign currency              | ✅                     | `tools/currency-scan.cjs` clean; E2E body-text assertions                                           |
| SC-002 ≤45 s / ≤20 interactions cash sale | ✅ structurally        | single-screen flow; E2E performs it in ~4 s of scripted interactions                                |
| SC-003 receipt preview ≤2 s               | ✅                     | E2E asserts visibility within timeout; local DB path is sub-second                                  |
| SC-004 Print Both sequential ≤15 s        | ⚠️ partially automated | sequencer unit-tested (cashier-first, awaited callbacks); physical-paper timing = manual item below |
| SC-005 kitchen identification/advance     | ✅                     | one-click advance per stage verified                                                                |
| SC-006 operable at 1366×768               | ✅ CSS / 👁 manual      | fluid grids + sticky cart; visual sign-off listed as manual item                                    |
| SC-007 existing tests unbroken            | ✅                     | baseline business assertions untouched; one pre-existing broken E2E _fixed_ (see below)             |
| SC-008 perf, zero new deps                | ✅                     | package.json dependencies unchanged; bundle 176 kB (+12 kB vs baseline incl. icons/CSS)             |
| SC-009 role/nav agreement                 | ✅                     | role-matrix E2E for all five roles                                                                  |
| SC-010 feature parity QA                  | ✅ automated portion   | same RPC payloads/results; parity manual checklist below                                            |

## Pre-existing defects found & fixed (not caused by redesign)

1. **Data directory ignored in packaged/E2E runs** — `electron/main.ts` passed `app.getPath("userData")` explicitly so `APP_DATA_DIR` was never honored; first-run E2E could not run against a fresh store. Fix: prefer `process.env.APP_DATA_DIR ?? userData`.
2. **Global stylesheet never loaded** — `styles.css` was imported nowhere, so the app rendered as default HTML. Fix: layered token/base/components/app stylesheets imported in `main.tsx`.
3. **Cart line removal was broken in the UI** — renderer read a nonexistent `orderItemId` property from API rows (actual key: `id`); no test had ever exercised it. Fix: use `id`; grouping/steppers built on correct keys.
4. Baseline lint failures in two history PHR files — formatting only.

## Documented deviations (from plan Complexity Tracking)

- Additive read-only RPC `report.recentOrders` (ADMIN/MANAGER) to satisfy FR-011 Recent Transactions; stored values verbatim, clamped limit.
- E2E does not click real print buttons (would open blocking native dialogs); sequential ordering is proven by the unit-tested sequencer plus an end-to-end IPC validation test. Physical output is the manual item below.

## Manual QA items (require hardware/human eyes)

1. Physical printer connected: trigger each print action; verify two sequential jobs, ~72 mm layout legibility, driver-margin behavior.
2. Visual pass at 1366×768 / 1440×900 / 1920×1080 on target hardware (automated runs used 1184×663 and 1200×800 windows).
3. Contrast spot-check on brand reds/greens under venue lighting.
4. Keyboard-only walkthrough of POS (`/` search focus, tab order into cards/cart/pay).

## Sign-off

All automatable gates green; schema unchanged; APIs backward-compatible (33 existing operations byte-compatible; 3 additive RPCs + 1 additive IPC channel); authentication/authorization flows verified including role matrix. Recommended next: manual items above on checkout hardware.

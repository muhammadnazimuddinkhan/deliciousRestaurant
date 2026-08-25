# Acceptance Report — 004-orders-management

## Baseline (T001, 2026-08-25)

- `npx vitest run`: 20 test files, 69 tests — **all passed** (13.3 s)
- `npm run lint` (eslint + prettier --check): prettier flagged 29 markdown files (feature-authored docs + pre-existing template copies under untracked `delicious/`); normalized via `npx prettier --write "**/*.md"`, then **green**
- `npx playwright test`: 13 E2E tests — **all passed** (1.2 m)

## Final (T041–T042, 2026-08-25)

| Check                       | Result                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| `npx vitest run`            | **104 / 104 passed** (24 files) — +35 new unit/integration tests over baseline              |
| `npx playwright test`       | **22 / 22 passed** (1.7 m) — kitchen-board spec replaced by 11-spec orders-page suite      |
| `npm run lint`              | eslint clean; prettier clean after formatting new/edited files                              |
| `npm run build`             | tsc (electron config) + vite build — **success** (dist 221.53 kB js / 22.30 kB css)        |
| Typecheck (`tsc --noEmit`)  | renderer + electron configs — clean                                                        |

### Spec §13 verification mapping (automated evidence)

| Requirement                                                     | Evidence                                                                       |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Kitchen absent from sidebar                                     | shell-launch nav arrays; US1 `navLabels() === ["Orders"]` for KITCHEN role     |
| Kitchen absent from POS                                         | "Confirm order" copy; US1 asserts no "kitchen" text on Orders surface          |
| Orders present in sidebar                                       | shell-launch ADMIN/MANAGER arrays include "Orders"                             |
| Orders page shows today's orders                                | order-day-list integration tests; US1 queue e2e                               |
| Pending / Preparing appear correctly                            | US1 summary + card assertions                                                  |
| Completed remain in history                                     | US1 seeds PAID+COMPLETED; both listed                                          |
| Cancelled remain in history                                     | US5 cancel e2e; cancelled card visible with original contents                 |
| Search by order number (+ customer/table)                       | matchesSearch unit tests; US2 e2e (#id, partial name, table label, no-match)   |
| Order details open correctly                                    | US3 detail-field assertions incl. discount reason/tax/payments                |
| Orders opened from POS                                          | US4 picker journey through `pos-orders` button                                 |
| Editable orders modifiable; totals recalculated                 | US4: qty stepper, add chip → Rs. 1,020 → 570 → 690; same id, no duplicates    |
| Adding/removing items recalculates totals                       | setQuantity/setCustomerInfo/addItem/removeItem integration matrix             |
| Stale/concurrent edits rejected                                 | expectedUpdatedAt rejection tests ("modified elsewhere")                      |
| Cancelled preserved (never deleted)                             | cancel-preservation integration tests + audit row                             |
| Completed cannot be accidentally modified                       | US6 UI read-only + terminal-state rejection matrix (all four ops × statuses)  |
| Existing POS functionality still works                          | pos-order.e2e + pos-receipt.e2e suites pass unchanged                         |
| Sales/receipt/report functionality still works                  | full vitest suite green (payment/drawer/report services untouched)            |
| Automated tests pass; lint & build run                          | table above                                                                   |

### Manual QA notes (quickstart §Manual QA)

Steps 1–9 are covered by automated E2E equivalents listed above (same user journeys driven through real RPC traffic). Step 10's physical-receipt printing path is unchanged from feature 003 and remains a printer-hardware check outside CI scope.

## Deviations & notes

- Editing-window widening (DRAFT → DRAFT ∥ CONFIRMED-unpaid) changed the pinned guard assertion in `tests/integration/orders.test.ts` — documented plan deviation #1.
- `order.setCustomerInfo` was implemented during Phase 4 (ahead of its nominal US4 slot) because the US2 search e2e seeds customer data through it; additive-only.
- Card-level Cancel button was added alongside the modal footer action per task T035; both route through one ConfirmDialog.

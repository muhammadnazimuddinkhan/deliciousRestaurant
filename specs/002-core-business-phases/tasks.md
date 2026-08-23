# Tasks: Core Business Phases

Format: [ID] [P?] [Story?] Description

## Phase A: Schema & Auth foundation

- [x] T101 Extend prisma schema to v2 (all business models) and regenerate client
- [x] T102 Upgrade ensureSchema DDL + schemaVersion migration logic
- [x] T103 Implement money helpers (cents math, half-up rounding, bps tax)
- [x] T104 Implement auth lib: scrypt hash/verify, token sessions, role guard
- [x] T105 Implement user.service (create/list/toggle, first-admin bootstrap) + audit.service

## Phase B: P2 Menu

- [x] T106 menu.service CRUD + validation guards
- [x] T107 Menu integration tests (dup names, price>0, deactivate-with-items rule)

## Phase C: P4 Inventory (before POS deductions)

- [x] T108 inventory.service (items, adjustments w/ ledger rows, low-stock query, applyRecipeDeduction transactional, reversal)
- [x] T109 Inventory tests (ledger written, negative blocked atomically, reversal restores)

## Phase D: P3+P5 Orders/Payments/Drawer/Kitchen

- [ ] T110 order.service lifecycle (create/addItems/recomputeTotals/confirm/cancel) kitchen transition map
- [ ] T111 payment.service (payOrder multi-tender, change, PARTIALLY_PAID, refundOrder w/ stock reversal) + drawer.service (open/close/variance/close-day)
- [ ] T112 Order/payment/kitchen/drawer tests (totals rounding, guards, double-pay reject, insufficient-stock atomic rollback, variance math, transition matrix)

## Phase E: P7 Reports + P8 security wiring

- [ ] T113 report.service aggregates (sales/top-items/category/payment-mix/cash-summary/refunds)
- [ ] T114 Report tests on seeded dataset (exact numbers)
- [ ] T115 Auth tests (hash roundtrip, wrong password, guard matrix, audit row written)

## Phase F: Transport + UI

- [ ] T116 rpc registry + manifest + express auth routes + main/preload update
- [ ] T117 Renderer rewrite: login/setup gate, tabs (POS, Kitchen, Menu, Inventory, Users, Reports, Drawer, Settings)
- [ ] T118 Build+lint fix cycle until clean; extend e2e smoke to login->pos->pay cash flow

## Phase G: Harden/Package/Accept

- [ ] T119 backup.service + test; troubleshooting docs update
- [x] T120 Full npm test regression green
- [x] T121 electron-builder NSIS dist artifact
- [x] T122 Acceptance report (section 53 format) + PHR

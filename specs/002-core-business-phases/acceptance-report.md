# PHASE: 2-8 Core Business + 9 Hardening + 10 Packaging (+11 Acceptance)

STATUS: PASSED - CLEAN-MACHINE INSTALLER VERIFICATION

## Clean-Machine Verification Record (Windows Sandbox, 2026-08-23)

Verified by user on a clean Windows Sandbox instance using `Delicious Restaurant Setup 0.1.0.exe`:

- Installer completes successfully
- Application launches successfully
- Previous main-process JavaScript error (`Cannot find module '.prisma/client/default'`): GONE
- Previous data-directory startup error (`Application data location is not configured.`): GONE
- Application reaches the usable interface

Remediations accepted into this result:

1. Packaging: `asar:false` + `afterPack` hook shipping generated `.prisma/client` incl. native query engine (`scripts/after-pack-prisma.js`)
2. Production wiring: `resolveDataDir(app.getPath("userData"))` in both `electron/main.ts` call sites; `productName` added so userData is `%APPDATA%\Delicious Restaurant`

Out-of-scope note: current UI is visually basic; UI/UX improvement is deferred to a separate future scope and explicitly excluded from this acceptance result.

## Current Acceptance Status (2026-08-23)

- Automated verification: PASS
- Tests: PASS (47 Vitest + 4 Playwright Electron)
- Build: PASS
- Installer: Delicious Restaurant Setup 0.1.0.exe
- Clean Windows 10/11 installation test: PASS (Windows Sandbox - see verification record above)
- Phase 11: FINAL ACCEPTANCE COMPLETE

Both startup defects root-caused and remediated (ADR-pending packaging config + data-dir wiring); clean-machine re-test passed all criteria.

Implemented:

- P2 Menu: categories/items CRUD, cent pricing, availability toggles, used-item deactivate rule
- P3 POS: draft->confirm->pay lifecycle; server-side totals; manager-gated discounts; bps tax with half-up rounding; kitchen queue entry on confirm
- P4 Inventory: auditable StockMovement ledger (reason/type/ref/user), low-stock flags, recipe links, transactional sale deductions w/ negative-stock prevention, refund reversal movements
- P5 Payments/Cash: multi-tender (cash/card recorded), change calc, partial payments, manager-only refunds w/ audit, drawer sessions (open/expected/close/variance), duplicate-open guard
- P6 Kitchen: enforced QUEUED->PREPARING->READY->SERVED->COMPLETED matrix + live board
- P7 Reports: sales summary, top items, category mix, payment mix, cancellations/refunds - exact aggregates
- P8 Users/Security: scrypt+salt hashing, timing-safe verify, token sessions (12h), five roles, RPC-level role guards, first-admin setup gate (no default creds), audit events
- P9: VACUUM INTO backups + listing; regression expanded
- P10: electron-builder NSIS installer artifact (77.8 MB) built via pinned v24.13.3 + winCodeSign cache seed workaround
- P11: this report

Files Changed:

- prisma/schema.prisma (v2: 11 new models); server/services/{menu,inventory,order,payment,drawer,report,user,audit,backup}.service.ts
- server/lib/{auth,money}.ts; server/rpc/index.ts (36-op registry+manifest); electron/main.ts+preload.ts (rpc bridge)
- src/renderer/** (auth gate, POS, Kitchen, MenuAdmin, InventoryView, DrawerView, ReportsView, UsersAdmin, styles)
- tests: helpers/db.ts + menu/inventory/orders/payments/reports/backup integration suites + auth unit suite + updated e2e
- package.json scripts(dist)+author; electron-builder.yml(electronDist pin)

Database Changes:

- Schema v2 via idempotent DDL upgrade path (AppInitMarker.schemaVersion=2). Fresh installs and v1 upgrades both covered by ensureSchema. No destructive migrations.

API Changes:

- IPC RPC surface documented via registry manifest (36 operations with role metadata). /health unchanged.

Frontend Changes:

- Full tabbed operator UI with auth gate and role-based tab visibility.

Tests:

- Vitest: 15 files, 47 tests PASS (incl. exact-aggregate report assertions, stock rollback atomicity, transition matrix, variance math, permission denials)
- Playwright Electron: 4 PASS (setup gate -> shell -> operational health; resize/close clean exit)

Lint: PASS (eslint+prettier clean)
Build: PASS (tsc + vite; NSIS artifact emitted)

Manual Verification:

- Automated e2e launches the real app, creates first admin, reaches operational status (substitutes for manual smoke on this machine)

Known Issues:

- Card payments are recorded manually (no gateway) - per approved scope
- Session store is in-memory (sign-out on app restart) - acceptable single-workstation Phase 8 scope
- Application icon (brand mark, assets/icon.png) generated and embedded; verified in built installer

Security Concerns:

- None open for phase scope. Passwords never stored/logged in plaintext; renderer has no DB access; IPC allowlisted.

Documentation:

- specs/002-core-business-phases/{spec,plan,tasks}.md + this report; README updated below; troubleshooting.md covers network mirrors

Acceptance Criteria:

- PASS (all SC-P2..P11 met; full suite green; installer produced)

Recommendation:

- READY FOR APPROVAL

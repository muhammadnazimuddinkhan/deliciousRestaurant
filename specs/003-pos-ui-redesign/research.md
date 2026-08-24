# Research: POS UI/UX Redesign with PKR & Dual-Copy Receipts

**Date**: 2026-08-24 | **Feature**: 003-pos-ui-redesign

All spec-level ambiguities were resolved during specification (0 NEEDS CLARIFICATION markers). This document resolves the remaining _technical_ unknowns surfaced by Phase 0.

## D1 — Currency formatting implementation

**Decision**: A single `src/renderer/lib/currency.ts` module exporting `formatPkr(cents: number): string` that renders `Rs. ` + digits via `Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })`, trimming `.00` only when the amount is a whole rupee value is **not** done — always show grouping; show 2 decimals when fractional, omit when whole (`Rs. 1,500`, `Rs. 1,250.50`). Negative amounts render as `Rs. -50` for discount/refund contexts via an explicit `formatPkrSigned` variant. Also export `parseRupeesToCents(input: string): number` wrapping the existing `Math.round(parseFloat(x) * 100)` convention so input parsing shares one home too.

**Rationale**: The spec fixes the exact display format (`Rs. 1,500` / `Rs. 1,250.50`). `Intl.NumberFormat` currency style would append/precede locale-dependent symbols ("PKR 1,500.00" or "₨") and varies by OS locale — unacceptable when the format is contractual. Manual prefix + `en-US` digit grouping gives deterministic output on every Windows install. Integer cents in / string out keeps FR-004 (no calculation changes).

**Alternatives considered**: `Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR" })` (locale drift, wrong symbol placement); `toLocaleString()` bare (browser/locale dependent); keeping per-component `money()` copies (violates single-formatter mandate).

## D2 — Receipt rendering source of truth

**Decision**: One receipt view-model builder (`lib/receipt.ts`) maps the existing `payment.pay` response (which already contains the full `receipt` payload from `buildReceipt()`) into two `ReceiptCopy` objects (cashier/customer). One React component renders copies for the on-screen preview modal, and the _same_ HTML/CSS (serialized markup + `receipt.css`) is handed to main-process printing. Copy identity is a rendered banner element inside the copy markup, not a print-option header.

**Rationale**: Single source of truth guarantees "what you preview is what prints"; reusing the already-returned payload means zero backend change and zero extra IPC round-trips (fixes today's discard at `PosView.tsx`).

**Alternatives considered**: Server-side HTML generation (couples presentation into services; rejected); separate print template duplicating layout (drift risk between preview and paper; rejected); ESC/POS raw byte generation (printer-vendor specific, hardware coupling, no dependency budget; rejected).

## D3 — Printing transport (the only genuinely new capability)

**Decision**: New additive IPC channel `"receipt:print"` registered in `electron/main.ts`; implementation isolated in new `electron/print.ts`. Flow: preload exposes one whitelisted method `window.api.printReceipt({ copies: [{ id, html }] })` → main creates a reusable hidden `BrowserWindow({ show: false })`, loads each copy's HTML (inline document written to a temp file or `data:` URL), waits for `did-finish-load`, then calls `webContents.print({ silent: configFlag, printBackground: true, margins: { marginType: "none" } }, callback)` and awaits the callback before submitting the next copy — guaranteeing sequential cashier→customer order. Per-copy results (`{ id, ok, failureReason? }`) resolve back to the renderer. Default `silent: false` (system dialog, safest everywhere); a settings key may enable silent-to-default-printer. CSS uses narrow fixed-width layout (~72–80 mm content column) with monospace stack; `page-break-before: always` is unnecessary because copies are separate jobs.

**Rationale**: Verified against Electron 31 API docs: `webContents.print(options, callback)` supports `silent`, `deviceName`, custom margins, and reports `(success, failureReason)` per job — enabling reliable sequencing and the FR-024 failure path without any third-party package (spec forbids new runtime deps). Hidden-window printing is the established Electron pattern for off-screen documents.

**Alternatives considered**: `electron-pos-printer` / `electron-hiprint` packages (new dependency + ESC/POS coupling; rejected); `printToPDF` then spool PDF (extra moving parts, same printer dialogs; rejected); OS `print` CLI shelling (fragile, non-Electron-idiomatic; rejected).

## D4 — Restaurant profile storage & exposure

**Decision**: Reuse the existing `ApplicationSetting` key/value table with keys `restaurant.name`, `restaurant.address`, `restaurant.phone`, `restaurant.receiptFooter`. New additive RPCs: `settings.getProfile` (all authenticated roles; returns merged profile with defaults applied: name → "Delicious Restaurant", others empty) and `settings.updateRestaurantProfile` (ADMIN/MANAGER; validates name ≤ 60 chars required, others ≤ 200 optional; trims; audits nothing new beyond existing conventions). No schema change; defaults seeded lazily like existing config service behavior.

**Rationale**: The table exists precisely for this (key unique, value nullable, `isSensitive` flag available); mirrors `config.service.ts` patterns; receipts need profile at payment time which the renderer already has after login/preview load.

**Alternatives considered**: New Prisma model (schema change forbidden); hardcoding restaurant name (fails configured-identity requirement); localStorage in renderer (lost per-machine, not authoritative).

## D5 — Design system technology

**Decision**: Plain CSS with custom properties (tokens) split across four layered stylesheets (`tokens.css`, `base.css`, `components.css`, `receipt.css`) plus small typed React function components under `components/ui/`. Class-name API follows the existing BEM-ish convention already used across views. No Tailwind, no CSS-in-JS, no icon package — icons are a minimal inline SVG set co-located in `ui/icons.tsx`.

**Rationale**: Zero-dependency constraint (spec assumption 6), strict-TS/Vite pipeline compatibility, prettier/eslint cleanliness, and the smallest viable diff against 261 lines of existing global CSS that already uses this shape.

**Alternatives considered**: Tailwind v4 (build/deps addition; rejected), CSS Modules (fine but adds renaming churn across 9 screens for little gain at this codebase size; rejected), component library such as MUI/Ant (heavy dep, theming fight, bundle cost; rejected).

## D6 — Dashboard data sourcing

**Decision**: Cards map to existing sources: Today's sales/orders ← `report.salesSummary` with today's range; Average order value ← display-only `totalCents / ordersCount` division client-side; Drawer status/expected cash ← `drawer.current`; Pending kitchen count ← `kitchen.board` array length; Low-stock alerts ← `inventory.lowStock`. Recent transactions ← **one additive read-only RPC** `report.recentOrders({ limit })` (MGR_ADMIN, default limit 10, max 50) returning id/status/totalCents/paidAt/orderType fields already stored — no aggregation logic changes. Quick actions are plain navigation.

**Rationale**: Every card shows real, authorized data (FR-011/012). The single new query is the plan's documented complexity deviation (see plan.md Complexity Tracking).

**Alternatives considered**: Omitting Recent Transactions (drops mandated FR-011 content; rejected); computing recents from existing report endpoints (they return aggregates/top-items only — cannot reconstruct a transaction list; rejected); polling dashboard aggressively (unnecessary load; refresh-on-mount + manual refresh button instead).

## D7 — Keyboard operation approach

**Decision**: Native DOM focus ordering plus targeted handlers only: `/` or F3 focuses POS search, `Enter` confirms focused primary action in modals, `Escape` closes topmost modal (with confirm guard where destructive), quantity steppers reachable via Tab with arrow-key increment. No global hotkey library; shortcuts documented in quickstart.

**Rationale**: Meets FR-017 "practical keyboard operation" without dependency or event-system risk; matches SC-002's ≤ 20-interaction target which native tab order largely achieves once layouts are single-purpose.

**Alternatives considered**: react-hotkeys-style library (dep; rejected); full command palette (over-scope for cashier workflow; rejected).

## D8 — Testing additions & E2E selector strategy

**Decision**: Vitest unit tests for `currency.ts` (whole/fractional/negative/large values, parse round-trip vs existing service expectations) and receipt mapping (both copy labels present, all money strings formatted, missing optional profile fields omitted). Integration test for settings profile persistence/validation and `recentOrders` correctness vs seeded orders. Playwright: extract the inline launch+first-admin boilerplate into `tests/e2e/helpers/app.ts` (pure refactor; existing specs keep their assertions/selectors), then add a POS→pay→preview E2E asserting both copy banners, `Rs.` strings, and that the print bridge is invoked with cashier-first ordering (stubbed at the preload boundary; physical-paper verification stays a scripted manual QA step per quickstart).

**Rationale**: Existing suites pin financial behavior — untouched. Hardware printing cannot be asserted deterministically in-process, so the contract tested is payload/ordering, with manual QA covering paper output (matches repo's no-CI reality).

**Alternatives considered**: Rewriting E2E selectors freely (breaks pinned contract; rejected); jsdom component tests (renderer has no jsdom infra today — added value low vs cost; rejected this phase).

## D9 — Visual/theme baseline

**Decision**: Evolve the existing warm cream/brand-red/green palette into the token system rather than introducing a new brand direction: keep `#7a1f1f` family as brand primary, deepen greens for success/primary actions, formalize neutrals; verify AA contrast (body text ≥ 4.5:1) during token selection; Segoe UI remains the UI font with a monospace stack (`Consolas, "Courier New"`) reserved for receipt rendering.

**Rationale**: Continuity lowers review friction for staff already trained on color meanings (green = pay/confirm, red = error/unavailable), honors "consistent, professional" over decorative redesign, and satisfies FR-033 measurably.

**Alternatives considered**: Dark theme first (POS halls vary; light default kept, tokens leave door open); complete re-brand (out of scope).

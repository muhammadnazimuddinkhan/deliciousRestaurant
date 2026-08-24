# Contracts: Additive RPC & IPC Surface — 003-pos-ui-redesign

**Date**: 2026-08-24

Transport context (unchanged): renderer → `window.api.invoke(name, payload, token)` → IPC `"rpc"` → registry dispatch → `{ ok, result }` / `{ ok:false, status, userMessage }`. All existing ~33 RPC operations keep their names, payloads, roles, and results **byte-compatible**. This document specifies only additions. Signatures are TypeScript-style; `Cents = number` (integer minor units).

## New IPC channel

### `receipt:print`

Registered in `electron/main.ts`; implementation in `electron/print.ts`; exposed via new whitelisted preload method.

```ts
// preload addition (whitelisted alongside checkHealth/invoke)
window.api.printReceipt(input: {
  copies: Array<{
    id: "cashier" | "customer";
    html: string;            // complete self-contained receipt document markup
    silent?: boolean;        // default false → system print dialog
    deviceName?: string;     // optional explicit printer
  }>;
}): Promise<{
  results: Array<{ id: "cashier" | "customer"; ok: boolean; failureReason?: string }>;
}>;
```

Behavior contract:

1. Copies print strictly in array order, each job awaited via `webContents.print` callback before the next starts (FR-023 sequential guarantee).
2. A failed job does NOT abort remaining jobs; its error is reported per-copy (FR-024).
3. Handler renders HTML in a hidden BrowserWindow; performs no database access and no business logic.
4. Malformed payload (missing html/id) rejects with a validation error before any window creation.
5. Channel is not reachable from remote origins (window is localhost-loaded; contextIsolation preserved).

## New RPC operations (server/rpc/index.ts registry entries)

### `settings.getProfile`

```ts
roles: ALL_AUTHENTICATED;
payload: {
}
result: {
  restaurant: {
    name: string; // defaults "Delicious Restaurant"
    address: string; // "" when unset
    phone: string; // ""
    receiptFooter: string; // ""
  }
}
```

### `settings.updateRestaurantProfile`

```ts
roles: ADMIN | MANAGER
payload: {
  restaurant: {
    name: string;          // required, trimmed non-empty ≤ 60 chars
    address?: string;      // ≤ 200 chars
    phone?: string;        // ≤ 40 chars
    receiptFooter?: string;// ≤ 200 chars
  };
}
result: { restaurant: { /* same shape as getProfile, post-write values */ } }
errors: expected validation error listing the offending field
```

### `report.recentOrders` _(the plan's single documented complexity deviation)_

```ts
roles: ADMIN | MANAGER
payload: { limit?: number }   // default 10, clamped 1..50
result: {
  orders: Array<{
    orderId: number;
    status: string;          // stored order status verbatim (PAID/COMPLETED/…)
    totalCents: Cents;       // stored value verbatim — no recomputation
    paidAt: string | null;
    createdAt: string;
  }>;
}
```

Read-only query over existing `Order` rows ordered by `createdAt desc`; renderer formats money/currency client-side via `formatPkr`. No aggregation or rounding logic is introduced.

## Unchanged surface (reference)

All of the following remain exactly as audited in spec §A7 and must pass existing integration tests unmodified:
`auth.status|setupFirstAdmin|login|logout`; `menu.list|category.create|category.update|item.create|item.update|item.availability|item.deactivate`; `order.create|get|addItem|removeItem|setDiscountTax|confirm|cancel`; `kitchen.board|advance`; `payment.pay|refund` (payment.pay continues returning the full `receipt` payload — the renderer now consumes it instead of discarding it); `drawer.open|current|close|history`; `report.salesSummary|topItems|categorySales|paymentMix|refundsCancellations`; `user.create|list|setActive`; `audit.list`; `system.backup|backups`; HTTP `GET /health`; IPC `"rpc"` + `"health:check"` envelopes.

## Receipt document contract (input to `receipt:print`)

- Single-column layout targeting ~72–80 mm printable width; monospace font stack.
- Must contain, per copy: banner (`CASHIER COPY` / `CUSTOMER COPY`), restaurant block, `Order #`, date/time, cashier, line rows (qty × unit = line total), subtotal/discount/tax/total, payment method(s), tendered/change for cash, footer when configured.
- All currency strings arrive pre-formatted by `formatPkr` — the print path never formats numbers itself.
- Markup must render correctly with CSS disabled except the embedded `<style>` (self-contained document).

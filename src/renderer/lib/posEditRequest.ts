export const POS_EDIT_REQUEST_EVENT = "pos-edit-request";

let pendingOrderId: number | null = null;

export function setPendingEditOrder(orderId: number): void {
  pendingOrderId = orderId;
  window.dispatchEvent(new CustomEvent(POS_EDIT_REQUEST_EVENT));
}

export function peekPendingEditOrder(): number | null {
  return pendingOrderId;
}

export function consumePendingEditOrder(): number | null {
  const orderId = pendingOrderId;
  pendingOrderId = null;
  return orderId;
}

export function clearPendingEditOrder(): void {
  pendingOrderId = null;
}

type NavGuard = (target: string) => boolean;

let navGuard: NavGuard | null = null;
let allowOnce = false;

/** Registers a gate consulted before every programmatic navigation. */
export function registerNavGuard(guard: NavGuard | null): void {
  navGuard = guard;
}

/** Navigate via the app-wide "nav" event, honoring the active guard. */
export function requestNavigation(target: string): void {
  if (allowOnce) {
    allowOnce = false;
    document.dispatchEvent(new CustomEvent("nav", { detail: target }));
    return;
  }
  if (navGuard && !navGuard(target)) return;
  document.dispatchEvent(new CustomEvent("nav", { detail: target }));
}

/** Bypasses the guard exactly once (after explicit user confirmation). */
export function allowNextNavigation(): void {
  allowOnce = true;
}

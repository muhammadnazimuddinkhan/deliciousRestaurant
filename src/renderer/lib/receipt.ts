import { useEffect, useMemo, useState } from "react";
import { formatPkr, formatPkrSigned } from "./currency";

export type CopyKind = "CASHIER" | "CUSTOMER";

export const RESTAURANT_PROFILE_DEFAULTS: RestaurantProfile = {
  name: "Delicious Restaurant",
  address: "",
  phone: "",
  receiptFooter: "",
};

export interface RestaurantProfile {
  name: string;
  address: string;
  phone: string;
  receiptFooter: string;
}

export interface ReceiptInputLine {
  name: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface ReceiptInputPayment {
  method: string;
  amountCents: number;
  tenderedCents?: number | null;
  changeCents?: number | null;
  status?: string;
}

export interface ReceiptInput {
  orderId: number;
  createdAt: string;
  paidAt?: string | null;
  lines: ReceiptInputLine[];
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  payments: ReceiptInputPayment[];
}

export interface ReceiptLineVM {
  qtyLabel: string;
  name: string;
  unit: string;
  lineTotal: string;
}

export interface PaymentRowVM {
  method: string;
  amount: string;
  tendered?: string;
  change?: string;
}

export interface ReceiptCopyVM {
  kind: CopyKind;
  banner: string;
  profile: {
    name: string;
    address?: string;
    phone?: string;
  };
  orderNumber: string;
  dateText: string;
  timeText: string;
  cashierName: string;
  lines: ReceiptLineVM[];
  subtotal: string;
  discount: string;
  taxLabel: string;
  tax: string;
  total: string;
  paymentRows: PaymentRowVM[];
  footer?: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function formatReceiptDate(d: Date): string {
  return `${pad(d.getDate())}-${MONTHS[d.getMonth()]}-${d.getFullYear()}`;
}

export function formatReceiptTime(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function assertFinite(n: number, label: string): void {
  if (!Number.isFinite(n)) throw new Error(`Invalid receipt ${label}`);
}

const METHOD_LABELS: Record<string, string> = {
  CASH: "Cash",
  CARD: "Card",
};

export function buildReceiptCopies(
  input: ReceiptInput,
  opts: { profile: RestaurantProfile; cashierName: string; now?: Date },
): { cashier: ReceiptCopyVM; customer: ReceiptCopyVM } {
  assertFinite(input.totalCents, "total");
  for (const li of input.lines) {
    assertFinite(li.unitPriceCents, "unit price");
    assertFinite(li.lineTotalCents, "line total");
  }

  const issuedAt = opts.now ?? (input.paidAt ? new Date(input.paidAt) : new Date(input.createdAt));

  const make = (kind: CopyKind): ReceiptCopyVM => ({
    kind,
    banner: `${kind} COPY`,
    profile: {
      name: opts.profile.name || "Delicious Restaurant",
      ...(opts.profile.address.trim() ? { address: opts.profile.address.trim() } : {}),
      ...(opts.profile.phone.trim() ? { phone: opts.profile.phone.trim() } : {}),
    },
    orderNumber: `#${input.orderId}`,
    dateText: formatReceiptDate(issuedAt),
    timeText: formatReceiptTime(issuedAt),
    cashierName: opts.cashierName,
    lines: input.lines.map((li) => ({
      qtyLabel: `${li.quantity} x ${li.name}`,
      name: li.name,
      unit: formatPkr(li.unitPriceCents),
      lineTotal: formatPkr(li.lineTotalCents),
    })),
    subtotal: formatPkr(input.subtotalCents),
    discount: formatPkrSigned(-input.discountCents),
    taxLabel: `Tax (${(input.taxRateBps / 100).toFixed(2)}%)`,
    tax: formatPkr(input.taxCents),
    total: formatPkr(input.totalCents),
    paymentRows: input.payments.map((p) => ({
      method: METHOD_LABELS[p.method] ?? p.method,
      amount: formatPkr(p.amountCents),
      ...(p.tenderedCents != null ? { tendered: formatPkr(p.tenderedCents) } : {}),
      ...(p.changeCents != null && p.method === "CASH" ? { change: formatPkr(p.changeCents) } : {}),
    })),
    footer: opts.profile.receiptFooter.trim() || undefined,
  });

  return { cashier: make("CASHIER"), customer: make("CUSTOMER") };
}

export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

export function useElapsed(sinceIso: string | undefined | null): string {
  const now = useNow();
  return useMemo(() => {
    if (!sinceIso) return "";
    const start = new Date(sinceIso).getTime();
    if (!Number.isFinite(start)) return "";
    const mins = Math.max(0, Math.floor((now.getTime() - start) / 60000));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h > 0 ? `${h}h ${pad(m)}m` : `${m}m`;
  }, [sinceIso, now]);
}

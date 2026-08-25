export type Bucket = "PENDING" | "PREPARING" | "COMPLETED" | "CANCELLED";

const BUCKET_BY_STATUS: Record<string, Bucket> = {
  DRAFT: "PENDING",
  CONFIRMED: "PREPARING",
  PAID: "COMPLETED",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
  REFUNDED: "CANCELLED",
};

export function bucketOf(status: string): Bucket {
  const bucket = BUCKET_BY_STATUS[status];
  if (!bucket) throw new Error(`Unknown order status: ${status}`);
  return bucket;
}

export function dayStart(now: Date = new Date()): Date {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return start;
}

export interface SummaryCounts {
  total: number;
  pending: number;
  preparing: number;
  completed: number;
  cancelled: number;
}

const KEY_BY_BUCKET: Record<Bucket, keyof Omit<SummaryCounts, "total">> = {
  PENDING: "pending",
  PREPARING: "preparing",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
};

export interface KitchenStep {
  to: string;
  label: string;
}

const NEXT_KITCHEN_STEP: Record<string, KitchenStep> = {
  QUEUED: { to: "PREPARING", label: "Mark Preparing" },
  PREPARING: { to: "READY", label: "Mark Ready" },
  READY: { to: "SERVED", label: "Mark Served" },
  SERVED: { to: "COMPLETED", label: "Mark Completed" },
};

export function nextStepOf(kitchenStatus: string | null): KitchenStep | null {
  if (!kitchenStatus) return null;
  return NEXT_KITCHEN_STEP[kitchenStatus] ?? null;
}

export interface SearchableOrder {
  id: number;
  customerName?: string | null;
  tableLabel?: string | null;
}

export function matchesSearch(order: SearchableOrder, rawQuery: string): boolean {
  const query = rawQuery.trim().toLowerCase().replace(/^#+/, "");
  if (!query) return true;
  const needles = [String(order.id)];
  if (order.customerName) needles.push(order.customerName);
  if (order.tableLabel) needles.push(order.tableLabel);
  return needles.some((n) => n.toLowerCase().includes(query));
}

export interface EditableOrder {
  status: string;
  payments?: { status: string }[];
}

export function canEdit(order: EditableOrder): boolean {
  const capturedPayment = order.payments?.some((p) => p.status === "PAID") ?? false;
  return order.status === "DRAFT" || (order.status === "CONFIRMED" && !capturedPayment);
}

export function summarize(orders: { status: string }[]): SummaryCounts {
  const counts: SummaryCounts = {
    total: orders.length,
    pending: 0,
    preparing: 0,
    completed: 0,
    cancelled: 0,
  };
  for (const order of orders) counts[KEY_BY_BUCKET[bucketOf(order.status)]] += 1;
  return counts;
}

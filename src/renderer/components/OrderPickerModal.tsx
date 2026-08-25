import { useEffect, useMemo, useState } from "react";
import { rpc } from "../rpc";
import { formatPkr } from "../lib/currency";
import { bucketOf, matchesSearch } from "../lib/orderStatus";
import Badge from "./ui/Badge";
import EmptyState from "./ui/EmptyState";
import Modal from "./ui/Modal";
import SearchField from "./ui/SearchField";
import Spinner from "./ui/Spinner";
import type { OrderSummary } from "./OrdersView";

const BUCKET_TONE: Record<string, "info" | "warn" | "ok" | "danger"> = {
  PENDING: "info",
  PREPARING: "warn",
  COMPLETED: "ok",
  CANCELLED: "danger",
};

function summarizeItems(order: OrderSummary): string {
  const map = new Map<string, number>();
  for (const li of order.orderItems)
    map.set(li.nameSnapshot, (map.get(li.nameSnapshot) ?? 0) + li.quantity);
  return [...map.entries()].map(([name, qty]) => `${name} ×${qty}`).join(", ");
}

export default function OrderPickerModal({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (order: OrderSummary) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setLoading(true);
    void rpc<{ orders: OrderSummary[] }>("order.listDay")
      .then((r) => setOrders(r.orders))
      .finally(() => setLoading(false));
  }, [open]);

  const visible = useMemo(() => orders.filter((o) => matchesSearch(o, query)), [orders, query]);

  return (
    <Modal open={open} onClose={onClose} wide testId="order-picker" title="Today's orders">
      {loading ? (
        <div className="loading-block">
          <Spinner lg /> Loading orders…
        </div>
      ) : (
        <>
          <div className="toolbar" style={{ marginBottom: "var(--s-3)" }}>
            <div className="grow">
              <SearchField
                value={query}
                onChange={setQuery}
                placeholder="Search by order number, customer, table…"
                testId="picker-search"
              />
            </div>
          </div>
          {orders.length === 0 ? (
            <EmptyState title="No orders yet today" />
          ) : visible.length === 0 ? (
            <EmptyState title="No orders match" hint="Clear the search to see every order." />
          ) : (
            <div className="picker-list" data-testid="picker-list">
              {visible.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className={`order-card ${bucketOf(o.status).toLowerCase()} picker-row`}
                  data-testid={`picker-row-${o.id}`}
                  onClick={() => onSelect(o)}
                >
                  <span className="order-no">#{o.id}</span>
                  <Badge tone={BUCKET_TONE[bucketOf(o.status)]}>{o.status}</Badge>
                  <span className="dim">
                    {new Date(o.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <span className="grow">{summarizeItems(o)}</span>
                  <span className="amount">{formatPkr(o.totalCents)}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}

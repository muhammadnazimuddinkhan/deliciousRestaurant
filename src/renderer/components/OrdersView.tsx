import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { rpc } from "../rpc";
import { formatPkr } from "../lib/currency";
import {
  bucketOf,
  canEdit,
  dayStart,
  matchesSearch,
  nextStepOf,
  summarize,
} from "../lib/orderStatus";
import { requestNavigation, setPendingEditOrder } from "../lib/posEditRequest";
import Badge from "./ui/Badge";
import Button from "./ui/Button";
import ConfirmDialog from "./ui/ConfirmDialog";
import EmptyState from "./ui/EmptyState";
import ErrorState from "./ui/ErrorState";
import OrderDetailModal from "./OrderDetailModal";
import SearchField from "./ui/SearchField";
import Spinner from "./ui/Spinner";
import { useToast } from "./ui/Toast";
import { ClipboardListIcon, SearchIcon } from "./ui/icons";

export interface OrderLine {
  id: number;
  menuItemId: number;
  nameSnapshot: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface OrderPayment {
  id: number;
  method: string;
  amountCents: number;
  status: string;
  tenderedCents: number | null;
  changeCents: number;
}

export interface OrderSummary {
  id: number;
  status: string;
  kitchenStatus: string | null;
  customerName: string | null;
  tableLabel: string | null;
  notes: string | null;
  subtotalCents: number;
  discountCents: number;
  discountReason: string | null;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
  orderItems: OrderLine[];
  payments: OrderPayment[];
}

const BUCKET_TONE: Record<string, "info" | "warn" | "ok" | "danger"> = {
  PENDING: "info",
  PREPARING: "warn",
  COMPLETED: "ok",
  CANCELLED: "danger",
};

function groupCardLines(lines: OrderLine[]) {
  const map = new Map<string, { name: string; quantity: number }>();
  for (const li of lines) {
    const entry = map.get(li.nameSnapshot);
    if (entry) entry.quantity += li.quantity;
    else map.set(li.nameSnapshot, { name: li.nameSnapshot, quantity: li.quantity });
  }
  return [...map.values()];
}

export default function OrdersView({ user }: { user: { role: string; username: string } }) {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const inFlight = useRef(false);
  const [advancing, setAdvancing] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<OrderSummary | null>(null);
  const [cancelTarget, setCancelTarget] = useState<OrderSummary | null>(null);

  const cancelOrder = () => {
    if (!cancelTarget) return;
    const target = cancelTarget;
    setCancelTarget(null);
    void rpc<OrderSummary>("order.cancel", { orderId: target.id })
      .then((cancelled) => {
        toast(`Order #${target.id} cancelled and kept in today's history.`, "success");
        void load(false);
        if (selected?.id === target.id) setSelected(cancelled);
      })
      .catch((e) => toast(e instanceof Error ? e.message : "Cancel failed.", "error"));
  };

  const openDetails = (orderId: number) => {
    void rpc<OrderSummary>("order.get", { orderId })
      .then((fresh) => setSelected(fresh))
      .catch((e) => toast(e instanceof Error ? e.message : "Unable to load order.", "error"));
  };

  const canRouteToPos = ["ADMIN", "MANAGER", "CASHIER"].includes(user.role);

  const openInPos = (orderId: number) => {
    setPendingEditOrder(orderId);
    requestNavigation("pos");
  };

  const openOrder = (o: OrderSummary) => {
    if (canRouteToPos && canEdit(o)) openInPos(o.id);
    else openDetails(o.id);
  };

  const canAdvance = ["ADMIN", "MANAGER", "KITCHEN"].includes(user.role);

  const load = useCallback(async (withSpinner = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (withSpinner) setLoading(true);
    try {
      const result = await rpc<{ date: string; orders: OrderSummary[] }>("order.listDay");
      setOrders(result.orders);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load today's orders.");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
    const timer = window.setInterval(() => {
      if (!document.hidden) void load(false);
    }, 2000);
    // Immediate refresh when the page/window becomes visible again so edits
    // saved in POS show up without waiting for the next tick.
    const onVisible = () => {
      if (!document.hidden) void load(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [load]);

  const counts = useMemo(() => summarize(orders), [orders]);
  const visibleOrders = useMemo(
    () => orders.filter((o) => matchesSearch(o, query)),
    [orders, query],
  );
  const dayLabel = useMemo(
    () =>
      dayStart().toLocaleDateString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
      }),
    [],
  );

  const advance = (orderId: number) => {
    const order = orders.find((o) => o.id === orderId);
    const step = nextStepOf(order?.kitchenStatus ?? null);
    if (!order || !step) return;
    setAdvancing(orderId);
    void rpc<OrderSummary>("kitchen.advance", { orderId, to: step.to })
      .then(() => load(false))
      .catch((e) => toast(e instanceof Error ? e.message : "Advance failed.", "error"))
      .finally(() => setAdvancing(null));
  };

  if (loading) {
    return (
      <div className="page" data-testid="orders-screen">
        <div className="loading-block">
          <Spinner lg /> Loading today's orders…
        </div>
      </div>
    );
  }

  if (error && orders.length === 0) {
    return (
      <div className="page" data-testid="orders-screen">
        <ErrorState message={error} onRetry={() => void load(true)} />
      </div>
    );
  }

  return (
    <div className="page" data-testid="orders-screen">
      <div className="page-head">
        <div>
          <h2>Orders</h2>
          <p>Every order placed on {dayLabel} — nothing hidden, nothing deleted.</p>
        </div>
        <div className="row" style={{ gap: "var(--s-2)", alignItems: "center" }}>
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Search by order number, customer, table…"
            testId="orders-search"
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void load(true)}
            aria-label="Refresh orders"
          >
            Refresh
          </Button>
        </div>
      </div>

      <div className="summary-strip" data-testid="orders-summary">
        <div className="stat">
          <span className="label">Total today</span>
          <span className="value" data-testid="summary-total">
            {counts.total}
          </span>
        </div>
        <div className="stat">
          <span className="label">Pending</span>
          <span className="value" data-testid="summary-pending">
            {counts.pending}
          </span>
        </div>
        <div className="stat">
          <span className="label">Preparing</span>
          <span className="value" data-testid="summary-preparing">
            {counts.preparing}
          </span>
        </div>
        <div className="stat">
          <span className="label">Completed</span>
          <span className="value" data-testid="summary-completed">
            {counts.completed}
          </span>
        </div>
        <div className="stat">
          <span className="label">Cancelled</span>
          <span className="value" data-testid="summary-cancelled">
            {counts.cancelled}
          </span>
        </div>
      </div>

      {orders.length === 0 ? (
        <EmptyState icon={<ClipboardListIcon size={28} />} title="No orders yet today">
          New orders appear here automatically as soon as they are created.
        </EmptyState>
      ) : visibleOrders.length === 0 ? (
        <EmptyState icon={<SearchIcon size={28} />} title="No orders match">
          No orders today match “{query.trim()}”. Clear the search to see every order.
        </EmptyState>
      ) : (
        <div className="orders-queue" data-testid="orders-queue">
          {visibleOrders.map((o) => {
            const step = canAdvance ? nextStepOf(o.kitchenStatus) : null;
            return (
              <article
                key={o.id}
                className={`order-card ${bucketOf(o.status).toLowerCase()}`}
                data-testid={`order-card-${o.id}`}
                onClick={() => openOrder(o)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter") openOrder(o);
                }}
              >
                <header className="order-card-head">
                  <span className="order-no">#{o.id}</span>
                  <Badge tone={BUCKET_TONE[bucketOf(o.status)]}>{o.status}</Badge>
                </header>
                <div className="order-card-meta">
                  <span>{new Date(o.createdAt).toLocaleDateString()}</span>
                  <span>
                    {new Date(o.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  {o.customerName ? <span>👤 {o.customerName}</span> : null}
                  {o.tableLabel ? <span>Table {o.tableLabel}</span> : null}
                </div>
                <ul className="order-card-items">
                  {groupCardLines(o.orderItems).map((g) => (
                    <li key={g.name}>
                      {g.name} ×{g.quantity}
                    </li>
                  ))}
                  {o.orderItems.length === 0 ? <li>No items</li> : null}
                </ul>
                <footer className="order-card-foot">
                  <span className="amount">{formatPkr(o.totalCents)}</span>
                  <span className="row" style={{ gap: "var(--s-2)" }}>
                    {canRouteToPos && canEdit(o) ? (
                      <Button
                        size="sm"
                        variant="brand"
                        disabled={advancing === o.id}
                        data-testid={`order-edit-${o.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openInPos(o.id);
                        }}
                        aria-label={`Open order ${o.id} for editing`}
                      >
                        Open/Edit
                      </Button>
                    ) : null}
                    {canEdit(o) ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={advancing === o.id}
                        data-testid={`order-cancel-${o.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setCancelTarget(o);
                        }}
                        aria-label={`Cancel order ${o.id}`}
                      >
                        Cancel
                      </Button>
                    ) : null}
                    {step ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={advancing === o.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          advance(o.id);
                        }}
                        aria-label={`${step.label} for order ${o.id}`}
                      >
                        {step.label}
                      </Button>
                    ) : null}
                  </span>
                </footer>
              </article>
            );
          })}
        </div>
      )}

      <OrderDetailModal order={selected} onClose={() => setSelected(null)} />

      <ConfirmDialog
        open={cancelTarget !== null}
        title="Cancel order"
        message={
          cancelTarget
            ? `Cancel order #${cancelTarget.id}? It will stay in today's history marked as cancelled.`
            : ""
        }
        confirmLabel="Cancel order"
        danger
        onConfirm={cancelOrder}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}

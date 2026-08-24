import { useCallback, useEffect, useRef, useState } from "react";
import { rpc } from "../rpc";
import Badge from "./ui/Badge";
import Button from "./ui/Button";
import EmptyState from "./ui/EmptyState";
import ErrorState from "./ui/ErrorState";
import Spinner from "./ui/Spinner";
import { ClockIcon, FlameIcon } from "./ui/icons";
import { useElapsed } from "../lib/receipt";

interface KOrder {
  id: number;
  kitchenStatus: string | null;
  createdAt: string;
  notes?: string | null;
  orderItems: { id: number; nameSnapshot: string; quantity: number }[];
}

const NEXT: Record<string, string> = {
  QUEUED: "PREPARING",
  PREPARING: "READY",
  READY: "SERVED",
  SERVED: "COMPLETED",
};

const LABEL: Record<
  string,
  { label: string; tone: "info" | "warn" | "ok" | "neutral"; css: string }
> = {
  QUEUED: { label: "New", tone: "info", css: "st-new" },
  PREPARING: { label: "Preparing", tone: "warn", css: "st-preparing" },
  READY: { label: "Ready", tone: "ok", css: "st-ready" },
  SERVED: { label: "Completed", tone: "neutral", css: "st-done" },
  COMPLETED: { label: "Completed", tone: "neutral", css: "st-done" },
};

function reconcile(current: KOrder[], incoming: KOrder[]): KOrder[] {
  if (current.length !== incoming.length) return incoming;
  const same = current.every((c, i) => {
    const n = incoming[i];
    return (
      c.id === n.id &&
      c.kitchenStatus === n.kitchenStatus &&
      c.orderItems.length === n.orderItems.length
    );
  });
  return same ? current : incoming;
}

export default function KitchenView() {
  const [orders, setOrders] = useState<KOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const advancing = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      const board = await rpc<KOrder[]>("kitchen.board");
      setOrders((cur) => reconcile(cur, board));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Load failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(t);
  }, [load]);

  const advance = async (o: KOrder) => {
    if (advancing.current === o.id) return;
    advancing.current = o.id;
    setError(null);
    try {
      await rpc("kitchen.advance", { orderId: o.id, to: NEXT[o.kitchenStatus!] });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Transition failed.");
    } finally {
      advancing.current = null;
    }
  };

  if (loading) {
    return (
      <div className="loading-block">
        <Spinner lg /> Loading kitchen queue…
      </div>
    );
  }

  return (
    <div data-testid="kitchen-screen">
      <div className="page-head" style={{ marginBottom: "var(--s-5)" }}>
        <div className="row">
          <h2>Kitchen queue</h2>
          <Badge tone={orders.length > 0 ? "warn" : "ok"}>{orders.length} active</Badge>
        </div>
        <span style={{ color: "var(--c-text-faint)", fontSize: "var(--fs-xs)" }}>
          Auto-refreshes every 5 s
        </span>
      </div>

      {orders.length === 0 ? (
        <EmptyState
          icon={<FlameIcon size={30} />}
          title="No orders in the queue."
          hint="Confirmed orders appear here instantly."
        />
      ) : (
        <div className="board">
          {orders.map((o) => {
            const meta = LABEL[o.kitchenStatus ?? ""] ?? {
              label: o.kitchenStatus ?? "?",
              tone: "info" as const,
              css: "st-new",
            };
            return (
              <TicketCard
                key={o.id}
                order={o}
                meta={meta}
                onAdvance={() => void advance(o)}
                busy={advancing.current === o.id}
              />
            );
          })}
        </div>
      )}

      {error ? <ErrorState message={error} /> : null}
    </div>
  );
}

function TicketCard({
  order,
  meta,
  onAdvance,
  busy,
}: {
  order: KOrder;
  meta: { label: string; tone: "info" | "warn" | "ok" | "neutral"; css: string };
  onAdvance: () => void;
  busy: boolean;
}) {
  const elapsed = useElapsed(order.createdAt);
  const next = NEXT[order.kitchenStatus ?? ""];
  return (
    <article className={`ticket ${meta.css}`} data-testid={`ticket-${order.id}`}>
      <header className="ticket-head">
        <span className="order-no">#{order.id}</span>
        <span className="elapsed">
          <ClockIcon /> {elapsed || "just now"}
        </span>
        <Badge tone={meta.tone}>{meta.label}</Badge>
      </header>
      <div className="ticket-body">
        <ul>
          {order.orderItems.map((li) => (
            <li key={li.id}>
              <span>{li.nameSnapshot}</span>
              <span className="qty-badge">×{li.quantity}</span>
            </li>
          ))}
        </ul>
      </div>
      {order.notes ? <div className="ticket-notes">⚠ {order.notes}</div> : null}
      <footer className="ticket-foot">
        {next ? (
          <Button
            variant={next === "SERVED" ? "primary" : "brand"}
            block
            disabled={busy}
            onClick={onAdvance}
          >
            Mark {LABEL[next]?.label ?? next}
          </Button>
        ) : null}
      </footer>
    </article>
  );
}

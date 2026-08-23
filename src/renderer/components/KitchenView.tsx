import { useCallback, useEffect, useState } from "react";
import { rpc } from "../rpc";

interface KOrder {
  id: number;
  kitchenStatus: string | null;
  createdAt: string;
  orderItems: { id: number; nameSnapshot: string; quantity: number }[];
}

const NEXT: Record<string, string> = {
  QUEUED: "PREPARING",
  PREPARING: "READY",
  READY: "SERVED",
  SERVED: "COMPLETED",
};

export default function KitchenView() {
  const [orders, setOrders] = useState<KOrder[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setOrders(await rpc<KOrder[]>("kitchen.board"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Load failed.");
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 5000);
    return () => clearInterval(t);
  }, [load]);

  const advance = async (o: KOrder) => {
    setError(null);
    try {
      await rpc("kitchen.advance", { orderId: o.id, to: NEXT[o.kitchenStatus!] });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Transition failed.");
    }
  };

  return (
    <div className="kitchen-board">
      {orders.length === 0 && <p>No orders in the queue.</p>}
      <div className="kitchen-grid">
        {orders.map((o) => (
          <article key={o.id} className={`ticket s-${o.kitchenStatus?.toLowerCase()}`}>
            <header>
              #{o.id} · {o.kitchenStatus}
            </header>
            <ul>
              {o.orderItems.map((li) => (
                <li key={li.id}>
                  {li.quantity}× {li.nameSnapshot}
                </li>
              ))}
            </ul>
            {NEXT[o.kitchenStatus ?? ""] && (
              <button onClick={() => void advance(o)}>→ {NEXT[o.kitchenStatus!]}</button>
            )}
          </article>
        ))}
      </div>
      {error && (
        <div role="alert" className="form-error">
          {error}
        </div>
      )}
    </div>
  );
}

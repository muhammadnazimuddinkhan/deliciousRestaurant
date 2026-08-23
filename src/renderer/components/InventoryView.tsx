import { useCallback, useEffect, useState } from "react";
import { rpc } from "../rpc";

interface Inv {
  id: number;
  name: string;
  unit: string;
  quantity: number;
  lowStockThreshold: number;
}

export default function InventoryView() {
  const [items, setItems] = useState<Inv[]>([]);
  const [lowIds, setLowIds] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", unit: "", qty: "", threshold: "" });
  const [adjust, setAdjust] = useState<{ id: number; delta: string; reason: string } | null>(null);
  const [history, setHistory] = useState<
    {
      id: number;
      deltaQuantity: number;
      reason: string;
      operationType: string;
      createdAt: string;
    }[]
  >([]);

  const load = useCallback(async () => {
    setItems(await rpc<Inv[]>("inventory.list"));
    setLowIds(((await rpc<Inv[]>("inventory.lowStock")) ?? []).map((i) => i.id));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed.");
    }
  };

  return (
    <div className="admin">
      <section className="card">
        <h3>New inventory item</h3>
        <div className="row wrap">
          <input
            placeholder="Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            placeholder="Unit (kg/L/pcs)"
            value={form.unit}
            onChange={(e) => setForm({ ...form, unit: e.target.value })}
          />
          <input
            placeholder="Opening qty"
            value={form.qty}
            onChange={(e) => setForm({ ...form, qty: e.target.value })}
          />
          <input
            placeholder="Low-stock at"
            value={form.threshold}
            onChange={(e) => setForm({ ...form, threshold: e.target.value })}
          />
          <button
            onClick={() =>
              void run(async () => {
                await rpc("inventory.item.create", {
                  name: form.name,
                  unit: form.unit,
                  quantity: parseFloat(form.qty || "0"),
                  lowStockThreshold: parseFloat(form.threshold || "0"),
                });
                setForm({ name: "", unit: "", qty: "", threshold: "" });
              })
            }
          >
            Create
          </button>
        </div>
      </section>
      <section className="card">
        <h3>Stock on hand</h3>
        <table className="grid">
          <thead>
            <tr>
              <th>Item</th>
              <th>Quantity</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td>{i.name}</td>
                <td>
                  {i.quantity.toFixed(2)} {i.unit}
                </td>
                <td>
                  {lowIds.includes(i.id) ? (
                    <span className="badge warn">LOW</span>
                  ) : (
                    <span className="badge">OK</span>
                  )}
                </td>
                <td>
                  <button
                    onClick={() => {
                      setAdjust({ id: i.id, delta: "", reason: "" });
                      void rpc<
                        {
                          id: number;
                          deltaQuantity: number;
                          reason: string;
                          operationType: string;
                          createdAt: string;
                        }[]
                      >("inventory.history", { inventoryItemId: i.id }).then(setHistory);
                    }}
                  >
                    Adjust
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {adjust && (
        <section className="card">
          <h3>Adjust stock #{adjust.id}</h3>
          <div className="row wrap">
            <input
              placeholder="+/- quantity"
              value={adjust.delta}
              onChange={(e) => setAdjust({ ...adjust, delta: e.target.value })}
            />
            <input
              placeholder="Reason (required)"
              value={adjust.reason}
              onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })}
            />
            <button
              onClick={() =>
                void run(async () => {
                  await rpc("inventory.adjust", {
                    inventoryItemId: adjust.id,
                    deltaQuantity: parseFloat(adjust.delta),
                    reason: adjust.reason,
                    operationType: parseFloat(adjust.delta) >= 0 ? "purchase" : "wastage",
                  });
                  setAdjust(null);
                })
              }
            >
              Apply
            </button>
            <button onClick={() => setAdjust(null)}>Cancel</button>
          </div>
        </section>
      )}
      {history.length > 0 && (
        <section className="card">
          <h3>Recent movements</h3>
          <ul className="ledger">
            {history.slice(0, 10).map((m) => (
              <li key={m.id}>
                {new Date(m.createdAt).toLocaleString()} · {m.deltaQuantity > 0 ? "+" : ""}
                {m.deltaQuantity.toFixed(2)} · {m.operationType} · {m.reason}
              </li>
            ))}
          </ul>
        </section>
      )}
      {error && (
        <div role="alert" className="form-error">
          {error}
        </div>
      )}
    </div>
  );
}

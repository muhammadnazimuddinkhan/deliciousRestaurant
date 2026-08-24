import { useCallback, useEffect, useMemo, useState } from "react";
import { rpc } from "../rpc";
import Badge from "./ui/Badge";
import Button from "./ui/Button";
import Card, { TableCard } from "./ui/Card";
import EmptyState from "./ui/EmptyState";
import ErrorState from "./ui/ErrorState";
import SearchField from "./ui/SearchField";
import Spinner from "./ui/Spinner";

interface Inv {
  id: number;
  name: string;
  unit: string;
  quantity: number;
  lowStockThreshold: number;
}

interface Movement {
  id: number;
  deltaQuantity: number;
  reason: string;
  operationType: string;
  createdAt: string;
}

export default function InventoryView() {
  const [items, setItems] = useState<Inv[]>([]);
  const [lowIds, setLowIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "OK" | "LOW" | "OUT">("ALL");
  const [form, setForm] = useState({ name: "", unit: "", qty: "", threshold: "" });
  const [adjustFor, setAdjustFor] = useState<Inv | null>(null);
  const [adjust, setAdjust] = useState({ delta: "", reason: "" });
  const [history, setHistory] = useState<Movement[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await rpc<Inv[]>("inventory.list"));
      setLowIds(((await rpc<Inv[]>("inventory.lowStock")) ?? []).map((i) => i.id));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load inventory.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (fn: () => Promise<void>, after?: () => void) => {
    setActionError(null);
    try {
      await fn();
      await load();
      after?.();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed.");
    }
  };

  const statusOf = (i: Inv): "OK" | "LOW" | "OUT" =>
    i.quantity <= 0 ? "OUT" : lowIds.includes(i.id) ? "LOW" : "OK";

  const q = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      items.filter((i) => {
        if (q && !i.name.toLowerCase().includes(q)) return false;
        if (statusFilter !== "ALL" && statusOf(i) !== statusFilter) return false;
        return true;
      }),
    [items, lowIds, q, statusFilter],
  );

  const openAdjust = (item: Inv) => {
    setAdjustFor(item);
    setAdjust({ delta: "", reason: "" });
    void rpc<Movement[]>("inventory.history", { inventoryItemId: item.id }).then(setHistory);
  };

  return (
    <div className="page" data-testid="inventory-screen">
      <div className="page-head">
        <div>
          <h2>Inventory</h2>
          <p>Stock on hand with an audited movement ledger.</p>
        </div>
        <div className="row">
          <SearchField value={search} onChange={setSearch} placeholder="Search items…" />
          <select
            className="select"
            style={{ width: 140 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            aria-label="Filter by stock status"
          >
            <option value="ALL">All statuses</option>
            <option value="OK">OK</option>
            <option value="LOW">Low</option>
            <option value="OUT">Out</option>
          </select>
        </div>
      </div>

      <Card title="New inventory item">
        <div className="toolbar">
          <input
            className="input"
            style={{ width: 180 }}
            placeholder="Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            aria-label="Item name"
          />
          <input
            className="input"
            style={{ width: 120 }}
            placeholder="Unit (kg/L/pcs)"
            value={form.unit}
            onChange={(e) => setForm({ ...form, unit: e.target.value })}
            aria-label="Unit"
          />
          <input
            className="input"
            style={{ width: 120 }}
            placeholder="Opening qty"
            inputMode="decimal"
            value={form.qty}
            onChange={(e) => setForm({ ...form, qty: e.target.value })}
            aria-label="Opening quantity"
          />
          <input
            className="input"
            style={{ width: 120 }}
            placeholder="Low-stock at"
            inputMode="decimal"
            value={form.threshold}
            onChange={(e) => setForm({ ...form, threshold: e.target.value })}
            aria-label="Low stock threshold"
          />
          <Button
            variant="primary"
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
          </Button>
        </div>
      </Card>

      {error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {loading ? (
        <div className="loading-block">
          <Spinner lg /> Loading inventory…
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={q || statusFilter !== "ALL" ? "No items match." : "No inventory items yet"}
          hint={q || statusFilter !== "ALL" ? undefined : "Add your first ingredient above."}
        />
      ) : (
        <TableCard title={`Stock on hand (${filtered.length})`}>
          <table className="grid">
            <thead>
              <tr>
                <th>Item</th>
                <th className="num">Quantity</th>
                <th>Status</th>
                <th style={{ width: 120 }}></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((i) => {
                const st = statusOf(i);
                return (
                  <tr key={i.id}>
                    <td>{i.name}</td>
                    <td className="num">
                      {i.quantity.toFixed(2)} {i.unit}
                    </td>
                    <td>
                      {st === "OUT" ? (
                        <Badge tone="danger">OUT</Badge>
                      ) : st === "LOW" ? (
                        <Badge tone="warn">LOW</Badge>
                      ) : (
                        <Badge tone="ok">OK</Badge>
                      )}
                    </td>
                    <td>
                      <Button size="sm" variant="ghost" onClick={() => openAdjust(i)}>
                        Adjust
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableCard>
      )}

      {adjustFor ? (
        <Card title={`Adjust stock — ${adjustFor.name}`}>
          <div className="stack">
            {actionError ? <ErrorState message={actionError} /> : null}
            <div className="toolbar">
              <input
                className="input"
                style={{ width: 140 }}
                placeholder="+/- quantity"
                inputMode="decimal"
                value={adjust.delta}
                onChange={(e) => setAdjust({ ...adjust, delta: e.target.value })}
                aria-label="Quantity change"
              />
              <input
                className="input grow"
                placeholder="Reason (required)"
                value={adjust.reason}
                onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })}
                aria-label="Adjustment reason"
              />
              <Button
                variant="primary"
                onClick={() =>
                  void run(
                    async () => {
                      await rpc("inventory.adjust", {
                        inventoryItemId: adjustFor.id,
                        deltaQuantity: parseFloat(adjust.delta),
                        reason: adjust.reason,
                        operationType: parseFloat(adjust.delta) >= 0 ? "purchase" : "wastage",
                      });
                      await rpc<Movement[]>("inventory.history", {
                        inventoryItemId: adjustFor.id,
                      }).then(setHistory);
                    },
                    () => setAdjust({ delta: "", reason: "" }),
                  )
                }
              >
                Apply
              </Button>
              <Button variant="ghost" onClick={() => setAdjustFor(null)}>
                Close
              </Button>
            </div>
            {history.length > 0 ? (
              <ul className="ledger stack" style={{ gap: "var(--s-1)" }}>
                {history.slice(0, 10).map((m) => (
                  <li key={m.id}>
                    {new Date(m.createdAt).toLocaleString()} · {m.deltaQuantity > 0 ? "+" : ""}
                    {m.deltaQuantity.toFixed(2)} · {m.operationType} · {m.reason}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

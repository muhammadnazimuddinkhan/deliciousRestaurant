import { useCallback, useEffect, useMemo, useState } from "react";
import { rpc } from "../rpc";
import { formatPkr, parseRupeesToCents } from "../lib/currency";
import Badge from "./ui/Badge";
import Button from "./ui/Button";
import Card, { TableCard } from "./ui/Card";
import ConfirmDialog from "./ui/ConfirmDialog";
import EmptyState from "./ui/EmptyState";
import ErrorState from "./ui/ErrorState";
import SearchField from "./ui/SearchField";
import Spinner from "./ui/Spinner";

interface Item {
  id: number;
  name: string;
  priceCents: number;
  isAvailable: boolean;
  isActive: boolean;
  categoryId: number;
}
interface Category {
  id: number;
  name: string;
  items: Item[];
}

export default function MenuAdmin() {
  const [data, setData] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [newCat, setNewCat] = useState("");
  const [form, setForm] = useState({ categoryId: 0, name: "", price: "" });
  const [search, setSearch] = useState("");
  const [pendingRemove, setPendingRemove] = useState<Item | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await rpc<Category[]>("menu.list"));
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load menu.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (form.categoryId === 0 && data.length > 0)
      setForm((f) => ({ ...f, categoryId: data[0].id }));
  }, [data, form.categoryId]);

  const run = async (fn: () => Promise<void>, okMessage?: string) => {
    setError(null);
    try {
      await fn();
      await load();
      if (okMessage) {
        setNotice(okMessage);
        window.setTimeout(() => setNotice(null), 3000);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed.");
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      data.map((c) => ({
        ...c,
        items: q ? c.items.filter((i) => i.name.toLowerCase().includes(q)) : c.items,
      })),
    [data, q],
  );
  const totalVisible = filtered.reduce((n, c) => n + c.items.length, 0);

  return (
    <div className="page" data-testid="menu-screen">
      <div className="page-head">
        <div>
          <h2>Menu management</h2>
          <p>Categories and items served on the POS.</p>
        </div>
        <div className="row">
          <SearchField value={search} onChange={setSearch} placeholder="Search items…" />
        </div>
      </div>

      <div className="cols-2">
        <Card title="Add category">
          <div className="toolbar">
            <input
              className="input grow"
              placeholder="New category name"
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              aria-label="New category name"
            />
            <Button
              variant="primary"
              onClick={() =>
                void run(async () => {
                  await rpc("menu.category.create", { name: newCat });
                  setNewCat("");
                }, "Category added.")
              }
            >
              Add
            </Button>
          </div>
        </Card>

        <Card title="Add menu item">
          <div className="stack">
            <select
              className="select"
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })}
              aria-label="Category"
            >
              {data.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              className="input"
              placeholder="Item name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              aria-label="Item name"
            />
            <input
              className="input"
              placeholder="Price (Rs.) e.g. 450.00"
              inputMode="decimal"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
              aria-label="Price in rupees"
            />
            <Button
              variant="primary"
              onClick={() =>
                void run(async () => {
                  await rpc("menu.item.create", {
                    categoryId: form.categoryId,
                    name: form.name,
                    priceCents: parseRupeesToCents(form.price || "0"),
                  });
                  setForm({ ...form, name: "", price: "" });
                }, "Item created.")
              }
            >
              Create item
            </Button>
          </div>
        </Card>
      </div>

      {error ? <ErrorState message={error} /> : null}
      {notice ? (
        <div role="status" className="form-alert success">
          {notice}
        </div>
      ) : null}

      {loading ? (
        <div className="loading-block">
          <Spinner lg /> Loading menu…
        </div>
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => void load()} />
      ) : totalVisible === 0 ? (
        <EmptyState
          title={q ? "No items match your search." : "No menu yet"}
          hint={q ? undefined : "Create a category, then add items."}
        />
      ) : (
        filtered
          .filter((c) => c.items.length > 0)
          .map((c) => (
            <TableCard key={c.id} title={`${c.name} (${c.items.length})`}>
              <table className="grid">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="num">Price</th>
                    <th>Status</th>
                    <th style={{ width: 220 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {c.items.map((i) => (
                    <tr key={i.id}>
                      <td>{i.name}</td>
                      <td className="num">{formatPkr(i.priceCents)}</td>
                      <td>
                        {!i.isActive ? (
                          <Badge tone="danger">Inactive</Badge>
                        ) : i.isAvailable ? (
                          <Badge tone="ok">Available</Badge>
                        ) : (
                          <Badge tone="warn">Unavailable</Badge>
                        )}
                      </td>
                      <td>
                        <div className="row">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void run(() =>
                                rpc("menu.item.availability", {
                                  id: i.id,
                                  isAvailable: !i.isAvailable,
                                }),
                              )
                            }
                          >
                            {i.isAvailable ? "Mark unavailable" : "Mark available"}
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => setPendingRemove(i)}>
                            Remove
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableCard>
          ))
      )}

      <ConfirmDialog
        open={pendingRemove !== null}
        title="Remove menu item"
        message={
          pendingRemove
            ? `Remove "${pendingRemove.name}" from the menu? Items that have been ordered are deactivated instead of deleted.`
            : ""
        }
        confirmLabel="Remove item"
        danger
        onConfirm={() => {
          const target = pendingRemove;
          setPendingRemove(null);
          if (target)
            void run(() => rpc("menu.item.deactivate", { id: target.id }), "Item removed.");
        }}
        onCancel={() => setPendingRemove(null)}
      />
    </div>
  );
}

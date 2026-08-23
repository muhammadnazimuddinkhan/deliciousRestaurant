import { useCallback, useEffect, useState } from "react";
import { rpc } from "../rpc";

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
const money = (c: number) => `$${(c / 100).toFixed(2)}`;

export default function MenuAdmin() {
  const [data, setData] = useState<Category[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [newCat, setNewCat] = useState("");
  const [form, setForm] = useState({ categoryId: 0, name: "", price: "" });

  const load = useCallback(async () => {
    setData(await rpc<Category[]>("menu.list"));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (form.categoryId === 0 && data.length > 0)
      setForm((f) => ({ ...f, categoryId: data[0].id }));
  }, [data, form.categoryId]);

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
        <h3>Categories</h3>
        <div className="row">
          <input
            placeholder="New category name"
            value={newCat}
            onChange={(e) => setNewCat(e.target.value)}
          />
          <button
            onClick={() =>
              void run(async () => {
                await rpc("menu.category.create", { name: newCat });
                setNewCat("");
              })
            }
          >
            Add
          </button>
        </div>
      </section>
      <section className="card">
        <h3>New menu item</h3>
        <div className="row wrap">
          <select
            value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })}
          >
            {data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            placeholder="Item name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            placeholder="Price (e.g. 4.50)"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
          />
          <button
            onClick={() =>
              void run(async () => {
                await rpc("menu.item.create", {
                  categoryId: form.categoryId,
                  name: form.name,
                  priceCents: Math.round(parseFloat(form.price || "0") * 100),
                });
                setForm({ ...form, name: "", price: "" });
              })
            }
          >
            Create
          </button>
        </div>
      </section>
      {data.map((c) => (
        <section key={c.id} className="card">
          <h3>{c.name}</h3>
          <table className="grid">
            <thead>
              <tr>
                <th>Item</th>
                <th>Price</th>
                <th>Available</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {c.items.map((i) => (
                <tr key={i.id}>
                  <td>{i.name}</td>
                  <td>{money(i.priceCents)}</td>
                  <td>
                    <button
                      onClick={() =>
                        void run(() =>
                          rpc("menu.item.availability", { id: i.id, isAvailable: !i.isAvailable }),
                        )
                      }
                    >
                      {i.isAvailable ? "Yes" : "No"}
                    </button>
                  </td>
                  <td>
                    <button
                      onClick={() => void run(() => rpc("menu.item.deactivate", { id: i.id }))}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
      {error && (
        <div role="alert" className="form-error">
          {error}
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import { rpc } from "../rpc";

interface Category {
  id: number;
  name: string;
  items: MenuItem[];
}
interface MenuItem {
  id: number;
  name: string;
  priceCents: number;
  isAvailable: boolean;
}
interface Line {
  orderItemId: number;
  nameSnapshot: string;
  quantity: number;
  lineTotalCents: number;
}
interface Order {
  id: number;
  status: string;
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  orderItems: Line[];
}

const money = (c: number) => `$${(c / 100).toFixed(2)}`;

export default function PosView({ role }: { role: string }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeCat, setActiveCat] = useState<number | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [discount, setDiscount] = useState("");
  const [cashTendered, setCashTendered] = useState("");

  const loadMenu = useCallback(async () => {
    setCategories(await rpc<Category[]>("menu.list"));
  }, []);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);
  useEffect(() => {
    if (activeCat === null && categories.length > 0) setActiveCat(categories[0].id);
  }, [categories, activeCat]);

  const guard = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed.");
    }
  };

  const startOrder = () => guard(async () => setOrder(await rpc<Order>("order.create")));
  const add = (id: number) =>
    guard(async () =>
      setOrder(
        await rpc<Order>("order.addItem", { orderId: order!.id, menuItemId: id, quantity: 1 }),
      ),
    );
  const removeLine = (lineId: number) =>
    guard(async () =>
      setOrder(await rpc<Order>("order.removeItem", { orderId: order!.id, orderItemId: lineId })),
    );
  const applyDiscount = () =>
    guard(async () => {
      const cents = Math.round(parseFloat(discount || "0") * 100);
      setOrder(
        await rpc<Order>("order.setDiscountTax", {
          orderId: order!.id,
          discountCents: cents,
          discountReason: "Manager approval",
        }),
      );
    });
  const confirm = () =>
    guard(async () => {
      await rpc("order.confirm", { orderId: order!.id });
      setNotice(`Order #${order!.id} sent to kitchen.`);
      setOrder(null);
    });

  const payCash = () =>
    guard(async () => {
      const tendered = cashTendered ? Math.round(parseFloat(cashTendered) * 100) : undefined;
      const res = await rpc<{ changeCents: number }>("payment.pay", {
        orderId: order!.id,
        tenders: [
          {
            method: "CASH",
            amountCents: order!.totalCents,
            ...(tendered !== undefined ? { tenderedCents: tendered } : {}),
          },
        ],
      });
      setNotice(`Paid. Change due ${money(res.changeCents)}.`);
      setOrder(null);
      setCashTendered("");
    });
  const payCard = () =>
    guard(async () => {
      await rpc("payment.pay", {
        orderId: order!.id,
        tenders: [{ method: "CARD", amountCents: order!.totalCents }],
      });
      setNotice("Card payment recorded.");
      setOrder(null);
    });

  const items = categories.find((c) => c.id === activeCat)?.items ?? [];

  return (
    <div className="pos">
      {!order ? (
        <button className="primary" onClick={() => void startOrder()}>
          New order
        </button>
      ) : (
        <div className="pos-grid">
          <section className="pos-menu">
            <div className="chips">
              {categories.map((c) => (
                <button
                  key={c.id}
                  className={c.id === activeCat ? "chip active" : "chip"}
                  onClick={() => setActiveCat(c.id)}
                >
                  {c.name}
                </button>
              ))}
            </div>
            <div className="tiles">
              {items.map((i) => (
                <button
                  key={i.id}
                  className="tile"
                  disabled={!i.isAvailable}
                  onClick={() => void add(i.id)}
                >
                  <strong>{i.name}</strong>
                  <span>{money(i.priceCents)}</span>
                  {!i.isAvailable && <em>Unavailable</em>}
                </button>
              ))}
            </div>
          </section>
          <aside className="cart">
            <h3>Order #{order.id}</h3>
            <table>
              <tbody>
                {order.orderItems.map((li) => (
                  <tr key={li.orderItemId}>
                    <td>
                      {li.quantity}× {li.nameSnapshot}
                    </td>
                    <td>{money(li.lineTotalCents)}</td>
                    <td>
                      <button className="link" onClick={() => void removeLine(li.orderItemId)}>
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="totals">
              <dt>Subtotal</dt>
              <dd>{money(order.subtotalCents)}</dd>
              <dt>Discount</dt>
              <dd>-{money(order.discountCents)}</dd>
              <dt>Tax ({(order.taxRateBps / 100).toFixed(2)}%)</dt>
              <dd>{money(order.taxCents)}</dd>
              <dt>Total</dt>
              <dd data-testid="pos-total">{money(order.totalCents)}</dd>
            </dl>
            {role === "MANAGER" || role === "ADMIN" ? (
              <div className="row">
                <input
                  placeholder="Discount $"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                />
                <button onClick={() => void applyDiscount()}>Apply</button>
              </div>
            ) : null}
            {order.status === "DRAFT" ? (
              <div className="row">
                <input
                  placeholder="Cash tendered $"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                />
              </div>
            ) : null}
            <div className="row actions">
              {order.status === "DRAFT" ? (
                <>
                  <button onClick={() => void confirm()}>Confirm → Kitchen</button>
                  <button
                    className="primary"
                    disabled={order.totalCents <= 0}
                    onClick={() => void payCash()}
                  >
                    Pay Cash
                  </button>
                  <button
                    className="primary"
                    disabled={order.totalCents <= 0}
                    onClick={() => void payCard()}
                  >
                    Pay Card
                  </button>
                  <button onClick={() => setOrder(null)}>Discard</button>
                </>
              ) : null}
            </div>
          </aside>
        </div>
      )}
      {error && (
        <div role="alert" className="form-error">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="form-ok">
          {notice}
        </div>
      )}
    </div>
  );
}

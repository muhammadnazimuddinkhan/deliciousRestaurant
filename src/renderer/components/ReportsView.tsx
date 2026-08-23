import { useCallback, useEffect, useState } from "react";
import { rpc } from "../rpc";

const money = (c: number) => `$${(c / 100).toFixed(2)}`;

export default function ReportsView() {
  const [range, setRange] = useState({ from: "", to: "" });
  const [sales, setSales] = useState<Record<string, number> | null>(null);
  const [top, setTop] = useState<{ name: string; quantity: number; revenueCents: number }[]>([]);
  const [cats, setCats] = useState<{ category: string; revenueCents: number }[]>([]);
  const [mix, setMix] = useState<{ method: string; status: string; amountCents: number }[]>([]);
  const [refunds, setRefunds] = useState<{
    cancelledCount: number;
    refundCount: number;
    refundTotalCents: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const p: Record<string, string> = {};
      if (range.from) p.from = range.from;
      if (range.to) p.to = range.to;
      setSales(await rpc<Record<string, number>>("report.salesSummary", p));
      setTop(await rpc("report.topItems", { ...p, limit: 10 }));
      setCats(await rpc("report.categorySales", p));
      setMix(await rpc("report.paymentMix", p));
      setRefunds(await rpc("report.refundsCancellations", p));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Load failed.");
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="admin">
      <div className="row wrap">
        <label>
          From{" "}
          <input
            type="date"
            value={range.from}
            onChange={(e) => setRange({ ...range, from: e.target.value })}
          />
        </label>
        <label>
          To{" "}
          <input
            type="date"
            value={range.to}
            onChange={(e) => setRange({ ...range, to: e.target.value })}
          />
        </label>
      </div>
      {error && (
        <div role="alert" className="form-error">
          {error}
        </div>
      )}
      {sales && (
        <section className="card">
          <h3>Sales summary</h3>
          <dl className="totals wide">
            <dt>Orders</dt>
            <dd data-testid="report-orders">{sales.orderCount}</dd>
            <dt>Subtotal</dt>
            <dd>{money(sales.subtotalCents)}</dd>
            <dt>Discounts</dt>
            <dd>{money(sales.discountCents)}</dd>
            <dt>Tax</dt>
            <dd>{money(sales.taxCents)}</dd>
            <dt>Total revenue</dt>
            <dd data-testid="report-total">{money(sales.totalCents)}</dd>
          </dl>
        </section>
      )}
      <div className="cols2">
        <section className="card">
          <h3>Top items</h3>
          <table className="grid">
            <tbody>
              {top.map((t) => (
                <tr key={t.name}>
                  <td>
                    {t.quantity}× {t.name}
                  </td>
                  <td>{money(t.revenueCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card">
          <h3>By category</h3>
          <table className="grid">
            <tbody>
              {cats.map((c) => (
                <tr key={c.category}>
                  <td>{c.category}</td>
                  <td>{money(c.revenueCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card">
          <h3>Payments</h3>
          <table className="grid">
            <tbody>
              {mix.map((m, i) => (
                <tr key={i}>
                  <td>
                    {m.method} ({m.status})
                  </td>
                  <td>{money(m.amountCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card">
          <h3>Cancellations & refunds</h3>
          {refunds && (
            <ul className="ledger">
              <li>Cancelled orders: {refunds.cancelledCount}</li>
              <li>Refunded orders: {refunds.refundCount}</li>
              <li>Refunded total: {money(refunds.refundTotalCents)}</li>
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

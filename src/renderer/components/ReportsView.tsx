import { useCallback, useEffect, useState } from "react";
import { rpc } from "../rpc";
import { formatPkr } from "../lib/currency";
import Button from "./ui/Button";
import Card, { TableCard } from "./ui/Card";
import EmptyState from "./ui/EmptyState";
import ErrorState from "./ui/ErrorState";
import Spinner from "./ui/Spinner";

interface SalesSummary {
  from: string;
  to: string;
  orderCount: number;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
}

export default function ReportsView() {
  const [range, setRange] = useState({ from: "", to: "" });
  const [loading, setLoading] = useState(true);
  const [sales, setSales] = useState<SalesSummary | null>(null);
  const [top, setTop] = useState<{ name: string; quantity: number; revenueCents: number }[]>([]);
  const [cats, setCats] = useState<{ category: string; revenueCents: number }[]>([]);
  const [mix, setMix] = useState<{ method: string; status: string; amountCents: number }[]>([]);
  const [refunds, setRefunds] = useState<{
    cancelledCount: number;
    refundCount: number;
    refundTotalCents: number;
  } | null>(null);
  const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const p: Record<string, string> = {};
    if (range.from) p.from = range.from;
    if (range.to) p.to = range.to;

    const tasks: [string, () => Promise<void>][] = [
      ["summary", async () => setSales(await rpc<SalesSummary>("report.salesSummary", p))],
      ["top", async () => setTop(await rpc("report.topItems", { ...p, limit: 10 }))],
      ["cats", async () => setCats(await rpc("report.categorySales", p))],
      ["mix", async () => setMix(await rpc("report.paymentMix", p))],
      ["refunds", async () => setRefunds(await rpc("report.refundsCancellations", p))],
    ];

    const errors: Record<string, string> = {};
    await Promise.all(
      tasks.map(async ([key, fn]) => {
        try {
          await fn();
        } catch (e) {
          errors[key] = e instanceof Error ? e.message : "Load failed.";
        }
      }),
    );
    setSectionErrors(errors);
    setLoading(false);
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="page" data-testid="reports-screen">
      <div className="page-head">
        <div>
          <h2>Reports</h2>
          <p>Sales performance for the selected date range.</p>
        </div>
        <div className="row">
          <label className="field">
            <label htmlFor="rep-from">From</label>
            <input
              id="rep-from"
              type="date"
              className="input"
              value={range.from}
              onChange={(e) => setRange({ ...range, from: e.target.value })}
            />
          </label>
          <label className="field">
            <label htmlFor="rep-to">To</label>
            <input
              id="rep-to"
              type="date"
              className="input"
              value={range.to}
              onChange={(e) => setRange({ ...range, to: e.target.value })}
            />
          </label>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void load()}
            style={{ alignSelf: "flex-end" }}
          >
            Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="loading-block">
          <Spinner lg /> Crunching numbers…
        </div>
      ) : null}

      {sectionErrors.summary ? (
        <ErrorState message={sectionErrors.summary} onRetry={() => void load()} />
      ) : sales ? (
        <>
          <div className="dash-grid" data-testid="report-summary">
            <StatCard label="Orders" value={String(sales.orderCount)} testId="report-orders" />
            <StatCard label="Subtotal" value={formatPkr(sales.subtotalCents)} />
            <StatCard label="Discounts" value={formatPkr(sales.discountCents)} />
            <StatCard label="Tax" value={formatPkr(sales.taxCents)} />
            <StatCard
              label="Total revenue"
              value={formatPkr(sales.totalCents)}
              testId="report-total"
              highlight
            />
          </div>
        </>
      ) : null}

      <div className="cols-2">
        {sectionErrors.top ? (
          <ErrorState message={`Top items: ${sectionErrors.top}`} />
        ) : top.length > 0 ? (
          <TableCard title="Top items">
            <table className="grid">
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="num">Sold</th>
                  <th className="num">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {top.map((t) => (
                  <tr key={t.name}>
                    <td>{t.name}</td>
                    <td className="num">{t.quantity}</td>
                    <td className="num">{formatPkr(t.revenueCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>
        ) : (
          !loading && <EmptyState title="No item sales in range" />
        )}

        {sectionErrors.cats ? (
          <ErrorState message={`Categories: ${sectionErrors.cats}`} />
        ) : cats.length > 0 ? (
          <TableCard title="Revenue by category">
            <table className="grid">
              <thead>
                <tr>
                  <th>Category</th>
                  <th className="num">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {cats.map((c) => (
                  <tr key={c.category}>
                    <td>{c.category}</td>
                    <td className="num">{formatPkr(c.revenueCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>
        ) : (
          !loading && <EmptyState title="No category revenue in range" />
        )}

        {sectionErrors.mix ? (
          <ErrorState message={`Payments: ${sectionErrors.mix}`} />
        ) : mix.length > 0 ? (
          <TableCard title="Payment methods">
            <table className="grid">
              <thead>
                <tr>
                  <th>Method (status)</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {mix.map((m, i) => (
                  <tr key={i}>
                    <td>
                      {m.method} ({m.status})
                    </td>
                    <td className="num">{formatPkr(m.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>
        ) : (
          !loading && <EmptyState title="No payments in range" />
        )}

        {sectionErrors.refunds ? (
          <ErrorState message={`Refunds: ${sectionErrors.refunds}`} />
        ) : refunds ? (
          <Card title="Cancellations & refunds">
            <ul className="ledger stack" style={{ gap: "var(--s-2)" }}>
              <li>Cancelled orders: {refunds.cancelledCount}</li>
              <li>Refunded orders: {refunds.refundCount}</li>
              <li>Refunded total: {formatPkr(refunds.refundTotalCents)}</li>
            </ul>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  testId,
  highlight,
}: {
  label: string;
  value: string;
  testId?: string;
  highlight?: boolean;
}) {
  return (
    <div className="stat-card">
      <span className="stat-label">{label}</span>
      <span
        className="stat-value"
        data-testid={testId}
        style={highlight ? { color: "var(--c-primary)" } : undefined}
      >
        {value}
      </span>
    </div>
  );
}

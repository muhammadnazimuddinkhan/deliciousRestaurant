import { useCallback, useEffect, useState } from "react";
import { rpc } from "../rpc";
import { formatPkr } from "../lib/currency";
import { TableCard } from "./ui/Card";
import EmptyState from "./ui/EmptyState";
import ErrorState from "./ui/ErrorState";
import Spinner from "./ui/Spinner";
import Badge from "./ui/Badge";
import Button from "./ui/Button";
import {
  AlertIcon,
  BoxesIcon,
  CartIcon,
  ChartIcon,
  DashboardIcon,
  DrawerIcon,
  FlameIcon,
} from "./ui/icons";

interface Me {
  userId: number;
  username: string;
  role: string;
}

interface SalesSummary {
  orderCount: number;
  subtotalCents: number;
  totalCents: number;
}

interface DrawerNow {
  id: number;
  status: string;
  openingFloatCents: number;
  expectedCashCents?: number | null;
}

interface RecentOrder {
  id: number;
  status: string;
  totalCents: number;
  paidAt: string | null;
  createdAt: string;
}

export default function DashboardView({ user }: { user: Me }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sales, setSales] = useState<SalesSummary | null>(null);
  const [drawer, setDrawer] = useState<DrawerNow | null>(null);
  const [pendingKitchen, setPendingKitchen] = useState<number | null>(null);
  const [lowStock, setLowStock] = useState<
    { id: number; name: string; quantity: number; lowStockThreshold: number }[]
  >([]);
  const [recent, setRecent] = useState<RecentOrder[] | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const today = new Date();
      const from = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      const range = { from, to: from };
      const [s, d, k, l, r] = await Promise.allSettled([
        rpc<SalesSummary>("report.salesSummary", range),
        rpc<DrawerNow | null>("drawer.current"),
        rpc<{ length: number }[]>("kitchen.board"),
        rpc<typeof lowStock>("inventory.lowStock"),
        rpc<{ orders: RecentOrder[] }>("report.recentOrders", { limit: 8 }),
      ]);
      if (s.status === "fulfilled") setSales(s.value);
      if (d.status === "fulfilled") setDrawer(d.value);
      if (k.status === "fulfilled") setPendingKitchen(k.value.length);
      if (l.status === "fulfilled") setLowStock(l.value);
      if (r.status === "fulfilled") setRecent(r.value.orders);
      if (s.status === "rejected" && d.status === "rejected" && k.status === "rejected") {
        throw new Error("Unable to load dashboard data.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="page">
        <div className="loading-block">
          <Spinner lg /> Loading dashboard…
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page">
        <ErrorState message={error} onRetry={() => void load()} />
      </div>
    );
  }

  const aov = sales && sales.orderCount > 0 ? sales.totalCents / sales.orderCount : null;

  const quickActions = (
    <>
      {user.role === "ADMIN" || user.role === "MANAGER" || user.role === "CASHIER" ? (
        <Button
          variant="primary"
          onClick={() => document.dispatchEvent(new CustomEvent("nav", { detail: "pos" }))}
        >
          <CartIcon size={15} /> New sale
        </Button>
      ) : null}
      <Button
        variant="ghost"
        onClick={() => document.dispatchEvent(new CustomEvent("nav", { detail: "reports" }))}
      >
        <ChartIcon size={15} /> Reports
      </Button>
    </>
  );

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h2>Good day, {user.username}</h2>
          <p>Live figures from your store — nothing here is estimated.</p>
        </div>
        <div className="row">
          {quickActions}
          <Button variant="ghost" size="sm" onClick={() => void load()}>
            Refresh
          </Button>
        </div>
      </div>

      <div className="dash-grid" data-testid="dash-grid">
        {sales ? (
          <>
            <StatCard
              icon={<ChartIcon size={14} />}
              label="Today's sales"
              value={formatPkr(sales.totalCents)}
              testId="dash-sales"
            />
            <StatCard
              icon={<CartIcon size={14} />}
              label="Today's orders"
              value={String(sales.orderCount)}
              testId="dash-orders"
            />
            <StatCard
              icon={<DashboardIcon size={14} />}
              label="Avg. order value"
              value={aov === null ? "—" : formatPkr(Math.round(aov))}
              sub="total ÷ orders"
              testId="dash-aov"
            />
          </>
        ) : null}

        {drawer ? (
          <StatCard
            icon={<DrawerIcon size={14} />}
            label="Cash drawer"
            value={
              drawer.status === "OPEN"
                ? formatPkr(drawer.expectedCashCents ?? drawer.openingFloatCents) + " expected"
                : "Closed"
            }
            sub={drawer.status === "OPEN" ? "Session #" + drawer.id + " · open" : "No open session"}
            tone={drawer.status === "OPEN" ? "ok" : undefined}
            testId="dash-drawer"
          />
        ) : null}

        {pendingKitchen !== null ? (
          <StatCard
            icon={<FlameIcon size={14} />}
            label="In kitchen"
            value={String(pendingKitchen)}
            sub={pendingKitchen > 0 ? "active tickets" : "all clear"}
            tone={pendingKitchen > 0 ? "warn" : "ok"}
            testId="dash-kitchen"
          />
        ) : null}

        {lowStock.length > 0 ? (
          <StatCard
            icon={<AlertIcon size={14} />}
            label="Low stock"
            value={String(lowStock.length)}
            sub={
              lowStock
                .slice(0, 2)
                .map((i) => i.name)
                .join(", ") + (lowStock.length > 2 ? ` +${lowStock.length - 2} more` : "")
            }
            tone="danger"
            testId="dash-lowstock"
          />
        ) : (
          <StatCard
            icon={<BoxesIcon size={14} />}
            label="Low stock"
            value="None"
            sub="All items healthy"
            testId="dash-lowstock"
          />
        )}
      </div>

      {recent ? (
        recent.length === 0 ? (
          <EmptyState
            icon={<CartIcon size={26} />}
            title="No transactions yet"
            hint="Completed orders will appear here."
          />
        ) : (
          <TableCard title="Recent transactions">
            <table className="grid">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Status</th>
                  <th>Paid at</th>
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody data-testid="dash-recent">
                {recent.map((o) => (
                  <tr key={o.id}>
                    <td>#{o.id}</td>
                    <td>
                      <Badge
                        tone={
                          o.status === "REFUNDED" || o.status === "CANCELLED"
                            ? "danger"
                            : o.status === "PAID" || o.status === "COMPLETED"
                              ? "ok"
                              : "info"
                        }
                      >
                        {o.status}
                      </Badge>
                    </td>
                    <td>{o.paidAt ? new Date(o.paidAt).toLocaleTimeString() : "—"}</td>
                    <td className="num">{formatPkr(o.totalCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>
        )
      ) : null}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  sub,
  tone,
  testId,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  tone?: "ok" | "warn" | "danger";
  testId?: string;
}) {
  return (
    <div className="stat-card" data-testid={testId}>
      <span className="stat-label">
        {icon}
        {label}
      </span>
      <span className="stat-value">{value}</span>
      {sub ? <span className="stat-sub">{sub}</span> : null}
      {tone ? (
        <Badge tone={tone}>
          {tone === "ok" ? "healthy" : tone === "warn" ? "attention" : "action needed"}
        </Badge>
      ) : null}
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import { rpc } from "../rpc";
import { formatPkr, formatPkrSigned, parseRupeesToCents } from "../lib/currency";
import Badge from "./ui/Badge";
import Button from "./ui/Button";
import Card, { TableCard } from "./ui/Card";
import EmptyState from "./ui/EmptyState";
import ErrorState from "./ui/ErrorState";
import Spinner from "./ui/Spinner";

interface Session {
  id: number;
  status: string;
  openingFloatCents: number;
  expectedCashCents?: number | null;
  countedCashCents?: number | null;
  varianceCents?: number | null;
  openedAt: string;
  closedAt?: string | null;
}

export default function DrawerView({ role }: { role: string }) {
  const [current, setCurrent] = useState<Session | null>(null);
  const [history, setHistory] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [float, setFloat] = useState("");
  const [counted, setCounted] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const canClose = role === "MANAGER" || role === "ADMIN";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setCurrent(await rpc<Session | null>("drawer.current"));
      if (canClose) setHistory(await rpc<Session[]>("drawer.history"));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load drawer.");
    } finally {
      setLoading(false);
    }
  }, [canClose]);
  useEffect(() => {
    void load();
  }, [load]);

  const open = () =>
    void (async () => {
      setError(null);
      setNotice(null);
      try {
        await rpc("drawer.open", { openingFloatCents: parseRupeesToCents(float || "0") });
        await load();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed.");
      }
    })();

  const close = () =>
    void (async () => {
      setError(null);
      setNotice(null);
      try {
        const s = await rpc<Session>("drawer.close", {
          countedCashCents: parseRupeesToCents(counted || "0"),
        });
        setNotice(`Drawer closed. Variance ${formatPkrSigned(s.varianceCents ?? 0)}.`);
        setCounted("");
        await load();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed.");
      }
    })();

  if (loading) {
    return (
      <div className="loading-block">
        <Spinner lg /> Loading cash drawer…
      </div>
    );
  }

  return (
    <div className="page" data-testid="drawer-screen">
      <div className="page-head">
        <div>
          <h2>Cash drawer</h2>
          <p>Physical cash tracking with manager reconciliation.</p>
        </div>
      </div>

      {error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {notice ? (
        <div role="status" className="form-alert success">
          {notice}
        </div>
      ) : null}

      {!current ? (
        <Card title="Open drawer session">
          <div className="toolbar">
            <input
              className="input"
              style={{ width: 220 }}
              placeholder="Opening float (Rs.)"
              inputMode="decimal"
              value={float}
              onChange={(e) => setFloat(e.target.value)}
              aria-label="Opening float in rupees"
            />
            <Button variant="primary" onClick={open}>
              Open session
            </Button>
          </div>
        </Card>
      ) : (
        <Card
          title={`Session #${current.id}`}
          actions={
            <Badge tone="ok">OPEN · since {new Date(current.openedAt).toLocaleTimeString()}</Badge>
          }
        >
          <div
            className="dash-grid"
            style={{ gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))" }}
          >
            <StatBlock label="Opening float" value={formatPkr(current.openingFloatCents)} />
            <StatBlock
              label="Expected cash now"
              value={formatPkr(current.expectedCashCents ?? current.openingFloatCents)}
              testId="expected-cash"
              highlight
            />
          </div>
          {canClose ? (
            <div className="toolbar" style={{ marginTop: "var(--s-5)" }}>
              <input
                className="input"
                style={{ width: 220 }}
                placeholder="Counted cash (Rs.)"
                inputMode="decimal"
                value={counted}
                onChange={(e) => setCounted(e.target.value)}
                aria-label="Counted cash in rupees"
              />
              <Button variant="brand" onClick={close}>
                Close drawer
              </Button>
            </div>
          ) : (
            <p style={{ color: "var(--c-text-dim)", fontSize: "var(--fs-sm)" }}>
              Closing requires a MANAGER or ADMIN.
            </p>
          )}
        </Card>
      )}

      {canClose && history.length > 0 ? (
        <TableCard title="Session history">
          <table className="grid">
            <thead>
              <tr>
                <th>Session</th>
                <th>Opened</th>
                <th>Closed</th>
                <th className="num">Opening float</th>
                <th className="num">Expected</th>
                <th className="num">Counted</th>
                <th className="num">Variance</th>
              </tr>
            </thead>
            <tbody>
              {history.map((s) => (
                <tr key={s.id}>
                  <td>#{s.id}</td>
                  <td>{new Date(s.openedAt).toLocaleString()}</td>
                  <td>{s.closedAt ? new Date(s.closedAt).toLocaleTimeString() : "—"}</td>
                  <td className="num">{formatPkr(s.openingFloatCents)}</td>
                  <td className="num">{formatPkr(s.expectedCashCents ?? s.openingFloatCents)}</td>
                  <td className="num">
                    {s.countedCashCents != null ? formatPkr(s.countedCashCents) : "—"}
                  </td>
                  <td className="num">{formatPkrSigned(s.varianceCents ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      ) : canClose ? (
        <EmptyState
          title="No previous sessions"
          hint="Closed sessions will be listed here for reconciliation."
        />
      ) : null}
    </div>
  );
}

function StatBlock({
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

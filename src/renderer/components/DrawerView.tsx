import { useCallback, useEffect, useState } from "react";
import { rpc } from "../rpc";

const money = (c: number) => `$${(c / 100).toFixed(2)}`;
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
  const [float, setFloat] = useState("");
  const [counted, setCounted] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setCurrent(await rpc<Session | null>("drawer.current"));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const open = () =>
    void (async () => {
      setError(null);
      setNotice(null);
      try {
        await rpc("drawer.open", { openingFloatCents: Math.round(parseFloat(float || "0") * 100) });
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
          countedCashCents: Math.round(parseFloat(counted || "0") * 100),
        });
        setNotice(`Drawer closed. Variance ${money(s.varianceCents ?? 0)}.`);
        setCounted("");
        await load();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed.");
      }
    })();

  return (
    <div className="admin">
      {!current ? (
        <section className="card">
          <h3>Open drawer session</h3>
          <div className="row">
            <input
              placeholder="Opening float $"
              value={float}
              onChange={(e) => setFloat(e.target.value)}
            />
            <button onClick={open}>Open</button>
          </div>
        </section>
      ) : (
        <section className="card">
          <h3>
            Session #{current.id} · opened {new Date(current.openedAt).toLocaleTimeString()}
          </h3>
          <dl className="totals wide">
            <dt>Opening float</dt>
            <dd>{money(current.openingFloatCents)}</dd>
            <dt>Expected cash now</dt>
            <dd data-testid="expected-cash">
              {money(current.expectedCashCents ?? current.openingFloatCents)}
            </dd>
          </dl>
          {(role === "MANAGER" || role === "ADMIN") && (
            <div className="row">
              <input
                placeholder="Counted cash $"
                value={counted}
                onChange={(e) => setCounted(e.target.value)}
              />
              <button onClick={close}>Close drawer</button>
            </div>
          )}
        </section>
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

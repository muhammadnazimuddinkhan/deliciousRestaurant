import { useCallback, useEffect, useState } from "react";
import type { HealthResult } from "../global.d";

type State =
  | { kind: "checking" }
  | { kind: "operational"; latencyMs: number }
  | { kind: "failure"; userMessage: string; latencyMs: number };

function toState(r: HealthResult): State {
  if (r.status === "ok") return { kind: "operational", latencyMs: r.latencyMs };
  return {
    kind: "failure",
    userMessage: r.userMessage ?? "System check failed.",
    latencyMs: r.latencyMs,
  };
}

export default function StatusArea() {
  const [state, setState] = useState<State>({ kind: "checking" });

  const refresh = useCallback(async () => {
    setState({ kind: "checking" });
    try {
      const result = await window.api.checkHealth();
      setState(toState(result));
    } catch {
      setState({
        kind: "failure",
        userMessage: "Internal services are unreachable. Please restart the application.",
        latencyMs: -1,
      });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <section className="status-area">
      <h2>System status</h2>
      {state.kind === "checking" && <p role="status">Checking…</p>}
      {state.kind === "operational" && (
        <p role="status" data-testid="health-ok">
          Operational (services + database reachable, {state.latencyMs} ms)
        </p>
      )}
      {state.kind === "failure" && (
        <div role="alert" data-testid="health-failure">
          <p>{state.userMessage}</p>
          <button onClick={() => void refresh()}>Retry</button>
        </div>
      )}
    </section>
  );
}

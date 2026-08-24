import { useCallback, useEffect, useState } from "react";
import type { HealthResult } from "../global.d";
import { rpc } from "../rpc";
import Badge from "./ui/Badge";
import Button from "./ui/Button";
import Card from "./ui/Card";
import ErrorState from "./ui/ErrorState";
import Spinner from "./ui/Spinner";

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

interface Profile {
  name: string;
  address: string;
  phone: string;
  receiptFooter: string;
}

const DEFAULTS: Profile = {
  name: "Delicious Restaurant",
  address: "",
  phone: "",
  receiptFooter: "",
};

export default function StatusArea() {
  const [state, setState] = useState<State>({ kind: "checking" });
  const [profile, setProfile] = useState<Profile>(DEFAULTS);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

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
    void rpc<Profile>("settings.getProfile")
      .then(setProfile)
      .catch(() => undefined);
  }, [refresh]);

  const save = async () => {
    setSaving(true);
    setSavedMsg(null);
    setProfileError(null);
    try {
      setProfile(await rpc<Profile>("settings.updateRestaurantProfile", { ...profile }));
      setSavedMsg("Restaurant profile saved — new receipts will use it.");
    } catch (e) {
      setProfileError(e instanceof Error ? e.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof Profile, label: string, placeholder: string, maxLength: number) => (
    <div className="field">
      <label htmlFor={`pf-${key}`}>{label}</label>
      <input
        id={`pf-${key}`}
        className="input"
        value={profile[key]}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(e) => setProfile({ ...profile, [key]: e.target.value })}
      />
    </div>
  );

  return (
    <div className="page" data-testid="system-screen">
      <div className="page-head">
        <div>
          <h2>System</h2>
          <p>Application health and restaurant identity used on receipts.</p>
        </div>
      </div>

      <Card
        title="System status"
        actions={
          state.kind === "operational" ? (
            <Badge tone="ok">Operational</Badge>
          ) : state.kind === "checking" ? (
            <Badge tone="info">Checking</Badge>
          ) : (
            <Badge tone="danger">Failure</Badge>
          )
        }
      >
        {state.kind === "checking" && (
          <p role="status" className="row">
            <Spinner /> Checking services and database…
          </p>
        )}
        {state.kind === "operational" && (
          <p role="status" data-testid="health-ok">
            Operational — services and database reachable in {state.latencyMs} ms.
          </p>
        )}
        {state.kind === "failure" && (
          <div role="alert" data-testid="health-failure">
            <ErrorState message={state.userMessage} onRetry={() => void refresh()} />
          </div>
        )}
      </Card>

      <Card title="Restaurant profile">
        <p style={{ color: "var(--c-text-dim)", marginBottom: "var(--s-4)" }}>
          Shown on receipts. Leave optional fields blank to omit them.
        </p>
        <div className="stack">
          <div className="toolbar">
            {field("name", "Restaurant name", "e.g. Delicious Restaurant", 60)}
          </div>
          {field("address", "Address", "Street, city", 200)}
          <div className="toolbar">
            {field("phone", "Phone", "+92 300 0000000", 40)}
            {field("receiptFooter", "Receipt footer", "Thank-you message", 200)}
          </div>

          {savedMsg ? (
            <div role="status" className="form-alert success">
              {savedMsg}
            </div>
          ) : null}
          {profileError ? (
            <div role="alert" className="form-alert error">
              {profileError}
            </div>
          ) : null}

          <div>
            <Button variant="primary" disabled={saving} onClick={() => void save()}>
              {saving ? "Saving…" : "Save profile"}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

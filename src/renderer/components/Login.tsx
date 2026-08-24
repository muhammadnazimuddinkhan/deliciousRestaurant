import { useCallback, useEffect, useState } from "react";
import { rpc } from "../rpc";
import type { HealthResult } from "../global";
import Button from "./ui/Button";
import { AlertIcon, UtensilsIcon } from "./ui/icons";

interface Me {
  userId: number;
  username: string;
  role: string;
}

export default function Login({
  needsSetup,
  onAuthed,
}: {
  needsSetup: boolean;
  onAuthed: (token: string, user: Me) => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async () => {
    if (!username.trim() || !password) {
      setError("Enter a username and password.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (needsSetup) {
        await rpc("auth.setupFirstAdmin", { username: username.trim(), password });
      }
      const res = await rpc<{ token: string; user: Me }>("auth.login", {
        username: username.trim(),
        password,
      });
      onAuthed(res.token, res.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign in failed.");
      setBusy(false);
    }
  }, [username, password, needsSetup, onAuthed]);

  return (
    <div className="login-screen">
      <div className="login-card">
        <h1>
          <UtensilsIcon />
          Delicious Restaurant
        </h1>
        <p>{needsSetup ? "Create your administrator to get started." : "Sign in to continue."}</p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="field">
            <label htmlFor="login-username">Username</label>
            <input
              id="login-username"
              className="input"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoFocus
            />
          </div>
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              className="input"
              type="password"
              autoComplete="current-password"
              placeholder={needsSetup ? "At least 8 characters" : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void submit()}
            />
          </div>

          {error ? (
            <div role="alert" className="form-alert error">
              <AlertIcon size={16} /> {error}
            </div>
          ) : null}

          <Button variant="brand" block size="lg" disabled={busy} onClick={() => void submit()}>
            {busy ? "Please wait…" : needsSetup ? "Create administrator" : "Sign in"}
          </Button>
        </form>

        <small>Passwords are at least 8 characters and stored salted-hashed.</small>
      </div>
    </div>
  );
}

export function useHealth(intervalMs = 15000): {
  health: HealthResult | null;
  refresh: () => void;
} {
  const [health, setHealth] = useState<HealthResult | null>(null);
  const refresh = useCallback(() => {
    window.api
      .checkHealth()
      .then(setHealth)
      .catch(() =>
        setHealth({ status: "error", latencyMs: -1, userMessage: "Status check failed." }),
      );
  }, []);
  useEffect(() => {
    refresh();
    const t = window.setInterval(refresh, intervalMs);
    return () => window.clearInterval(t);
  }, [refresh, intervalMs]);
  return { health, refresh };
}

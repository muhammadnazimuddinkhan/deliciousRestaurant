import { useState } from "react";
import { rpc } from "../rpc";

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
  onAuthed: (t: string, u: Me) => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (needsSetup) {
        const u = await rpc<Me>("auth.setupFirstAdmin", { username, password });
        const login = await rpc<{ token: string; user: Me }>("auth.login", { username, password });
        onAuthed(login.token, login.user ?? u);
      } else {
        const res = await rpc<{ token: string; user: Me }>("auth.login", { username, password });
        onAuthed(res.token, res.user);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-card">
      <h1>Delicious Restaurant</h1>
      <p>{needsSetup ? "Create the administrator account to begin." : "Sign in to continue."}</p>
      <label>
        Username
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
        />
      </label>
      <label>
        Password
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void submit()}
          autoComplete="current-password"
        />
      </label>
      {error && (
        <div role="alert" className="form-error">
          {error}
        </div>
      )}
      <button disabled={busy || !username || !password} onClick={() => void submit()}>
        {needsSetup ? "Create administrator" : "Sign in"}
      </button>
      <small>Passwords are at least 8 characters and stored salted-hashed.</small>
    </div>
  );
}

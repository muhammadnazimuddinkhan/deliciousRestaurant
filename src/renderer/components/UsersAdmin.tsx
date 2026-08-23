import { useCallback, useEffect, useState } from "react";
import { rpc } from "../rpc";

interface U {
  id: number;
  username: string;
  role: string;
  isActive: boolean;
}

export default function UsersAdmin() {
  const [users, setUsers] = useState<U[]>([]);
  const [audit, setAudit] = useState<
    { id: number; action: string; createdAt: string; userId: number | null }[]
  >([]);
  const [form, setForm] = useState({ username: "", password: "", role: "CASHIER" });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setUsers(await rpc<U[]>("user.list"));
    setAudit(await rpc("audit.list", { limit: 15 }));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed.");
    }
  };

  return (
    <div className="admin">
      <section className="card">
        <h3>Create user</h3>
        <div className="row wrap">
          <input
            placeholder="Username"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
          />
          <input
            type="password"
            placeholder="Password (8+)"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {["ADMIN", "MANAGER", "CASHIER", "KITCHEN", "INVENTORY"].map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <button
            onClick={() =>
              void run(async () => {
                await rpc("user.create", form);
                setForm({ username: "", password: "", role: "CASHIER" });
              })
            }
          >
            Create
          </button>
        </div>
      </section>
      <section className="card">
        <h3>Users</h3>
        <table className="grid">
          <thead>
            <tr>
              <th>ID</th>
              <th>Username</th>
              <th>Role</th>
              <th>Active</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.id}</td>
                <td>{u.username}</td>
                <td>{u.role}</td>
                <td>{String(u.isActive)}</td>
                <td>
                  <button
                    onClick={() =>
                      void run(() => rpc("user.setActive", { userId: u.id, isActive: !u.isActive }))
                    }
                  >
                    {u.isActive ? "Disable" : "Enable"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h3>Recent audit events</h3>
        <ul className="ledger">
          {audit.map((a) => (
            <li key={a.id}>
              {new Date(a.createdAt).toLocaleString()} · {a.action} · user#{a.userId ?? "-"}
            </li>
          ))}
        </ul>
      </section>
      {error && (
        <div role="alert" className="form-error">
          {error}
        </div>
      )}
    </div>
  );
}

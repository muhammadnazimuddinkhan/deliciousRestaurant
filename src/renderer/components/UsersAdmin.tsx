import { useCallback, useEffect, useState } from "react";
import { rpc } from "../rpc";
import Badge from "./ui/Badge";
import Button from "./ui/Button";
import Card, { TableCard } from "./ui/Card";
import ConfirmDialog from "./ui/ConfirmDialog";
import EmptyState from "./ui/EmptyState";
import ErrorState from "./ui/ErrorState";

interface U {
  id: number;
  username: string;
  role: string;
  isActive: boolean;
}

const ROLES = ["ADMIN", "MANAGER", "CASHIER", "KITCHEN", "INVENTORY"] as const;

export default function UsersAdmin() {
  const [users, setUsers] = useState<U[]>([]);
  const [audit, setAudit] = useState<
    { id: number; action: string; createdAt: string; userId: number | null }[]
  >([]);
  const [form, setForm] = useState({ username: "", password: "", role: "CASHIER" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingToggle, setPendingToggle] = useState<U | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setUsers(await rpc<U[]>("user.list"));
      setAudit(await rpc("audit.list", { limit: 15 }));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (fn: () => Promise<void>, okMessage?: string) => {
    setError(null);
    try {
      await fn();
      await load();
      if (okMessage) setNotice(okMessage);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed.");
    }
  };

  return (
    <div className="page" data-testid="users-screen">
      <div className="page-head">
        <div>
          <h2>Users & access</h2>
          <p>ADMIN-only staff administration with an audit trail.</p>
        </div>
      </div>

      {error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {notice ? (
        <div role="status" className="form-alert success">
          {notice}
        </div>
      ) : null}

      <Card title="Create user">
        <div className="toolbar">
          <input
            className="input"
            style={{ width: 180 }}
            placeholder="Username"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            aria-label="New username"
          />
          <input
            className="input"
            style={{ width: 180 }}
            type="password"
            placeholder="Password (8+)"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            aria-label="Password for the new user"
          />
          <select
            className="select"
            style={{ width: 160 }}
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}
            aria-label="Role for the new user"
          >
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <Button
            variant="primary"
            onClick={() =>
              void run(async () => {
                await rpc("user.create", form);
                setForm({ username: "", password: "", role: "CASHIER" });
              }, `User created with role ${form.role}.`)
            }
          >
            Create user
          </Button>
        </div>
      </Card>

      {loading ? (
        <div className="loading-block">Loading users…</div>
      ) : users.length === 0 ? (
        <EmptyState title="No users found" />
      ) : (
        <TableCard title={`Staff accounts (${users.length})`}>
          <table className="grid">
            <thead>
              <tr>
                <th>ID</th>
                <th>Username</th>
                <th>Role</th>
                <th>Status</th>
                <th style={{ width: 140 }}></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.id}</td>
                  <td>{u.username}</td>
                  <td>
                    <Badge tone="brand">{u.role}</Badge>
                  </td>
                  <td>
                    {u.isActive ? (
                      <Badge tone="ok">Active</Badge>
                    ) : (
                      <Badge tone="danger">Disabled</Badge>
                    )}
                  </td>
                  <td>
                    <Button
                      size="sm"
                      variant={u.isActive ? "danger" : "primary"}
                      onClick={() => setPendingToggle(u)}
                    >
                      {u.isActive ? "Disable" : "Enable"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      )}

      <Card title="Recent audit events">
        <ul className="ledger stack" style={{ gap: "var(--s-1)" }}>
          {audit.map((a) => (
            <li key={a.id}>
              {new Date(a.createdAt).toLocaleString()} · {a.action} · user#{a.userId ?? "-"}
            </li>
          ))}
        </ul>
      </Card>

      <ConfirmDialog
        open={pendingToggle !== null}
        title={pendingToggle?.isActive ? "Disable account" : "Enable account"}
        message={
          pendingToggle
            ? `${pendingToggle.isActive ? "Disable" : "Enable"} ${pendingToggle.username}? ${
                pendingToggle.isActive ? "They will be signed out and unable to log in." : ""
              }`
            : ""
        }
        confirmLabel={pendingToggle?.isActive ? "Disable account" : "Enable account"}
        danger={pendingToggle?.isActive ?? false}
        onConfirm={() => {
          const target = pendingToggle;
          setPendingToggle(null);
          if (target)
            void run(
              () => rpc("user.setActive", { userId: target.id, isActive: !target.isActive }),
              `${target.username} ${target.isActive ? "disabled" : "enabled"}.`,
            );
        }}
        onCancel={() => setPendingToggle(null)}
      />
    </div>
  );
}

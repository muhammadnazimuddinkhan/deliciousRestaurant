import { useCallback, useEffect, useState } from "react";
import StatusArea from "./components/StatusArea";
import Login from "./components/Login";
import PosView from "./components/PosView";
import KitchenView from "./components/KitchenView";
import MenuAdmin from "./components/MenuAdmin";
import InventoryView from "./components/InventoryView";
import UsersAdmin from "./components/UsersAdmin";
import ReportsView from "./components/ReportsView";
import DrawerView from "./components/DrawerView";
import { rpc, setToken } from "./rpc";

interface Me {
  userId: number;
  username: string;
  role: string;
}

const TABS: { id: string; label: string; roles: string[] }[] = [
  { id: "pos", label: "POS", roles: ["ADMIN", "MANAGER", "CASHIER"] },
  { id: "kitchen", label: "Kitchen", roles: ["ADMIN", "MANAGER", "KITCHEN"] },
  { id: "menu", label: "Menu", roles: ["ADMIN", "MANAGER"] },
  { id: "inventory", label: "Inventory", roles: ["ADMIN", "MANAGER", "INVENTORY"] },
  { id: "drawer", label: "Cash Drawer", roles: ["ADMIN", "MANAGER", "CASHIER"] },
  { id: "reports", label: "Reports", roles: ["ADMIN", "MANAGER"] },
  { id: "users", label: "Users", roles: ["ADMIN"] },
];

export default function App() {
  const [booted, setBooted] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [tab, setTab] = useState("pos");

  useEffect(() => {
    void (async () => {
      const s = await rpc<{ needsSetup: boolean; me: Me | null }>("auth.status");
      setNeedsSetup(s.needsSetup);
      setMe(s.me);
      setBooted(true);
    })().catch(() => setBooted(true));
  }, []);

  const onAuthed = useCallback(
    (token: string, user: Me) => {
      setToken(token);
      setMe(user);
      setNeedsSetup(false);
      const allowed = TABS.filter((t) => t.roles.includes(user.role));
      if (allowed.length > 0 && !allowed.some((t) => t.id === tab)) setTab(allowed[0].id);
    },
    [tab],
  );

  const logout = useCallback(async () => {
    await rpc("auth.logout").catch(() => undefined);
    setToken(null);
    setMe(null);
  }, []);

  if (!booted) return <div className="loading">Starting…</div>;

  if (!me) return <Login needsSetup={needsSetup} onAuthed={onAuthed} />;

  const visibleTabs = TABS.filter((t) => t.roles.includes(me.role));

  return (
    <div className="shell">
      <header className="shell-header">
        <h1>Delicious Restaurant</h1>
        <span className="whoami">
          {me.username} · {me.role}
          <button className="link" onClick={() => void logout()}>
            Sign out
          </button>
        </span>
      </header>
      <nav className="shell-nav">
        {visibleTabs.map((t) => (
          <button key={t.id} className={t.id === tab ? "active" : ""} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
        <button onClick={() => setTab("system")}>System</button>
      </nav>
      <main className="shell-main">
        {tab === "system" ? <StatusArea /> : null}
        {tab === "pos" && visibleTabs.some((t) => t.id === "pos") ? (
          <PosView role={me.role} />
        ) : null}
        {tab === "kitchen" && visibleTabs.some((t) => t.id === "kitchen") ? <KitchenView /> : null}
        {tab === "menu" && visibleTabs.some((t) => t.id === "menu") ? <MenuAdmin /> : null}
        {tab === "inventory" && visibleTabs.some((t) => t.id === "inventory") ? (
          <InventoryView />
        ) : null}
        {tab === "drawer" && visibleTabs.some((t) => t.id === "drawer") ? (
          <DrawerView role={me.role} />
        ) : null}
        {tab === "reports" && visibleTabs.some((t) => t.id === "reports") ? <ReportsView /> : null}
        {tab === "users" && visibleTabs.some((t) => t.id === "users") ? <UsersAdmin /> : null}
        {!["system", ...visibleTabs.map((t) => t.id)].includes(tab) ? <StatusArea /> : null}
      </main>
    </div>
  );
}

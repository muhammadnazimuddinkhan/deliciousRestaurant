import { useCallback, useEffect, useState } from "react";
import StatusArea from "./components/StatusArea";
import Login, { useHealth } from "./components/Login";
import PosView from "./components/PosView";
import OrdersView from "./components/OrdersView";
import MenuAdmin from "./components/MenuAdmin";
import InventoryView from "./components/InventoryView";
import UsersAdmin from "./components/UsersAdmin";
import ReportsView from "./components/ReportsView";
import DrawerView from "./components/DrawerView";
import DashboardView from "./components/DashboardView";
import { ToastProvider } from "./components/ui/Toast";
import Badge from "./components/ui/Badge";
import Button from "./components/ui/Button";
import {
  BookIcon,
  BoxesIcon,
  CartIcon,
  ChartIcon,
  ClipboardListIcon,
  DashboardIcon,
  DrawerIcon,
  GearIcon,
  LogoutIcon,
  UsersIcon,
  UtensilsIcon,
} from "./components/ui/icons";
import { rpc, setToken } from "./rpc";
import { clearPendingEditOrder, requestNavigation } from "./lib/posEditRequest";

interface Me {
  userId: number;
  username: string;
  role: string;
}

interface NavEntry {
  id: string;
  label: string;
  roles: string[];
  icon: React.ReactNode;
}

const NAV: NavEntry[] = [
  { id: "dashboard", label: "Dashboard", roles: ["ADMIN", "MANAGER"], icon: <DashboardIcon /> },
  { id: "pos", label: "POS", roles: ["ADMIN", "MANAGER", "CASHIER"], icon: <CartIcon /> },
  {
    id: "orders",
    label: "Orders",
    roles: ["ADMIN", "MANAGER", "KITCHEN"],
    icon: <ClipboardListIcon />,
  },
  { id: "menu", label: "Menu", roles: ["ADMIN", "MANAGER"], icon: <BookIcon /> },
  {
    id: "inventory",
    label: "Inventory",
    roles: ["ADMIN", "MANAGER", "INVENTORY"],
    icon: <BoxesIcon />,
  },
  {
    id: "drawer",
    label: "Cash Drawer",
    roles: ["ADMIN", "MANAGER", "CASHIER"],
    icon: <DrawerIcon />,
  },
  { id: "reports", label: "Reports", roles: ["ADMIN", "MANAGER"], icon: <ChartIcon /> },
  { id: "users", label: "Users", roles: ["ADMIN"], icon: <UsersIcon /> },
  { id: "system", label: "System", roles: ["ADMIN", "MANAGER"], icon: <GearIcon /> },
];

const DEFAULT_TAB: Record<string, string> = {
  ADMIN: "dashboard",
  MANAGER: "dashboard",
  CASHIER: "pos",
  KITCHEN: "orders",
  INVENTORY: "inventory",
};

export default function App() {
  const [booted, setBooted] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [tab, setTab] = useState("pos");
  const [restaurantName, setRestaurantName] = useState("Delicious Restaurant");
  const { health } = useHealth();

  useEffect(() => {
    void (async () => {
      const s = await rpc<{ needsSetup: boolean; me: Me | null }>("auth.status");
      setNeedsSetup(s.needsSetup);
      setMe(s.me);
      setBooted(true);
    })().catch(() => setBooted(true));
  }, []);

  useEffect(() => {
    if (!me) return;
    void rpc<{ name: string }>("settings.getProfile")
      .then((p) => setRestaurantName(p.name || "Delicious Restaurant"))
      .catch(() => undefined);
  }, [me]);

  useEffect(() => {
    if (!me) return;
    const onNav = (e: Event) => {
      const target = (e as CustomEvent<string>).detail;
      const entry = NAV.find((n) => n.id === target);
      if (entry && entry.roles.includes(me.role)) setTab(target);
    };
    document.addEventListener("nav", onNav as EventListener);
    return () => document.removeEventListener("nav", onNav as EventListener);
  }, [me]);

  const onAuthed = useCallback((token: string, user: Me) => {
    setToken(token);
    setMe(user);
    setNeedsSetup(false);
    setTab(DEFAULT_TAB[user.role] ?? "pos");
  }, []);

  const logout = useCallback(async () => {
    await rpc("auth.logout").catch(() => undefined);
    setToken(null);
    setMe(null);
    clearPendingEditOrder();
  }, []);

  if (!booted) return <div className="loading-block">Starting Delicious Restaurant…</div>;

  if (!me)
    return (
      <ToastProvider>
        <Login needsSetup={needsSetup} onAuthed={onAuthed} />
      </ToastProvider>
    );

  const visible = NAV.filter((n) => n.roles.includes(me.role));
  const known = visible.some((n) => n.id === tab);

  const content = () => {
    switch (tab) {
      case "dashboard":
        return <DashboardView user={me} />;
      case "pos":
        return <PosView role={me.role} user={me} />;
      case "orders":
        return <OrdersView user={me} />;
      case "menu":
        return <MenuAdmin />;
      case "inventory":
        return <InventoryView />;
      case "drawer":
        return <DrawerView role={me.role} />;
      case "reports":
        return <ReportsView />;
      case "users":
        return <UsersAdmin />;
      case "system":
        return <StatusArea />;
      default:
        return null;
    }
  };

  return (
    <ToastProvider>
      <div className="app-shell shell">
        <aside className="app-sidebar">
          <div className="app-brand">
            <UtensilsIcon size={26} />
            <span>
              {restaurantName}
              <small>Restaurant POS</small>
            </span>
          </div>

          <nav className="shell-nav" aria-label="Main navigation">
            {visible.map((n) => (
              <button
                key={n.id}
                type="button"
                className={`app-nav-item${tab === n.id ? " active" : ""}`}
                aria-current={tab === n.id ? "page" : undefined}
                onClick={() => requestNavigation(n.id)}
              >
                {n.icon}
                {n.label}
              </button>
            ))}
          </nav>

          <div className="app-nav-spacer" />
          <div className="app-sidebar-foot">v0.1.0 · offline-ready</div>
        </aside>

        <header className="app-topbar">
          <div className="context">
            <h2>{visible.find((n) => n.id === tab)?.label ?? "Overview"}</h2>
            <span>{restaurantName}</span>
          </div>
          <div className="who">
            <span
              className="status-pill"
              title={
                health?.status === "ok" ? `Operational (${health.latencyMs} ms)` : "Checking status"
              }
            >
              <span
                className={`status-dot${health?.status === "ok" ? " ok" : health?.status === "error" ? " fail" : ""}`}
              />
              {health?.status === "ok"
                ? "Operational"
                : health?.status === "error"
                  ? "Offline"
                  : "…"}
            </span>
            <span className="user-chip">
              <span className="avatar">{me.username.slice(0, 1).toUpperCase()}</span>
              {me.username}
              <Badge tone="brand">{me.role}</Badge>
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void logout()}
              aria-label="Sign out of the application"
            >
              <LogoutIcon size={15} /> Sign out
            </Button>
          </div>
        </header>

        <main className="app-content">{known ? content() : <StatusArea />}</main>
      </div>
    </ToastProvider>
  );
}

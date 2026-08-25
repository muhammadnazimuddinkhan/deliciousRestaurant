import { useCallback, useEffect, useMemo, useState } from "react";
import { rpc } from "../rpc";
import { formatPkr, formatPkrSigned, parseRupeesToCents } from "../lib/currency";
import { RESTAURANT_PROFILE_DEFAULTS } from "../lib/receipt";
import { canEdit } from "../lib/orderStatus";
import {
  allowNextNavigation,
  consumePendingEditOrder,
  POS_EDIT_REQUEST_EVENT,
  registerNavGuard,
  requestNavigation,
  setPendingEditOrder,
} from "../lib/posEditRequest";
import {
  buildSnapshot,
  diffForRestore,
  isDirty,
  type RestoreOp,
  type SessionSnapshot,
} from "../lib/posEditSession";
import Badge from "./ui/Badge";
import Button from "./ui/Button";
import ConfirmDialog from "./ui/ConfirmDialog";
import EmptyState from "./ui/EmptyState";
import SearchField from "./ui/SearchField";
import Spinner from "./ui/Spinner";
import { CartIcon, MinusIcon, PlusIcon, TrashIcon } from "./ui/icons";
import CheckoutModal, { type PayResult } from "./CheckoutModal";
import OrderDetailModal from "./OrderDetailModal";
import OrderPickerModal from "./OrderPickerModal";
import ReceiptPreviewModal from "./ReceiptPreviewModal";
import type { OrderSummary } from "./OrdersView";

interface Category {
  id: number;
  name: string;
  items: MenuItem[];
}
interface MenuItem {
  id: number;
  name: string;
  priceCents: number;
  isAvailable: boolean;
}
interface Line {
  id: number;
  menuItemId: number;
  nameSnapshot: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}
interface PaymentLite {
  id: number;
  status: string;
}
interface Order {
  id: number;
  status: string;
  customerName?: string | null;
  tableLabel?: string | null;
  updatedAt?: string;
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  orderItems: Line[];
  payments?: PaymentLite[];
}

interface Group {
  key: string;
  menuItemId: number;
  name: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  lineIds: number[];
}

function groupLines(lines: Line[]): Group[] {
  const map = new Map<string, Group>();
  for (const li of lines) {
    const key = `${li.menuItemId}:${li.unitPriceCents}`;
    const g = map.get(key);
    if (g) {
      g.quantity += li.quantity;
      g.lineTotalCents += li.lineTotalCents;
      g.lineIds.push(li.id);
    } else {
      map.set(key, {
        key,
        menuItemId: li.menuItemId,
        name: li.nameSnapshot,
        unitPriceCents: li.unitPriceCents,
        quantity: li.quantity,
        lineTotalCents: li.lineTotalCents,
        lineIds: [li.id],
      });
    }
  }
  return [...map.values()];
}

export default function PosView({ role, user }: { role: string; user: { username: string } }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [activeCat, setActiveCat] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [discount, setDiscount] = useState("");
  const [busyLine, setBusyLine] = useState(false);
  const [clearPending, setClearPending] = useState(false);
  const [checkout, setCheckout] = useState<{ method: "CASH" | "CARD" } | null>(null);
  const [lastPayment, setLastPayment] = useState<PayResult | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [profile, setProfile] = useState(RESTAURANT_PROFILE_DEFAULTS);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [picked, setPicked] = useState<OrderSummary | null>(null);
  const [editSnapshot, setEditSnapshot] = useState<SessionSnapshot | null>(null);
  const [staleSession, setStaleSession] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [tableLabel, setTableLabel] = useState("");
  const [discardPending, setDiscardPending] = useState(false);
  const [cancelOrderPending, setCancelOrderPending] = useState(false);
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null);

  const isEditing = editSnapshot !== null;
  const inputsDirty =
    isEditing &&
    order !== null &&
    (customerName !== (order.customerName ?? "") || tableLabel !== (order.tableLabel ?? ""));
  const sessionDirty =
    isEditing && ((order !== null && isDirty(order, editSnapshot)) || inputsDirty);

  const loadExistingOrder = useCallback(async (orderId: number) => {
    setError(null);
    setStaleSession(false);
    try {
      const fetched = await rpc<Order>("order.get", { orderId });
      if (!canEdit(fetched)) {
        setNotice(`Order #${orderId} can no longer be edited.`);
        return;
      }
      setEditSnapshot(
        buildSnapshot({
          orderItems: fetched.orderItems,
          customerName: fetched.customerName ?? null,
          tableLabel: fetched.tableLabel ?? null,
        }),
      );
      setCustomerName(fetched.customerName ?? "");
      setTableLabel(fetched.tableLabel ?? "");
      setDiscount("");
      setOrder(fetched);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load the order.");
    }
  }, []);

  useEffect(() => {
    const pending = consumePendingEditOrder();
    if (pending !== null) void loadExistingOrder(pending);
  }, [loadExistingOrder]);

  useEffect(() => {
    const onRequest = () => {
      const id = consumePendingEditOrder();
      if (id !== null) void loadExistingOrder(id);
    };
    window.addEventListener(POS_EDIT_REQUEST_EVENT, onRequest);
    return () => window.removeEventListener(POS_EDIT_REQUEST_EVENT, onRequest);
  }, [loadExistingOrder]);

  // FR-010: leaving the sale screen with unsaved edits requires confirmation.
  useEffect(() => {
    registerNavGuard((target) => {
      if (target !== "pos" && sessionDirty) {
        setLeaveTarget(target);
        return false;
      }
      return true;
    });
    return () => registerNavGuard(null);
  }, [sessionDirty]);

  const loadMenu = useCallback(async () => {
    setMenuLoading(true);
    try {
      setCategories(await rpc<Category[]>("menu.list"));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load menu.");
    } finally {
      setMenuLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  const guard = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Action failed.";
      setError(message);
      if (/modified elsewhere/i.test(message) && isEditing) setStaleSession(true);
    }
  };

  const startOrder = () => rpc<Order>("order.create");

  const ensureOrder = async (): Promise<Order> => {
    if (order) return order;
    const created = await startOrder();
    setOrder(created);
    return created;
  };

  const add = (menuItemId: number) =>
    guard(async () => {
      setBusyLine(true);
      try {
        const o = await ensureOrder();
        setOrder(
          await rpc<Order>("order.addItem", {
            orderId: o.id,
            menuItemId,
            quantity: 1,
            ...(o.updatedAt !== undefined ? { expectedUpdatedAt: o.updatedAt } : {}),
          }),
        );
      } finally {
        setBusyLine(false);
      }
    });

  const removeLine = (lineId: number) =>
    guard(async () => {
      if (!order) return;
      setBusyLine(true);
      try {
        setOrder(
          await rpc<Order>("order.removeItem", {
            orderId: order.id,
            orderItemId: lineId,
            ...(order.updatedAt !== undefined ? { expectedUpdatedAt: order.updatedAt } : {}),
          }),
        );
      } finally {
        setBusyLine(false);
      }
    });

  const removeLines = async (lineIds: number[]) => {
    if (!order) return;
    setBusyLine(true);
    setError(null);
    try {
      let latest: Order | null = null;
      for (const id of lineIds) {
        latest = await rpc<Order>("order.removeItem", {
          orderId: order.id,
          orderItemId: id,
          ...((latest ?? order).updatedAt !== undefined
            ? { expectedUpdatedAt: (latest ?? order).updatedAt }
            : {}),
        });
      }
      if (latest) setOrder(latest);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Action failed.";
      setError(message);
      if (/modified elsewhere/i.test(message) && isEditing) setStaleSession(true);
    } finally {
      setBusyLine(false);
    }
  };

  const applyDiscount = () =>
    guard(async () => {
      const cents = parseRupeesToCents(discount || "0");
      setOrder(
        await rpc<Order>("order.setDiscountTax", {
          orderId: order!.id,
          discountCents: cents,
          discountReason: "Manager approval",
          ...(order!.updatedAt !== undefined ? { expectedUpdatedAt: order!.updatedAt } : {}),
        }),
      );
      setDiscount("");
    });

  const saveCustomerInfo = () =>
    guard(async () => {
      if (!order) return;
      setOrder(
        await rpc<Order>("order.setCustomerInfo", {
          orderId: order.id,
          customerName,
          tableLabel,
          ...(order.updatedAt !== undefined ? { expectedUpdatedAt: order.updatedAt } : {}),
        }),
      );
      setNotice("Order details saved.");
    });

  const clearCart = () =>
    guard(async () => {
      if (!order) return;
      let latest: Order = order;
      for (const li of order.orderItems) {
        latest = await rpc<Order>("order.removeItem", {
          orderId: order.id,
          orderItemId: li.id,
          ...(latest.updatedAt !== undefined ? { expectedUpdatedAt: latest.updatedAt } : {}),
        });
      }
      setOrder(latest);
      setNotice("Order cleared.");
    });

  const discardOrder = () => {
    setOrder(null);
    setDiscount("");
    setEditSnapshot(null);
    setStaleSession(false);
  };

  // Ends an edit session: every change was already persisted to the same
  // order by the granular update operations, so "save" just closes it.
  const finishEditing = () => {
    const id = order?.id;
    discardOrder();
    if (id !== undefined) setNotice(`Order #${id} saved.`);
  };

  const executeRestoreOps = async (ops: RestoreOp[]): Promise<Order | null> => {
    let latest: Order | null = order;
    for (const op of ops) {
      if (!latest) break;
      const base = {
        orderId: latest.id,
        ...(latest.updatedAt !== undefined ? { expectedUpdatedAt: latest.updatedAt } : {}),
      };
      if (op.kind === "setQuantity") {
        latest = await rpc<Order>("order.setQuantity", {
          ...base,
          orderItemId: op.orderItemId,
          quantity: op.quantity,
        });
      } else if (op.kind === "removeItem") {
        latest = await rpc<Order>("order.removeItem", { ...base, orderItemId: op.orderItemId });
      } else if (op.kind === "addItem") {
        latest = await rpc<Order>("order.addItem", {
          ...base,
          menuItemId: op.menuItemId,
          quantity: op.quantity,
        });
      } else {
        latest = await rpc<Order>("order.setCustomerInfo", {
          ...base,
          customerName: op.customerName ?? "",
          tableLabel: op.tableLabel ?? "",
        });
      }
    }
    return latest;
  };

  // FR-009: replay inverse operations through the existing update RPCs so the
  // stored order matches its state when the session opened, then reset POS.
  const discardChanges = () => {
    setDiscardPending(false);
    guard(async () => {
      if (!order || !editSnapshot) return;
      const targetId = order.id;
      setBusyLine(true);
      try {
        const ops = diffForRestore(
          {
            orderItems: order.orderItems,
            customerName: order.customerName ?? null,
            tableLabel: order.tableLabel ?? null,
          },
          editSnapshot,
        );
        await executeRestoreOps(ops);
        discardOrder();
        setNotice(`Changes discarded. Order #${targetId} is back to how it was.`);
      } finally {
        setBusyLine(false);
      }
    });
  };

  // Confirmed abandonment of unsaved edits (nav-away or picker switch).
  // Write-through persistence means "unsaved" edits already reached the
  // store, so abandonment restores the snapshot exactly like Discard.
  const abandonAndContinue = () => {
    const target = leaveTarget;
    setLeaveTarget(null);
    guard(async () => {
      if (!order || !editSnapshot) return;
      const targetId = order.id;
      setBusyLine(true);
      try {
        const ops = diffForRestore(
          {
            orderItems: order.orderItems,
            customerName: order.customerName ?? null,
            tableLabel: order.tableLabel ?? null,
          },
          editSnapshot,
        );
        await executeRestoreOps(ops);
        discardOrder();
        if (target !== null && target.startsWith("pick:")) {
          const pickId = Number(target.slice(5));
          if (!Number.isNaN(pickId)) setPendingEditOrder(pickId); // event listener loads it
        } else if (target !== null) {
          allowNextNavigation();
          requestNavigation(target);
        }
        setNotice(`Changes discarded. Order #${targetId} is back to how it was.`);
      } finally {
        setBusyLine(false);
      }
    });
  };

  const confirm = () =>
    guard(async () => {
      await rpc("order.confirm", { orderId: order!.id });
      setNotice(`Order #${order!.id} confirmed.`);
      discardOrder();
    });

  const handlePaid = async (result: PayResult, fullyPaid: boolean) => {
    if (!fullyPaid) {
      setError(null);
      try {
        setOrder(await rpc<Order>("order.get", { orderId: result.orderId }));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to refresh order.");
      }
      return;
    }
    setLastPayment(result);
    setNotice(
      result.receipt.payments.some((p) => p.method === "CASH")
        ? `Paid. Change due ${formatPkr(result.changeCents)}.`
        : "Card payment recorded.",
    );
    setCheckout(null);
    discardOrder();
    setReceiptOpen(true);
  };

  useEffect(() => {
    void rpc<typeof RESTAURANT_PROFILE_DEFAULTS>("settings.getProfile")
      .then(setProfile)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        document.querySelector<HTMLInputElement>('input[data-testid="pos-search"]')?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const allItems: MenuItem[] = useMemo(() => categories.flatMap((c) => c.items), [categories]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = q
      ? allItems.filter((i) => i.name.toLowerCase().includes(q))
      : activeCat === null
        ? allItems
        : (categories.find((c) => c.id === activeCat)?.items ?? []);
    list = [...list].sort((a, b) => Number(!b.isAvailable) - Number(!a.isAvailable));
    return list;
  }, [search, allItems, activeCat, categories]);

  const groups = order ? groupLines(order.orderItems) : [];
  const canDiscount = role === "MANAGER" || role === "ADMIN";

  return (
    <div data-testid="pos-screen" style={{ height: "100%" }}>
      {!order ? (
        <div className="pos-layout">
          <MenuPane
            categories={categories}
            loading={menuLoading}
            activeCat={activeCat}
            setActiveCat={setActiveCat}
            search={search}
            setSearch={setSearch}
            items={visibleItems}
            onAdd={(id) => void add(id)}
            onRefresh={() => void loadMenu()}
            busy={busyLine}
            extraAction={
              <Button
                variant="ghost"
                size="sm"
                data-testid="pos-orders"
                onClick={() => setPickerOpen(true)}
              >
                Orders
              </Button>
            }
          />
          <aside className="cart-pane">
            <div className="cart-head">
              <h3>New sale</h3>
            </div>
            <div className="cart-lines">
              <EmptyState icon={<CartIcon size={28} />} title="Cart is empty">
                <span data-testid="cart-empty">Tap menu items to start an order.</span>
              </EmptyState>
            </div>
          </aside>
        </div>
      ) : (
        <div className="pos-layout">
          <MenuPane
            categories={categories}
            loading={menuLoading}
            activeCat={activeCat}
            setActiveCat={setActiveCat}
            search={search}
            setSearch={setSearch}
            items={visibleItems}
            onAdd={(id) => void add(id)}
            onRefresh={() => void loadMenu()}
            busy={busyLine}
            extraAction={
              <Button
                variant="ghost"
                size="sm"
                data-testid="pos-orders"
                onClick={() => setPickerOpen(true)}
              >
                Orders
              </Button>
            }
          />
          <aside className="cart-pane" data-testid="cart-pane">
            <div className="cart-head">
              {isEditing ? (
                <Badge tone="warn" testId="editing-banner">
                  Editing order #{order.id}
                </Badge>
              ) : null}
              <h3>
                Order #{order.id}{" "}
                <Badge tone={order.status === "DRAFT" ? "info" : "brand"}>{order.status}</Badge>
              </h3>
            </div>
            <div className="cart-lines" data-testid="cart-lines">
              {groups.length === 0 ? (
                <EmptyState icon={<CartIcon size={28} />} title="Cart is empty">
                  <span data-testid="cart-empty">Tap menu items to add them.</span>
                </EmptyState>
              ) : (
                groups.map((g) => (
                  <div className="cart-line" data-testid="cart-line" key={g.key}>
                    <span className="line-name">{g.name}</span>
                    <span className="amount">{formatPkr(g.lineTotalCents)}</span>
                    <div className="row" style={{ gap: "var(--s-2)" }}>
                      <span className="unit">
                        {formatPkr(g.unitPriceCents)} each Â·{" "}
                        <span data-testid={`cart-qty-${g.name}`}>{g.quantity}</span> in cart
                      </span>
                      <button
                        type="button"
                        className="line-remove"
                        aria-label={`Remove ${g.name}`}
                        data-testid={`line-remove-${g.name}`}
                        onClick={() => void removeLines(g.lineIds)}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                    <div className="qty-stepper">
                      <button
                        type="button"
                        aria-label={`Decrease ${g.name}`}
                        data-testid={`qty-dec-${g.name}`}
                        disabled={busyLine}
                        onClick={() => {
                          const last = g.lineIds[g.lineIds.length - 1];
                          if (last !== undefined) void removeLine(last);
                        }}
                      >
                        <MinusIcon size={13} />
                      </button>
                      <span className="qty">{g.quantity}</span>
                      <button
                        type="button"
                        aria-label={`Increase ${g.name}`}
                        data-testid={`qty-inc-${g.name}`}
                        disabled={busyLine}
                        onClick={() => void add(g.menuItemId)}
                      >
                        <PlusIcon size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="totals-list">
              <div>
                <span>Subtotal</span>
                <span className="num" data-testid="subtotal">
                  {formatPkr(order.subtotalCents)}
                </span>
              </div>
              <div data-testid="discount-row">
                <span>Discount</span>
                <span className="num" data-testid="discount-value">
                  {formatPkrSigned(-order.discountCents)}
                </span>
              </div>
              <div data-testid="tax-row">
                <span>Tax ({(order.taxRateBps / 100).toFixed(2)}%)</span>
                <span className="num" data-testid="tax-value">
                  {formatPkr(order.taxCents)}
                </span>
              </div>
              <div className="grand">
                <span>Total</span>
                <span className="num" data-testid="pos-total">
                  {formatPkr(order.totalCents)}
                </span>
              </div>
            </div>
            {staleSession ? (
              <div
                role="alert"
                className="form-alert error"
                style={{ margin: "var(--s-3) var(--s-4) 0" }}
              >
                This order was changed elsewhere.{" "}
                <Button
                  size="sm"
                  variant="link"
                  data-testid="reload-order"
                  onClick={() => void loadExistingOrder(order.id)}
                >
                  Reload
                </Button>{" "}
                <Button size="sm" variant="link" onClick={discardOrder}>
                  Exit session
                </Button>
              </div>
            ) : null}
            {isEditing ? (
              <div className="toolbar" style={{ padding: "var(--s-3) var(--s-4) 0" }}>
                <input
                  className="input grow"
                  data-testid="customer-name-input"
                  placeholder="Customer name (optional)"
                  value={customerName}
                  maxLength={60}
                  onChange={(e) => setCustomerName(e.target.value)}
                  aria-label="Customer name"
                />
                <input
                  className="input"
                  style={{ maxWidth: "10rem" }}
                  data-testid="table-label-input"
                  placeholder="Table (optional)"
                  value={tableLabel}
                  maxLength={60}
                  onChange={(e) => setTableLabel(e.target.value)}
                  aria-label="Table label"
                />
                <Button
                  size="sm"
                  variant="ghost"
                  data-testid="save-details"
                  disabled={busyLine}
                  onClick={() => void saveCustomerInfo()}
                >
                  Save details
                </Button>
              </div>
            ) : null}
            {canDiscount ? (
              <div className="toolbar" style={{ padding: "var(--s-3) var(--s-4) 0" }}>
                <input
                  className="input"
                  data-testid="discount-input"
                  placeholder="Discount (Rs.)"
                  inputMode="decimal"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  aria-label="Discount amount in rupees"
                />
                <Button
                  size="sm"
                  variant="ghost"
                  data-testid="apply-discount"
                  onClick={() => void applyDiscount()}
                >
                  Apply
                </Button>
              </div>
            ) : null}
            {isEditing && order.status !== "DRAFT" ? (
              <div className="cart-actions">
                <Button
                  variant="ghost"
                  data-testid="discard-changes"
                  disabled={busyLine}
                  onClick={() => setDiscardPending(true)}
                >
                  Discard changes
                </Button>
                <Button
                  variant="danger"
                  data-testid="edit-cancel-order"
                  disabled={busyLine}
                  onClick={() => setCancelOrderPending(true)}
                >
                  Cancel order
                </Button>
                <Button variant="brand" data-testid="done-editing" onClick={finishEditing}>
                  Done
                </Button>
              </div>
            ) : null}
            {isEditing && order.status === "CONFIRMED" ? (
              <div className="cart-actions">
                <Button
                  variant="primary"
                  data-testid="edit-pay-cash"
                  disabled={order.totalCents <= 0 || busyLine}
                  onClick={() => setCheckout({ method: "CASH" })}
                >
                  Pay Cash
                </Button>
                <Button
                  variant="primary"
                  data-testid="edit-pay-card"
                  disabled={order.totalCents <= 0 || busyLine}
                  onClick={() => setCheckout({ method: "CARD" })}
                >
                  Pay Card
                </Button>
              </div>
            ) : null}
            {order.status === "DRAFT" ? (
              <>
                <div className="cart-actions">
                  <Button
                    variant="ghost"
                    data-testid="clear-order"
                    onClick={() => setClearPending(true)}
                  >
                    Clear
                  </Button>
                  <Button variant="ghost" onClick={discardOrder}>
                    Discard
                  </Button>
                  <Button
                    variant="brand"
                    data-testid="confirm-order"
                    onClick={() => void confirm()}
                  >
                    Confirm order
                  </Button>
                  <Button
                    variant="primary"
                    disabled={order.totalCents <= 0}
                    data-testid="pay-cash"
                    onClick={() => setCheckout({ method: "CASH" })}
                  >
                    Pay Cash
                  </Button>
                  <Button
                    variant="primary"
                    className="span-2"
                    disabled={order.totalCents <= 0}
                    data-testid="pay-card"
                    onClick={() => setCheckout({ method: "CARD" })}
                  >
                    Pay Card
                  </Button>
                </div>
              </>
            ) : null}
          </aside>
        </div>
      )}

      <CheckoutModal
        open={checkout !== null}
        order={order}
        method={checkout?.method ?? "CASH"}
        onClose={() => setCheckout(null)}
        onPaid={(res, fullyPaid) => void handlePaid(res, fullyPaid)}
      />

      <OrderPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(o) => {
          setPickerOpen(false);
          if (canEdit(o)) {
            // Editable orders load into this sale screen, never into a dialog;
            // an active dirty session must be discarded explicitly first.
            if (sessionDirty) setLeaveTarget(`pick:${o.id}`);
            else setPendingEditOrder(o.id);
          } else {
            setPicked(o);
          }
        }}
      />
      <OrderDetailModal order={picked} onClose={() => setPicked(null)} />

      <ReceiptPreviewModal
        open={receiptOpen}
        payment={lastPayment}
        cashierName={user.username}
        profile={profile}
        onClose={() => {
          setReceiptOpen(false);
          setLastPayment(null);
        }}
      />

      <ConfirmDialog
        open={clearPending}
        title="Clear order"
        message="Discard this order?"
        confirmLabel="Discard order"
        danger
        onConfirm={() => {
          setClearPending(false);
          void clearCart();
        }}
        onCancel={() => setClearPending(false)}
      />

      <ConfirmDialog
        open={discardPending}
        title="Discard changes"
        message={order ? `Restore order #${order.id} to how it was when you opened it?` : ""}
        confirmLabel="Discard changes"
        danger
        onConfirm={() => discardChanges()}
        onCancel={() => setDiscardPending(false)}
      />

      <ConfirmDialog
        open={cancelOrderPending}
        title="Cancel this order?"
        message={
          order
            ? `Cancel order #${order.id}? The record stays in today's history with status CANCELLED.`
            : ""
        }
        confirmLabel="Cancel order"
        cancelLabel="Keep editing"
        danger
        onConfirm={() => {
          setCancelOrderPending(false);
          guard(async () => {
            if (!order) return;
            const id = order.id;
            await rpc("order.cancel", { orderId: id });
            discardOrder();
            setNotice(`Order #${id} cancelled and kept in history.`);
          });
        }}
        onCancel={() => setCancelOrderPending(false)}
      />

      <ConfirmDialog
        open={leaveTarget !== null}
        title="Unsaved changes"
        message="You have unsaved changes to this order. Discard them and continue?"
        confirmLabel="Discard & continue"
        danger
        onConfirm={() => abandonAndContinue()}
        onCancel={() => setLeaveTarget(null)}
      />

      {error ? (
        <div role="alert" className="form-alert error" style={{ marginTop: "var(--s-4)" }}>
          {error}
        </div>
      ) : null}
      {notice ? (
        <div
          role="status"
          className="form-alert success"
          style={{ marginTop: "var(--s-4)" }}
          data-testid="pos-notice"
        >
          {notice}
        </div>
      ) : null}
    </div>
  );
}

function MenuPane({
  categories,
  loading,
  activeCat,
  setActiveCat,
  search,
  setSearch,
  items,
  onAdd,
  onRefresh,
  busy,
  extraAction,
}: {
  categories: Category[];
  loading: boolean;
  activeCat: number | null;
  setActiveCat: (id: number | null) => void;
  search: string;
  setSearch: (v: string) => void;
  items: MenuItem[];
  onAdd: (menuItemId: number) => void;
  onRefresh: () => void;
  busy: boolean;
  extraAction?: React.ReactNode;
}) {
  return (
    <section className="menu-pane">
      <div className="toolbar">
        <div className="grow">
          <SearchField
            value={search}
            onChange={setSearch}
            placeholder="Search menu items…  (press /)"
            testId="pos-search"
          />
        </div>
        {extraAction}
        <Button variant="ghost" size="sm" data-testid="menu-refresh" onClick={onRefresh}>
          Refresh
        </Button>
      </div>
      <div className="cat-row">
        <button
          type="button"
          className={`chip${activeCat === null ? " active" : ""}`}
          onClick={() => setActiveCat(null)}
        >
          All
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`chip${c.id === activeCat ? " active" : ""}`}
            onClick={() => setActiveCat(c.id)}
          >
            {c.name}
          </button>
        ))}
      </div>
      {loading ? (
        <div className="loading-block">
          <Spinner lg /> Loading menu…
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<CartIcon size={28} />}
          title="No menu items match"
          hint="Try a different search or category."
        />
      ) : (
        <div className="item-grid">
          {items.map((i) => (
            <button
              key={i.id}
              type="button"
              className="item-card"
              disabled={!i.isAvailable || busy}
              onClick={() => onAdd(i.id)}
            >
              {!i.isAvailable ? (
                <span className="unavailable-tag">
                  <Badge tone="danger">Unavailable</Badge>
                </span>
              ) : null}
              <span className="name">{i.name}</span>
              <span className="price">{formatPkr(i.priceCents)}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

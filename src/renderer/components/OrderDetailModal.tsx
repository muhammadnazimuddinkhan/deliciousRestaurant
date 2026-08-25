import { useCallback, useEffect, useState } from "react";
import { rpc } from "../rpc";
import { formatPkr, formatPkrSigned } from "../lib/currency";
import { bucketOf, canEdit } from "../lib/orderStatus";
import Badge from "./ui/Badge";
import Button from "./ui/Button";
import Modal from "./ui/Modal";
import type { OrderPayment, OrderSummary } from "./OrdersView";

const BUCKET_TONE: Record<string, "info" | "warn" | "ok" | "danger"> = {
  PENDING: "info",
  PREPARING: "warn",
  COMPLETED: "ok",
  CANCELLED: "danger",
};

interface Category {
  id: number;
  name: string;
  items: { id: number; name: string; priceCents: number; isAvailable: boolean }[];
}

function Row({
  label,
  value,
  testId,
  strong,
}: {
  label: string;
  value: string;
  testId?: string;
  strong?: boolean;
}) {
  return (
    <div className={strong ? "grand" : undefined} data-testid={testId}>
      <span>{label}</span>
      <span className="num">{value}</span>
    </div>
  );
}

export default function OrderDetailModal({
  order,
  onClose,
  onUpdated,
  onCancelOrder,
}: {
  order: OrderSummary | null;
  onClose: () => void;
  onUpdated?: (order: OrderSummary) => void;
  onCancelOrder?: (order: OrderSummary) => void;
}) {
  const open = order !== null;
  const editable = order !== null && canEdit(order);

  const [categories, setCategories] = useState<Category[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [tableLabel, setTableLabel] = useState("");

  useEffect(() => {
    if (!open || !order) return;
    setError(null);
    setStale(false);
    setCustomerName(order.customerName ?? "");
    setTableLabel(order.tableLabel ?? "");
  }, [open, order?.id]);

  const loadMenu = useCallback(() => {
    if (!open || !editable) return;
    void rpc<Category[]>("menu.list")
      .then(setCategories)
      .catch(() => undefined);
  }, [open, editable, order?.id]);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  const apply = (fn: (expectedUpdatedAt?: string) => Promise<OrderSummary>) => {
    if (!order) return;
    setBusy(true);
    setError(null);
    fn(order.updatedAt)
      .then((updated) => {
        onUpdated?.(updated);
        setStale(false);
      })
      .catch((e) => {
        const message = e instanceof Error ? e.message : "Action failed.";
        setError(message);
        if (/modified elsewhere/i.test(message)) setStale(true);
      })
      .finally(() => setBusy(false));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      testId="order-detail"
      title={
        open ? (
          <>
            Order #{order.id}{" "}
            <Badge tone={BUCKET_TONE[bucketOf(order.status)]}>{order.status}</Badge>
          </>
        ) : (
          ""
        )
      }
      footer={
        open && editable && onCancelOrder ? (
          <Button
            variant="danger"
            size="sm"
            disabled={busy}
            data-testid="cancel-order-btn"
            onClick={() => onCancelOrder(order)}
          >
            Cancel order
          </Button>
        ) : undefined
      }
    >
      {order ? (
        <div className="order-detail">
          <section className="detail-meta">
            <div>
              <span className="label">Placed</span>
              <span data-testid="detail-placed">{new Date(order.createdAt).toLocaleString()}</span>
            </div>
            {order.customerName ? (
              <div>
                <span className="label">Customer</span>
                <span data-testid="detail-customer">{order.customerName}</span>
              </div>
            ) : null}
            {order.tableLabel ? (
              <div>
                <span className="label">Table</span>
                <span data-testid="detail-table">{order.tableLabel}</span>
              </div>
            ) : null}
            {order.paidAt ? (
              <div>
                <span className="label">Paid at</span>
                <span>{new Date(order.paidAt).toLocaleString()}</span>
              </div>
            ) : null}
          </section>

          <table className="table" data-testid="detail-items">
            <thead>
              <tr>
                <th>Item</th>
                <th className="num">Unit</th>
                <th className="num">Qty</th>
                <th className="num">Line total</th>
                {editable ? <th /> : null}
              </tr>
            </thead>
            <tbody>
              {order.orderItems.map((li) => (
                <tr key={li.id}>
                  <td>{li.nameSnapshot}</td>
                  <td className="num">{formatPkr(li.unitPriceCents)}</td>
                  <td className="num">
                    {editable ? (
                      <span className="qty-stepper">
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Decrease ${li.nameSnapshot}`}
                          disabled={busy || li.quantity <= 1}
                          onClick={() =>
                            apply((t) =>
                              rpc<OrderSummary>("order.setQuantity", {
                                orderId: order.id,
                                orderItemId: li.id,
                                quantity: li.quantity - 1,
                                expectedUpdatedAt: t,
                              }),
                            )
                          }
                        >
                          −
                        </Button>
                        <span>{li.quantity}</span>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Increase ${li.nameSnapshot}`}
                          disabled={busy}
                          onClick={() =>
                            apply((t) =>
                              rpc<OrderSummary>("order.setQuantity", {
                                orderId: order.id,
                                orderItemId: li.id,
                                quantity: li.quantity + 1,
                                expectedUpdatedAt: t,
                              }),
                            )
                          }
                        >
                          +
                        </Button>
                      </span>
                    ) : (
                      li.quantity
                    )}
                  </td>
                  <td className="num">{formatPkr(li.lineTotalCents)}</td>
                  {editable ? (
                    <td className="num">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove ${li.nameSnapshot}`}
                        disabled={busy}
                        onClick={() =>
                          apply((t) =>
                            rpc<OrderSummary>("order.removeItem", {
                              orderId: order.id,
                              orderItemId: li.id,
                              expectedUpdatedAt: t,
                            }),
                          )
                        }
                      >
                        Remove
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))}
              {order.orderItems.length === 0 ? (
                <tr>
                  <td colSpan={editable ? 5 : 4}>No items</td>
                </tr>
              ) : null}
            </tbody>
          </table>

          {editable ? (
            <section className="editor-section" data-testid="detail-editor">
              <h4>Add items</h4>
              <div className="cat-row">
                {categories.flatMap((c) =>
                  c.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="chip"
                      disabled={busy || !item.isAvailable}
                      title={item.isAvailable ? undefined : "Currently unavailable"}
                      onClick={() =>
                        apply((t) =>
                          rpc<OrderSummary>("order.addItem", {
                            orderId: order.id,
                            menuItemId: item.id,
                            quantity: 1,
                            expectedUpdatedAt: t,
                          }),
                        )
                      }
                    >
                      {item.name} · {formatPkr(item.priceCents)}
                      {!item.isAvailable ? " (out)" : ""}
                    </button>
                  )),
                )}
              </div>

              <div className="row" style={{ gap: "var(--s-2)", marginTop: "var(--s-3)" }}>
                <input
                  className="input grow"
                  placeholder="Customer name (optional)"
                  value={customerName}
                  maxLength={60}
                  onChange={(e) => setCustomerName(e.target.value)}
                  aria-label="Customer name"
                />
                <input
                  className="input"
                  style={{ maxWidth: "10rem" }}
                  placeholder="Table (optional)"
                  value={tableLabel}
                  maxLength={60}
                  onChange={(e) => setTableLabel(e.target.value)}
                  aria-label="Table label"
                />
                <Button
                  variant="brand"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    apply((t) =>
                      rpc<OrderSummary>("order.setCustomerInfo", {
                        orderId: order.id,
                        customerName,
                        tableLabel,
                        expectedUpdatedAt: t,
                      }),
                    )
                  }
                >
                  Save details
                </Button>
              </div>
            </section>
          ) : (
            <p className="dim" data-testid="readonly-note">
              Finalized — this order is read-only.
            </p>
          )}

          <div className="totals-list">
            <Row label="Subtotal" value={formatPkr(order.subtotalCents)} testId="detail-subtotal" />
            <Row
              label={order.discountReason ? `Discount (${order.discountReason})` : "Discount"}
              value={formatPkrSigned(-order.discountCents)}
              testId="detail-discount"
            />
            <Row
              label={`Tax (${(order.taxRateBps / 100).toFixed(2)}%)`}
              value={formatPkr(order.taxCents)}
              testId="detail-tax"
            />
            <Row label="Total" value={formatPkr(order.totalCents)} testId="detail-total" strong />
          </div>

          {order.payments.length > 0 ? (
            <section data-testid="detail-payments">
              <h4>Payments</h4>
              <ul className="payment-lines">
                {order.payments.map((p: OrderPayment) => (
                  <li key={p.id}>
                    <span>{p.method}</span>
                    <span>{formatPkr(p.amountCents)}</span>
                    <Badge
                      tone={
                        p.status === "PAID" ? "ok" : p.status === "REFUNDED" ? "danger" : "neutral"
                      }
                    >
                      {p.status}
                    </Badge>
                    {p.method === "CASH" && p.tenderedCents !== null ? (
                      <span className="dim">
                        tendered {formatPkr(p.tenderedCents)} · change {formatPkr(p.changeCents)}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {order.notes ? (
            <p className="dim" data-testid="detail-notes">
              {order.notes}
            </p>
          ) : null}

          {stale ? (
            <div role="alert" className="form-alert error">
              This order was changed elsewhere.{" "}
              <Button
                size="sm"
                variant="link"
                onClick={() => {
                  void rpc<OrderSummary>("order.get", { orderId: order.id }).then((fresh) => {
                    setError(null);
                    setStale(false);
                    onUpdated?.(fresh);
                  });
                }}
              >
                Reload
              </Button>
            </div>
          ) : error ? (
            <div role="alert" className="form-alert error">
              {error}
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

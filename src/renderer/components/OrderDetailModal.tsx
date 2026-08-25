import { formatPkr, formatPkrSigned } from "../lib/currency";
import { bucketOf } from "../lib/orderStatus";
import Badge from "./ui/Badge";
import Modal from "./ui/Modal";
import type { OrderPayment, OrderSummary } from "./OrdersView";

const BUCKET_TONE: Record<string, "info" | "warn" | "ok" | "danger"> = {
  PENDING: "info",
  PREPARING: "warn",
  COMPLETED: "ok",
  CANCELLED: "danger",
};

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

// Read-only inspector. Editable orders are edited in the sale screen
// (PosView) — never in a dialog — so this surface renders facts only.
export default function OrderDetailModal({
  order,
  onClose,
}: {
  order: OrderSummary | null;
  onClose: () => void;
}) {
  const open = order !== null;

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
              </tr>
            </thead>
            <tbody>
              {order.orderItems.map((li) => (
                <tr key={li.id}>
                  <td>{li.nameSnapshot}</td>
                  <td className="num">{formatPkr(li.unitPriceCents)}</td>
                  <td className="num">{li.quantity}</td>
                  <td className="num">{formatPkr(li.lineTotalCents)}</td>
                </tr>
              ))}
              {order.orderItems.length === 0 ? (
                <tr>
                  <td colSpan={4}>No items</td>
                </tr>
              ) : null}
            </tbody>
          </table>

          <p className="dim" data-testid="readonly-note">
            Finalized — this order is read-only.
          </p>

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
        </div>
      ) : null}
    </Modal>
  );
}

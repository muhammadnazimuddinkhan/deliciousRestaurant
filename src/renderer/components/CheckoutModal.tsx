import { useEffect, useMemo, useState } from "react";
import { rpc } from "../rpc";
import { formatPkr, parseRupeesToCents } from "../lib/currency";
import Badge from "./ui/Badge";
import Button from "./ui/Button";
import Modal from "./ui/Modal";

export interface ReceiptLine {
  name: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface ReceiptPayment {
  method: string;
  amountCents: number;
  tenderedCents: number | null;
  changeCents: number;
  status: string;
}

export interface ReceiptPayload {
  orderId: number;
  createdAt: string;
  paidAt: string | null;
  lines: ReceiptLine[];
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  payments: ReceiptPayment[];
}

export interface PayResult {
  orderId: number;
  status: string;
  totalCents: number;
  changeCents: number;
  receipt: ReceiptPayload;
}

interface OrderLike {
  id: number;
  status: string;
  subtotalCents: number;
  discountCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
}

export default function CheckoutModal({
  open,
  order,
  method,
  onClose,
  onPaid,
}: {
  open: boolean;
  order: OrderLike | null;
  method: "CASH" | "CARD";
  onClose: () => void;
  onPaid: (result: PayResult, fullyPaid: boolean) => void;
}) {
  const [amount, setAmount] = useState("");
  const [tendered, setTendered] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remaining = order?.totalCents ?? 0;

  useEffect(() => {
    if (open) {
      setAmount((remaining / 100).toFixed(2));
      setTendered("");
      setError(null);
      setBusy(false);
    }
  }, [open, remaining]);

  const amountCents = useMemo(() => (amount ? parseRupeesToCents(amount) : 0), [amount]);
  const tenderedCents = useMemo(
    () => (method === "CASH" && tendered ? parseRupeesToCents(tendered) : null),
    [method, tendered],
  );
  const changeCents =
    method === "CASH" && tenderedCents !== null ? Math.max(0, tenderedCents - amountCents) : null;

  const pay = async () => {
    if (!order || amountCents <= 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await rpc<PayResult>("payment.pay", {
        orderId: order.id,
        tenders: [
          {
            method,
            amountCents,
            ...(method === "CASH" && tenderedCents !== null ? { tenderedCents } : {}),
          },
        ],
      });
      onPaid(res, res.status === "PAID");
      if (res.status !== "PAID") setBusy(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment failed.");
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title={`Checkout — Order #${order?.id ?? ""}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void pay()}
            disabled={busy || !order || amountCents <= 0}
            data-testid="confirm-pay"
          >
            Confirm payment
          </Button>
        </>
      }
    >
      {order ? (
        <div className="stack">
          <div className="row spread">
            <Badge tone="info">{order.status}</Badge>
            <span style={{ color: "var(--c-text-dim)" }}>Amount due {formatPkr(remaining)}</span>
          </div>

          <div className="checkout-summary" data-testid="checkout-summary">
            <div className="row">
              <span>Subtotal</span>
              <span className="num">{formatPkr(order.subtotalCents)}</span>
            </div>
            {order.discountCents > 0 ? (
              <div className="row">
                <span>Discount</span>
                <span className="num">{formatPkr(-order.discountCents)}</span>
              </div>
            ) : null}
            <div className="row">
              <span>Tax ({(order.taxRateBps / 100).toFixed(2)}%)</span>
              <span className="num">{formatPkr(order.taxCents)}</span>
            </div>
            <div className="row grand">
              <span>Grand total</span>
              <span className="num" data-testid="checkout-total">
                {formatPkr(order.totalCents)}
              </span>
            </div>
          </div>

          <div className="row" aria-label="Payment method">
            <Badge tone={method === "CASH" ? "ok" : "neutral"}>Cash</Badge>
            <Badge tone={method === "CARD" ? "ok" : "neutral"}>Card</Badge>
          </div>

          <div className="field">
            <label htmlFor="co-amount">Amount to apply (Rs.)</label>
            <input
              id="co-amount"
              className="input"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              data-testid="pay-amount"
            />
          </div>

          {method === "CASH" ? (
            <>
              <div className="field">
                <label htmlFor="co-tendered">Cash tendered (Rs.)</label>
                <input
                  id="co-tendered"
                  className="input"
                  inputMode="decimal"
                  placeholder="Cash tendered (Rs.)"
                  value={tendered}
                  onChange={(e) => setTendered(e.target.value)}
                  data-testid="cash-tendered"
                />
              </div>
              {changeCents !== null ? (
                <div className="change-callout" data-testid="change-due">
                  <span>Change due</span>
                  <span>{formatPkr(changeCents)}</span>
                </div>
              ) : null}
            </>
          ) : (
            <p style={{ color: "var(--c-text-dim)", fontSize: "var(--fs-sm)" }}>
              Card payment is recorded — no gateway charge is made.
            </p>
          )}

          {error ? (
            <div role="alert" className="form-alert error">
              {error}
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

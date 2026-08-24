import type { ReceiptCopyVM } from "../lib/receipt";

export function ReceiptDocument({ copy }: { copy: ReceiptCopyVM }) {
  return (
    <div
      className="rcpt-paper"
      role="figure"
      aria-label={`Receipt ${copy.banner}`}
      data-testid="receipt-paper"
    >
      <div className="rcpt-center rcpt-brand">{copy.profile.name}</div>
      {copy.profile.address ? (
        <div className="rcpt-center rcpt-dim">{copy.profile.address}</div>
      ) : null}
      {copy.profile.phone ? <div className="rcpt-center rcpt-dim">{copy.profile.phone}</div> : null}

      <div className="rcpt-banner">{copy.banner}</div>

      <div className="rcpt-meta">
        <span>Order {copy.orderNumber}</span>
        <span>
          {copy.dateText} {copy.timeText}
        </span>
      </div>
      <div className="rcpt-meta">
        <span>Cashier: {copy.cashierName}</span>
      </div>

      <hr className="rcpt-sep" />

      <div className="rcpt-lines">
        {copy.lines.map((li) => (
          <div className="rcpt-line" key={li.qtyLabel}>
            <span>{li.qtyLabel}</span>
            <span className="rcpt-amt">{li.lineTotal}</span>
          </div>
        ))}
      </div>

      <hr className="rcpt-sep" />

      <div className="rcpt-totals">
        <div className="rcpt-total-row">
          <span>Subtotal</span>
          <span className="rcpt-amt">{copy.subtotal}</span>
        </div>
        <div className="rcpt-total-row">
          <span>Discount</span>
          <span className="rcpt-amt">{copy.discount}</span>
        </div>
        <div className="rcpt-total-row">
          <span>{copy.taxLabel}</span>
          <span className="rcpt-amt">{copy.tax}</span>
        </div>
        <div className="rcpt-total-row rcpt-grand">
          <span>TOTAL</span>
          <span className="rcpt-amt">{copy.total}</span>
        </div>
      </div>

      <hr className="rcpt-sep" />

      <div className="rcpt-payments">
        {copy.paymentRows.map((p, i) => (
          <div key={`${p.method}-${i}`}>
            <div className="rcpt-total-row">
              <span>Payment: {p.method}</span>
              <span className="rcpt-amt">{p.amount}</span>
            </div>
            {p.tendered ? (
              <div className="rcpt-total-row">
                <span>Tendered</span>
                <span className="rcpt-amt">{p.tendered}</span>
              </div>
            ) : null}
            {p.change ? (
              <div className="rcpt-total-row">
                <span>Change</span>
                <span className="rcpt-amt">{p.change}</span>
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <hr className="rcpt-sep" />
      {copy.footer ? <div className="rcpt-footer">{copy.footer}</div> : null}
      <div className="rcpt-footer rcpt-dim">Thank you for dining with us!</div>
    </div>
  );
}

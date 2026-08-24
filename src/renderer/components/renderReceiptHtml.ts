import type { ReceiptCopyVM } from "../lib/receipt";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const PRINT_CSS = `
  html,body{margin:0;padding:0;background:#fff;}
  body{font-family:Consolas,"Courier New",monospace;font-size:12px;line-height:1.45;color:#000;}
  .wrap{width:72mm;margin:0 auto;padding:2mm 0;}
  .c{text-align:center}.b{font-weight:700}
  .banner{margin:3mm 0 2mm;padding:1.5mm 0;border-top:1px dashed #000;border-bottom:1px dashed #000;letter-spacing:.18em;text-align:center;font-weight:700}
  .meta{display:flex;justify-content:space-between;gap:4mm}
  .sep{border:none;border-top:1px dashed #000;margin:2.5mm 0}
  .line,.trow{display:flex;justify-content:space-between;gap:4mm}
  .lines>div{margin-bottom:.8mm}
  .grand{font-weight:700;font-size:13px}
  .dim{color:#444}
  .foot{margin-top:2mm;text-align:center}
`;

export function renderReceiptHtml(copy: ReceiptCopyVM): string {
  const lines = copy.lines
    .map(
      (li) =>
        `<div class="line"><span>${esc(li.qtyLabel)}</span><span>${esc(li.lineTotal)}</span></div>`,
    )
    .join("");

  const payments = copy.paymentRows
    .map(
      (p) => `
      <div class="line"><span>Payment: ${esc(p.method)}</span><span>${esc(p.amount)}</span></div>
      ${p.tendered ? `<div class="line"><span>Tendered</span><span>${esc(p.tendered)}</span></div>` : ""}
      ${p.change ? `<div class="line"><span>Change</span><span>${esc(p.change)}</span></div>` : ""}`,
    )
    .join("");

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Receipt ${esc(copy.banner)}</title>
<style>${PRINT_CSS}</style>
</head>
<body>
<div class="wrap">
  <div class="c b">${esc(copy.profile.name)}</div>
  ${copy.profile.address ? `<div class="c dim">${esc(copy.profile.address)}</div>` : ""}
  ${copy.profile.phone ? `<div class="c dim">${esc(copy.profile.phone)}</div>` : ""}
  <div class="banner">${esc(copy.banner)}</div>
  <div class="meta"><span>Order ${esc(copy.orderNumber)}</span><span>${esc(copy.dateText)} ${esc(copy.timeText)}</span></div>
  <div class="meta"><span>Cashier: ${esc(copy.cashierName)}</span></div>
  <hr class="sep" />
  <div class="lines">${lines}</div>
  <hr class="sep" />
  <div class="line"><span>Subtotal</span><span>${esc(copy.subtotal)}</span></div>
  <div class="line"><span>Discount</span><span>${esc(copy.discount)}</span></div>
  <div class="line"><span>${esc(copy.taxLabel)}</span><span>${esc(copy.tax)}</span></div>
  <div class="line grand"><span>TOTAL</span><span>${esc(copy.total)}</span></div>
  <hr class="sep" />
  ${payments}
  <hr class="sep" />
  ${copy.footer ? `<div class="foot">${esc(copy.footer)}</div>` : ""}
  <div class="foot dim">Thank you for dining with us!</div>
</div>
</body>
</html>`;
}

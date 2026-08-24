import { useState } from "react";
import type { CopyKind, ReceiptCopyVM } from "../lib/receipt";
import { buildReceiptCopies } from "../lib/receipt";
import type { PayResult } from "./CheckoutModal";
import { ReceiptDocument } from "./ReceiptDocument";
import { renderReceiptHtml } from "./renderReceiptHtml";
import Button from "./ui/Button";
import Modal from "./ui/Modal";
import Spinner from "./ui/Spinner";
import { PrinterIcon } from "./ui/icons";

export default function ReceiptPreviewModal({
  open,
  payment,
  cashierName,
  profile,
  onClose,
}: {
  open: boolean;
  payment: PayResult | null;
  cashierName: string;
  profile: { name: string; address: string; phone: string; receiptFooter: string };
  onClose: () => void;
}) {
  const [active, setActive] = useState<CopyKind>("CASHIER");
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);

  const copies: { cashier: ReceiptCopyVM; customer: ReceiptCopyVM } | null = payment
    ? buildReceiptCopies(payment.receipt, { profile, cashierName })
    : null;

  const print = async (kinds: CopyKind[]) => {
    if (!copies) return;
    setPrinting(true);
    setPrintError(null);
    try {
      const input = {
        copies: kinds.map((kind) => ({
          id: kind === "CASHIER" ? ("cashier" as const) : ("customer" as const),
          html: renderReceiptHtml(kind === "CASHIER" ? copies.cashier : copies.customer),
        })),
      };
      const res = await window.api.printReceipt(input);
      const failures = res.results.filter((r) => !r.ok);
      if (failures.length > 0) {
        setPrintError(
          `Print problem: ${failures.map((f) => `${f.id} — ${f.failureReason ?? "failed"}`).join("; ")}. The sale is safe — you can retry.`,
        );
      }
    } catch (e) {
      setPrintError(e instanceof Error ? e.message : "Could not start printing. The sale is safe.");
    } finally {
      setPrinting(false);
    }
  };

  return (
    <Modal
      open={open && payment !== null}
      title={`Receipt — Order #${payment?.orderId ?? ""}`}
      onClose={onClose}
      wide
      testId="receipt-modal"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} data-testid="receipt-close">
            Close / Skip
          </Button>
          <span className="grow" />
          <Button
            variant="ghost"
            disabled={printing}
            onClick={() => void print(["CASHIER"])}
            data-testid="print-cashier"
          >
            Print Cashier Copy
          </Button>
          <Button
            variant="ghost"
            disabled={printing}
            onClick={() => void print(["CUSTOMER"])}
            data-testid="print-customer"
          >
            Print Customer Copy
          </Button>
          <Button
            variant="primary"
            disabled={printing}
            onClick={() => void print(["CASHIER", "CUSTOMER"])}
            data-testid="print-both"
          >
            <PrinterIcon size={15} /> Print Both Copies
          </Button>
        </>
      }
    >
      {copies ? (
        <div className="stack">
          <div className="toolbar">
            <Button
              variant={active === "CASHIER" ? "brand" : "ghost"}
              size="sm"
              onClick={() => setActive("CASHIER")}
            >
              Cashier copy
            </Button>
            <Button
              variant={active === "CUSTOMER" ? "brand" : "ghost"}
              size="sm"
              onClick={() => setActive("CUSTOMER")}
            >
              Customer copy
            </Button>
            {printing ? (
              <span className="row" style={{ marginLeft: "auto", color: "var(--c-text-dim)" }}>
                <Spinner /> Sending to printer…
              </span>
            ) : null}
          </div>

          {printError ? (
            <div role="alert" className="form-alert error">
              {printError}
            </div>
          ) : null}

          <div className="receipt-preview-wrap">
            <ReceiptDocument copy={active === "CASHIER" ? copies.cashier : copies.customer} />
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

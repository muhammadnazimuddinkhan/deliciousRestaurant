import { useEffect, useRef, type ReactNode } from "react";
import { CloseIcon } from "./icons";

export default function Modal({
  open,
  title,
  onClose,
  wide = false,
  children,
  footer,
  testId,
}: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  testId?: string;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const first = bodyRef.current?.querySelector<HTMLElement>(
      "input, select, textarea, button:not(.icon-btn)",
    );
    first?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`modal${wide ? " wide" : ""}`}
        data-testid={testId}
      >
        <header className="modal-head">
          <h3>{title}</h3>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </header>
        <div className="modal-body" ref={bodyRef}>
          {children}
        </div>
        {footer ? <footer className="modal-foot">{footer}</footer> : null}
      </div>
    </div>
  );
}

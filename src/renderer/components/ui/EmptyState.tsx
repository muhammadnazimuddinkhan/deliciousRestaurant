import type { ReactNode } from "react";

export default function EmptyState({
  icon,
  title,
  hint,
  children,
}: {
  icon?: ReactNode;
  title: string;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      {icon}
      <span className="title">{title}</span>
      {hint ? <span>{hint}</span> : null}
      {children ? <div style={{ marginTop: "var(--s-2)" }}>{children}</div> : null}
    </div>
  );
}

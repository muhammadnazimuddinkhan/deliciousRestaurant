import type { ReactNode } from "react";

export default function Card({
  title,
  icon,
  actions,
  children,
  className = "",
}: {
  title?: string;
  icon?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card ${className}`.trim()}>
      {title || actions ? (
        <header className="card-head">
          <div className="card-title">
            {icon}
            {title ? <span>{title}</span> : null}
          </div>
          {actions}
        </header>
      ) : null}
      <div className="card-body">{children}</div>
    </section>
  );
}

export function TableCard({
  title,
  actions,
  children,
}: {
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card">
      {title ? (
        <header className="card-head">
          <div className="card-title">
            <span>{title}</span>
          </div>
          {actions}
        </header>
      ) : null}
      <div className="table-scroll">{children}</div>
    </section>
  );
}

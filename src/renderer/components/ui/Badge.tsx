import type { ReactNode } from "react";

type Tone = "neutral" | "ok" | "warn" | "danger" | "info" | "brand";

export default function Badge({
  tone = "neutral",
  children,
  testId,
}: {
  tone?: Tone;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <span className={`badge ${tone === "neutral" ? "" : tone}`.trim()} data-testid={testId}>
      {children}
    </span>
  );
}

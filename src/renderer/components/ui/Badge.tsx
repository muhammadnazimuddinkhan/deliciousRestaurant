import type { ReactNode } from "react";

type Tone = "neutral" | "ok" | "warn" | "danger" | "info" | "brand";

export default function Badge({
  tone = "neutral",
  children,
}: {
  tone?: Tone;
  children: ReactNode;
}) {
  return <span className={`badge ${tone === "neutral" ? "" : tone}`.trim()}>{children}</span>;
}

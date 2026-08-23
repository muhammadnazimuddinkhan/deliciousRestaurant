import { describe, expect, it } from "vitest";
import { redact } from "../../server/lib/logger";

describe("logger redaction", () => {
  it("redacts secret-shaped keys at top level", () => {
    const out = redact({ user: "amy", password: "hunter2", token: "abc" });
    expect(out.password).toBe("[REDACTED]");
    expect(out.token).toBe("[REDACTED]");
    expect(out.user).toBe("amy");
  });

  it("redacts nested keys under non-secret parents", () => {
    const out = redact({ auth: { apiKey: "xyz", note: "keep" }, list: [{ secret: "s", ok: 1 }] });
    const auth = out.auth as Record<string, string>;
    expect(auth.apiKey).toBe("[REDACTED]");
    expect(auth.note).toBe("keep");
    const item = out.list[0] as Record<string, unknown>;
    expect(item.secret).toBe("[REDACTED]");
    expect(item.ok).toBe(1);
  });

  it("replaces an entire subtree whose key is a secret name", () => {
    const out = redact({ credentials: { user: "a", apiKey: "xyz" } }) as { credentials: string };
    expect(out.credentials).toBe("[REDACTED]");
  });

  it("leaves scalars untouched", () => {
    expect(redact(42)).toBe(42);
    expect(redact("plain")).toBe("plain");
    expect(redact(null)).toBe(null);
  });
});

import { describe, expect, it } from "vitest";
import {
  hashPassword,
  verifyPassword,
  createSession,
  resolveSession,
  destroySession,
  hasRole,
  requireRole,
  ROLES,
} from "../../server/lib/auth";

describe("auth primitives", () => {
  it("hashes with unique salts and verifies", () => {
    const a = hashPassword("correct horse battery");
    const b = hashPassword("correct horse battery");
    expect(a.passwordSalt).not.toBe(b.passwordSalt);
    expect(verifyPassword("correct horse battery", a.passwordSalt, a.passwordHash)).toBe(true);
    expect(verifyPassword("wrong password!", a.passwordSalt, a.passwordHash)).toBe(false);
  });

  it("rejects short passwords", () => {
    expect(() => hashPassword("short")).toThrow(/short/);
  });

  it("sessions roundtrip, expire cleanup via destroy", () => {
    const { token } = createSession(7, "amy", "MANAGER");
    const me = resolveSession(token);
    expect(me?.role).toBe("MANAGER");
    resolveSession(token);
    destroySession(token);
    expect(resolveSession(token)).toBeNull();
  });

  it("role guard allows listed roles only", () => {
    const mgr = {
      userId: 1,
      username: "m",
      role: "MANAGER" as const,
      expiresAt: Date.now() + 1000,
    };
    expect(hasRole(mgr, ["MANAGER"])).toBe(true);
    expect(() => requireRole(mgr, ["ADMIN"])).toThrow(/permission/);
  });

  it("throws permission error for wrong role", async () => {
    const cashier = {
      userId: 2,
      username: "c",
      role: "CASHIER" as const,
      expiresAt: Date.now() + 1000,
    };
    expect(() => requireRole(cashier, ["ADMIN", "MANAGER"])).toThrow(/permission/);
    expect(() => requireRole(null, ROLES)).toThrow(/sign in/i);
  });
});

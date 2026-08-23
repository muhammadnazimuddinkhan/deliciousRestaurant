import crypto from "node:crypto";

export type Role = "ADMIN" | "MANAGER" | "CASHIER" | "KITCHEN" | "INVENTORY";
export const ROLES: Role[] = ["ADMIN", "MANAGER", "CASHIER", "KITCHEN", "INVENTORY"];

export interface SessionUser {
  userId: number;
  username: string;
  role: Role;
  expiresAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const sessions = new Map<string, SessionUser>();

export function hashPassword(password: string, salt = crypto.randomBytes(16).toString("hex")) {
  if (!password || password.length < 8) throw new Error("password too short");
  const passwordHash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { passwordHash, passwordSalt: salt };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export function createSession(
  userId: number,
  username: string,
  role: Role,
): { token: string; expiresAt: number } {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = Date.now() + SESSION_TTL_MS;
  sessions.set(token, { userId, username, role, expiresAt });
  return { token, expiresAt };
}

export function resolveSession(token?: string | null): SessionUser | null {
  if (!token) return null;
  const s = sessions.get(token);
  if (!s) return null;
  if (Date.now() > s.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return s;
}

export function destroySession(token?: string | null): void {
  if (token) sessions.delete(token);
}

export function hasRole(user: SessionUser | null, allowed: Role[]): boolean {
  if (!user) return false;
  return allowed.includes(user.role);
}

export function requireRole(user: SessionUser | null, allowed: Role[]): void {
  if (!hasRole(user, allowed)) {
    throw Object.assign(
      new Error(
        user ? "You do not have permission to perform this action." : "Please sign in to continue.",
      ),
      {
        kind: "expected",
        status: user ? 403 : 401,
      },
    );
  }
}

export function activeSessionCount(): number {
  for (const [k, v] of sessions) if (Date.now() > v.expiresAt) sessions.delete(k);
  return sessions.size;
}

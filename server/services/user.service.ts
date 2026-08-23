import type { PrismaClient } from "@prisma/client";
import { ROLES, createSession, hashPassword, verifyPassword, type Role } from "../lib/auth";
import { expectedError } from "../lib/errors";
import { recordAudit } from "./audit.service";

export async function userCount(prisma: PrismaClient): Promise<number> {
  return prisma.user.count();
}

export async function registerFirstAdmin(prisma: PrismaClient, username: string, password: string) {
  if ((await userCount(prisma)) > 0) {
    throw expectedError("An administrator already exists. Sign in to manage users.");
  }
  const { passwordHash, passwordSalt } = hashPassword(password);
  const user = await prisma.user.create({
    data: { username, passwordHash, passwordSalt, role: "ADMIN" },
    select: { id: true, username: true, role: true },
  });
  await recordAudit(prisma, {
    userId: user.id,
    action: "user.bootstrap-admin",
    entityType: "User",
    entityId: user.id,
  });
  return user;
}

export async function login(
  prisma: PrismaClient,
  username: string,
  password: string,
): Promise<{
  token: string;
  expiresAt: number;
  user: { id: number; username: string; role: Role };
}> {
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !user.isActive || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    throw expectedError("Invalid username or password.");
  }
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const session = createSession(user.id, user.username, user.role as Role);
  await recordAudit(prisma, {
    userId: user.id,
    action: "auth.login",
    entityType: "User",
    entityId: user.id,
  });
  return { ...session, user: { id: user.id, username: user.username, role: user.role as Role } };
}

export async function createUser(
  prisma: PrismaClient,
  actor: { userId: number },
  input: { username: string; password: string; role: string },
) {
  if (!ROLES.includes(input.role as Role)) throw expectedError("Unknown role selected.");
  const { passwordHash, passwordSalt } = hashPassword(input.password);
  const user = await prisma.user.create({
    data: { username: input.username, passwordHash, passwordSalt, role: input.role },
    select: { id: true, username: true, role: true, isActive: true },
  });
  await recordAudit(prisma, {
    userId: actor.userId,
    action: "user.create",
    entityType: "User",
    entityId: user.id,
    detail: `role=${input.role}`,
  });
  return user;
}

export async function listUsers(prisma: PrismaClient) {
  return prisma.user.findMany({
    select: {
      id: true,
      username: true,
      role: true,
      isActive: true,
      createdAt: true,
      lastLoginAt: true,
    },
    orderBy: { id: "asc" },
  });
}

export async function setActive(
  prisma: PrismaClient,
  actor: { userId: number },
  userId: number,
  isActive: boolean,
) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { isActive },
    select: { id: true, isActive: true },
  });
  await recordAudit(prisma, {
    userId: actor.userId,
    action: isActive ? "user.activate" : "user.deactivate",
    entityType: "User",
    entityId: userId,
  });
  return user;
}

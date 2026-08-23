import type { PrismaClient } from "@prisma/client";

export async function recordAudit(
  prisma: PrismaClient,
  input: {
    userId?: number | null;
    action: string;
    entityType?: string;
    entityId?: number;
    detail?: string;
  },
): Promise<void> {
  await prisma.auditEvent.create({
    data: {
      userId: input.userId ?? null,
      action: input.action,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      detail: input.detail ?? null,
    },
  });
}

export async function listAudit(prisma: PrismaClient, limit = 100) {
  return prisma.auditEvent.findMany({ orderBy: { createdAt: "desc" }, take: limit });
}

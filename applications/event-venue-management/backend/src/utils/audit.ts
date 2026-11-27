import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../database/prisma.js';

type Db = PrismaClient | Prisma.TransactionClient;

export type AuditInput = {
  orgId: string;
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  meta?: Prisma.InputJsonValue;
  ip?: string | null;
};

/** Records an organization-scoped audit trail entry. Never throws into the request path. */
export async function writeAudit(input: AuditInput, db: Db = prisma) {
  try {
    await db.activityLog.create({
      data: {
        orgId: input.orgId,
        userId: input.userId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        summary: input.summary,
        meta: input.meta,
        ip: input.ip ?? null,
      },
    });
  } catch (error) {
    console.error('[audit] failed to write activity log', error);
  }
}

export async function notifyUsers(
  orgId: string,
  userIds: (string | null | undefined)[],
  notification: { type: 'BOOKING' | 'TASK' | 'PAYMENT' | 'EVENT' | 'SYSTEM'; title: string; body?: string; entityType?: string; entityId?: string },
  db: Db = prisma,
) {
  const unique = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  if (unique.length === 0) return;
  await db.notification.createMany({
    data: unique.map((userId) => ({
      orgId,
      userId,
      type: notification.type,
      title: notification.title,
      body: notification.body ?? null,
      entityType: notification.entityType ?? null,
      entityId: notification.entityId ?? null,
    })),
  });
}

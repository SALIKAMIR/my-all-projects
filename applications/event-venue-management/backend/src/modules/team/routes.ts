import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { env } from '../../config/env.js';
import { auth, requireAuth, requirePermission, requireRole } from '../../middleware/auth.js';
import { ApiError, asyncHandler } from '../../utils/http.js';
import { hashPassword, randomToken } from '../../utils/crypto.js';
import { writeAudit } from '../../utils/audit.js';
import { isEmailConfigured, sendTeamInvitationEmail } from '../../utils/email.js';
import { ROLE_PERMISSIONS } from '../../utils/permissions.js';

export const teamRouter = Router();
teamRouter.use(requireAuth);

teamRouter.get(
  '/',
  requirePermission('team.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const members = await prisma.membership.findMany({
      where: { orgId: ctx.orgId },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, jobTitle: true, avatarUrl: true, lastLoginAt: true, createdAt: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    const userIds = members.map((m) => m.userId);
    const [taskCounts, eventCounts] = await Promise.all([
      prisma.task.groupBy({
        by: ['assigneeId'],
        where: { orgId: ctx.orgId, assigneeId: { in: userIds }, status: { not: 'COMPLETED' } },
        _count: { _all: true },
      }),
      prisma.event.groupBy({
        by: ['managerId'],
        where: { orgId: ctx.orgId, managerId: { in: userIds }, deletedAt: null, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
        _count: { _all: true },
      }),
    ]);
    const taskMap = new Map(taskCounts.map((row) => [row.assigneeId, row._count._all]));
    const eventMap = new Map(eventCounts.map((row) => [row.managerId, row._count._all]));

    res.json({
      items: members.map((member) => ({
        ...member,
        openTasks: taskMap.get(member.userId) ?? 0,
        activeEvents: eventMap.get(member.userId) ?? 0,
      })),
      total: members.length,
    });
  }),
);

teamRouter.get(
  '/roles',
  requirePermission('team.read'),
  asyncHandler(async (_req, res) => {
    res.json({
      roles: Object.entries(ROLE_PERMISSIONS).map(([role, permissions]) => ({ role, permissions })),
    });
  }),
);

teamRouter.post(
  '/',
  requireRole('OWNER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = z
      .object({
        name: z.string().trim().min(2).max(80),
        email: z.string().trim().toLowerCase().email('Enter a valid email'),
        jobTitle: z.string().trim().max(80).optional(),
        role: z.enum(['ADMIN', 'EVENT_MANAGER', 'VENUE_MANAGER', 'FINANCE_MANAGER', 'OPERATIONS_STAFF', 'VIEWER']),
      })
      .parse(req.body);

    const organization = await prisma.organization.findUnique({ where: { id: ctx.orgId }, select: { name: true } });
    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    let temporaryPassword: string | null = null;

    const user = await prisma.$transaction(async (tx) => {
      let target = existing;
      if (!target) {
        temporaryPassword = `Ess-${randomToken(9)}1`;
        target = await tx.user.create({
          data: {
            name: body.name,
            email: body.email,
            jobTitle: body.jobTitle ?? null,
            passwordHash: await hashPassword(temporaryPassword),
          },
        });
      }
      const alreadyMember = await tx.membership.findFirst({ where: { orgId: ctx.orgId, userId: target.id } });
      if (alreadyMember) throw ApiError.conflict('This person is already a member of the organization.');
      await tx.membership.create({
        data: { orgId: ctx.orgId, userId: target.id, role: body.role, status: 'ACTIVE' },
      });
      await tx.notificationPreference.upsert({
        where: { userId_orgId: { userId: target.id, orgId: ctx.orgId } },
        create: { userId: target.id, orgId: ctx.orgId },
        update: {},
      });
      return target;
    });

    let inviteEmailSent = false;
    if (isEmailConfigured()) {
      try {
        await sendTeamInvitationEmail({
          to: user.email,
          name: user.name,
          organizationName: organization?.name ?? 'your organization',
          inviterName: ctx.user.name,
          role: body.role,
          signInUrl: `${env.appPublicUrl}/login`,
          temporaryPassword,
        });
        inviteEmailSent = true;
      } catch (error) {
        // The member and invitation remain valid. The temporary password is returned
        // below so the owner can share it through their own channel.
        console.error('[team] Invitation email delivery failed:', (error as Error).message);
      }
    }

    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'team.member.added',
      entityType: 'membership',
      entityId: user.id,
      summary: `Added ${user.name} as ${body.role}`,
      meta: { role: body.role, inviteEmailSent },
      ip: req.ip,
    });
    res.status(201).json({
      member: { userId: user.id, name: user.name, email: user.email, role: body.role },
      // Keep the one-time password as a fallback only when the email was not delivered.
      temporaryPassword: inviteEmailSent ? null : temporaryPassword,
      inviteEmailSent,
    });
  }),
);

teamRouter.patch(
  '/:userId',
  requireRole('OWNER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = z
      .object({
        role: z.enum(['OWNER', 'ADMIN', 'EVENT_MANAGER', 'VENUE_MANAGER', 'FINANCE_MANAGER', 'OPERATIONS_STAFF', 'VIEWER']).optional(),
        status: z.enum(['ACTIVE', 'INVITED', 'SUSPENDED']).optional(),
        name: z.string().trim().min(2).max(80).optional(),
        jobTitle: z.string().trim().max(80).nullable().optional(),
      })
      .parse(req.body);

    const membership = await prisma.membership.findFirst({ where: { orgId: ctx.orgId, userId: req.params.userId } });
    if (!membership) throw ApiError.notFound('Team member not found');
    if (membership.userId === ctx.userId && body.role && body.role !== membership.role) {
      throw ApiError.badRequest('You cannot change your own role.');
    }
    if (membership.role === 'OWNER' && body.role && body.role !== 'OWNER') {
      const owners = await prisma.membership.count({ where: { orgId: ctx.orgId, role: 'OWNER', status: 'ACTIVE' } });
      if (owners <= 1) throw ApiError.conflict('The organization needs at least one owner.');
    }

    const [updated] = await prisma.$transaction([
      prisma.membership.update({
        where: { id: membership.id },
        data: { role: body.role, status: body.status },
        include: { user: { select: { id: true, name: true, email: true } } },
      }),
      prisma.user.update({
        where: { id: membership.userId },
        data: { name: body.name, jobTitle: body.jobTitle === undefined ? undefined : body.jobTitle },
      }),
      ...(body.status === 'SUSPENDED' ? [prisma.session.deleteMany({ where: { userId: membership.userId } })] : []),
    ]);

    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'team.member.updated',
      entityType: 'membership',
      entityId: membership.id,
      summary: `Updated team member ${updated.user.name}`,
      ip: req.ip,
    });
    res.json({ member: updated });
  }),
);

teamRouter.delete(
  '/:userId',
  requireRole('OWNER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    if (req.params.userId === ctx.userId) throw ApiError.badRequest('You cannot remove yourself from the organization.');
    const membership = await prisma.membership.findFirst({ where: { orgId: ctx.orgId, userId: req.params.userId } });
    if (!membership) throw ApiError.notFound('Team member not found');
    if (membership.role === 'OWNER') throw ApiError.forbidden('The organization owner cannot be removed.');

    await prisma.membership.delete({ where: { id: membership.id } });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'team.member.removed',
      entityType: 'membership',
      entityId: membership.id,
      summary: `Removed team member ${req.params.userId}`,
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

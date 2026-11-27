import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { ApiError, asyncHandler } from '../../utils/http.js';
import { notifyUsers, writeAudit } from '../../utils/audit.js';

export const operationsRouter = Router();
operationsRouter.use(requireAuth);

async function eventFor(orgId: string, eventId: string) {
  const event = await prisma.event.findFirst({ where: { id: eventId, orgId, deletedAt: null } });
  if (!event) throw ApiError.notFound('Event not found');
  return event;
}

/** Operations overview: every active event with its tasks, staff and vendor requirements. */
operationsRouter.get(
  '/overview',
  requirePermission('operations.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const events = await prisma.event.findMany({
      where: {
        orgId: ctx.orgId,
        deletedAt: null,
        status: { in: ['CONFIRMED', 'IN_PREPARATION', 'IN_PROGRESS', 'PLANNING', 'COMPLETED'] },
      },
      orderBy: { startAt: 'asc' },
      take: 30,
      include: {
        venue: { select: { id: true, name: true, city: true } },
        manager: { select: { id: true, name: true } },
        tasks: { orderBy: [{ status: 'asc' }, { dueAt: 'asc' }] },
        staff: { include: { user: { select: { id: true, name: true, jobTitle: true } } } },
        vendors: { include: { vendor: { select: { id: true, name: true, category: true } } } },
        timeline: { orderBy: { startAt: 'asc' } },
      },
    });

    res.json({
      items: events.map((event) => {
        const total = event.tasks.length;
        const done = event.tasks.filter((t) => t.status === 'COMPLETED').length;
        return {
          ...event,
          readiness: total === 0 ? 0 : Math.round((done / total) * 100),
        };
      }),
      total: events.length,
    });
  }),
);

operationsRouter.post(
  '/:id/staff',
  requirePermission('operations.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const event = await eventFor(ctx.orgId, req.params.id);
    const body = z
      .object({
        userId: z.string().cuid(),
        role: z.string().trim().min(2).max(60).default('Crew'),
        notes: z.string().trim().max(500).nullish(),
      })
      .parse(req.body);

    const member = await prisma.membership.findFirst({ where: { orgId: ctx.orgId, userId: body.userId, status: 'ACTIVE' } });
    if (!member) throw ApiError.badRequest('Select a team member from this organization.');

    const assignment = await prisma.staffAssignment.upsert({
      where: { eventId_userId: { eventId: event.id, userId: body.userId } },
      create: { eventId: event.id, userId: body.userId, role: body.role, notes: body.notes ?? null },
      update: { role: body.role, notes: body.notes ?? null },
      include: { user: { select: { id: true, name: true, jobTitle: true } } },
    });

    await notifyUsers(ctx.orgId, [body.userId], {
      type: 'EVENT',
      title: `You are assigned to ${event.title}`,
      body: `Role: ${body.role} · ${event.startAt.toDateString()}`,
      entityType: 'event',
      entityId: event.id,
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'event.staff.assigned',
      entityType: 'event',
      entityId: event.id,
      summary: `Assigned ${assignment.user.name} as ${body.role}`,
      ip: req.ip,
    });
    res.status(201).json({ assignment });
  }),
);

operationsRouter.delete(
  '/:id/staff/:assignmentId',
  requirePermission('operations.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const event = await eventFor(ctx.orgId, req.params.id);
    const assignment = await prisma.staffAssignment.findFirst({ where: { id: req.params.assignmentId, eventId: event.id } });
    if (!assignment) throw ApiError.notFound('Staff assignment not found');
    await prisma.staffAssignment.delete({ where: { id: assignment.id } });
    res.json({ ok: true });
  }),
);

operationsRouter.post(
  '/:id/vendors',
  requirePermission('operations.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const event = await eventFor(ctx.orgId, req.params.id);
    const body = z
      .object({
        vendorId: z.string().cuid(),
        service: z.string().trim().max(120).nullish(),
        amount: z.coerce.number().min(0).max(100_000_000).default(0),
        notes: z.string().trim().max(500).nullish(),
      })
      .parse(req.body);

    const vendor = await prisma.vendor.findFirst({ where: { id: body.vendorId, orgId: ctx.orgId, deletedAt: null } });
    if (!vendor) throw ApiError.badRequest('Vendor not found in this organization.');
    if (vendor.status === 'BLACKLISTED') throw ApiError.badRequest('This vendor is blacklisted.');

    const assignment = await prisma.vendorAssignment.upsert({
      where: { eventId_vendorId: { eventId: event.id, vendorId: vendor.id } },
      create: {
        eventId: event.id,
        vendorId: vendor.id,
        service: body.service ?? null,
        amount: body.amount,
        notes: body.notes ?? null,
      },
      update: { service: body.service ?? null, amount: body.amount, notes: body.notes ?? null },
      include: { vendor: { select: { id: true, name: true, category: true } } },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'event.vendor.assigned',
      entityType: 'event',
      entityId: event.id,
      summary: `Assigned vendor ${vendor.name} to ${event.code}`,
      ip: req.ip,
    });
    res.status(201).json({ assignment });
  }),
);

operationsRouter.delete(
  '/:id/vendors/:assignmentId',
  requirePermission('operations.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const event = await eventFor(ctx.orgId, req.params.id);
    const assignment = await prisma.vendorAssignment.findFirst({ where: { id: req.params.assignmentId, eventId: event.id } });
    if (!assignment) throw ApiError.notFound('Vendor assignment not found');
    await prisma.vendorAssignment.delete({ where: { id: assignment.id } });
    res.json({ ok: true });
  }),
);

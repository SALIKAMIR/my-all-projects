import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { ApiError, asyncHandler } from '../../utils/http.js';
import { writeAudit } from '../../utils/audit.js';

export const schedulesRouter = Router();
export const eventScheduleRouter = Router();
schedulesRouter.use(requireAuth);
eventScheduleRouter.use(requireAuth);

const scheduleBody = z.object({
  title: z.string().trim().min(2, 'Title is required').max(160),
  kind: z.enum(['SETUP', 'EVENT', 'TEARDOWN', 'MEETING', 'DEADLINE']).default('EVENT'),
  startAt: z.coerce.date(),
  endAt: z.coerce.date().nullish(),
  location: z.string().trim().max(160).nullish(),
  notes: z.string().trim().max(2000).nullish(),
  eventId: z.string().cuid().nullish(),
});

/** Aggregated calendar feed: events, bookings, schedule blocks and task deadlines. */
schedulesRouter.get(
  '/',
  requirePermission('events.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const from = req.query.from ? new Date(String(req.query.from)) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const to = req.query.to ? new Date(String(req.query.to)) : new Date(new Date().getFullYear(), new Date().getMonth() + 2, 0);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) {
      throw ApiError.badRequest('Provide a valid calendar range.');
    }
    const venueId = req.query.venueId ? String(req.query.venueId) : undefined;
    const status = req.query.status ? String(req.query.status) : undefined;

    const [events, bookings, blocks, tasks] = await Promise.all([
      prisma.event.findMany({
        where: {
          orgId: ctx.orgId,
          deletedAt: null,
          startAt: { lt: to },
          endAt: { gt: from },
          ...(venueId ? { venueId } : {}),
          ...(status ? { status: { in: status.split(',') as never[] } } : {}),
        },
        include: { venue: { select: { id: true, name: true } }, client: { select: { name: true } } },
        orderBy: { startAt: 'asc' },
      }),
      prisma.booking.findMany({
        where: {
          orgId: ctx.orgId,
          startAt: { lt: to },
          endAt: { gt: from },
          ...(venueId ? { venueId } : {}),
          status: { in: ['TENTATIVE', 'PENDING_APPROVAL', 'CONFIRMED', 'COMPLETED'] },
        },
        include: { venue: { select: { id: true, name: true } }, client: { select: { name: true } } },
        orderBy: { startAt: 'asc' },
      }),
      prisma.scheduleItem.findMany({
        where: {
          orgId: ctx.orgId,
          startAt: { lt: to },
          OR: [{ endAt: null }, { endAt: { gt: from } }],
          ...(req.query.eventId ? { eventId: String(req.query.eventId) } : {}),
        },
        include: { event: { select: { id: true, title: true } } },
        orderBy: { startAt: 'asc' },
      }),
      prisma.task.findMany({
        where: {
          orgId: ctx.orgId,
          dueAt: { gte: from, lt: to },
          status: { not: 'COMPLETED' },
          ...(req.query.eventId ? { eventId: String(req.query.eventId) } : {}),
        },
        include: { event: { select: { id: true, title: true } }, assignee: { select: { name: true } } },
        orderBy: { dueAt: 'asc' },
      }),
    ]);

    res.json({ from, to, events, bookings, blocks, tasks });
  }),
);

schedulesRouter.post(
  '/',
  requirePermission('events.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = scheduleBody.parse(req.body);
    if (body.endAt && body.endAt <= body.startAt) throw ApiError.badRequest('End time must follow start time.');
    if (body.eventId) {
      const event = await prisma.event.findFirst({ where: { id: body.eventId, orgId: ctx.orgId, deletedAt: null } });
      if (!event) throw ApiError.badRequest('Event not found in this organization.');
    }
    const block = await prisma.scheduleItem.create({
      data: {
        orgId: ctx.orgId,
        eventId: body.eventId ?? null,
        title: body.title,
        kind: body.kind,
        startAt: body.startAt,
        endAt: body.endAt ?? null,
        location: body.location ?? null,
        notes: body.notes ?? null,
      },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'schedule.created',
      entityType: 'schedule',
      entityId: block.id,
      summary: `Scheduled "${block.title}"`,
      ip: req.ip,
    });
    res.status(201).json({ block });
  }),
);

schedulesRouter.patch(
  '/:id',
  requirePermission('events.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.scheduleItem.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Schedule item not found');
    const body = scheduleBody.partial().parse(req.body);
    const block = await prisma.scheduleItem.update({
      where: { id: existing.id },
      data: { ...body, endAt: body.endAt === undefined ? undefined : body.endAt, notes: body.notes ?? undefined },
    });
    res.json({ block });
  }),
);

schedulesRouter.delete(
  '/:id',
  requirePermission('events.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.scheduleItem.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Schedule item not found');
    await prisma.scheduleItem.delete({ where: { id: existing.id } });
    res.json({ ok: true });
  }),
);

const timelineBody = z.object({
  title: z.string().trim().min(2).max(160),
  kind: z.enum(['SETUP', 'EVENT', 'TEARDOWN', 'MEETING', 'DEADLINE']).default('EVENT'),
  startAt: z.coerce.date(),
  endAt: z.coerce.date().nullish(),
  location: z.string().trim().max(160).nullish(),
  notes: z.string().trim().max(1000).nullish(),
});

eventScheduleRouter.post(
  '/:id/timeline',
  requirePermission('operations.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const event = await prisma.event.findFirst({ where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null } });
    if (!event) throw ApiError.notFound('Event not found');
    const body = timelineBody.parse(req.body);
    const item = await prisma.scheduleItem.create({
      data: {
        orgId: ctx.orgId,
        eventId: event.id,
        title: body.title,
        kind: body.kind,
        startAt: body.startAt,
        endAt: body.endAt ?? null,
        location: body.location ?? null,
        notes: body.notes ?? null,
      },
    });
    res.status(201).json({ item });
  }),
);

eventScheduleRouter.patch(
  '/:id/timeline/:itemId',
  requirePermission('operations.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const event = await prisma.event.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!event) throw ApiError.notFound('Event not found');
    const body = timelineBody.partial().parse(req.body);
    const item = await prisma.scheduleItem.update({
      where: { id: req.params.itemId },
      data: { ...body, startAt: body.startAt, endAt: body.endAt === undefined ? undefined : body.endAt },
    });
    if (item.eventId !== event.id) throw ApiError.badRequest('Timeline item does not belong to this event.');
    res.json({ item });
  }),
);

eventScheduleRouter.delete(
  '/:id/timeline/:itemId',
  requirePermission('operations.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const item = await prisma.scheduleItem.findFirst({ where: { id: req.params.itemId, orgId: ctx.orgId } });
    if (!item || item.eventId !== req.params.id) throw ApiError.notFound('Timeline item not found');
    await prisma.scheduleItem.delete({ where: { id: item.id } });
    res.json({ ok: true });
  }),
);

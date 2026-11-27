import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { ApiError, asyncHandler, parsePagination, parseSort } from '../../utils/http.js';
import { writeAudit, notifyUsers } from '../../utils/audit.js';

export const eventsRouter = Router();
eventsRouter.use(requireAuth);

const eventBody = z.object({
  title: z.string().trim().min(2, 'Event title is required').max(140),
  description: z.string().trim().max(4000).nullish(),
  category: z.string().trim().min(1).max(60).default('Corporate'),
  status: z
    .enum(['INQUIRY', 'PLANNING', 'QUOTATION_SENT', 'CONFIRMED', 'IN_PREPARATION', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'])
    .default('INQUIRY'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  setupAt: z.coerce.date().nullish(),
  expectedGuests: z.coerce.number().int().min(0).max(1_000_000).default(0),
  budget: z.coerce.number().min(0).max(1_000_000_000).default(0),
  venueId: z.string().cuid().nullish(),
  clientId: z.string().cuid().nullish(),
  managerId: z.string().cuid().nullish(),
  packageId: z.string().cuid().nullish(),
  notes: z.string().trim().max(4000).nullish(),
});

async function assertRelated(orgId: string, input: { venueId?: string | null; clientId?: string | null; managerId?: string | null; packageId?: string | null }) {
  if (input.venueId) {
    const venue = await prisma.venue.findFirst({ where: { id: input.venueId, orgId, deletedAt: null } });
    if (!venue) throw ApiError.badRequest('The selected venue does not belong to this organization.');
  }
  if (input.clientId) {
    const client = await prisma.client.findFirst({ where: { id: input.clientId, orgId, deletedAt: null } });
    if (!client) throw ApiError.badRequest('The selected client does not belong to this organization.');
  }
  if (input.managerId) {
    const member = await prisma.membership.findFirst({ where: { userId: input.managerId, orgId, status: 'ACTIVE' } });
    if (!member) throw ApiError.badRequest('The selected manager is not a member of this organization.');
  }
  if (input.packageId) {
    const pkg = await prisma.package.findFirst({ where: { id: input.packageId, orgId } });
    if (!pkg) throw ApiError.badRequest('The selected package does not belong to this organization.');
  }
}

async function nextEventCode(orgId: string) {
  const year = new Date().getFullYear();
  const count = await prisma.event.count({ where: { orgId } });
  let candidate = `EVT-${year}-${String(count + 1).padStart(4, '0')}`;
  let suffix = count + 1;
  while (await prisma.event.findFirst({ where: { orgId, code: candidate } })) {
    suffix += 1;
    candidate = `EVT-${year}-${String(suffix).padStart(4, '0')}`;
  }
  return candidate;
}

eventsRouter.get(
  '/',
  requirePermission('events.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { skip, take, page, pageSize } = parsePagination(req.query);
    const { field, dir } = parseSort(req.query, ['startAt', 'createdAt', 'title', 'status', 'budget', 'priority'], 'startAt:desc');

    const q = String(req.query.q ?? '').trim();
    const where = {
      orgId: ctx.orgId,
      deletedAt: null,
      ...(q ? { OR: [{ title: { contains: q, mode: 'insensitive' as const } }, { code: { contains: q, mode: 'insensitive' as const } }] } : {}),
      ...(req.query.status ? { status: { in: String(req.query.status).split(',') as never[] } } : {}),
      ...(req.query.priority ? { priority: String(req.query.priority) as never } : {}),
      ...(req.query.venueId ? { venueId: String(req.query.venueId) } : {}),
      ...(req.query.clientId ? { clientId: String(req.query.clientId) } : {}),
      ...(req.query.from || req.query.to
        ? {
            startAt: {
              ...(req.query.from ? { gte: new Date(String(req.query.from)) } : {}),
              ...(req.query.to ? { lte: new Date(String(req.query.to)) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.event.findMany({
        where,
        skip,
        take,
        orderBy: { [field]: dir },
        include: {
          venue: { select: { id: true, name: true } },
          client: { select: { id: true, name: true, company: true } },
          manager: { select: { id: true, name: true } },
          _count: { select: { tasks: true, bookings: true } },
        },
      }),
      prisma.event.count({ where }),
    ]);

    res.json({ items, total, page, pageSize });
  }),
);

eventsRouter.post(
  '/',
  requirePermission('events.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = eventBody.parse(req.body);
    if (body.endAt <= body.startAt) throw ApiError.badRequest('The event end time must be after the start time.');
    await assertRelated(ctx.orgId, body);

    const event = await prisma.event.create({
      data: {
        orgId: ctx.orgId,
        code: await nextEventCode(ctx.orgId),
        title: body.title,
        description: body.description ?? null,
        category: body.category,
        status: body.status,
        priority: body.priority,
        startAt: body.startAt,
        endAt: body.endAt,
        setupAt: body.setupAt ?? null,
        expectedGuests: body.expectedGuests,
        budget: body.budget,
        venueId: body.venueId ?? null,
        clientId: body.clientId ?? null,
        managerId: body.managerId ?? null,
        packageId: body.packageId ?? null,
        notes: body.notes ?? null,
      },
    });

    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'event.created',
      entityType: 'event',
      entityId: event.id,
      summary: `Created event ${event.code} — ${event.title}`,
      ip: req.ip,
    });
    if (event.managerId && event.managerId !== ctx.userId) {
      await notifyUsers(ctx.orgId, [event.managerId], {
        type: 'EVENT',
        title: 'You were assigned as event manager',
        body: `${event.title} is scheduled for ${event.startAt.toDateString()}.`,
        entityType: 'event',
        entityId: event.id,
      });
    }
    res.status(201).json({ event });
  }),
);

eventsRouter.get(
  '/:id',
  requirePermission('events.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const event = await prisma.event.findFirst({
      where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null },
      include: {
        venue: true,
        client: true,
        manager: { select: { id: true, name: true, email: true } },
        package: { include: { items: true } },
        bookings: { orderBy: { startAt: 'asc' } },
        tasks: {
          orderBy: [{ status: 'asc' }, { dueAt: 'asc' }],
          include: { assignee: { select: { id: true, name: true } } },
        },
        timeline: { orderBy: { startAt: 'asc' } },
        staff: { include: { user: { select: { id: true, name: true, email: true, jobTitle: true } } } },
        vendors: { include: { vendor: { select: { id: true, name: true, category: true } } } },
        documents: { orderBy: { createdAt: 'desc' } },
        payments: { orderBy: { paidAt: 'desc' } },
        expenses: { orderBy: { incurredAt: 'desc' } },
        invoices: { orderBy: { issueDate: 'desc' } },
      },
    });
    if (!event) throw ApiError.notFound('Event not found');
    res.json({ event });
  }),
);

eventsRouter.patch(
  '/:id',
  requirePermission('events.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.event.findFirst({ where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null } });
    if (!existing) throw ApiError.notFound('Event not found');

    const body = eventBody.partial().parse(req.body);
    if (body.startAt && body.endAt && body.endAt <= body.startAt) {
      throw ApiError.badRequest('The event end time must be after the start time.');
    }
    await assertRelated(ctx.orgId, body);

    const event = await prisma.event.update({
      where: { id: existing.id },
      data: {
        ...body,
        description: body.description ?? undefined,
        notes: body.notes ?? undefined,
        setupAt: body.setupAt ?? undefined,
        venueId: body.venueId === undefined ? undefined : body.venueId,
        clientId: body.clientId === undefined ? undefined : body.clientId,
        managerId: body.managerId === undefined ? undefined : body.managerId,
        packageId: body.packageId === undefined ? undefined : body.packageId,
        budget: body.budget === undefined ? undefined : body.budget,
      },
    });

    const statusChanged = body.status && body.status !== existing.status;
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: statusChanged ? 'event.status.changed' : 'event.updated',
      entityType: 'event',
      entityId: event.id,
      summary: statusChanged
        ? `Event ${event.code} moved to ${body.status}`
        : `Updated event ${event.code}`,
      meta: statusChanged ? { from: existing.status, to: body.status } : undefined,
      ip: req.ip,
    });
    if (statusChanged) {
      await notifyUsers(ctx.orgId, [event.managerId], {
        type: 'EVENT',
        title: `Event ${event.code} is now ${String(body.status).replaceAll('_', ' ').toLowerCase()}`,
        body: event.title,
        entityType: 'event',
        entityId: event.id,
      });
    }
    res.json({ event });
  }),
);

eventsRouter.delete(
  '/:id',
  requirePermission('events.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.event.findFirst({ where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null } });
    if (!existing) throw ApiError.notFound('Event not found');
    if (ctx.role === 'VIEWER') throw ApiError.forbidden();

    await prisma.event.update({ where: { id: existing.id }, data: { deletedAt: new Date() } });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'event.deleted',
      entityType: 'event',
      entityId: existing.id,
      summary: `Archived event ${existing.code} — ${existing.title}`,
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

eventsRouter.post(
  '/:id/duplicate',
  requirePermission('events.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const source = await prisma.event.findFirst({
      where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null },
      include: { tasks: true, timeline: true },
    });
    if (!source) throw ApiError.notFound('Event not found');

    const duration = source.endAt.getTime() - source.startAt.getTime();
    const startAt = new Date(source.startAt.getTime() + 7 * 24 * 60 * 60 * 1000);
    const event = await prisma.event.create({
      data: {
        orgId: ctx.orgId,
        code: await nextEventCode(ctx.orgId),
        title: `${source.title} (copy)`,
        description: source.description,
        category: source.category,
        status: 'INQUIRY',
        priority: source.priority,
        startAt,
        endAt: new Date(startAt.getTime() + duration),
        expectedGuests: source.expectedGuests,
        budget: source.budget,
        venueId: source.venueId,
        clientId: source.clientId,
        managerId: source.managerId ?? ctx.userId,
        notes: source.notes,
        tasks: {
          create: source.tasks.map((task) => ({
            orgId: ctx.orgId,
            title: task.title,
            description: task.description,
            status: 'TODO' as const,
            priority: task.priority,
            assigneeId: task.assigneeId,
            createdById: ctx.userId,
          })),
        },
      },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'event.duplicated',
      entityType: 'event',
      entityId: event.id,
      summary: `Duplicated ${source.code} into ${event.code}`,
      ip: req.ip,
    });
    res.status(201).json({ event });
  }),
);

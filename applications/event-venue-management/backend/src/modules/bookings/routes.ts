import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { ApiError, asyncHandler, parsePagination, parseSort } from '../../utils/http.js';
import { notifyUsers, writeAudit } from '../../utils/audit.js';
import { assertNoConflict, findConflicts, nextBookingReference } from './service.js';

export const bookingsRouter = Router();
bookingsRouter.use(requireAuth);

const STATUSES = ['INQUIRY', 'TENTATIVE', 'PENDING_APPROVAL', 'CONFIRMED', 'COMPLETED', 'CANCELLED'] as const;

const bookingBody = z.object({
  venueId: z.string().cuid(),
  clientId: z.string().cuid(),
  eventId: z.string().cuid().nullish(),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  guestCount: z.coerce.number().int().min(0).max(1_000_000).default(0),
  amount: z.coerce.number().min(0).max(1_000_000_000).default(0),
  status: z.enum(STATUSES).default('INQUIRY'),
  notes: z.string().trim().max(4000).nullish(),
});

async function assertBookingRelations(orgId: string, input: { venueId?: string; clientId?: string; eventId?: string | null }) {
  if (input.venueId) {
    const venue = await prisma.venue.findFirst({ where: { id: input.venueId, orgId, deletedAt: null } });
    if (!venue) throw ApiError.badRequest('Select a venue that belongs to this organization.');
    return venue;
  }
  if (input.clientId) {
    const client = await prisma.client.findFirst({ where: { id: input.clientId, orgId, deletedAt: null } });
    if (!client) throw ApiError.badRequest('Select a client that belongs to this organization.');
  }
  if (input.eventId) {
    const event = await prisma.event.findFirst({ where: { id: input.eventId, orgId, deletedAt: null } });
    if (!event) throw ApiError.badRequest('Select an event that belongs to this organization.');
  }
  return null;
}

bookingsRouter.get(
  '/',
  requirePermission('bookings.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { skip, take, page, pageSize } = parsePagination(req.query);
    const { field, dir } = parseSort(req.query, ['startAt', 'createdAt', 'amount', 'status', 'reference'], 'startAt:desc');
    const q = String(req.query.q ?? '').trim();

    const where = {
      orgId: ctx.orgId,
      ...(q
        ? {
            OR: [
              { reference: { contains: q, mode: 'insensitive' as const } },
              { client: { name: { contains: q, mode: 'insensitive' as const } } },
              { venue: { name: { contains: q, mode: 'insensitive' as const } } },
            ],
          }
        : {}),
      ...(req.query.status ? { status: String(req.query.status) as never } : {}),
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
      prisma.booking.findMany({
        where,
        skip,
        take,
        orderBy: { [field]: dir },
        include: {
          venue: { select: { id: true, name: true, capacity: true } },
          client: { select: { id: true, name: true, company: true } },
          event: { select: { id: true, title: true, code: true } },
        },
      }),
      prisma.booking.count({ where }),
    ]);
    res.json({ items, total, page, pageSize });
  }),
);

bookingsRouter.get(
  '/availability',
  requirePermission('bookings.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const venueId = String(req.query.venueId ?? '');
    const startAt = new Date(String(req.query.startAt));
    const endAt = new Date(String(req.query.endAt));
    const status = String(req.query.status ?? 'CONFIRMED') as (typeof STATUSES)[number];
    if (!venueId || Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || endAt <= startAt) {
      throw ApiError.badRequest('Provide a venue and a valid start/end window.');
    }
    const conflicts = await findConflicts({
      orgId: ctx.orgId,
      venueId,
      startAt,
      endAt,
      status,
      excludeBookingId: req.query.excludeId ? String(req.query.excludeId) : undefined,
    });
    res.json({ available: conflicts.length === 0, conflicts });
  }),
);

bookingsRouter.post(
  '/',
  requirePermission('bookings.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = bookingBody.parse(req.body);
    if (body.endAt <= body.startAt) throw ApiError.badRequest('The booking end must be after its start.');

    const venue = await assertBookingRelations(ctx.orgId, { venueId: body.venueId });
    await assertBookingRelations(ctx.orgId, { clientId: body.clientId, eventId: body.eventId });
    if (venue && body.guestCount > venue.capacity) {
      throw ApiError.badRequest(`Guest count exceeds ${venue.name}'s capacity of ${venue.capacity}.`);
    }

    const booking = await prisma.$transaction(
      async (tx) => {
        await assertNoConflict(
          { orgId: ctx.orgId, venueId: body.venueId, startAt: body.startAt, endAt: body.endAt, status: body.status },
          tx,
        );
        return tx.booking.create({
          data: {
            orgId: ctx.orgId,
            reference: await nextBookingReference(ctx.orgId),
            venueId: body.venueId,
            clientId: body.clientId,
            eventId: body.eventId ?? null,
            startAt: body.startAt,
            endAt: body.endAt,
            guestCount: body.guestCount,
            amount: body.amount,
            status: body.status,
            notes: body.notes ?? null,
            confirmedAt: body.status === 'CONFIRMED' ? new Date() : null,
          },
          include: { venue: true, client: true },
        });
      },
      { isolationLevel: 'Serializable' },
    );

    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'booking.created',
      entityType: 'booking',
      entityId: booking.id,
      summary: `Created booking ${booking.reference} for ${booking.venue.name}`,
      ip: req.ip,
    });
    res.status(201).json({ booking });
  }),
);

bookingsRouter.get(
  '/:id',
  requirePermission('bookings.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const booking = await prisma.booking.findFirst({
      where: { id: req.params.id, orgId: ctx.orgId },
      include: {
        venue: true,
        client: true,
        event: { select: { id: true, code: true, title: true } },
        payments: { orderBy: { paidAt: 'desc' } },
        documents: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!booking) throw ApiError.notFound('Booking not found');
    res.json({ booking });
  }),
);

bookingsRouter.patch(
  '/:id',
  requirePermission('bookings.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.booking.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Booking not found');

    const body = bookingBody.partial().parse(req.body);
    await assertBookingRelations(ctx.orgId, { venueId: body.venueId, clientId: body.clientId, eventId: body.eventId });
    const venueId = body.venueId ?? existing.venueId;
    const startAt = body.startAt ?? existing.startAt;
    const endAt = body.endAt ?? existing.endAt;
    const status = body.status ?? existing.status;
    if (endAt <= startAt) throw ApiError.badRequest('The booking end must be after its start.');

    const booking = await prisma.$transaction(
      async (tx) => {
        await assertNoConflict(
          { orgId: ctx.orgId, venueId, startAt, endAt, status, excludeBookingId: existing.id },
          tx,
        );
        return tx.booking.update({
          where: { id: existing.id },
          data: {
            ...body,
            notes: body.notes ?? undefined,
            eventId: body.eventId === undefined ? undefined : body.eventId,
            confirmedAt:
              status === 'CONFIRMED' && existing.status !== 'CONFIRMED' ? new Date() : existing.confirmedAt,
            cancelledAt: status === 'CANCELLED' ? existing.cancelledAt ?? new Date() : null,
          },
        });
      },
      { isolationLevel: 'Serializable' },
    );

    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: existing.status !== booking.status ? 'booking.status.changed' : 'booking.updated',
      entityType: 'booking',
      entityId: booking.id,
      summary: `Updated booking ${booking.reference} (${booking.status})`,
      ip: req.ip,
    });
    res.json({ booking });
  }),
);

bookingsRouter.post(
  '/:id/transition',
  requirePermission('bookings.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = z
      .object({ status: z.enum(STATUSES), reason: z.string().trim().max(500).optional() })
      .parse(req.body);
    const existing = await prisma.booking.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Booking not found');
    if (existing.status === 'COMPLETED' && body.status !== 'CANCELLED') {
      throw ApiError.badRequest('Completed bookings can only be cancelled after a refund review.');
    }

    const booking = await prisma.$transaction(
      async (tx) => {
        await assertNoConflict(
          {
            orgId: ctx.orgId,
            venueId: existing.venueId,
            startAt: existing.startAt,
            endAt: existing.endAt,
            status: body.status,
            excludeBookingId: existing.id,
          },
          tx,
        );
        return tx.booking.update({
          where: { id: existing.id },
          data: {
            status: body.status,
            confirmedAt: body.status === 'CONFIRMED' ? new Date() : existing.confirmedAt,
            cancelledAt: body.status === 'CANCELLED' ? new Date() : null,
            cancelReason: body.status === 'CANCELLED' ? body.reason ?? existing.cancelReason : null,
          },
        });
      },
      { isolationLevel: 'Serializable' },
    );

    const client = await prisma.client.findUnique({ where: { id: booking.clientId } });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'booking.transitioned',
      entityType: 'booking',
      entityId: booking.id,
      summary: `Booking ${booking.reference}: ${existing.status} → ${booking.status}`,
      meta: { reason: body.reason ?? null },
      ip: req.ip,
    });
    if (booking.status === 'CONFIRMED') {
      const managers = await prisma.membership.findMany({
        where: { orgId: ctx.orgId, role: { in: ['OWNER', 'ADMIN', 'EVENT_MANAGER', 'VENUE_MANAGER', 'FINANCE_MANAGER'] } },
        select: { userId: true },
      });
      await notifyUsers(ctx.orgId, managers.map((m) => m.userId), {
        type: 'BOOKING',
        title: `Booking ${booking.reference} confirmed`,
        body: `${client?.name ?? 'Client'} — ${booking.startAt.toDateString()}`,
        entityType: 'booking',
        entityId: booking.id,
      });
    }
    res.json({ booking });
  }),
);

bookingsRouter.delete(
  '/:id',
  requirePermission('bookings.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.booking.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Booking not found');
    if (existing.status === 'CONFIRMED') {
      throw ApiError.conflict('Confirmed bookings must be cancelled (with a reason) instead of deleted.');
    }
    await prisma.booking.delete({ where: { id: existing.id } });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'booking.deleted',
      entityType: 'booking',
      entityId: existing.id,
      summary: `Deleted booking ${existing.reference}`,
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

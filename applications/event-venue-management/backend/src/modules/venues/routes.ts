import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { ApiError, asyncHandler, num, parsePagination, parseSort } from '../../utils/http.js';
import { writeAudit } from '../../utils/audit.js';

export const venuesRouter = Router();
venuesRouter.use(requireAuth);

const VENUE_TYPES = [
  'BALLROOM', 'CONFERENCE_HALL', 'BANQUET_HALL', 'OUTDOOR_GARDEN', 'ROOFTOP',
  'HOTEL', 'GALLERY', 'WAREHOUSE', 'STUDIO', 'OTHER',
] as const;

const venueBody = z.object({
  name: z.string().trim().min(2, 'Venue name is required').max(120),
  venueType: z.enum(VENUE_TYPES).default('BALLROOM'),
  description: z.string().trim().max(4000).nullish(),
  addressLine: z.string().trim().max(200).nullish(),
  city: z.string().trim().max(80).nullish(),
  country: z.string().trim().max(80).nullish(),
  capacity: z.coerce.number().int().min(1, 'Capacity must be at least 1').max(1_000_000),
  indoorOutdoor: z.enum(['INDOOR', 'OUTDOOR', 'MIXED']).default('INDOOR'),
  pricePerDay: z.coerce.number().min(0).max(100_000_000).default(0),
  status: z.enum(['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'ARCHIVED']).default('ACTIVE'),
  maintenanceNote: z.string().trim().max(500).nullish(),
  contactName: z.string().trim().max(80).nullish(),
  contactEmail: z.string().trim().email().nullish().or(z.literal('').transform(() => null)),
  contactPhone: z.string().trim().max(40).nullish(),
  imageUrl: z.string().trim().max(2000).nullish(),
  facilities: z.array(z.string().trim().min(1).max(60)).max(40).default([]),
  amenities: z.array(z.string().trim().min(1).max(60)).max(40).default([]),
  notes: z.string().trim().max(4000).nullish(),
});

venuesRouter.get(
  '/',
  requirePermission('venues.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { skip, take, page, pageSize } = parsePagination(req.query);
    const { field, dir } = parseSort(req.query, ['createdAt', 'name', 'capacity', 'pricePerDay', 'status'], 'createdAt:desc');
    const q = String(req.query.q ?? '').trim();

    const where = {
      orgId: ctx.orgId,
      deletedAt: null,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { city: { contains: q, mode: 'insensitive' as const } },
              { addressLine: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(req.query.status ? { status: String(req.query.status) as never } : {}),
      ...(req.query.venueType ? { venueType: String(req.query.venueType) as never } : {}),
      ...(req.query.minCapacity ? { capacity: { gte: Number(req.query.minCapacity) } } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.venue.findMany({
        where,
        skip,
        take,
        orderBy: { [field]: dir },
        include: { _count: { select: { bookings: true, events: true } } },
      }),
      prisma.venue.count({ where }),
    ]);
    res.json({ items, total, page, pageSize });
  }),
);

venuesRouter.post(
  '/',
  requirePermission('venues.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = venueBody.parse(req.body);
    const venue = await prisma.venue.create({
      data: {
        ...body,
        orgId: ctx.orgId,
        description: body.description ?? null,
        addressLine: body.addressLine ?? null,
        city: body.city ?? null,
        country: body.country ?? null,
        maintenanceNote: body.maintenanceNote ?? null,
        contactName: body.contactName ?? null,
        contactEmail: body.contactEmail ?? null,
        contactPhone: body.contactPhone ?? null,
        imageUrl: body.imageUrl ?? null,
        notes: body.notes ?? null,
      },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'venue.created',
      entityType: 'venue',
      entityId: venue.id,
      summary: `Added venue ${venue.name}`,
      ip: req.ip,
    });
    res.status(201).json({ venue });
  }),
);

venuesRouter.get(
  '/:id',
  requirePermission('venues.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const venue = await prisma.venue.findFirst({
      where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null },
      include: {
        bookings: {
          orderBy: { startAt: 'desc' },
          take: 30,
          include: { client: { select: { id: true, name: true } }, event: { select: { id: true, title: true } } },
        },
        events: {
          where: { deletedAt: null },
          orderBy: { startAt: 'desc' },
          take: 20,
          select: { id: true, code: true, title: true, startAt: true, endAt: true, status: true, expectedGuests: true },
        },
        documents: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!venue) throw ApiError.notFound('Venue not found');

    const now = new Date();
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const [bookedDays, totalRevenue] = await Promise.all([
      prisma.$queryRaw<{ days: number }[]>`
        SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (LEAST("endAt", ${now}) - GREATEST("startAt", ${yearStart}))) / 86400), 0)::float AS days
        FROM "Booking"
        WHERE "venueId" = ${venue.id} AND "orgId" = ${ctx.orgId}
          AND status IN ('CONFIRMED', 'COMPLETED')
          AND "startAt" < ${now} AND "endAt" > ${yearStart}`,
      prisma.booking.aggregate({
        where: { venueId: venue.id, orgId: ctx.orgId, status: { in: ['CONFIRMED', 'COMPLETED'] } },
        _sum: { amount: true },
      }),
    ]);
    const elapsedDays = Math.max(1, Math.round((now.getTime() - yearStart.getTime()) / 86_400_000));
    res.json({
      venue,
      stats: {
        utilizationPercent: Math.min(100, Math.round(((bookedDays[0]?.days ?? 0) / elapsedDays) * 100)),
        revenue: num(totalRevenue._sum.amount),
        bookings: venue.bookings.length,
      },
    });
  }),
);

venuesRouter.patch(
  '/:id',
  requirePermission('venues.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.venue.findFirst({ where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null } });
    if (!existing) throw ApiError.notFound('Venue not found');
    const body = venueBody.partial().parse(req.body);
    const venue = await prisma.venue.update({
      where: { id: existing.id },
      data: {
        ...body,
        description: body.description ?? undefined,
        contactEmail: body.contactEmail ?? undefined,
        imageUrl: body.imageUrl ?? undefined,
        notes: body.notes ?? undefined,
      },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'venue.updated',
      entityType: 'venue',
      entityId: venue.id,
      summary: `Updated venue ${venue.name}`,
      ip: req.ip,
    });
    res.json({ venue });
  }),
);

venuesRouter.delete(
  '/:id',
  requirePermission('venues.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.venue.findFirst({ where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null } });
    if (!existing) throw ApiError.notFound('Venue not found');

    const upcoming = await prisma.booking.count({
      where: {
        venueId: existing.id,
        orgId: ctx.orgId,
        status: { in: ['CONFIRMED', 'PENDING_APPROVAL', 'TENTATIVE'] },
        endAt: { gte: new Date() },
      },
    });
    if (upcoming > 0) {
      throw ApiError.conflict(`This venue has ${upcoming} active booking(s). Cancel or reassign them before archiving.`);
    }

    const venue = await prisma.venue.update({
      where: { id: existing.id },
      data: { deletedAt: new Date(), status: 'ARCHIVED' },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'venue.archived',
      entityType: 'venue',
      entityId: venue.id,
      summary: `Archived venue ${venue.name}`,
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

venuesRouter.get(
  '/:id/availability',
  requirePermission('venues.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const venue = await prisma.venue.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!venue) throw ApiError.notFound('Venue not found');
    const from = req.query.from ? new Date(String(req.query.from)) : new Date();
    const to = req.query.to ? new Date(String(req.query.to)) : new Date(Date.now() + 90 * 86_400_000);

    const bookings = await prisma.booking.findMany({
      where: {
        venueId: venue.id,
        orgId: ctx.orgId,
        status: { in: ['CONFIRMED', 'PENDING_APPROVAL', 'TENTATIVE', 'COMPLETED'] },
        startAt: { lt: to },
        endAt: { gt: from },
      },
      orderBy: { startAt: 'asc' },
      select: { id: true, reference: true, startAt: true, endAt: true, status: true, guestCount: true },
    });

    const events = await prisma.event.findMany({
      where: {
        venueId: venue.id,
        orgId: ctx.orgId,
        deletedAt: null,
        status: { notIn: ['CANCELLED'] },
        startAt: { lt: to },
        endAt: { gt: from },
      },
      orderBy: { startAt: 'asc' },
      select: { id: true, code: true, title: true, startAt: true, endAt: true, status: true },
    });

    res.json({ venue: { id: venue.id, name: venue.name, capacity: venue.capacity, status: venue.status }, from, to, bookings, events });
  }),
);

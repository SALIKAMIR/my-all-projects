import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { ApiError, asyncHandler, num, parsePagination, parseSort } from '../../utils/http.js';
import { writeAudit } from '../../utils/audit.js';

export const clientsRouter = Router();
clientsRouter.use(requireAuth);

const CATEGORIES = ['CORPORATE', 'WEDDING', 'PRIVATE', 'PUBLIC_SECTOR', 'NON_PROFIT', 'OTHER'] as const;

const clientBody = z.object({
  name: z.string().trim().min(2, 'Client name is required').max(120),
  company: z.string().trim().max(120).nullish(),
  email: z.string().trim().toLowerCase().email('Enter a valid email').nullish().or(z.literal('').transform(() => null)),
  phone: z.string().trim().max(40).nullish(),
  category: z.enum(CATEGORIES).default('CORPORATE'),
  addressLine: z.string().trim().max(200).nullish(),
  city: z.string().trim().max(80).nullish(),
  country: z.string().trim().max(80).nullish(),
  website: z.string().trim().max(200).nullish(),
  notes: z.string().trim().max(4000).nullish(),
});

async function clientTotals(orgId: string, clientIds: string[]) {
  if (clientIds.length === 0) return new Map<string, { value: number; paid: number }>();
  const [bookings, invoices] = await Promise.all([
    prisma.booking.groupBy({
      by: ['clientId'],
      where: { orgId, clientId: { in: clientIds }, status: { not: 'CANCELLED' } },
      _sum: { amount: true },
    }),
    prisma.invoice.groupBy({
      by: ['clientId'],
      where: { orgId, clientId: { in: clientIds }, status: { not: 'VOID' } },
      _sum: { total: true },
    }),
  ]);
  const map = new Map<string, { value: number; paid: number }>();
  for (const id of clientIds) map.set(id, { value: 0, paid: 0 });
  for (const row of bookings) {
    const current = map.get(row.clientId) ?? { value: 0, paid: 0 };
    current.value += num(row._sum.amount);
    map.set(row.clientId, current);
  }
  // Invoice totals are reported separately as contracted value.
  for (const row of invoices) {
    const current = map.get(row.clientId) ?? { value: 0, paid: 0 };
    current.paid += num(row._sum.total);
    map.set(row.clientId, current);
  }
  return map;
}

clientsRouter.get(
  '/',
  requirePermission('clients.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { skip, take, page, pageSize } = parsePagination(req.query);
    const { field, dir } = parseSort(req.query, ['createdAt', 'name', 'category'], 'createdAt:desc');
    const q = String(req.query.q ?? '').trim();

    const where = {
      orgId: ctx.orgId,
      deletedAt: null,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { company: { contains: q, mode: 'insensitive' as const } },
              { email: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(req.query.category ? { category: String(req.query.category) as never } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.client.findMany({
        where,
        skip,
        take,
        orderBy: { [field]: dir },
        include: {
          _count: { select: { events: true, bookings: true } },
          events: { where: { deletedAt: null }, orderBy: { startAt: 'desc' }, take: 1, select: { title: true, startAt: true } },
        },
      }),
      prisma.client.count({ where }),
    ]);
    const totals = await clientTotals(ctx.orgId, items.map((c) => c.id));
    res.json({
      items: items.map((client) => ({
        ...client,
        totalBusiness: totals.get(client.id)?.value ?? 0,
        invoiced: totals.get(client.id)?.paid ?? 0,
      })),
      total,
      page,
      pageSize,
    });
  }),
);

clientsRouter.post(
  '/',
  requirePermission('clients.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = clientBody.parse(req.body);
    const client = await prisma.client.create({
      data: {
        ...body,
        orgId: ctx.orgId,
        company: body.company ?? null,
        email: body.email ?? null,
        phone: body.phone ?? null,
        notes: body.notes ?? null,
      },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'client.created',
      entityType: 'client',
      entityId: client.id,
      summary: `Added client ${client.name}`,
      ip: req.ip,
    });
    res.status(201).json({ client });
  }),
);

clientsRouter.get(
  '/:id',
  requirePermission('clients.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const client = await prisma.client.findFirst({
      where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null },
      include: {
        events: { where: { deletedAt: null }, orderBy: { startAt: 'desc' } },
        bookings: { orderBy: { startAt: 'desc' }, include: { venue: { select: { name: true } } } },
        invoices: { orderBy: { issueDate: 'desc' } },
        followUps: { orderBy: { dueAt: 'asc' } },
        documents: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!client) throw ApiError.notFound('Client not found');

    const invoiceIds = client.invoices.map((i) => i.id);
    const payments = await prisma.payment.findMany({
      where: {
        orgId: ctx.orgId,
        OR: [
          { bookingId: { in: client.bookings.map((b) => b.id) } },
          ...(invoiceIds.length ? [{ invoiceId: { in: invoiceIds } }] : []),
        ],
      },
      orderBy: { paidAt: 'desc' },
      include: { invoice: { select: { number: true } } },
    });
    const totalBusiness =
      client.bookings.filter((b) => b.status !== 'CANCELLED').reduce((sum, b) => sum + num(b.amount), 0) +
      client.invoices.filter((i) => i.status !== 'VOID').reduce((sum, i) => sum + num(i.total), 0);

    res.json({
      client,
      payments,
      stats: {
        totalBusiness,
        collected: payments.reduce((sum, p) => sum + num(p.amount), 0),
        events: client.events.length,
        bookings: client.bookings.length,
      },
    });
  }),
);

clientsRouter.patch(
  '/:id',
  requirePermission('clients.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.client.findFirst({ where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null } });
    if (!existing) throw ApiError.notFound('Client not found');
    const body = clientBody.partial().parse(req.body);
    const client = await prisma.client.update({
      where: { id: existing.id },
      data: {
        ...body,
        email: body.email ?? undefined,
        notes: body.notes ?? undefined,
      },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'client.updated',
      entityType: 'client',
      entityId: client.id,
      summary: `Updated client ${client.name}`,
      ip: req.ip,
    });
    res.json({ client });
  }),
);

clientsRouter.delete(
  '/:id',
  requirePermission('clients.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.client.findFirst({ where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null } });
    if (!existing) throw ApiError.notFound('Client not found');
    const activeBookings = await prisma.booking.count({
      where: { clientId: existing.id, status: { in: ['CONFIRMED', 'PENDING_APPROVAL', 'TENTATIVE'] } },
    });
    if (activeBookings > 0) {
      throw ApiError.conflict('This client has active bookings. Complete or cancel them first.');
    }
    await prisma.client.update({ where: { id: existing.id }, data: { deletedAt: new Date() } });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'client.deleted',
      entityType: 'client',
      entityId: existing.id,
      summary: `Archived client ${existing.name}`,
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

clientsRouter.post(
  '/:id/follow-ups',
  requirePermission('clients.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.client.findFirst({ where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null } });
    if (!existing) throw ApiError.notFound('Client not found');
    const body = z
      .object({ note: z.string().trim().min(2).max(500), dueAt: z.coerce.date() })
      .parse(req.body);
    const followUp = await prisma.clientFollowUp.create({
      data: { clientId: existing.id, note: body.note, dueAt: body.dueAt },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'client.followup.created',
      entityType: 'client',
      entityId: existing.id,
      summary: `Follow-up scheduled for ${existing.name}: ${body.note}`,
      ip: req.ip,
    });
    res.status(201).json({ followUp });
  }),
);

clientsRouter.patch(
  '/:id/follow-ups/:followUpId',
  requirePermission('clients.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const client = await prisma.client.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!client) throw ApiError.notFound('Client not found');
    const followUp = await prisma.clientFollowUp.update({
      where: { id: req.params.followUpId },
      data: { doneAt: req.body?.doneAt === null ? null : new Date() },
    });
    res.json({ followUp });
  }),
);

import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { ApiError, asyncHandler, num, parsePagination, parseSort } from '../../utils/http.js';
import { writeAudit } from '../../utils/audit.js';

export const expensesRouter = Router();
expensesRouter.use(requireAuth);

const CATEGORIES = ['VENDOR', 'VENUE', 'STAFF', 'LOGISTICS', 'MARKETING', 'EQUIPMENT', 'OTHER'] as const;

const expenseBody = z.object({
  description: z.string().trim().min(2, 'Describe the expense').max(200),
  category: z.enum(CATEGORIES).default('OTHER'),
  amount: z.coerce.number().positive('Enter an amount greater than zero').max(1_000_000_000),
  incurredAt: z.coerce.date().default(() => new Date()),
  method: z.enum(['CASH', 'BANK_TRANSFER', 'CARD', 'CHEQUE', 'ONLINE_OTHER']).default('BANK_TRANSFER'),
  reference: z.string().trim().max(120).nullish(),
  eventId: z.string().cuid().nullish(),
  venueId: z.string().cuid().nullish(),
  vendorId: z.string().cuid().nullish(),
});

async function assertExpenseRelations(orgId: string, input: { eventId?: string | null; venueId?: string | null; vendorId?: string | null }) {
  if (input.eventId) {
    const record = await prisma.event.findFirst({ where: { id: input.eventId, orgId } });
    if (!record) throw ApiError.badRequest('Event not found in this organization.');
  }
  if (input.venueId) {
    const record = await prisma.venue.findFirst({ where: { id: input.venueId, orgId } });
    if (!record) throw ApiError.badRequest('Venue not found in this organization.');
  }
  if (input.vendorId) {
    const record = await prisma.vendor.findFirst({ where: { id: input.vendorId, orgId } });
    if (!record) throw ApiError.badRequest('Vendor not found in this organization.');
  }
}

expensesRouter.get(
  '/',
  requirePermission('finance.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { skip, take, page, pageSize } = parsePagination(req.query);
    const { field, dir } = parseSort(req.query, ['incurredAt', 'amount', 'createdAt'], 'incurredAt:desc');
    const q = String(req.query.q ?? '').trim();
    const where = {
      orgId: ctx.orgId,
      ...(q ? { description: { contains: q, mode: 'insensitive' as const } } : {}),
      ...(req.query.category ? { category: String(req.query.category) as never } : {}),
      ...(req.query.eventId ? { eventId: String(req.query.eventId) } : {}),
      ...(req.query.vendorId ? { vendorId: String(req.query.vendorId) } : {}),
      ...(req.query.from || req.query.to
        ? {
            incurredAt: {
              ...(req.query.from ? { gte: new Date(String(req.query.from)) } : {}),
              ...(req.query.to ? { lte: new Date(String(req.query.to)) } : {}),
            },
          }
        : {}),
    };
    const [items, total, sum] = await Promise.all([
      prisma.expense.findMany({
        where,
        skip,
        take,
        orderBy: { [field]: dir },
        include: {
          event: { select: { id: true, code: true, title: true } },
          vendor: { select: { id: true, name: true } },
          venue: { select: { id: true, name: true } },
        },
      }),
      prisma.expense.count({ where }),
      prisma.expense.aggregate({ where, _sum: { amount: true } }),
    ]);
    res.json({ items, total, page, pageSize, totalAmount: num(sum._sum.amount) });
  }),
);

expensesRouter.post(
  '/',
  requirePermission('finance.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = expenseBody.parse(req.body);
    await assertExpenseRelations(ctx.orgId, body);
    const expense = await prisma.expense.create({
      data: {
        orgId: ctx.orgId,
        description: body.description,
        category: body.category,
        amount: body.amount,
        incurredAt: body.incurredAt,
        method: body.method,
        reference: body.reference ?? null,
        eventId: body.eventId ?? null,
        venueId: body.venueId ?? null,
        vendorId: body.vendorId ?? null,
      },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'expense.recorded',
      entityType: 'expense',
      entityId: expense.id,
      summary: `Recorded expense "${expense.description}" (${body.amount.toFixed(2)})`,
      ip: req.ip,
    });
    res.status(201).json({ expense });
  }),
);

expensesRouter.patch(
  '/:id',
  requirePermission('finance.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.expense.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Expense not found');
    const body = expenseBody.partial().parse(req.body);
    await assertExpenseRelations(ctx.orgId, body);
    const expense = await prisma.expense.update({
      where: { id: existing.id },
      data: {
        ...body,
        reference: body.reference ?? undefined,
        eventId: body.eventId === undefined ? undefined : body.eventId,
        venueId: body.venueId === undefined ? undefined : body.venueId,
        vendorId: body.vendorId === undefined ? undefined : body.vendorId,
      },
    });
    res.json({ expense });
  }),
);

expensesRouter.delete(
  '/:id',
  requirePermission('finance.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.expense.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Expense not found');
    await prisma.expense.delete({ where: { id: existing.id } });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'expense.deleted',
      entityType: 'expense',
      entityId: existing.id,
      summary: `Deleted expense "${existing.description}"`,
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

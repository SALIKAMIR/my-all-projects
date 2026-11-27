import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { ApiError, asyncHandler, num, parsePagination, parseSort } from '../../utils/http.js';
import { writeAudit } from '../../utils/audit.js';

export const vendorsRouter = Router();
vendorsRouter.use(requireAuth);

const CATEGORIES = [
  'CATERING', 'PHOTOGRAPHY', 'VIDEOGRAPHY', 'DECORATION', 'LIGHTING', 'SOUND',
  'ENTERTAINMENT', 'SECURITY', 'TRANSPORTATION', 'FURNITURE', 'FLORIST', 'OTHER',
] as const;

const vendorBody = z.object({
  name: z.string().trim().min(2, 'Vendor name is required').max(120),
  category: z.enum(CATEGORIES).default('OTHER'),
  contactName: z.string().trim().max(80).nullish(),
  email: z.string().trim().toLowerCase().email().nullish().or(z.literal('').transform(() => null)),
  phone: z.string().trim().max(40).nullish(),
  website: z.string().trim().max(200).nullish(),
  addressLine: z.string().trim().max(200).nullish(),
  city: z.string().trim().max(80).nullish(),
  pricingNotes: z.string().trim().max(1000).nullish(),
  rating: z.coerce.number().int().min(0).max(5).default(0),
  status: z.enum(['ACTIVE', 'INACTIVE', 'BLACKLISTED']).default('ACTIVE'),
  services: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  notes: z.string().trim().max(4000).nullish(),
});

vendorsRouter.get(
  '/',
  requirePermission('vendors.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { skip, take, page, pageSize } = parsePagination(req.query);
    const { field, dir } = parseSort(req.query, ['createdAt', 'name', 'category', 'rating', 'status'], 'createdAt:desc');
    const q = String(req.query.q ?? '').trim();

    const where = {
      orgId: ctx.orgId,
      deletedAt: null,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { contactName: { contains: q, mode: 'insensitive' as const } },
              { services: { has: q } },
            ],
          }
        : {}),
      ...(req.query.category ? { category: String(req.query.category) as never } : {}),
      ...(req.query.status ? { status: String(req.query.status) as never } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.vendor.findMany({
        where,
        skip,
        take,
        orderBy: { [field]: dir },
        include: { _count: { select: { assignments: true } } },
      }),
      prisma.vendor.count({ where }),
    ]);

    const spend = await prisma.expense.groupBy({
      by: ['vendorId'],
      where: { orgId: ctx.orgId, vendorId: { in: items.map((v) => v.id) } },
      _sum: { amount: true },
    });
    const spendMap = new Map(spend.map((row) => [row.vendorId, num(row._sum.amount)]));

    res.json({
      items: items.map((vendor) => ({ ...vendor, totalSpend: spendMap.get(vendor.id) ?? 0 })),
      total,
      page,
      pageSize,
    });
  }),
);

vendorsRouter.post(
  '/',
  requirePermission('vendors.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = vendorBody.parse(req.body);
    const vendor = await prisma.vendor.create({ data: { ...body, orgId: ctx.orgId, email: body.email ?? null } });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'vendor.created',
      entityType: 'vendor',
      entityId: vendor.id,
      summary: `Added vendor ${vendor.name}`,
      ip: req.ip,
    });
    res.status(201).json({ vendor });
  }),
);

vendorsRouter.get(
  '/:id',
  requirePermission('vendors.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const vendor = await prisma.vendor.findFirst({
      where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null },
      include: {
        assignments: {
          orderBy: { createdAt: 'desc' },
          include: { event: { select: { id: true, code: true, title: true, startAt: true, status: true } } },
        },
        expenses: { orderBy: { incurredAt: 'desc' }, include: { event: { select: { title: true } } } },
        documents: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!vendor) throw ApiError.notFound('Vendor not found');
    res.json({
      vendor,
      stats: {
        assignedEvents: vendor.assignments.length,
        totalSpend: vendor.expenses.reduce((sum, e) => sum + num(e.amount), 0),
      },
    });
  }),
);

vendorsRouter.patch(
  '/:id',
  requirePermission('vendors.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.vendor.findFirst({ where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null } });
    if (!existing) throw ApiError.notFound('Vendor not found');
    const body = vendorBody.partial().parse(req.body);
    const vendor = await prisma.vendor.update({
      where: { id: existing.id },
      data: { ...body, email: body.email ?? undefined },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'vendor.updated',
      entityType: 'vendor',
      entityId: vendor.id,
      summary: `Updated vendor ${vendor.name}`,
      ip: req.ip,
    });
    res.json({ vendor });
  }),
);

vendorsRouter.delete(
  '/:id',
  requirePermission('vendors.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.vendor.findFirst({ where: { id: req.params.id, orgId: ctx.orgId, deletedAt: null } });
    if (!existing) throw ApiError.notFound('Vendor not found');
    await prisma.vendor.update({
      where: { id: existing.id },
      data: { deletedAt: new Date(), status: 'INACTIVE' },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'vendor.archived',
      entityType: 'vendor',
      entityId: existing.id,
      summary: `Archived vendor ${existing.name}`,
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

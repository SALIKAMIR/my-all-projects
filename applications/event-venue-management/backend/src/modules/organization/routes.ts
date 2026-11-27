import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { ApiError, asyncHandler, parsePagination } from '../../utils/http.js';
import { writeAudit } from '../../utils/audit.js';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLE_PERMISSIONS } from '../../utils/permissions.js';

export const organizationRouter = Router();
organizationRouter.use(requireAuth);

organizationRouter.get(
  '/',
  requirePermission('settings.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const organization = await prisma.organization.findUniqueOrThrow({ where: { id: ctx.orgId } });
    const [memberCount, preferences] = await Promise.all([
      prisma.membership.count({ where: { orgId: ctx.orgId, status: 'ACTIVE' } }),
      prisma.notificationPreference.findUnique({ where: { userId_orgId: { userId: ctx.userId, orgId: ctx.orgId } } }),
    ]);
    res.json({
      organization,
      memberCount,
      preferences,
      role: { key: ctx.role, label: ROLE_LABELS[ctx.role], description: ROLE_DESCRIPTIONS[ctx.role], permissions: ROLE_PERMISSIONS[ctx.role] },
    });
  }),
);

organizationRouter.patch(
  '/',
  requirePermission('settings.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    if (!['OWNER', 'ADMIN'].includes(ctx.role)) {
      throw ApiError.forbidden('Only owners and administrators can change organization settings.');
    }
    const body = z
      .object({
        name: z.string().trim().min(2).max(80).optional(),
        legalName: z.string().trim().max(120).nullish(),
        email: z.string().trim().email().nullish().or(z.literal('').transform(() => null)),
        phone: z.string().trim().max(40).nullish(),
        website: z.string().trim().max(200).nullish(),
        addressLine: z.string().trim().max(200).nullish(),
        city: z.string().trim().max(80).nullish(),
        country: z.string().trim().max(80).nullish(),
        logoUrl: z.string().trim().max(2000).nullish(),
        currency: z.string().trim().length(3).toUpperCase().optional(),
        currencySymbol: z.string().trim().min(1).max(4).optional(),
        taxRate: z.coerce.number().min(0).max(100).optional(),
        taxLabel: z.string().trim().max(20).optional(),
        timezone: z.string().trim().max(60).optional(),
        dateFormat: z.string().trim().max(30).optional(),
        fiscalYearStart: z.coerce.number().int().min(1).max(12).optional(),
      })
      .parse(req.body);

    const organization = await prisma.organization.update({
      where: { id: ctx.orgId },
      data: {
        ...body,
        email: body.email ?? undefined,
        legalName: body.legalName ?? undefined,
        logoUrl: body.logoUrl ?? undefined,
      },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'organization.updated',
      entityType: 'organization',
      entityId: ctx.orgId,
      summary: `Updated organization settings`,
      ip: req.ip,
    });
    res.json({ organization });
  }),
);

organizationRouter.get(
  '/preferences',
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const preferences = await prisma.notificationPreference.upsert({
      where: { userId_orgId: { userId: ctx.userId, orgId: ctx.orgId } },
      create: { userId: ctx.userId, orgId: ctx.orgId },
      update: {},
    });
    res.json({ preferences });
  }),
);

organizationRouter.patch(
  '/preferences',
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = z
      .object({
        bookingEmails: z.boolean().optional(),
        taskEmails: z.boolean().optional(),
        paymentEmails: z.boolean().optional(),
        digestEmails: z.boolean().optional(),
        inAppEnabled: z.boolean().optional(),
      })
      .parse(req.body);
    const preferences = await prisma.notificationPreference.upsert({
      where: { userId_orgId: { userId: ctx.userId, orgId: ctx.orgId } },
      create: { userId: ctx.userId, orgId: ctx.orgId, ...body },
      update: body,
    });
    res.json({ preferences });
  }),
);

organizationRouter.get(
  '/audit-logs',
  requirePermission('settings.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { skip, take, page, pageSize } = parsePagination(req.query);
    const where = {
      orgId: ctx.orgId,
      ...(req.query.entityType ? { entityType: String(req.query.entityType) } : {}),
      ...(req.query.action ? { action: { contains: String(req.query.action), mode: 'insensitive' as const } } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.activityLog.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { id: true, name: true, email: true } } },
      }),
      prisma.activityLog.count({ where }),
    ]);
    res.json({ items, total, page, pageSize });
  }),
);

/** Organization-scoped JSON export for owners/administrators (data portability). */
organizationRouter.get(
  '/export',
  requirePermission('settings.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    if (!['OWNER', 'ADMIN'].includes(ctx.role)) throw ApiError.forbidden();

    const [organization, clients, venues, events, bookings, payments, expenses, invoices, vendors, tasks, documents] =
      await Promise.all([
        prisma.organization.findUnique({ where: { id: ctx.orgId } }),
        prisma.client.findMany({ where: { orgId: ctx.orgId } }),
        prisma.venue.findMany({ where: { orgId: ctx.orgId } }),
        prisma.event.findMany({ where: { orgId: ctx.orgId } }),
        prisma.booking.findMany({ where: { orgId: ctx.orgId } }),
        prisma.payment.findMany({ where: { orgId: ctx.orgId } }),
        prisma.expense.findMany({ where: { orgId: ctx.orgId } }),
        prisma.invoice.findMany({ where: { orgId: ctx.orgId }, include: { items: true } }),
        prisma.vendor.findMany({ where: { orgId: ctx.orgId } }),
        prisma.task.findMany({ where: { orgId: ctx.orgId } }),
        prisma.document.findMany({
          where: { orgId: ctx.orgId },
          select: { id: true, name: true, category: true, entityType: true, size: true, createdAt: true, storageKey: true },
        }),
      ]);

    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'organization.exported',
      entityType: 'organization',
      entityId: ctx.orgId,
      summary: 'Exported organization data as JSON',
      ip: req.ip,
    });

    res.setHeader('Content-Disposition', `attachment; filename="essenziat-export-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json({
      exportedAt: new Date().toISOString(),
      organization,
      clients,
      venues,
      events,
      bookings,
      payments,
      expenses,
      invoices,
      vendors,
      tasks,
      documents,
    });
  }),
);

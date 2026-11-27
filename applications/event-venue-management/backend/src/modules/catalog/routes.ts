import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { ApiError, asyncHandler, num, parsePagination } from '../../utils/http.js';
import { writeAudit } from '../../utils/audit.js';

export const servicesRouter = Router();
export const packagesRouter = Router();
servicesRouter.use(requireAuth);
packagesRouter.use(requireAuth);

const serviceBody = z.object({
  name: z.string().trim().min(2, 'Service name is required').max(120),
  category: z.string().trim().min(1).max(60).default('General'),
  description: z.string().trim().max(2000).nullish(),
  unitPrice: z.coerce.number().min(0).max(100_000_000),
  unit: z.string().trim().max(30).default('unit'),
  taxRate: z.coerce.number().min(0).max(100).default(0),
  active: z.boolean().default(true),
});

const packageItemSchema = z.object({
  serviceId: z.string().cuid().nullish(),
  label: z.string().trim().min(1).max(140),
  quantity: z.coerce.number().int().min(1).max(1000).default(1),
  unitPrice: z.coerce.number().min(0).max(100_000_000),
});

const packageBody = z.object({
  name: z.string().trim().min(2, 'Package name is required').max(120),
  description: z.string().trim().max(2000).nullish(),
  price: z.coerce.number().min(0).max(100_000_000),
  taxRate: z.coerce.number().min(0).max(100).default(0),
  active: z.boolean().default(true),
  items: z.array(packageItemSchema).max(50).default([]),
});

servicesRouter.get(
  '/',
  requirePermission('catalog.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { skip, take, page, pageSize } = parsePagination(req.query);
    const q = String(req.query.q ?? '').trim();
    const where = {
      orgId: ctx.orgId,
      ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' as const } }, { category: { contains: q, mode: 'insensitive' as const } }] } : {}),
      ...(req.query.category ? { category: String(req.query.category) } : {}),
      ...(req.query.active ? { active: req.query.active === 'true' } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.service.findMany({ where, skip, take, orderBy: { name: 'asc' } }),
      prisma.service.count({ where }),
    ]);
    res.json({ items, total, page, pageSize });
  }),
);

servicesRouter.post(
  '/',
  requirePermission('catalog.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = serviceBody.parse(req.body);
    const service = await prisma.service.create({ data: { ...body, orgId: ctx.orgId, description: body.description ?? null } });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'service.created',
      entityType: 'service',
      entityId: service.id,
      summary: `Added service ${service.name}`,
      ip: req.ip,
    });
    res.status(201).json({ service });
  }),
);

servicesRouter.patch(
  '/:id',
  requirePermission('catalog.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.service.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Service not found');
    const body = serviceBody.partial().parse(req.body);
    const service = await prisma.service.update({ where: { id: existing.id }, data: body });
    res.json({ service });
  }),
);

servicesRouter.delete(
  '/:id',
  requirePermission('catalog.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.service.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Service not found');
    await prisma.service.update({ where: { id: existing.id }, data: { active: false } });
    res.json({ ok: true });
  }),
);

packagesRouter.get(
  '/',
  requirePermission('catalog.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const q = String(req.query.q ?? '').trim();
    const items = await prisma.package.findMany({
      where: {
        orgId: ctx.orgId,
        ...(q ? { name: { contains: q, mode: 'insensitive' as const } } : {}),
      },
      include: { items: { include: { service: { select: { id: true, name: true } } } }, _count: { select: { events: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ items, total: items.length });
  }),
);

packagesRouter.post(
  '/',
  requirePermission('catalog.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = packageBody.parse(req.body);
    if (body.items.some((item) => item.serviceId)) {
      const count = await prisma.service.count({
        where: { orgId: ctx.orgId, id: { in: body.items.map((i) => i.serviceId!).filter(Boolean) } },
      });
      if (count !== body.items.filter((i) => i.serviceId).length) {
        throw ApiError.badRequest('Some package items reference services from another organization.');
      }
    }
    const pkg = await prisma.package.create({
      data: {
        orgId: ctx.orgId,
        name: body.name,
        description: body.description ?? null,
        price: body.price,
        taxRate: body.taxRate,
        active: body.active,
        items: {
          create: body.items.map((item) => ({
            serviceId: item.serviceId ?? null,
            label: item.label,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          })),
        },
      },
      include: { items: true },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'package.created',
      entityType: 'package',
      entityId: pkg.id,
      summary: `Created package ${pkg.name}`,
      ip: req.ip,
    });
    res.status(201).json({ package: pkg });
  }),
);

packagesRouter.patch(
  '/:id',
  requirePermission('catalog.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.package.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Package not found');
    const body = packageBody.partial().parse(req.body);

    const pkg = await prisma.$transaction(async (tx) => {
      if (body.items) {
        await tx.packageItem.deleteMany({ where: { packageId: existing.id } });
        await tx.packageItem.createMany({
          data: body.items.map((item) => ({
            packageId: existing.id,
            serviceId: item.serviceId ?? null,
            label: item.label,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          })),
        });
      }
      return tx.package.update({
        where: { id: existing.id },
        data: {
          name: body.name,
          description: body.description ?? undefined,
          price: body.price,
          taxRate: body.taxRate,
          active: body.active,
        },
        include: { items: true },
      });
    });
    res.json({ package: pkg });
  }),
);

packagesRouter.delete(
  '/:id',
  requirePermission('catalog.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.package.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Package not found');
    const used = await prisma.event.count({ where: { packageId: existing.id } });
    if (used > 0) {
      await prisma.package.update({ where: { id: existing.id }, data: { active: false } });
      return res.json({ ok: true, archived: true, message: 'Package is used by events and was deactivated instead.' });
    }
    await prisma.package.delete({ where: { id: existing.id } });
    res.json({ ok: true, archived: false });
  }),
);

export function packageValue(pkg: { price: unknown; taxRate: unknown; items: { quantity: number; unitPrice: unknown }[] }) {
  const itemsTotal = pkg.items.reduce((sum, item) => sum + item.quantity * num(item.unitPrice), 0);
  return { itemsTotal, price: num(pkg.price) };
}

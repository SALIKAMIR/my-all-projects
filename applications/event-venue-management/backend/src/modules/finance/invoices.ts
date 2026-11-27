import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { ApiError, asyncHandler, num, parsePagination } from '../../utils/http.js';
import { writeAudit } from '../../utils/audit.js';
import { computeInvoiceTotals, money, refreshInvoiceStatus } from './helpers.js';

export const invoicesRouter = Router();
invoicesRouter.use(requireAuth);

const invoiceItem = z.object({
  description: z.string().trim().min(1, 'Item description is required').max(200),
  quantity: z.coerce.number().positive().max(10_000),
  unitPrice: z.coerce.number().min(0).max(100_000_000),
});

const invoiceBody = z.object({
  clientId: z.string().cuid(),
  eventId: z.string().cuid().nullish(),
  issueDate: z.coerce.date().default(() => new Date()),
  dueDate: z.coerce.date(),
  taxRate: z.coerce.number().min(0).max(100).default(0),
  notes: z.string().trim().max(2000).nullish(),
  status: z.enum(['DRAFT', 'SENT']).default('SENT'),
  items: z.array(invoiceItem).min(1, 'Add at least one line item').max(100),
});

async function nextInvoiceNumber(orgId: string) {
  const year = new Date().getFullYear();
  const count = await prisma.invoice.count({ where: { orgId } });
  let suffix = count + 1;
  let candidate = `INV-${year}-${String(suffix).padStart(4, '0')}`;
  while (await prisma.invoice.findFirst({ where: { orgId, number: candidate } })) {
    suffix += 1;
    candidate = `INV-${year}-${String(suffix).padStart(4, '0')}`;
  }
  return candidate;
}

invoicesRouter.get(
  '/',
  requirePermission('finance.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { skip, take, page, pageSize } = parsePagination(req.query);
    const q = String(req.query.q ?? '').trim();
    const where = {
      orgId: ctx.orgId,
      ...(q
        ? {
            OR: [
              { number: { contains: q, mode: 'insensitive' as const } },
              { client: { name: { contains: q, mode: 'insensitive' as const } } },
            ],
          }
        : {}),
      ...(req.query.status ? { status: String(req.query.status) as never } : {}),
      ...(req.query.eventId ? { eventId: String(req.query.eventId) } : {}),
      ...(req.query.clientId ? { clientId: String(req.query.clientId) } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        skip,
        take,
        orderBy: { issueDate: 'desc' },
        include: {
          client: { select: { id: true, name: true, company: true } },
          event: { select: { id: true, code: true, title: true } },
          payments: { select: { amount: true } },
        },
      }),
      prisma.invoice.count({ where }),
    ]);
    res.json({
      items: items.map((invoice) => {
        const paid = invoice.payments.reduce((sum, p) => sum + num(p.amount), 0);
        return {
          ...invoice,
          paid,
          balance: money(num(invoice.total) - paid),
        };
      }),
      total,
      page,
      pageSize,
    });
  }),
);

invoicesRouter.post(
  '/',
  requirePermission('finance.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = invoiceBody.parse(req.body);
    if (body.dueDate < body.issueDate) throw ApiError.badRequest('The due date must be on or after the issue date.');

    const [client, event] = await Promise.all([
      prisma.client.findFirst({ where: { id: body.clientId, orgId: ctx.orgId, deletedAt: null } }),
      body.eventId ? prisma.event.findFirst({ where: { id: body.eventId, orgId: ctx.orgId } }) : null,
    ]);
    if (!client) throw ApiError.badRequest('Client not found in this organization.');
    if (body.eventId && !event) throw ApiError.badRequest('Event not found in this organization.');

    const totals = computeInvoiceTotals(body.items, body.taxRate);
    const invoice = await prisma.invoice.create({
      data: {
        orgId: ctx.orgId,
        number: await nextInvoiceNumber(ctx.orgId),
        clientId: client.id,
        eventId: event?.id ?? null,
        issueDate: body.issueDate,
        dueDate: body.dueDate,
        taxRate: body.taxRate,
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        total: totals.total,
        status: body.status,
        notes: body.notes ?? null,
        items: {
          create: body.items.map((item) => ({
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            amount: money(item.quantity * item.unitPrice),
          })),
        },
      },
      include: { items: true, client: true },
    });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'invoice.created',
      entityType: 'invoice',
      entityId: invoice.id,
      summary: `Issued invoice ${invoice.number} for ${client.name}`,
      ip: req.ip,
    });
    res.status(201).json({ invoice });
  }),
);

invoicesRouter.get(
  '/:id',
  requirePermission('finance.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const invoice = await prisma.invoice.findFirst({
      where: { id: req.params.id, orgId: ctx.orgId },
      include: {
        items: true,
        client: true,
        event: { select: { id: true, code: true, title: true, startAt: true } },
        payments: { orderBy: { paidAt: 'desc' } },
        organization: true,
      },
    });
    if (!invoice) throw ApiError.notFound('Invoice not found');
    const paid = invoice.payments.reduce((sum, p) => sum + num(p.amount), 0);
    res.json({ invoice, paid, balance: money(num(invoice.total) - paid) });
  }),
);

invoicesRouter.patch(
  '/:id',
  requirePermission('finance.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.invoice.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Invoice not found');
    if (existing.status === 'VOID') throw ApiError.badRequest('Void invoices cannot be edited.');

    const body = invoiceBody.partial().omit({ clientId: true }).parse(req.body);
    const items = body.items;
    const totals = items ? computeInvoiceTotals(items, body.taxRate ?? num(existing.taxRate)) : null;

    const invoice = await prisma.$transaction(async (tx) => {
      if (items) {
        await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });
        await tx.invoiceItem.createMany({
          data: items.map((item) => ({
            invoiceId: existing.id,
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            amount: money(item.quantity * item.unitPrice),
          })),
        });
      }
      return tx.invoice.update({
        where: { id: existing.id },
        data: {
          dueDate: body.dueDate,
          taxRate: body.taxRate,
          notes: body.notes ?? undefined,
          status: body.status,
          ...(totals ? { subtotal: totals.subtotal, taxAmount: totals.taxAmount, total: totals.total } : {}),
        },
        include: { items: true },
      });
    });
    if (invoice.status !== 'DRAFT') await refreshInvoiceStatus(invoice.id);
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'invoice.updated',
      entityType: 'invoice',
      entityId: invoice.id,
      summary: `Updated invoice ${invoice.number}`,
      ip: req.ip,
    });
    res.json({ invoice });
  }),
);

invoicesRouter.post(
  '/:id/void',
  requirePermission('finance.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const existing = await prisma.invoice.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!existing) throw ApiError.notFound('Invoice not found');
    const paid = await prisma.payment.aggregate({ where: { invoiceId: existing.id }, _sum: { amount: true } });
    if (num(paid._sum.amount) > 0) {
      throw ApiError.conflict('This invoice has recorded payments. Void the payments first.');
    }
    const invoice = await prisma.invoice.update({ where: { id: existing.id }, data: { status: 'VOID' } });
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'invoice.voided',
      entityType: 'invoice',
      entityId: invoice.id,
      summary: `Voided invoice ${invoice.number}`,
      ip: req.ip,
    });
    res.json({ invoice });
  }),
);

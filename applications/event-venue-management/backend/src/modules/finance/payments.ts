import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { ApiError, asyncHandler, num, parsePagination, parseSort } from '../../utils/http.js';
import { notifyUsers, writeAudit } from '../../utils/audit.js';
import { recalcBookingAdvance } from '../bookings/service.js';
import { refreshInvoiceStatus } from './helpers.js';

export const paymentsRouter = Router();
paymentsRouter.use(requireAuth);

const paymentBody = z.object({
  amount: z.coerce.number().positive('Enter an amount greater than zero').max(1_000_000_000),
  method: z.enum(['CASH', 'BANK_TRANSFER', 'CARD', 'CHEQUE', 'ONLINE_OTHER']).default('BANK_TRANSFER'),
  paidAt: z.coerce.date().default(() => new Date()),
  reference: z.string().trim().max(120).nullish(),
  note: z.string().trim().max(1000).nullish(),
  bookingId: z.string().cuid().nullish(),
  eventId: z.string().cuid().nullish(),
  invoiceId: z.string().cuid().nullish(),
});

paymentsRouter.get(
  '/',
  requirePermission('finance.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { skip, take, page, pageSize } = parsePagination(req.query);
    const { field, dir } = parseSort(req.query, ['paidAt', 'amount', 'createdAt'], 'paidAt:desc');
    const q = String(req.query.q ?? '').trim();
    const where = {
      orgId: ctx.orgId,
      ...(q
        ? {
            OR: [
              { reference: { contains: q, mode: 'insensitive' as const } },
              { note: { contains: q, mode: 'insensitive' as const } },
              { booking: { reference: { contains: q, mode: 'insensitive' as const } } },
            ],
          }
        : {}),
      ...(req.query.method ? { method: String(req.query.method) as never } : {}),
      ...(req.query.eventId ? { eventId: String(req.query.eventId) } : {}),
      ...(req.query.bookingId ? { bookingId: String(req.query.bookingId) } : {}),
      ...(req.query.from || req.query.to
        ? {
            paidAt: {
              ...(req.query.from ? { gte: new Date(String(req.query.from)) } : {}),
              ...(req.query.to ? { lte: new Date(String(req.query.to)) } : {}),
            },
          }
        : {}),
    };
    const [items, total, sum] = await Promise.all([
      prisma.payment.findMany({
        where,
        skip,
        take,
        orderBy: { [field]: dir },
        include: {
          event: { select: { id: true, code: true, title: true } },
          booking: { select: { id: true, reference: true, client: { select: { name: true } } } },
          invoice: { select: { id: true, number: true, client: { select: { name: true } } } },
        },
      }),
      prisma.payment.count({ where }),
      prisma.payment.aggregate({ where, _sum: { amount: true } }),
    ]);
    res.json({ items, total, page, pageSize, totalAmount: num(sum._sum.amount) });
  }),
);

paymentsRouter.post(
  '/',
  requirePermission('finance.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const body = paymentBody.parse(req.body);
    if (!body.bookingId && !body.eventId && !body.invoiceId) {
      throw ApiError.badRequest('Link the payment to a booking, event or invoice.');
    }

    const [booking, event, invoice] = await Promise.all([
      body.bookingId ? prisma.booking.findFirst({ where: { id: body.bookingId, orgId: ctx.orgId } }) : null,
      body.eventId ? prisma.event.findFirst({ where: { id: body.eventId, orgId: ctx.orgId, deletedAt: null } }) : null,
      body.invoiceId ? prisma.invoice.findFirst({ where: { id: body.invoiceId, orgId: ctx.orgId } }) : null,
    ]);
    if (body.bookingId && !booking) throw ApiError.badRequest('Booking not found in this organization.');
    if (body.eventId && !event) throw ApiError.badRequest('Event not found in this organization.');
    if (body.invoiceId && !invoice) throw ApiError.badRequest('Invoice not found in this organization.');
    if (invoice?.status === 'VOID') throw ApiError.badRequest('You cannot record a payment against a void invoice.');

    if (booking) {
      const paid = await prisma.payment.aggregate({ where: { bookingId: booking.id }, _sum: { amount: true } });
      const alreadyPaid = num(paid._sum.amount);
      if (alreadyPaid + body.amount > num(booking.amount) + 0.01) {
        throw ApiError.badRequest(
          `This payment exceeds the booking balance. Outstanding balance is ${(num(booking.amount) - alreadyPaid).toFixed(2)}.`,
        );
      }
    }
    if (invoice) {
      const paid = await prisma.payment.aggregate({ where: { invoiceId: invoice.id }, _sum: { amount: true } });
      if (num(paid._sum.amount) + body.amount > num(invoice.total) + 0.01) {
        throw ApiError.badRequest('This payment exceeds the invoice total.');
      }
    }

    const payment = await prisma.payment.create({
      data: {
        orgId: ctx.orgId,
        amount: body.amount,
        method: body.method,
        paidAt: body.paidAt,
        reference: body.reference ?? null,
        note: body.note ?? null,
        bookingId: booking?.id ?? null,
        eventId: event?.id ?? booking?.eventId ?? invoice?.eventId ?? null,
        invoiceId: invoice?.id ?? null,
        recordedById: ctx.userId,
      },
    });

    if (booking) await recalcBookingAdvance(booking.id);
    if (invoice) {
      await refreshInvoiceStatus(invoice.id);
      const managers = await prisma.membership.findMany({
        where: { orgId: ctx.orgId, role: { in: ['OWNER', 'ADMIN', 'FINANCE_MANAGER'] } },
        select: { userId: true },
      });
      await notifyUsers(ctx.orgId, managers.map((m) => m.userId), {
        type: 'PAYMENT',
        title: `Payment received — ${booking?.reference ?? invoice?.number ?? 'event'}`,
        body: `${body.amount.toFixed(2)} ${(await prisma.organization.findUnique({ where: { id: ctx.orgId } }))?.currency ?? ''} via ${body.method.replaceAll('_', ' ').toLowerCase()}`,
        entityType: 'payment',
        entityId: payment.id,
      });
    }
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'payment.recorded',
      entityType: 'payment',
      entityId: payment.id,
      summary: `Recorded payment of ${body.amount.toFixed(2)} (${body.method})`,
      ip: req.ip,
    });
    res.status(201).json({ payment });
  }),
);

paymentsRouter.get(
  '/:id/receipt',
  requirePermission('finance.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const payment = await prisma.payment.findFirst({
      where: { id: req.params.id, orgId: ctx.orgId },
      include: {
        organization: true,
        event: { select: { code: true, title: true, startAt: true } },
        booking: { select: { reference: true, client: { select: { name: true, company: true, email: true } } } },
        invoice: { select: { number: true, total: true, client: { select: { name: true, company: true } } } },
      },
    });
    if (!payment) throw ApiError.notFound('Payment not found');
    res.json({
      receipt: {
        receiptNumber: `RCPT-${payment.id.slice(-8).toUpperCase()}`,
        organization: {
          name: payment.organization.name,
          email: payment.organization.email,
          phone: payment.organization.phone,
          address: [payment.organization.addressLine, payment.organization.city, payment.organization.country].filter(Boolean).join(', '),
        },
        client: payment.booking?.client ?? payment.invoice?.client ?? null,
        amount: num(payment.amount),
        method: payment.method,
        paidAt: payment.paidAt,
        reference: payment.reference,
        note: payment.note,
        event: payment.event,
        bookingReference: payment.booking?.reference ?? null,
        invoiceNumber: payment.invoice?.number ?? null,
        currency: payment.organization.currency,
      },
    });
  }),
);

paymentsRouter.delete(
  '/:id',
  requirePermission('finance.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const payment = await prisma.payment.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!payment) throw ApiError.notFound('Payment not found');
    if (!['OWNER', 'ADMIN', 'FINANCE_MANAGER'].includes(ctx.role)) {
      throw ApiError.forbidden('Only finance managers can void a payment.');
    }
    await prisma.payment.delete({ where: { id: payment.id } });
    if (payment.bookingId) await recalcBookingAdvance(payment.bookingId);
    if (payment.invoiceId) await refreshInvoiceStatus(payment.invoiceId);
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'payment.voided',
      entityType: 'payment',
      entityId: payment.id,
      summary: `Voided payment of ${num(payment.amount).toFixed(2)}`,
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

import { Router } from 'express';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, dateRange, num } from '../../utils/http.js';
import { money } from '../finance/helpers.js';

export const reportsRouter = Router();
reportsRouter.use(requireAuth, requirePermission('reports.read'));

reportsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { from, to } = dateRange(req.query, 90);

    const [events, bookings, payments, expenses, invoices, venues, clients, vendors, tasks, org] = await Promise.all([
      prisma.event.findMany({
        where: { orgId: ctx.orgId, deletedAt: null, startAt: { gte: from, lte: to } },
        include: { venue: { select: { name: true } }, client: { select: { name: true } } },
      }),
      prisma.booking.findMany({ where: { orgId: ctx.orgId, startAt: { gte: from, lte: to } } }),
      prisma.payment.findMany({ where: { orgId: ctx.orgId, paidAt: { gte: from, lte: to } } }),
      prisma.expense.findMany({
        where: { orgId: ctx.orgId, incurredAt: { gte: from, lte: to } },
        include: { vendor: { select: { name: true } } },
      }),
      prisma.invoice.findMany({
        where: { orgId: ctx.orgId, status: { not: 'VOID' } },
        include: { payments: { select: { amount: true } }, client: { select: { name: true } } },
      }),
      prisma.venue.findMany({ where: { orgId: ctx.orgId, deletedAt: null } }),
      prisma.client.findMany({ where: { orgId: ctx.orgId, deletedAt: null } }),
      prisma.vendor.findMany({ where: { orgId: ctx.orgId, deletedAt: null } }),
      prisma.task.findMany({ where: { orgId: ctx.orgId } }),
      prisma.organization.findUnique({ where: { id: ctx.orgId } }),
    ]);

    const paymentByEvent = new Map<string, number>();
    for (const payment of payments) {
      if (payment.eventId) paymentByEvent.set(payment.eventId, (paymentByEvent.get(payment.eventId) ?? 0) + num(payment.amount));
    }
    const expenseByEvent = new Map<string, number>();
    for (const expense of expenses) {
      if (expense.eventId) expenseByEvent.set(expense.eventId, (expenseByEvent.get(expense.eventId) ?? 0) + num(expense.amount));
    }

    const eventPerformance = events
      .map((event) => {
        const revenue = paymentByEvent.get(event.id) ?? 0;
        const cost = expenseByEvent.get(event.id) ?? 0;
        return {
          id: event.id,
          code: event.code,
          title: event.title,
          status: event.status,
          startAt: event.startAt,
          budget: money(num(event.budget)),
          revenue: money(revenue),
          cost: money(cost),
          profit: money(revenue - cost),
          venue: event.venue?.name ?? null,
          client: event.client?.name ?? null,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    const byMonthMap = new Map<string, { label: string; revenue: number; expenses: number; bookings: number }>();
    const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const ensureMonth = (date: Date) => {
      const key = monthKey(date);
      if (!byMonthMap.has(key)) {
        byMonthMap.set(key, {
          label: date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
          revenue: 0,
          expenses: 0,
          bookings: 0,
        });
      }
      return byMonthMap.get(key)!;
    };
    for (const payment of payments) ensureMonth(payment.paidAt).revenue += num(payment.amount);
    for (const expense of expenses) ensureMonth(expense.incurredAt).expenses += num(expense.amount);
    for (const booking of bookings) ensureMonth(booking.startAt).bookings += 1;
    const trends = [...byMonthMap.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([, value]) => ({ ...value, revenue: money(value.revenue), expenses: money(value.expenses) }));

    const categoryMap = new Map<string, number>();
    for (const event of events) categoryMap.set(event.category, (categoryMap.get(event.category) ?? 0) + 1);

    const venueStats = venues.map((venue) => {
      const venueBookings = bookings.filter((b) => b.venueId === venue.id);
      const confirmed = venueBookings.filter((b) => ['CONFIRMED', 'COMPLETED'].includes(b.status));
      const bookedDays = confirmed.reduce(
        (sum, b) => sum + Math.max(0.5, (Math.min(b.endAt.getTime(), to.getTime()) - Math.max(b.startAt.getTime(), from.getTime())) / 86_400_000),
        0,
      );
      const totalDays = Math.max(1, (to.getTime() - from.getTime()) / 86_400_000);
      return {
        id: venue.id,
        name: venue.name,
        type: venue.venueType,
        capacity: venue.capacity,
        status: venue.status,
        bookings: venueBookings.length,
        confirmedBookings: confirmed.length,
        revenue: money(confirmed.reduce((sum, b) => sum + num(b.amount), 0)),
        utilization: Math.min(100, Math.round((bookedDays / totalDays) * 100)),
      };
    });

    const clientStats = clients
      .map((client) => {
        const clientBookings = bookings.filter((b) => b.clientId === client.id && b.status !== 'CANCELLED');
        const clientEvents = events.filter((e) => e.clientId === client.id);
        const clientInvoices = invoices.filter((i) => i.clientId === client.id);
        return {
          id: client.id,
          name: client.name,
          category: client.category,
          events: clientEvents.length,
          bookings: clientBookings.length,
          businessValue: money(clientBookings.reduce((sum, b) => sum + num(b.amount), 0) + clientInvoices.reduce((sum, i) => sum + num(i.total), 0)),
        };
      })
      .sort((a, b) => b.businessValue - a.businessValue)
      .slice(0, 10);

    const vendorStats = vendors
      .map((vendor) => {
        const vendorExpenses = expenses.filter((e) => e.vendorId === vendor.id);
        return {
          id: vendor.id,
          name: vendor.name,
          category: vendor.category,
          spend: money(vendorExpenses.reduce((sum, e) => sum + num(e.amount), 0)),
          transactions: vendorExpenses.length,
          rating: vendor.rating,
        };
      })
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 10);

    const totalBookings = bookings.length;
    const converted = bookings.filter((b) => ['CONFIRMED', 'COMPLETED'].includes(b.status)).length;
    const invoicedTotal = invoices.reduce((sum, i) => sum + num(i.total), 0);
    const collected = invoices.reduce((sum, i) => sum + i.payments.reduce((s, p) => s + num(p.amount), 0), 0);
    const revenue = payments.reduce((sum, p) => sum + num(p.amount), 0);
    const expenseTotal = expenses.reduce((sum, e) => sum + num(e.amount), 0);

    res.json({
      currency: org?.currency ?? 'USD',
      currencySymbol: org?.currencySymbol ?? '$',
      range: { from, to },
      totals: {
        events: events.length,
        bookings: totalBookings,
        revenue: money(revenue),
        expenses: money(expenseTotal),
        profit: money(revenue - expenseTotal),
        invoiced: money(invoicedTotal),
        collected: money(collected),
        outstanding: money(Math.max(0, invoicedTotal - collected)),
        conversionRate: totalBookings === 0 ? 0 : Math.round((converted / totalBookings) * 100),
        collectionRate: invoicedTotal === 0 ? 0 : Math.round((collected / invoicedTotal) * 100),
        tasksCompleted: tasks.filter((t) => t.status === 'COMPLETED').length,
        tasksTotal: tasks.length,
      },
      trends,
      eventCategories: [...categoryMap.entries()].map(([category, count]) => ({ category, count })),
      eventPerformance: eventPerformance.slice(0, 10),
      venuePerformance: venueStats,
      clientPerformance: clientStats,
      vendorPerformance: vendorStats,
      bookingConversion: {
        converted,
        pending: bookings.filter((b) => ['TENTATIVE', 'PENDING_APPROVAL'].includes(b.status)).length,
        lost: bookings.filter((b) => b.status === 'CANCELLED').length,
        inquiry: bookings.filter((b) => b.status === 'INQUIRY').length,
      },
    });
  }),
);

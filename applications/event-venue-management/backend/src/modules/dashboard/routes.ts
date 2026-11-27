import { Router } from 'express';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, num } from '../../utils/http.js';
import { money } from '../finance/helpers.js';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth, requirePermission('events.read'));

function monthLabel(date: Date) {
  return date.toLocaleDateString('en-US', { month: 'short' });
}

dashboardRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const orgId = ctx.orgId;
    const now = new Date();
    const in14Days = new Date(now.getTime() + 14 * 86_400_000);
    const in90Days = new Date(now.getTime() + 90 * 86_400_000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      totalEvents,
      upcomingEvents,
      inProgressEvents,
      completedEvents,
      totalVenues,
      venuesInMaintenance,
      bookingGroups,
      pendingInquiries,
      paymentSum,
      monthPaymentSum,
      invoices,
      upcomingDeadlines,
      recentActivity,
      nextEvents,
      eventStatusGroups,
      recentClients,
      notifications,
      unreadNotifications,
      venueList,
      topEventPayments,
      followUps,
      org,
      openTasks,
    ] = await Promise.all([
      prisma.event.count({ where: { orgId, deletedAt: null } }),
      prisma.event.count({ where: { orgId, deletedAt: null, startAt: { gte: now }, status: { notIn: ['COMPLETED', 'CANCELLED'] } } }),
      prisma.event.count({ where: { orgId, deletedAt: null, status: 'IN_PROGRESS' } }),
      prisma.event.count({ where: { orgId, deletedAt: null, status: 'COMPLETED' } }),
      prisma.venue.count({ where: { orgId, deletedAt: null } }),
      prisma.venue.count({ where: { orgId, deletedAt: null, status: 'MAINTENANCE' } }),
      prisma.booking.groupBy({ by: ['status'], where: { orgId }, _count: { _all: true } }),
      prisma.booking.count({ where: { orgId, status: 'INQUIRY' } }),
      prisma.payment.aggregate({ where: { orgId }, _sum: { amount: true } }),
      prisma.payment.aggregate({ where: { orgId, paidAt: { gte: monthStart } }, _sum: { amount: true } }),
      prisma.invoice.findMany({
        where: { orgId, status: { in: ['SENT', 'PARTIAL', 'OVERDUE'] } },
        include: { payments: { select: { amount: true } }, client: { select: { name: true } } },
        orderBy: { dueDate: 'asc' },
      }),
      prisma.task.findMany({
        where: { orgId, status: { not: 'COMPLETED' }, dueAt: { gte: now, lte: in14Days } },
        orderBy: { dueAt: 'asc' },
        take: 6,
        include: { assignee: { select: { name: true } }, event: { select: { id: true, title: true } } },
      }),
      prisma.activityLog.findMany({
        where: { orgId },
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: { user: { select: { name: true, avatarUrl: true } } },
      }),
      prisma.event.findMany({
        where: { orgId, deletedAt: null, startAt: { gte: now }, status: { notIn: ['CANCELLED'] } },
        orderBy: { startAt: 'asc' },
        take: 5,
        include: { venue: { select: { name: true } }, client: { select: { name: true } } },
      }),
      prisma.event.groupBy({ by: ['status'], where: { orgId, deletedAt: null }, _count: { _all: true } }),
      prisma.client.findMany({
        where: { orgId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: { _count: { select: { events: true } } },
      }),
      prisma.notification.findMany({ where: { orgId, userId: ctx.userId }, orderBy: { createdAt: 'desc' }, take: 5 }),
      prisma.notification.count({ where: { orgId, userId: ctx.userId, readAt: null } }),
      prisma.venue.findMany({
        where: { orgId, deletedAt: null },
        select: { id: true, name: true, capacity: true, status: true, venueType: true },
        take: 20,
      }),
      prisma.payment.groupBy({
        by: ['eventId'],
        where: { orgId, eventId: { not: null } },
        _sum: { amount: true },
        orderBy: { _sum: { amount: 'desc' } },
        take: 5,
      }),
      prisma.clientFollowUp.findMany({
        where: { client: { orgId, deletedAt: null }, doneAt: null, dueAt: { lte: in14Days } },
        orderBy: { dueAt: 'asc' },
        take: 4,
        include: { client: { select: { id: true, name: true } } },
      }),
      prisma.organization.findUnique({ where: { id: orgId } }),
      prisma.task.count({ where: { orgId, status: { not: 'COMPLETED' } } }),
    ]);

    const bookingCounts = new Map(bookingGroups.map((row) => [row.status, row._count._all]));
    const eventStatusCounts = new Map(eventStatusGroups.map((row) => [row.status, row._count._all]));

    const overdueInvoices = invoices.filter((i) => i.dueDate < now);
    const outstanding = money(
      invoices.reduce((sum, invoice) => {
        const paid = invoice.payments.reduce((s, p) => s + num(p.amount), 0);
        return sum + Math.max(0, num(invoice.total) - paid);
      }, 0),
    );
    const pendingPayments = money(
      invoices.reduce((sum, invoice) => {
        const paid = invoice.payments.reduce((s, p) => s + num(p.amount), 0);
        return sum + Math.max(0, num(invoice.total) - paid);
      }, 0),
    );

    // Venue utilization for the next 90 days: booked days / 90.
    const venueBookings = await prisma.booking.findMany({
      where: { orgId, status: { in: ['CONFIRMED', 'COMPLETED'] }, startAt: { lt: in90Days }, endAt: { gt: now } },
      select: { venueId: true, startAt: true, endAt: true },
    });
    const bookedDaysByVenue = new Map<string, number>();
    for (const booking of venueBookings) {
      const start = booking.startAt < now ? now : booking.startAt;
      const end = booking.endAt > in90Days ? in90Days : booking.endAt;
      const days = Math.max(0, (end.getTime() - start.getTime()) / 86_400_000);
      bookedDaysByVenue.set(booking.venueId, (bookedDaysByVenue.get(booking.venueId) ?? 0) + days);
    }
    const venueUtilization = venueList
      .map((venue) => ({
        id: venue.id,
        name: venue.name,
        type: venue.venueType,
        capacity: venue.capacity,
        status: venue.status,
        utilization: Math.min(100, Math.round(((bookedDaysByVenue.get(venue.id) ?? 0) / 90) * 100)),
      }))
      .sort((a, b) => b.utilization - a.utilization)
      .slice(0, 6);

    const [revenueSeries, eventTitles] = await Promise.all([
      Promise.all(
        Array.from({ length: 6 }, (_, index) => {
          const start = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
          const end = new Date(now.getFullYear(), now.getMonth() - (5 - index) + 1, 1);
          return prisma.payment
            .aggregate({ where: { orgId, paidAt: { gte: start, lt: end } }, _sum: { amount: true } })
            .then((row) => ({ month: monthLabel(start), revenue: money(num(row._sum.amount)) }));
        }),
      ),
      prisma.event.findMany({
        where: { id: { in: topEventPayments.map((row) => row.eventId!).filter(Boolean) } },
        select: { id: true, title: true, code: true, budget: true },
      }),
    ]);

    const titleMap = new Map(eventTitles.map((e) => [e.id, e]));
    const eventPerformance = topEventPayments.map((row) => ({
      id: row.eventId,
      title: titleMap.get(row.eventId!)?.title ?? 'Event',
      code: titleMap.get(row.eventId!)?.code ?? '',
      budget: money(num(titleMap.get(row.eventId!)?.budget)),
      revenue: money(num(row._sum.amount)),
    }));

    res.json({
      currency: org?.currency ?? 'USD',
      currencySymbol: org?.currencySymbol ?? '$',
      organizationName: org?.name ?? '',
      metrics: {
        totalEvents,
        upcomingEvents,
        inProgressEvents,
        completedEvents,
        totalVenues,
        venuesInMaintenance,
        openTasks,
        pendingInquiries,
        confirmedBookings: bookingCounts.get('CONFIRMED') ?? 0,
        totalBookings: [...bookingCounts.values()].reduce((a, b) => a + b, 0),
        revenue: money(num(paymentSum._sum.amount)),
        revenueThisMonth: money(num(monthPaymentSum._sum.amount)),
        pendingPayments,
        outstanding,
        overdueInvoices: overdueInvoices.length,
      },
      bookingStatusOverview: Object.fromEntries(bookingCounts),
      eventStatusOverview: Object.fromEntries(eventStatusCounts),
      revenueSeries,
      upcomingEvents: nextEvents,
      deadlines: upcomingDeadlines,
      followUps,
      recentActivity,
      recentClients,
      notifications,
      unreadNotifications,
      venueUtilization,
      eventPerformance,
    });
  }),
);

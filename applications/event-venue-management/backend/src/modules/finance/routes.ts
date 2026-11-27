import { Router } from 'express';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, dateRange, num } from '../../utils/http.js';
import { money } from './helpers.js';
import { paymentsRouter } from './payments.js';
import { expensesRouter } from './expenses.js';
import { invoicesRouter } from './invoices.js';

export const financeRouter = Router();
financeRouter.use(requireAuth);

financeRouter.use('/payments', paymentsRouter);
financeRouter.use('/expenses', expensesRouter);
financeRouter.use('/invoices', invoicesRouter);

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

financeRouter.get(
  '/summary',
  requirePermission('finance.read'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { from, to } = dateRange(req.query, 365);

    const [payments, expenses, refunds, invoices, org] = await Promise.all([
      prisma.payment.findMany({ where: { orgId: ctx.orgId, paidAt: { gte: from, lte: to } } }),
      prisma.expense.findMany({ where: { orgId: ctx.orgId, incurredAt: { gte: from, lte: to } } }),
      prisma.refund.findMany({ where: { orgId: ctx.orgId, refundedAt: { gte: from, lte: to } } }),
      prisma.invoice.findMany({
        where: { orgId: ctx.orgId, status: { not: 'VOID' } },
        include: { payments: { select: { amount: true } } },
      }),
      prisma.organization.findUnique({ where: { id: ctx.orgId } }),
    ]);

    const revenue = money(payments.reduce((sum, p) => sum + num(p.amount), 0));
    const spent = money(expenses.reduce((sum, e) => sum + num(e.amount), 0));
    const refunded = money(refunds.reduce((sum, r) => sum + num(r.amount), 0));
    const outstanding = money(
      invoices.reduce((sum, invoice) => {
        const paid = invoice.payments.reduce((s, p) => s + num(p.amount), 0);
        return sum + Math.max(0, num(invoice.total) - paid);
      }, 0),
    );

    const buckets = new Map<string, { month: string; revenue: number; expenses: number; profit: number }>();
    const ensure = (date: Date) => {
      const key = monthKey(date);
      if (!buckets.has(key)) buckets.set(key, { month: key, revenue: 0, expenses: 0, profit: 0 });
      return buckets.get(key)!;
    };
    for (const payment of payments) ensure(payment.paidAt).revenue += num(payment.amount);
    for (const expense of expenses) ensure(expense.incurredAt).expenses += num(expense.amount);
    const monthly = [...buckets.values()]
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-12)
      .map((row) => ({ ...row, revenue: money(row.revenue), expenses: money(row.expenses), profit: money(row.revenue - row.expenses) }));

    const methods = new Map<string, number>();
    for (const payment of payments) methods.set(payment.method, (methods.get(payment.method) ?? 0) + num(payment.amount));

    const categories = new Map<string, number>();
    for (const expense of expenses) categories.set(expense.category, (categories.get(expense.category) ?? 0) + num(expense.amount));

    const now = new Date();
    const aging = { current: 0, days30: 0, days60: 0, days90: 0 };
    for (const invoice of invoices) {
      const paid = invoice.payments.reduce((s, p) => s + num(p.amount), 0);
      const balance = num(invoice.total) - paid;
      if (balance <= 0.01) continue;
      const days = Math.floor((now.getTime() - invoice.dueDate.getTime()) / 86_400_000);
      if (days <= 0) aging.current += balance;
      else if (days <= 30) aging.days30 += balance;
      else if (days <= 60) aging.days60 += balance;
      else aging.days90 += balance;
    }

    res.json({
      currency: org?.currency ?? 'USD',
      currencySymbol: org?.currencySymbol ?? '$',
      range: { from, to },
      totals: { revenue, expenses: spent, refunds: refunded, profit: money(revenue - spent - refunded), outstanding },
      monthly,
      paymentMethods: [...methods.entries()].map(([method, amount]) => ({ method, amount: money(amount) })),
      expenseCategories: [...categories.entries()].map(([category, amount]) => ({ category, amount: money(amount) })),
      aging: {
        current: money(aging.current),
        days30: money(aging.days30),
        days60: money(aging.days60),
        days90: money(aging.days90),
      },
      invoiceCount: invoices.length,
    });
  }),
);

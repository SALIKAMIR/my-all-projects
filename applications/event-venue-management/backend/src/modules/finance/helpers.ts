import { prisma } from '../../database/prisma.js';
import { num } from '../../utils/http.js';

export function money(value: unknown): number {
  return Math.round(num(value) * 100) / 100;
}

export function computeInvoiceTotals(items: { quantity: number; unitPrice: number }[], taxRate: number) {
  const subtotal = money(items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0));
  const taxAmount = money((subtotal * taxRate) / 100);
  return { subtotal, taxAmount, total: money(subtotal + taxAmount) };
}

/** Re-derives invoice status from recorded payments (never trusts client-provided status). */
export async function refreshInvoiceStatus(invoiceId: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { payments: { select: { amount: true } } },
  });
  if (!invoice || invoice.status === 'VOID' || invoice.status === 'DRAFT') return invoice;
  const paid = invoice.payments.reduce((sum, p) => sum + num(p.amount), 0);
  const total = num(invoice.total);
  const status =
    paid >= total - 0.01 ? 'PAID' : paid > 0 ? 'PARTIAL' : invoice.dueDate < new Date() ? 'OVERDUE' : 'SENT';
  return prisma.invoice.update({ where: { id: invoice.id }, data: { status } });
}

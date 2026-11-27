import type { SqlClient } from '../../db/client.js';
import { conflict } from '../../lib/errors.js';

export type InvoiceStatus =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'cancelled';

const TRANSITIONS: Record<InvoiceStatus, InvoiceStatus[]> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['approved', 'draft', 'cancelled'],
  approved: ['partially_paid', 'paid', 'cancelled', 'overdue'],
  partially_paid: ['paid', 'overdue'],
  paid: [],
  overdue: ['partially_paid', 'paid', 'cancelled'],
  cancelled: [],
};

export function assertInvoiceTransition(from: InvoiceStatus, to: InvoiceStatus): void {
  if (from === to) return;
  if (!(TRANSITIONS[from] ?? []).includes(to)) {
    throw conflict(`An invoice cannot move from "${from}" to "${to}"`);
  }
}

/** Recomputes paid totals and the derived payment status for an invoice. */
export async function recomputeInvoiceStatus(tx: SqlClient, invoiceId: string): Promise<string> {
  const invoice = await tx.query<{ amount: string; status: string; due_date: string | null }>(
    'SELECT amount, status, due_date FROM invoices WHERE id = $1',
    [invoiceId],
  );
  const row = invoice.rows[0];
  if (!row) throw conflict('Invoice not found');
  const payments = await tx.query<{ total: string }>(
    'SELECT COALESCE(SUM(amount), 0)::text AS total FROM payments WHERE invoice_id = $1 AND reversed_at IS NULL',
    [invoiceId],
  );
  const paid = Number(payments.rows[0]?.total ?? 0);
  const amount = Number(row.amount);
  if (paid > amount + 0.005) {
    throw conflict('Payments exceed the invoice amount');
  }
  let status: string = row.status;
  if (!['draft', 'submitted', 'cancelled'].includes(row.status)) {
    if (paid >= amount - 0.005) status = 'paid';
    else if (paid > 0) status = 'partially_paid';
    else if (row.due_date && new Date(row.due_date) < new Date() && row.status !== 'paid') status = 'overdue';
    else status = 'approved';
  }
  await tx.query('UPDATE invoices SET amount_paid = $1, status = $2, updated_at = now() WHERE id = $3', [
    paid,
    status,
    invoiceId,
  ]);
  return status;
}

export interface CashflowPoint {
  month: string;
  inflow: number;
  outflow: number;
}

function toMonthKey(value: string | number | Date): string {
  const raw = String(value ?? '');
  const iso = raw.match(/^(\d{4})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}`;
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
  }
  return raw.slice(0, 7);
}

export function groupPaymentsByMonth(
  payments: { paid_at: string | number | Date; amount: string | number; direction: string }[],
): CashflowPoint[] {
  const buckets = new Map<string, CashflowPoint>();
  payments.forEach((payment) => {
    const month = toMonthKey(payment.paid_at);
    const point = buckets.get(month) ?? { month, inflow: 0, outflow: 0 };
    if (payment.direction === 'receivable') point.inflow += Number(payment.amount);
    else point.outflow += Number(payment.amount);
    buckets.set(month, point);
  });
  return [...buckets.values()].sort((a, b) => a.month.localeCompare(b.month));
}

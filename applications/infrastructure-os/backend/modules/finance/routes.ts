import { Router } from 'express';
import { z } from 'zod';
import { db, withTransaction } from '../../db/client.js';
import { assertProjectAccess, hasPermission, isClientUser, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { uuid } from '../../lib/crypto.js';
import { nextDocumentNumber } from '../inventory/service.js';
import { assertInvoiceTransition, groupPaymentsByMonth, recomputeInvoiceStatus } from './service.js';

const router = Router();
router.use(requireAuth);

function requireProject(req: { query: Record<string, unknown> }) {
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
  if (!projectId) throw badRequest('projectId is required');
  return projectId;
}

router.get(
  '/overview',
  requirePermission('finance.view'),
  asyncHandler(async (req, res) => {
    const projectId = requireProject(req);
    await assertProjectAccess(req, projectId);
    if (isClientUser(req)) throw forbidden('Clients access financial summaries through the client portal');

    const project = await db.query<{ approved_budget: string; contract_value: string; currency: string }>(
      'SELECT approved_budget, contract_value, currency FROM projects WHERE id = $1 AND company_id = $2',
      [projectId, req.companyId],
    );
    if (!project.rows[0]) throw notFound('Project not found');

    const [invoices, expenses, budgets, costCodes, payments, contracts, variations] = await Promise.all([
      db.query(
        `SELECT i.*, (SELECT COUNT(*) FROM invoice_lines l WHERE l.invoice_id = i.id) AS line_count
           FROM invoices i WHERE i.project_id = $1 AND i.company_id = $2 AND i.deleted_at IS NULL
          ORDER BY i.issue_date DESC`,
        [projectId, req.companyId],
      ),
      db.query(
        `SELECT e.*, c.name AS cost_code_name FROM expenses e
           LEFT JOIN cost_codes c ON c.id = e.cost_code_id
          WHERE e.project_id = $1 AND e.company_id = $2 ORDER BY e.expense_date DESC`,
        [projectId, req.companyId],
      ),
      db.query(
        `SELECT b.*, c.name AS cost_code_name, c.code AS cost_code FROM budgets b
           LEFT JOIN cost_codes c ON c.id = b.cost_code_id
          WHERE b.project_id = $1 AND b.company_id = $2 ORDER BY b.created_at DESC`,
        [projectId, req.companyId],
      ),
      db.query('SELECT * FROM cost_codes WHERE company_id = $1 AND (project_id = $2 OR project_id IS NULL) ORDER BY code', [
        req.companyId,
        projectId,
      ]),
      db.query(
        `SELECT p.*, i.direction, i.number AS invoice_number FROM payments p
           JOIN invoices i ON i.id = p.invoice_id
          WHERE i.project_id = $1 AND p.company_id = $2 AND p.reversed_at IS NULL
          ORDER BY p.paid_at`,
        [projectId, req.companyId],
      ),
      db.query('SELECT * FROM contracts WHERE project_id = $1 AND company_id = $2 ORDER BY created_at DESC', [
        projectId,
        req.companyId,
      ]),
      db.query('SELECT * FROM variation_orders WHERE project_id = $1 AND company_id = $2 ORDER BY created_at DESC', [
        projectId,
        req.companyId,
      ]),
    ]);

    const actualExpenditure = expenses.rows
      .filter((row) => ['approved', 'paid'].includes(String(row.status)))
      .reduce((sum, row) => sum + Number(row.amount), 0);
    const payable = invoices.rows.filter((row) => row.direction === 'payable');
    const receivable = invoices.rows.filter((row) => row.direction === 'receivable');
    const outstandingPayables = payable
      .filter((row) => ['approved', 'partially_paid', 'overdue'].includes(String(row.status)))
      .reduce((sum, row) => sum + Number(row.amount) - Number(row.amount_paid), 0);
    const outstandingReceivables = receivable
      .filter((row) => ['approved', 'partially_paid', 'overdue'].includes(String(row.status)))
      .reduce((sum, row) => sum + Number(row.amount) - Number(row.amount_paid), 0);

    const approvedBudget = Number(project.rows[0].approved_budget);
    const varianceByCode = costCodes.rows.map((code) => {
      const budgeted = budgets.rows
        .filter((row) => row.cost_code_id === code.id)
        .reduce((sum, row) => sum + Number(row.amount), 0);
      const spent = expenses.rows
        .filter((row) => row.cost_code_id === code.id && ['approved', 'paid'].includes(String(row.status)))
        .reduce((sum, row) => sum + Number(row.amount), 0);
      return {
        costCodeId: code.id,
        code: code.code,
        name: code.name,
        budget: budgeted,
        actual: spent,
        variance: budgeted - spent,
      };
    });

    res.json({
      currency: project.rows[0].currency,
      summary: {
        approvedBudget,
        contractValue: Number(project.rows[0].contract_value),
        actualExpenditure,
        remainingBudget: approvedBudget - actualExpenditure,
        outstandingReceivables,
        outstandingPayables,
        budgetUtilisation: approvedBudget > 0 ? (actualExpenditure / approvedBudget) * 100 : 0,
        approvedVariations: variations.rows
          .filter((row) => row.status === 'approved')
          .reduce((sum, row) => sum + Number(row.amount), 0),
      },
      invoices: invoices.rows,
      expenses: expenses.rows,
      budgets: budgets.rows,
      costCodes: costCodes.rows,
      varianceByCode,
      contracts: contracts.rows,
      variations: variations.rows,
      cashflow: groupPaymentsByMonth(
        payments.rows.map((row) => ({
          paid_at: String(row.paid_at),
          amount: row.amount as string,
          direction: String(row.direction),
        })),
      ),
    });
  }),
);

router.post(
  '/invoices',
  requirePermission('finance.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        projectId: z.string().uuid(),
        direction: z.enum(['receivable', 'payable']),
        number: z.string().trim().max(40).optional(),
        counterparty: z.string().trim().min(2).max(160),
        contractId: z.string().uuid().optional().nullable(),
        issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
        taxAmount: z.coerce.number().min(0).default(0),
        retentionPercent: z.coerce.number().min(0).max(100).default(0),
        notes: z.string().max(2000).optional().nullable(),
        lines: z
          .array(
            z.object({
              description: z.string().trim().min(1).max(500),
              quantity: z.coerce.number().positive(),
              unit: z.string().trim().max(20).default('item'),
              rate: z.coerce.number().min(0),
              costCodeId: z.string().uuid().optional().nullable(),
            }),
          )
          .min(1, 'An invoice needs at least one line'),
      })
      .parse(req.body);
    await assertProjectAccess(req, body.projectId);
    if (isClientUser(req)) throw forbidden();

    const invoiceId = await withTransaction(async (tx) => {
      const number = body.number || (await nextDocumentNumber(tx, 'invoices', req.companyId!, body.direction === 'receivable' ? 'INV' : 'BIL'));
      const duplicate = await tx.query('SELECT 1 FROM invoices WHERE company_id = $1 AND direction = $2 AND number = $3', [
        req.companyId,
        body.direction,
        number,
      ]);
      if (duplicate.rows.length) throw conflict('An invoice with that number already exists');

      const amount = body.lines.reduce((sum, line) => sum + line.quantity * line.rate, 0);
      const id = uuid();
      await tx.query(
        `INSERT INTO invoices (id, company_id, project_id, direction, number, counterparty, contract_id, issue_date,
                              due_date, amount, tax_amount, retention_percent, status, notes, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8::date, CURRENT_DATE),$9,$10,$11,$12,'draft',$13,$14)`,
        [
          id,
          req.companyId,
          body.projectId,
          body.direction,
          number,
          body.counterparty,
          body.contractId ?? null,
          body.issueDate ?? null,
          body.dueDate ?? null,
          amount,
          body.taxAmount,
          body.retentionPercent,
          body.notes ?? null,
          req.user!.id,
        ],
      );
      for (const [index, line] of body.lines.entries()) {
        await tx.query(
          `INSERT INTO invoice_lines (id, company_id, invoice_id, description, quantity, unit, rate, amount, cost_code_id, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            uuid(),
            req.companyId,
            id,
            line.description,
            line.quantity,
            line.unit,
            line.rate,
            line.quantity * line.rate,
            line.costCodeId ?? null,
            index,
          ],
        );
      }
      return id;
    });

    await recordAudit({
      companyId: req.companyId,
      projectId: body.projectId,
      userId: req.user!.id,
      action: 'create',
      entityType: 'invoice',
      entityId: invoiceId,
      summary: `Created ${body.direction} invoice`,
      ip: req.ip,
    });
    res.status(201).json({ invoiceId });
  }),
);

router.get(
  '/invoices/:id',
  requirePermission('finance.view'),
  asyncHandler(async (req, res) => {
    const invoice = await db.query<{ project_id: string }>(
      'SELECT project_id FROM invoices WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!invoice.rows[0]) throw notFound('Invoice not found');
    await assertProjectAccess(req, String(invoice.rows[0].project_id));
    if (isClientUser(req)) throw forbidden();
    const [rows, lines, payments] = await Promise.all([
      db.query('SELECT * FROM invoices WHERE id = $1', [req.params.id]),
      db.query('SELECT * FROM invoice_lines WHERE invoice_id = $1 ORDER BY sort_order', [req.params.id]),
      db.query(
        `SELECT p.*, u.full_name AS recorded_by_name FROM payments p
           LEFT JOIN users u ON u.id = p.recorded_by
          WHERE p.invoice_id = $1 ORDER BY p.paid_at DESC`,
        [req.params.id],
      ),
    ]);
    res.json({ invoice: rows.rows[0], lines: lines.rows, payments: payments.rows });
  }),
);

router.post(
  '/invoices/:id/transition',
  requirePermission('finance.edit'),
  asyncHandler(async (req, res) => {
    const body = z.object({ status: z.enum(['submitted', 'approved', 'cancelled', 'draft', 'overdue']) }).parse(req.body);
    const invoice = await db.query<{ project_id: string; status: string; number: string }>(
      'SELECT project_id, status, number FROM invoices WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const row = invoice.rows[0];
    if (!row) throw notFound('Invoice not found');
    await assertProjectAccess(req, String(row.project_id));
    if (body.status === 'approved' && !hasPermission(req, 'finance.approve')) {
      throw forbidden('Approving an invoice requires finance approval authority');
    }
    if (['partially_paid', 'paid'].includes(body.status)) {
      throw badRequest('Payment status is derived from recorded payments, not set directly');
    }
    try {
      assertInvoiceTransition(row.status as never, body.status as never);
    } catch (error) {
      throw conflict((error as Error).message);
    }
    await db.query('UPDATE invoices SET status = $1, updated_at = now() WHERE id = $2', [body.status, req.params.id]);
    await recordAudit({
      companyId: req.companyId,
      projectId: String(row.project_id),
      userId: req.user!.id,
      action: 'update',
      entityType: 'invoice',
      entityId: req.params.id,
      summary: `Invoice ${row.number} moved to ${body.status}`,
      ip: req.ip,
    });
    res.json({ status: body.status });
  }),
);

router.post(
  '/invoices/:id/payments',
  requirePermission('finance.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        amount: z.coerce.number().positive(),
        method: z.string().trim().max(60).default('bank_transfer'),
        reference: z.string().trim().max(120).optional().nullable(),
        paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        idempotencyKey: z.string().trim().min(8).max(120).optional(),
      })
      .parse(req.body);

    if (body.idempotencyKey) {
      const existing = await db.query<{ id: string }>(
        'SELECT id FROM payments WHERE company_id = $1 AND idempotency_key = $2',
        [req.companyId, body.idempotencyKey],
      );
      if (existing.rows[0]) {
        res.status(200).json({ paymentId: existing.rows[0].id, duplicate: true });
        return;
      }
    }

    const paymentId = await withTransaction(async (tx) => {
      const invoice = await tx.query<{ project_id: string; status: string; amount: string; amount_paid: string; number: string }>(
        'SELECT project_id, status, amount, amount_paid, number FROM invoices WHERE id = $1 AND company_id = $2',
        [req.params.id, req.companyId],
      );
      const row = invoice.rows[0];
      if (!row) throw notFound('Invoice not found');
      if (!['approved', 'partially_paid', 'overdue'].includes(row.status)) {
        throw conflict('Only approved invoices can receive payments');
      }
      const outstanding = Number(row.amount) - Number(row.amount_paid);
      if (body.amount > outstanding + 0.005) {
        throw conflict(`Payment exceeds the outstanding balance of ${outstanding.toFixed(2)}`);
      }
      const id = uuid();
      await tx.query(
        `INSERT INTO payments (id, company_id, invoice_id, amount, method, reference, paid_at, recorded_by, idempotency_key)
         VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7::date, CURRENT_DATE),$8,$9)`,
        [
          id,
          req.companyId,
          req.params.id,
          body.amount,
          body.method,
          body.reference ?? null,
          body.paidAt ?? null,
          req.user!.id,
          body.idempotencyKey ?? null,
        ],
      );
      await recomputeInvoiceStatus(tx, req.params.id);
      return { id, projectId: row.project_id, number: row.number };
    });

    await recordAudit({
      companyId: req.companyId,
      projectId: paymentId.projectId,
      userId: req.user!.id,
      action: 'payment',
      entityType: 'invoice',
      entityId: req.params.id,
      summary: `Recorded payment on ${paymentId.number}`,
      metadata: { amount: body.amount },
      ip: req.ip,
    });
    res.status(201).json({ paymentId: paymentId.id });
  }),
);

router.post(
  '/payments/:id/reverse',
  requirePermission('finance.approve'),
  asyncHandler(async (req, res) => {
    const body = z.object({ reason: z.string().trim().min(5).max(500) }).parse(req.body);
    const result = await withTransaction(async (tx) => {
      const payment = await tx.query<{ invoice_id: string; amount: string; reversed_at: string | null; company_id: string }>(
        'SELECT invoice_id, amount, reversed_at, company_id FROM payments WHERE id = $1 AND company_id = $2',
        [req.params.id, req.companyId],
      );
      const row = payment.rows[0];
      if (!row) throw notFound('Payment not found');
      if (row.reversed_at) throw conflict('This payment has already been reversed');
      await tx.query(
        'UPDATE payments SET reversed_at = now(), reversal_reason = $1 WHERE id = $2',
        [body.reason, req.params.id],
      );
      await recomputeInvoiceStatus(tx, row.invoice_id);
      const invoice = await tx.query<{ project_id: string }>('SELECT project_id FROM invoices WHERE id = $1', [row.invoice_id]);
      return { invoiceId: row.invoice_id, projectId: invoice.rows[0]?.project_id ?? null, amount: row.amount };
    });

    await recordAudit({
      companyId: req.companyId,
      projectId: result.projectId,
      userId: req.user!.id,
      action: 'reversal',
      entityType: 'payment',
      entityId: req.params.id,
      summary: `Reversed payment (${result.amount})`,
      metadata: { reason: body.reason },
      ip: req.ip,
    });
    res.json({ reversed: true });
  }),
);

router.get(
  '/variance',
  requirePermission('finance.view'),
  asyncHandler(async (req, res) => {
    const projectId = requireProject(req);
    await assertProjectAccess(req, projectId);
    if (isClientUser(req)) throw forbidden();
    const { rows } = await db.query(
      `SELECT c.id, c.code, c.name,
              COALESCE((SELECT SUM(b.amount) FROM budgets b WHERE b.cost_code_id = c.id), 0) AS budget,
              COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.cost_code_id = c.id AND e.status IN ('approved','paid')), 0) AS actual
         FROM cost_codes c
        WHERE c.company_id = $1 AND (c.project_id = $2 OR c.project_id IS NULL)
        ORDER BY c.code`,
      [req.companyId, projectId],
    );
    res.json({
      variance: rows.map((row) => ({
        ...row,
        variance: Number(row.budget) - Number(row.actual),
        utilisation: Number(row.budget) > 0 ? (Number(row.actual) / Number(row.budget)) * 100 : 0,
      })),
    });
  }),
);

export default router;

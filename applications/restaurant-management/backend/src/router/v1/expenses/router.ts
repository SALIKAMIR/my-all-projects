import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { notFoundError } from '../../../error-handler.js';

export function expensesRouter(): Router {
  const router = Router();

  router.get('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { category, type, branch_id, status, from, to, page = '1', pageSize = '25' } = req.query as Record<string, unknown>;
      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 25));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;
      const conditions = [db.eq(db.ref('expenses.organization_id'), req.organizationId!), db.isNull(db.ref('expenses.deleted_at'))];
      if (category) conditions.push(db.eq(db.ref('expenses.category'), String(category)));
      if (type) conditions.push(db.eq(db.ref('expenses.type'), String(type)));
      if (branch_id) conditions.push(db.eq(db.ref('expenses.branch_id'), String(branch_id)));
      if (status) conditions.push(db.eq(db.ref('expenses.status'), String(status)));
      if (from || to) conditions.push(...(from ? [db.gte(db.ref('expenses.date'), new Date(String(from)))] : []), ...(to ? [db.lte(db.ref('expenses.date'), new Date(String(to)))] : []));
      const countRow = await db.selectFrom('expenses').select(db.func.countAll().as('cnt')).where((eb) => eb.and(conditions)).executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);
      const rows = await db.selectFrom('expenses').selectAll().where((eb) => eb.and(conditions)).orderBy('date', 'desc').limit(pageSizeNum).offset(offset).execute();
      res.json({ items: rows, page: pageNum, pageSize: pageSizeNum, totalCount, hasNextPage: offset + rows.length < totalCount });
    } catch (err) { next(err); }
  });

  router.post('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ branch_id: z.string().uuid(), category: z.string(), type: z.enum(['vendor', 'utility', 'rent', 'staff', 'maintenance', 'marketing', 'administrative', 'other']), amount: z.number().min(0.01), currency: z.string().default('INR'), date: z.string(), description: z.string().optional(), vendor_id: z.string().uuid().nullable().optional(), requires_approval: z.boolean().default(false), approval_workflow_id: z.string().uuid().nullable().optional(), reference_type: z.string().nullable().optional(), reference_id: z.string().nullable().optional(), status: z.enum(['pending', 'approved', 'rejected']).default('pending') }).parse(req.body);
      const db = getDb();
      const id = uuidv4();
      const now = new Date();
      const created = await db.insertInto('expenses').values({ id, organization_id: req.organizationId!, branch_id: body.branch_id, category: body.category, type: body.type, amount: body.amount, currency: body.currency, date: new Date(body.date), description: body.description ?? null, vendor_id: body.vendor_id ?? null, requires_approval: body.requires_approval, approval_workflow_id: body.approval_workflow_id ?? null, reference_type: body.reference_type ?? null, reference_id: body.reference_id ?? null, status: body.status, created_by: req.userId ?? null, created_at: now, updated_at: now, deleted_at: null }).returningAll().executeTakeFirst();
      res.status(201).json({ item: created });
    } catch (err) { next(err); }
  });

  router.patch('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional(), approved_by: z.string().uuid().nullable().optional(), rejected_by: z.string().uuid().nullable().optional(), approved_at: z.string().nullable().optional(), rejection_reason: z.string().nullable().optional() }).parse(req.body);
      const db = getDb();
      const expense = await db.selectFrom('expenses').selectAll().where('id', '=', req.params.id).where('organization_id', '=', req.organizationId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!expense) throw notFoundError('Expense');
      const updated = await db.updateTable('expenses').set({ ...(body.status !== undefined && { status: body.status }), ...(body.approved_by !== undefined && { approved_by: body.approved_by }), ...(body.rejected_by !== undefined && { rejected_by: body.rejected_by }), ...(body.approved_at !== undefined && { approved_at: body.approved_at ? new Date(body.approved_at) : null }), ...(body.rejection_reason !== undefined && { rejection_reason: body.rejection_reason }), updated_at: new Date() }).where('id', '=', req.params.id).returningAll().executeTakeFirst();
      res.json({ item: updated });
    } catch (err) { next(err); }
  });

  router.get('/summary', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { from, to, branch_id } = req.query as Record<string, unknown>;
      const conditions = [db.eq(db.ref('expenses.organization_id'), req.organizationId!), db.isNull(db.ref('expenses.deleted_at'))];
      if (from) conditions.push(db.gte(db.ref('expenses.date'), new Date(String(from))));
      if (to) conditions.push(db.lte(db.ref('expenses.date'), new Date(String(to))));
      if (branch_id) conditions.push(db.eq(db.ref('expenses.branch_id'), String(branch_id)));
      const rows = await db.selectFrom('expenses').select([db.ref('expenses.category').as('category'), db.func.sum(db.ref('expenses.amount')).as('total')]).where((eb) => eb.and(conditions)).groupBy(db.ref('expenses.category')).execute();
      const grandTotal = rows.reduce((acc, r) => acc + Number(r.total || 0), 0);
      res.json({ items: rows, grand_total: grandTotal, currency: 'INR' });
    } catch (err) { next(err); }
  });

  return router;
}

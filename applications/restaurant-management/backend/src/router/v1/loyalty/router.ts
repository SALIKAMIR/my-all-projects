import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { notFoundError, conflictError } from '../../../error-handler.js';

export function loyaltyRouter(): Router {
  const router = Router();

  router.get('/loyalty-accounts', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { customer_id, status = 'active', page = '1', pageSize = '50' } = req.query as Record<string, unknown>;
      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 50));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;
      const conditions = [db.eq(db.ref('loyalty_accounts.organization_id'), req.organizationId!), db.eq(db.ref('loyalty_accounts.status'), status)];
      if (customer_id) conditions.push(db.eq(db.ref('loyalty_accounts.customer_id'), String(customer_id)));
      const countRow = await db.selectFrom('loyalty_accounts').select(db.func.countAll().as('cnt')).where((eb) => eb.and(conditions)).executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);
      const rows = await db.selectFrom('loyalty_accounts').selectAll().where((eb) => eb.and(conditions)).orderBy('created_at', 'desc').limit(pageSizeNum).offset(offset).execute();
      res.json({ items: rows, page: pageNum, pageSize: pageSizeNum, totalCount, hasNextPage: offset + rows.length < totalCount });
    } catch (err) { next(err); }
  });

  router.get('/loyalty-accounts/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const account = await db.selectFrom('loyalty_accounts').selectAll().where('id', '=', req.params.id).where('organization_id', '=', req.organizationId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!account) throw notFoundError('Loyalty account');
      const transactions = await db.selectFrom('loyalty_transactions').selectAll().where('loyalty_account_id', '=', req.params.id).orderBy('created_at', 'desc').limit(50).execute();
      res.json({ item: { ...account, transactions } });
    } catch (err) { next(err); }
  });

  router.post('/loyalty-accounts', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ customer_id: z.string().uuid(), join_date: z.string().nullable().optional(), tier: z.string().optional() }).parse(req.body);
      const db = getDb();
      const id = uuidv4();
      const now = new Date();
      const existing = await db.selectFrom('loyalty_accounts').selectAll().where('organization_id', '=', req.organizationId!).where('customer_id', '=', body.customer_id).where('deleted_at', 'is', null).executeTakeFirst();
      if (existing) throw conflictError('Loyalty account already exists for this customer');
      const created = await db.insertInto('loyalty_accounts').values({ id, organization_id: req.organizationId!, customer_id: body.customer_id, points_balance: 0, tier: body.tier ?? 'bronze', status: 'active', join_date: body.join_date ? new Date(body.join_date) : now, created_at: now, updated_at: now, deleted_at: null }).returningAll().executeTakeFirst();
      res.status(201).json({ item: created });
    } catch (err) { next(err); }
  });

  router.post('/loyalty-accounts/:id/transactions', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ type: z.enum(['points_earned', 'points_redeemed', 'points_expired', 'adjustment']), points: z.number().int(), description: z.string().optional(), reference_type: z.string().optional(), reference_id: z.string().uuid().nullable().optional() }).parse(req.body);
      const db = getDb();
      const now = new Date();
      const account = await db.selectFrom('loyalty_accounts').selectAll().where('id', '=', req.params.id).where('organization_id', '=', req.organizationId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!account) throw notFoundError('Loyalty account');
      const multiplier = body.type === 'points_redeemed' ? -1 : 1;
      const newBalance = Math.max(0, (Number(account.points_balance) || 0) + body.points * multiplier);
      const id = uuidv4();
      await db.insertInto('loyalty_transactions').values({ id, loyalty_account_id: req.params.id, organization_id: req.organizationId!, type: body.type, points: body.points, description: body.description ?? null, reference_type: body.reference_type ?? null, reference_id: body.reference_id ?? null, created_by: req.userId ?? null, created_at: now, deleted_at: null }).execute();
      await db.updateTable('loyalty_accounts').set({ points_balance: newBalance, updated_at: now }).where('id', '=', req.params.id).execute();
      const transaction = await db.selectFrom('loyalty_transactions').selectAll().where('id', '=', id).executeTakeFirst();
      const updatedAccount = await db.selectFrom('loyalty_accounts').selectAll().where('id', '=', req.params.id).executeTakeFirst();
      res.status(201).json({ item: transaction, account: updatedAccount });
    } catch (err) { next(err); }
  });

  router.get('/loyalty-programs', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const programs = await db.selectFrom('loyalty_programs').selectAll().where('organization_id', '=', req.organizationId!).where('status', '=', 'active').where('deleted_at', 'is', null).orderBy('created_at', 'asc').execute();
      res.json({ items: programs });
    } catch (err) { next(err); }
  });

  return router;
}

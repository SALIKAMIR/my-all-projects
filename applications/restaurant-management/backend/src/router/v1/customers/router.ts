import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { notFoundError, conflictError } from '../../../error-handler.js';

export function customersRouter(): Router {
  const router = Router();

  router.get('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { search, tag, page = '1', pageSize = '50' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 50));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const conditions = [db.eq(db.ref('customers.organization_id'), req.organizationId!), db.isNull(db.ref('customers.deleted_at'))];

      if (search) {
        conditions.push(
          db.or([
            db.like(db.ref('customers.name'), `%${search}%`),
            db.like(db.ref('customers.email'), `%${search}%`),
            db.like(db.ref('customers.phone'), `%${search}%`),
          ]),
        );
      }
      if (tag) {
        conditions.push(db.eq(db.ref('customers.tags'), tag));
      }

      const countRow = await db.selectFrom('customers').select(db.func.countAll().as('cnt')).where((eb) => eb.and(conditions)).executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('customers')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .orderBy('created_at', 'desc')
        .limit(pageSizeNum)
        .offset(offset)
        .execute();

      res.json({ items: rows, page: pageNum, pageSize: pageSizeNum, totalCount, hasNextPage: offset + rows.length < totalCount });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const customer = await db.selectFrom('customers').selectAll().where('id', '=', req.params.id).where('organization_id', '=', req.organizationId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!customer) throw notFoundError('Customer');
      const orderCount = await db.selectFrom('orders').select(db.func.countAll().as('cnt')).where('customer_id', '=', req.params.id).where('organization_id', '=', req.organizationId!).where('deleted_at', 'is', null).executeTakeFirst();
      res.json({ item: { ...customer, order_count: Number(orderCount?.cnt ?? 0) } });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ name: z.string().min(1), email: z.string().email().optional().or(z.literal('')), phone: z.string().optional(), notes: z.string().optional(), tags: z.array(z.string()).optional(), preferences: z.record(z.string(), z.unknown()).optional(), consent_email: z.boolean().default(true), consent_sms: z.boolean().default(true), consent_whatsapp: z.boolean().default(false) }).parse(req.body);
      const db = getDb();
      const id = uuidv4();
      const now = new Date();
      const existing = await db.selectFrom('customers').selectAll().where('organization_id', '=', req.organizationId!).where('deleted_at', 'is', null).where(db.or([db.eq(db.ref('customers.email'), body.email || null), db.eq(db.ref('customers.phone'), body.phone || null)])).executeTakeFirst();
      if (existing && existing.email && body.email && existing.email === body.email) throw conflictError('A customer with this email already exists');
      if (existing && existing.phone && body.phone && existing.phone === body.phone) throw conflictError('A customer with this phone already exists');
      await db.insertInto('customers').values({ id, organization_id: req.organizationId!, name: body.name, email: body.email || null, phone: body.phone || null, notes: body.notes || null, tags: body.tags ?? null, preferences: body.preferences ?? null, consent_email: body.consent_email, consent_sms: body.consent_sms, consent_whatsapp: body.consent_whatsapp, status: 'active', created_at: now, updated_at: now, deleted_at: null }).execute();
      const created = await db.selectFrom('customers').selectAll().where('id', '=', id).executeTakeFirst();
      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ name: z.string().min(1).optional(), email: z.string().email().nullable().optional(), phone: z.string().nullable().optional(), notes: z.string().nullable().optional(), tags: z.array(z.string()).nullable().optional(), preferences: z.record(z.string(), z.unknown()).nullable().optional(), consent_email: z.boolean().optional(), consent_sms: z.boolean().optional(), consent_whatsapp: z.boolean().optional(), status: z.enum(['active', 'inactive']).optional() }).parse(req.body);
      const db = getDb();
      const existing = await db.selectFrom('customers').selectAll().where('id', '=', req.params.id).where('organization_id', '=', req.organizationId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!existing) throw notFoundError('Customer');
      const updated = await db.updateTable('customers').set({ ...(body.name !== undefined && { name: body.name }), ...(body.email !== undefined && { email: body.email }), ...(body.phone !== undefined && { phone: body.phone }), ...(body.notes !== undefined && { notes: body.notes }), ...(body.tags !== undefined && { tags: body.tags }), ...(body.preferences !== undefined && { preferences: body.preferences }), ...(body.consent_email !== undefined && { consent_email: body.consent_email }), ...(body.consent_sms !== undefined && { consent_sms: body.consent_sms }), ...(body.consent_whatsapp !== undefined && { consent_whatsapp: body.consent_whatsapp }), ...(body.status !== undefined && { status: body.status }), updated_at: new Date() }).where('id', '=', req.params.id).returningAll().executeTakeFirst();
      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

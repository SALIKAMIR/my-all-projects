import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { notFoundError, conflictError } from '../../../error-handler.js';

export function reservationsRouter(): Router {
  const router = Router();

  router.get('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { status, table_id, from, to, page = '1', pageSize = '25' } = req.query as Record<string, unknown>;
      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 25));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;
      const conditions = [db.eq(db.ref('reservations.organization_id'), req.organizationId!), db.isNull(db.ref('reservations.deleted_at'))];
      if (status) conditions.push(db.eq(db.ref('reservations.status'), String(status)));
      if (table_id) conditions.push(db.eq(db.ref('reservations.table_id'), String(table_id)));
      if (from || to) {
        conditions.push(...(from ? [db.gte(db.ref('reservations.reserved_at'), new Date(String(from)))] : []), ...(to ? [db.lte(db.ref('reservations.reserved_at'), new Date(String(to)))] : []));
      }
      const countRow = await db.selectFrom('reservations').select(db.func.countAll().as('cnt')).where((eb) => eb.and(conditions)).executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);
      const rows = await db.selectFrom('reservations').selectAll().where((eb) => eb.and(conditions)).orderBy('reserved_at', 'asc').limit(pageSizeNum).offset(offset).execute();
      res.json({ items: rows, page: pageNum, pageSize: pageSizeNum, totalCount, hasNextPage: offset + rows.length < totalCount });
    } catch (err) { next(err); }
  });

  router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const reservation = await db.selectFrom('reservations').selectAll().where('id', '=', req.params.id).where('organization_id', '=', req.organizationId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!reservation) throw notFoundError('Reservation');
      res.json({ item: reservation });
    } catch (err) { next(err); }
  });

  router.post('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ branch_id: z.string().uuid(), customer_id: z.string().uuid().nullable().optional(), table_id: z.string().uuid().nullable().optional(), guest_name: z.string().min(1), contact_phone: z.string().optional(), contact_email: z.string().email().optional(), no_of_guests: z.number().int().min(1), reserved_at: z.string(), duration_minutes: z.number().int().min(15).default(60), notes: z.string().optional(), special_requests: z.string().optional(), source: z.enum(['phone', 'online', 'walk_in', 'qr']).default('phone') }).parse(req.body);
      const db = getDb();
      const id = uuidv4();
      const now = new Date();
      const reservedAt = new Date(body.reserved_at);
      const endDate = new Date(reservedAt.getTime() + body.duration_minutes * 60 * 1000);
      if (body.table_id) {
        const existing = await db.selectFrom('reservations').selectAll().where('organization_id', '=', req.organizationId!).where('table_id', '=', body.table_id).where('status', '=', 'confirmed').where('deleted_at', 'is', null).where((eb) => eb.and([db.gte(db.ref('reservations.reserved_at'), reservedAt), db.lt(db.ref('reservations.reserved_at'), endDate)])).executeTakeFirst();
        if (existing) throw conflictError('Table is already reserved during this time slot');
      }
      const created = await db.insertInto('reservations').values({ id, organization_id: req.organizationId!, branch_id: body.branch_id, customer_id: body.customer_id ?? null, table_id: body.table_id ?? null, guest_name: body.guest_name, contact_phone: body.contact_phone ?? null, contact_email: body.contact_email ?? null, no_of_guests: body.no_of_guests, reserved_at: reservedAt, duration_minutes: body.duration_minutes, end_time: endDate, notes: body.notes ?? null, special_requests: body.special_requests ?? null, status: 'pending', source: body.source, created_by: req.userId ?? null, created_at: now, updated_at: now, deleted_at: null }).returningAll().executeTakeFirst();
      res.status(201).json({ item: created });
    } catch (err) { next(err); }
  });

  router.post('/:id/confirm', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const now = new Date();
      const reservation = await db.selectFrom('reservations').selectAll().where('id', '=', req.params.id).where('organization_id', '=', req.organizationId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!reservation) throw notFoundError('Reservation');
      if (reservation.status !== 'pending') throw conflictError('Reservation is not pending');
      await db.updateTable('reservations').set({ status: 'confirmed', confirmed_at: now, updated_at: now }).where('id', '=', req.params.id).execute();
      const updated = await db.selectFrom('reservations').selectAll().where('id', '=', req.params.id).executeTakeFirst();
      res.json({ item: updated });
    } catch (err) { next(err); }
  });

  router.post('/:id/cancel', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const now = new Date();
      const reservation = await db.selectFrom('reservations').selectAll().where('id', '=', req.params.id).where('organization_id', '=', req.organizationId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!reservation) throw notFoundError('Reservation');
      if (reservation.status === 'cancelled' || reservation.status === 'no_show') throw conflictError('Reservation is already cancelled/no-show');
      await db.updateTable('reservations').set({ status: 'cancelled', cancelled_at: now, updated_at: now }).where('id', '=', req.params.id).execute();
      const updated = await db.selectFrom('reservations').selectAll().where('id', '=', req.params.id).executeTakeFirst();
      res.json({ item: updated });
    } catch (err) { next(err); }
  });

  router.post('/:id/mark-seated', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const now = new Date();
      const reservation = await db.selectFrom('reservations').selectAll().where('id', '=', req.params.id).where('organization_id', '=', req.organizationId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!reservation) throw notFoundError('Reservation');
      await db.updateTable('reservations').set({ status: 'seated', seated_at: now, updated_at: now }).where('id', '=', req.params.id).execute();
      const updated = await db.selectFrom('reservations').selectAll().where('id', '=', req.params.id).executeTakeFirst();
      res.json({ item: updated });
    } catch (err) { next(err); }
  });

  router.post('/:id/complete', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const now = new Date();
      const reservation = await db.selectFrom('reservations').selectAll().where('id', '=', req.params.id).where('organization_id', '=', req.organizationId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!reservation) throw notFoundError('Reservation');
      await db.updateTable('reservations').set({ status: 'completed', completed_at: now, updated_at: now }).where('id', '=', req.params.id).execute();
      const updated = await db.selectFrom('reservations').selectAll().where('id', '=', req.params.id).executeTakeFirst();
      res.json({ item: updated });
    } catch (err) { next(err); }
  });

  router.post('/:id/no-show', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const now = new Date();
      const reservation = await db.selectFrom('reservations').selectAll().where('id', '=', req.params.id).where('organization_id', '=', req.organizationId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!reservation) throw notFoundError('Reservation');
      await db.updateTable('reservations').set({ status: 'no_show', no_show_at: now, updated_at: now }).where('id', '=', req.params.id).execute();
      const updated = await db.selectFrom('reservations').selectAll().where('id', '=', req.params.id).executeTakeFirst();
      res.json({ item: updated });
    } catch (err) { next(err); }
  });

  router.get('/analytics', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { from, to } = req.query as Record<string, unknown>;
      const conditions = [db.eq(db.ref('reservations.organization_id'), req.organizationId!), db.isNull(db.ref('reservations.deleted_at'))];
      if (from) conditions.push(db.gte(db.ref('reservations.reserved_at'), new Date(String(from))));
      if (to) conditions.push(db.lte(db.ref('reservations.reserved_at'), new Date(String(to))));
      const [total, confirmed, no_show, avgGuests] = await Promise.all([
        db.selectFrom('reservations').select(db.func.countAll().as('cnt')).where((eb) => eb.and(conditions)).executeTakeFirst(),
        db.selectFrom('reservations').select(db.func.countAll().as('cnt')).where((eb) => eb.and([...conditions, db.eq(db.ref('reservations.status'), 'confirmed')])).executeTakeFirst(),
        db.selectFrom('reservations').select(db.func.countAll().as('cnt')).where((eb) => eb.and([...conditions, db.eq(db.ref('reservations.status'), 'no_show')])).executeTakeFirst(),
        db.selectFrom('reservations').select(db.func.avg(db.ref('reservations.no_of_guests')).as('avg')).where((eb) => eb.and(conditions)).executeTakeFirst()
      ]);
      res.json({ total: Number(total?.cnt ?? 0), confirmed: Number(confirmed?.cnt ?? 0), no_show: Number(no_show?.cnt ?? 0), average_guest_count: Number(avgGuests?.avg ?? 0) });
    } catch (err) { next(err); }
  });

  return router;
}

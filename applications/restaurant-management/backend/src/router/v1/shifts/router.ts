import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { conflictError } from '../../../error-handler.js';

export function shiftsRouter(): Router {
  const router = Router();

  router.get('/shifts', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { employee_id, status, branch_id, from, to, page = '1', pageSize = '25' } = req.query as Record<string, unknown>;
      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 25));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;
      const conditions = [db.eq(db.ref('shifts.organization_id'), req.organizationId!), db.isNull(db.ref('shifts.deleted_at'))];
      if (employee_id) conditions.push(db.eq(db.ref('shifts.employee_id'), String(employee_id)));
      if (status) conditions.push(db.eq(db.ref('shifts.status'), String(status)));
      if (branch_id) conditions.push(db.eq(db.ref('shifts.branch_id'), String(branch_id)));
      if (from || to) conditions.push(...(from ? [db.gte(db.ref('shifts.start_time'), new Date(String(from)))] : []), ...(to ? [db.lte(db.ref('shifts.start_time'), new Date(String(to)))] : []));
      const countRow = await db.selectFrom('shifts').select(db.func.countAll().as('cnt')).where((eb) => eb.and(conditions)).executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);
      const rows = await db.selectFrom('shifts').selectAll().where((eb) => eb.and(conditions)).orderBy('start_time', 'asc').limit(pageSizeNum).offset(offset).execute();
      const enriched = await Promise.all(rows.map(async (s) => { const attendances = await db.selectFrom('shift_attendances').selectAll().where('shift_id', '=', s.id).orderBy('clock_in', 'asc').execute(); return { ...s, attendances }; }));
      res.json({ items: enriched, page: pageNum, pageSize: pageSizeNum, totalCount, hasNextPage: offset + rows.length < totalCount });
    } catch (err) { next(err); }
  });

  router.post('/shifts', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ branch_id: z.string().uuid(), employee_id: z.string().uuid(), start_time: z.string(), end_time: z.string(), role: z.string().optional(), notes: z.string().optional() }).parse(req.body);
      const db = getDb();
      const id = uuidv4();
      const startTime = new Date(body.start_time);
      const endTime = new Date(body.end_time);
      if (endTime <= startTime) throw conflictError('Shift end time must be after start time');
      const overlapping = await db.selectFrom('shifts').selectAll().where('organization_id', '=', req.organizationId!).where('employee_id', '=', body.employee_id).where('status', '=', 'scheduled').where('deleted_at', 'is', null).where((eb) => eb.and([db.lt(db.ref('shifts.start_time'), endTime), db.gt(db.ref('shifts.end_time'), startTime)])).executeTakeFirst();
      if (overlapping) throw conflictError('Employee already has a scheduled shift overlapping this time');
      const created = await db.insertInto('shifts').values({ id, organization_id: req.organizationId!, branch_id: body.branch_id, employee_id: body.employee_id, start_time: startTime, end_time: endTime, role: body.role ?? null, notes: body.notes ?? null, status: 'scheduled', created_by: req.userId ?? null, created_at: new Date(), updated_at: new Date(), deleted_at: null }).returningAll().executeTakeFirst();
      res.status(201).json({ item: created });
    } catch (err) { next(err); }
  });

  router.get('/attendances', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { shift_id, employee_id, page: _page = '1', pageSize = '50' } = req.query as Record<string, unknown>;
      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 50));
      const conditions = [db.eq(db.ref('shift_attendances.organization_id'), req.organizationId!)];
      if (shift_id) conditions.push(db.eq(db.ref('shift_attendances.shift_id'), String(shift_id)));
      if (employee_id) conditions.push(db.eq(db.ref('shift_attendances.employee_id'), String(employee_id)));
      const countRow = await db.selectFrom('shift_attendances').select(db.func.countAll().as('cnt')).where((eb) => eb.and(conditions)).executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);
      const rows = await db.selectFrom('shift_attendances').selectAll().where((eb) => eb.and(conditions)).orderBy('clock_in', 'desc').limit(pageSizeNum).execute();
      res.json({ items: rows, page: 1, pageSize: pageSizeNum, totalCount, hasNextPage: false });
    } catch (err) { next(err); }
  });

  router.post('/attendances', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ shift_id: z.string().uuid().nullable().optional(), employee_id: z.string().uuid(), clock_in: z.string(), clock_out: z.string().nullable().optional(), notes: z.string().optional() }).parse(req.body);
      const db = getDb();
      const id = uuidv4();
      const now = new Date();
      const clockIn = new Date(body.clock_in);
      const created = await db.insertInto('shift_attendances').values({ id, organization_id: req.organizationId!, shift_id: body.shift_id ?? null, employee_id: body.employee_id, clock_in: clockIn, clock_out: body.clock_out ? new Date(body.clock_out) : null, notes: body.notes ?? null, created_by: req.userId ?? null, created_at: now, updated_at: now, deleted_at: null }).returningAll().executeTakeFirst();
      res.status(201).json({ item: created });
    } catch (err) { next(err); }
  });

  return router;
}

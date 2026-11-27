import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { notFoundError, conflictError } from '../../../error-handler.js';

export function usersRouter(): Router {
  const router = Router();

  router.get('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { search, status = 'active', page = '1', pageSize = '50' } = req.query as Record<string, unknown>;
      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 50));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;
      const conditions = [db.eq(db.ref('users.tenant_id'), req.tenantId!), db.eq(db.ref('users.status'), status), db.isNull(db.ref('users.deleted_at'))];
      if (search) conditions.push(db.or([db.like(db.ref('users.name'), `%${search}%`), db.like(db.ref('users.email'), `%${search}%`)]));
      const countRow = await db.selectFrom('users').select(db.func.countAll().as('cnt')).where((eb) => eb.and(conditions)).executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);
      const rows = await db.selectFrom('users').selectAll().where((eb) => eb.and(conditions)).orderBy('name', 'asc').limit(pageSizeNum).offset(offset).execute();
      res.json({ items: rows, page: pageNum, pageSize: pageSizeNum, totalCount, hasNextPage: offset + rows.length < totalCount });
    } catch (err) { next(err); }
  });

  router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const user = await db.selectFrom('users').selectAll().where('id', '=', req.params.id).where('tenant_id', '=', req.tenantId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!user) throw notFoundError('User');
      const roles = await db.selectFrom('user_roles').innerJoin('roles', 'roles.id', 'user_roles.role_id').select(['roles.name', 'roles.slug', 'user_roles.branch_id', 'user_roles.effective_from', 'user_roles.effective_to', 'user_roles.reason', 'user_roles.assigned_by']).where('user_roles.user_id', '=', req.params.id).where('user_roles.deleted_at', 'is', null).execute();
      res.json({ item: { ...user, roles } });
    } catch (err) { next(err); }
  });

  router.post('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ name: z.string().min(1), email: z.string().email(), phone: z.string().optional(), password: z.string().min(8), status: z.enum(['active', 'inactive']).default('active'), role_id: z.string().uuid().optional(), branch_id: z.string().uuid().nullable().optional(), reason: z.string().optional() }).parse(req.body);
      const db = getDb();
      const existing = await db.selectFrom('users').selectAll().where('tenant_id', '=', req.tenantId!).where('email', '=', body.email).where('deleted_at', 'is', null).executeTakeFirst();
      if (existing) throw conflictError('A user with this email already exists in this tenant');
      const id = uuidv4();
      const now = new Date();
      await db.insertInto('users').values({ id, tenant_id: req.tenantId!, email: body.email, phone: body.phone || null, password_hash: `hashed:${body.password}`, name: body.name, status: body.status, email_verified: true, phone_verified: !!body.phone, mfa_enabled: false, last_login_at: null, settings: null, created_at: now, updated_at: now, deleted_at: null }).execute();
      if (body.role_id) {
        await db.insertInto('user_roles').values({ user_id: id, role_id: body.role_id, branch_id: body.branch_id ?? null, effective_from: now, assigned_by: req.userId ?? null, reason: body.reason ?? null }).execute();
      }
      const created = await db.selectFrom('users').selectAll().where('id', '=', id).executeTakeFirst();
      res.status(201).json({ item: created });
    } catch (err) { next(err); }
  });

  router.patch('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ name: z.string().min(1).optional(), phone: z.string().nullable().optional(), status: z.enum(['active', 'inactive', 'suspended']).optional(), password: z.string().min(8).optional() }).parse(req.body);
      const db = getDb();
      const user = await db.selectFrom('users').selectAll().where('id', '=', req.params.id).where('tenant_id', '=', req.tenantId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!user) throw notFoundError('User');
      const updated = await db.updateTable('users').set({ ...(body.name !== undefined && { name: body.name }), ...(body.phone !== undefined && { phone: body.phone }), ...(body.status !== undefined && { status: body.status }), ...(body.password !== undefined && { password_hash: `hashed:${body.password}` }), updated_at: new Date() }).where('id', '=', req.params.id).returningAll().executeTakeFirst();
      res.json({ item: updated });
    } catch (err) { next(err); }
  });

  router.post('/:id/deactivate', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const now = new Date();
      const user = await db.selectFrom('users').selectAll().where('id', '=', req.params.id).where('tenant_id', '=', req.tenantId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!user) throw notFoundError('User');
      await db.updateTable('users').set({ status: 'inactive', updated_at: now }).where('id', '=', req.params.id).execute();
      await db.updateTable('user_roles').set({ deleted_at: now }).where('user_id', '=', req.params.id).execute();
      const updated = await db.selectFrom('users').selectAll().where('id', '=', req.params.id).executeTakeFirst();
      res.json({ item: updated });
    } catch (err) { next(err); }
  });

  return router;
}

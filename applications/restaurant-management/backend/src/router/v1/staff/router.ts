import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { notFoundError, conflictError } from '../../../error-handler.js';

export function staffRouter(): Router {
  const router = Router();

  router.get('/staff', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { search, department, role, status = 'active', page = '1', pageSize = '50' } = req.query as Record<string, unknown>;
      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 50));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;
      const conditions = [db.eq(db.ref('users.tenant_id'), req.tenantId!), db.eq(db.ref('users.status'), status), db.isNull(db.ref('users.deleted_at'))];
      if (search) conditions.push(db.or([db.like(db.ref('users.name'), `%${search}%`), db.like(db.ref('users.email'), `%${search}%`), db.like(db.ref('users.phone'), `%${search}%`)]));
      if (department) conditions.push(db.eq(db.ref('users.department'), String(department)));
      if (role) conditions.push(db.eq(db.ref('users.role'), String(role)));
      const countRow = await db.selectFrom('users').select(db.func.countAll().as('cnt')).where((eb) => eb.and(conditions)).executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);
      const rows = await db.selectFrom('users').selectAll().where((eb) => eb.and(conditions)).orderBy('name', 'asc').limit(pageSizeNum).offset(offset).execute();
      res.json({ items: rows, page: pageNum, pageSize: pageSizeNum, totalCount, hasNextPage: offset + rows.length < totalCount });
    } catch (err) { next(err); }
  });

  router.get('/staff/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const user = await db.selectFrom('users').selectAll().where('id', '=', req.params.id).where('tenant_id', '=', req.tenantId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!user) throw notFoundError('Staff');
      const roles = await db.selectFrom('user_roles').innerJoin('roles', 'roles.id', 'user_roles.role_id').select(['roles.name', 'roles.slug', 'user_roles.branch_id', 'user_roles.effective_from', 'user_roles.effective_to', 'user_roles.reason']).where('user_roles.user_id', '=', req.params.id).where('user_roles.deleted_at', 'is', null).execute();
      res.json({ item: { ...user, roles } });
    } catch (err) { next(err); }
  });

  router.post('/staff', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ name: z.string().min(1), email: z.string().email(), phone: z.string().optional(), password: z.string().min(8), department: z.string().optional(), role: z.string().optional(), branch_ids: z.array(z.string().uuid()).optional(), status: z.enum(['active', 'inactive']).default('active') }).parse(req.body);
      const db = getDb();
      const existing = await db.selectFrom('users').selectAll().where('tenant_id', '=', req.tenantId!).where('email', '=', body.email).where('deleted_at', 'is', null).executeTakeFirst();
      if (existing) throw conflictError('A staff member with this email already exists in this tenant');
      const id = uuidv4();
      const now = new Date();
      const created = await db.insertInto('users').values({ id, tenant_id: req.tenantId!, email: body.email, phone: body.phone || null, password_hash: `hashed:${body.password}`, name: body.name, status: body.status, email_verified: false, phone_verified: false, mfa_enabled: false, settings: null, created_at: now, updated_at: now, deleted_at: null }).returningAll().executeTakeFirst();
      for (const branchId of (body.branch_ids || [])) {
        const roleId = await db.selectFrom('roles').select('id').where('tenant_id', '=', req.tenantId!).where('slug', '=', body.role || 'cashier').where('deleted_at', 'is', null).executeTakeFirst();
        if (roleId) {
          await db.insertInto('user_roles').values({ user_id: id, role_id: roleId.id, branch_id: branchId, effective_from: now, assigned_by: req.userId ?? null }).execute();
        }
      }
      res.status(201).json({ item: created });
    } catch (err) { next(err); }
  });

  router.patch('/staff/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({ name: z.string().min(1).optional(), phone: z.string().nullable().optional(), department: z.string().nullable().optional(), role: z.string().nullable().optional(), status: z.enum(['active', 'inactive']).optional() }).parse(req.body);
      const db = getDb();
      const user = await db.selectFrom('users').selectAll().where('id', '=', req.params.id).where('tenant_id', '=', req.tenantId!).where('deleted_at', 'is', null).executeTakeFirst();
      if (!user) throw notFoundError('Staff');
      const updated = await db.updateTable('users').set({ ...(body.name !== undefined && { name: body.name }), ...(body.phone !== undefined && { phone: body.phone }), ...(body.department !== undefined && { department: body.department }), ...(body.role !== undefined && { role: body.role }), ...(body.status !== undefined && { status: body.status }), updated_at: new Date() }).where('id', '=', req.params.id).returningAll().executeTakeFirst();
      res.json({ item: updated });
    } catch (err) { next(err); }
  });

  return router;
}

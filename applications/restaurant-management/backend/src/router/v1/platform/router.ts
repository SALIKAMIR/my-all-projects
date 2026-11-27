import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { roleList } from './roles.js';
import { notFoundError, conflictError, forbiddenError } from '../../../error-handler.js';

export function platformRouter(): Router {
  const router = Router();

  // Platform tenants (super admin only)
  router.get('/tenants', async (req: AuthenticatedRequest, res, next) => {
    if (req.roleSlug !== 'platform_super_admin') {
      return next(forbiddenError('Only platform super admins can view tenants'));
    }
    try {
      const db = getDb();
      const tenants = await db
        .selectFrom('platform_tenants')
        .selectAll()
        .orderBy('created_at', 'desc')
        .execute();
      res.json({ items: tenants });
    } catch (err) {
      next(err);
    }
  });

  router.post('/tenants', async (req: AuthenticatedRequest, res, next) => {
    if (req.roleSlug !== 'platform_super_admin') {
      return next(forbiddenError('Only platform super admins can create tenants'));
    }
    try {
      const body = z.object({
        slug: z.string().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
        name: z.string().min(1),
        settings: z.record(z.string(), z.unknown()).optional(),
      }).parse(req.body);

      const db = getDb();
      const existing = await db
        .selectFrom('platform_tenants')
        .selectAll()
        .where('slug', '=', body.slug)
        .executeTakeFirst();

      if (existing) {
        throw conflictError('A tenant with this slug already exists');
      }

      const id = uuidv4();
      const now = new Date();

      await db
        .insertInto('platform_tenants')
        .values({
          id,
          slug: body.slug,
          name: body.name,
          status: 'active',
          settings: body.settings ?? null,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        })
        .execute();

      const created = await db
        .selectFrom('platform_tenants')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/tenants/:id', async (req: AuthenticatedRequest, res, next) => {
    if (req.roleSlug !== 'platform_super_admin') {
      return next(forbiddenError('Only platform super admins can update tenants'));
    }
    try {
      const body = z.object({
        name: z.string().min(1).optional(),
        status: z.enum(['active', 'suspended', 'deleted']).optional(),
        settings: z.record(z.string(), z.unknown()).optional(),
      }).parse(req.body);

      const db = getDb();

      const existing = await db
        .selectFrom('platform_tenants')
        .selectAll()
        .where('id', '=', req.params.id)
        .executeTakeFirst();

      if (!existing) {
        throw notFoundError('Tenant');
      }

      const updated = await db
        .updateTable('platform_tenants')
        .set({
          ...(body.name !== undefined && { name: body.name }),
          ...(body.status !== undefined && { status: body.status }),
          ...(body.settings !== undefined && { settings: body.settings }),
          updated_at: new Date(),
        })
        .where('id', '=', req.params.id)
        .returningAll()
        .executeTakeFirst();

      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  // Roles (platform + org level)
  router.get('/roles', async (_req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const roles = await db
        .selectFrom('roles')
        .selectAll()
        .where('deleted_at', 'is', null)
        .orderBy('name', 'asc')
        .execute();
      res.json({ items: roles, system_roles: roleList });
    } catch (err) {
      next(err);
    }
  });

  router.post('/roles', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z.object({
        name: z.string().min(1),
        slug: z.string().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
        system_role: z.string().optional(),
        description: z.string().optional(),
        is_system: z.boolean().default(false),
        tenant_id: z.string().uuid().optional(),
        organization_id: z.string().uuid().optional(),
        permissions: z.array(z.object({
          resource: z.string(),
          action: z.string(),
          scope: z.string(),
          branch_id: z.string().uuid().nullable().optional(),
        })).optional(),
      }).parse(req.body);

      const db = getDb();

      const slug = body.slug ?? body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const existing = await db
        .selectFrom('roles')
        .selectAll()
        .where('tenant_id', '=', body.tenant_id ?? req.tenantId!)
        .where('slug', '=', slug)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (existing) {
        throw conflictError('A role with this slug already exists');
      }

      const id = uuidv4();
      const now = new Date();

      await db
        .insertInto('roles')
        .values({
          id,
          tenant_id: body.tenant_id ?? req.tenantId!,
          organization_id: body.organization_id ?? null,
          slug,
          name: body.name,
          system_role: body.system_role ?? null,
          is_system: body.is_system,
          description: body.description ?? null,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        })
        .execute();

      const created = await db
        .selectFrom('roles')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();

      res.status(201).json({ item: created });
    } catch (err) {
      next(err);
    }
  });

  // Audit logs (platform level)
  router.get('/audit-logs', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { tenant_id, action, user_id, from, to, page = '1', pageSize = '50' } = req.query as Record<string, unknown>;

      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 50));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const conditions = [
        db.isNull(db.ref('audit_logs.deleted_at')),
      ];

      if (tenant_id) conditions.push(db.eq(db.ref('audit_logs.tenant_id'), String(tenant_id)));
      if (action) conditions.push(db.eq(db.ref('audit_logs.action'), String(action)));
      if (user_id) conditions.push(db.eq(db.ref('audit_logs.user_id'), String(user_id)));

      if (from || to) {
        conditions.push(
          ...(from ? [db.gte(db.ref('audit_logs.created_at'), new Date(String(from)))] : []),
          ...(to ? [db.lte(db.ref('audit_logs.created_at'), new Date(String(to)))] : []),
        );
      }

      const countRow = await db
        .selectFrom('audit_logs')
        .select(db.func.countAll().as('cnt'))
        .where((eb) => eb.and(conditions))
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('audit_logs')
        .selectAll()
        .where((eb) => eb.and(conditions))
        .orderBy('created_at', 'desc')
        .limit(pageSizeNum)
        .offset(offset)
        .execute();

      res.json({
        items: rows,
        page: pageNum,
        pageSize: pageSizeNum,
        totalCount,
        hasNextPage: offset + rows.length < totalCount,
      });
    } catch (err) {
      next(err);
    }
  });

  // Platform health
  router.get('/health', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      let dbOk = false;
      try {
        await db
          .selectFrom('platform_tenants')
          .select('id')
          .limit(1)
          .executeTakeFirst();
        dbOk = true;
      } catch {}

      res.json({
        status: dbOk ? 'ok' : 'degraded',
        environment: req.app.get('env'),
        timestamp: new Date().toISOString(),
        checks: {
          database: { status: dbOk ? 'ok' : 'error' },
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

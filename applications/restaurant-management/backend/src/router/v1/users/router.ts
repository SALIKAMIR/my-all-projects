import { Router } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '@esenziat/db';
import { AuthenticatedRequest } from '../../../middlewares/auth-session.js';
import { badRequestError, conflictError, forbiddenError, notFoundError } from '../../../error-handler.js';
import { hashPassword, validatePasswordStrength } from '../../../auth/password.js';
import { revokeAllSessionsForUser } from '../../../auth/session.js';
import {
  ORGANIZATION_ROLES,
  assignableRolesFor,
  canAssignRole,
  permissionsForRole,
} from '../../../auth/rbac.js';

const SAFE_USER_COLUMNS = [
  'id',
  'tenant_id',
  'organization_id',
  'branch_id',
  'email',
  'full_name',
  'phone',
  'role',
  'status',
  'last_login_at',
  'created_at',
  'updated_at',
] as const;

const roleSchema = z
  .string()
  .refine((role) => ORGANIZATION_ROLES.includes(role), { message: 'Unknown or non-assignable role' });

const createUserSchema = z.object({
  fullName: z.string().trim().min(1).max(255),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().max(50).optional(),
  password: z.string().min(1).max(200),
  role: roleSchema,
  branchId: z.string().min(1).nullable().optional(),
  status: z.enum(['active', 'inactive']).default('active'),
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(1).max(255).optional(),
  phone: z.string().trim().max(50).nullable().optional(),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
  password: z.string().min(1).max(200).optional(),
});

const changeRoleSchema = z.object({ role: roleSchema });

async function assertBranchInOrganization(branchId: string, organizationId: string): Promise<void> {
  const db = getDb();
  const branch = await db
    .selectFrom('branches')
    .select(['id'])
    .where('id', '=', branchId)
    .where('organization_id', '=', organizationId)
    .executeTakeFirst();
  if (!branch) throw forbiddenError('this branch');
}

function scopedUserQuery(db: ReturnType<typeof getDb>, req: AuthenticatedRequest) {
  return db
    .selectFrom('users')
    .select(SAFE_USER_COLUMNS)
    .where('tenant_id', '=', req.tenantId!)
    .where('organization_id', '=', req.organizationId!)
    .where('deleted_at', 'is', null);
}

export function usersRouter(): Router {
  const router = Router();

  router.get('/roles', (req: AuthenticatedRequest, res) => {
    res.json({ items: assignableRolesFor(req.roleSlug) });
  });

  router.get('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const { search, status = 'active', page = '1', pageSize = '50' } = req.query as Record<string, unknown>;
      const pageSizeNum = Math.min(500, Math.max(1, parseInt(String(pageSize), 10) || 50));
      const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
      const offset = (pageNum - 1) * pageSizeNum;

      const conditions = [
        db.eq(db.ref('users.tenant_id'), req.tenantId!),
        db.eq(db.ref('users.organization_id'), req.organizationId!),
        db.eq(db.ref('users.status'), status),
        db.isNull(db.ref('users.deleted_at')),
      ];
      if (search) {
        const term = `%${String(search).slice(0, 100)}%`;
        conditions.push(db.or(db.like(db.ref('users.full_name'), term), db.like(db.ref('users.email'), term)));
      }

      const countRow = await db
        .selectFrom('users')
        .select(db.func.countAll().as('cnt'))
        .where((eb) => eb.and(conditions))
        .executeTakeFirst();
      const totalCount = Number(countRow?.cnt ?? 0);

      const rows = await db
        .selectFrom('users')
        .select(SAFE_USER_COLUMNS)
        .where((eb) => eb.and(conditions))
        .orderBy('full_name', 'asc')
        .limit(pageSizeNum)
        .offset(offset)
        .execute();

      res.json({
        items: rows.map((row) => ({ ...row, permissions: permissionsForRole(row.role as string) })),
        page: pageNum,
        pageSize: pageSizeNum,
        totalCount,
        hasNextPage: offset + rows.length < totalCount,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const user = await scopedUserQuery(db, req).where('id', '=', req.params.id).executeTakeFirst();
      if (!user) throw notFoundError('User');

      res.json({
        item: {
          ...user,
          permissions: permissionsForRole(user.role as string),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = createUserSchema.parse(req.body);

      if (!canAssignRole(req.roleSlug, body.role)) {
        throw forbiddenError('this role');
      }

      const passwordPolicy = validatePasswordStrength(body.password);
      if (!passwordPolicy.valid) {
        throw badRequestError('Password does not meet the security policy', passwordPolicy.errors);
      }

      let branchId = body.branchId ?? null;
      if (req.branchId) {
        if (branchId && branchId !== req.branchId) throw forbiddenError('this branch');
        branchId = req.branchId;
      }
      if (branchId) {
        await assertBranchInOrganization(branchId, req.organizationId!);
      }

      const db = getDb();
      const email = body.email.toLowerCase();
      const existing = await db
        .selectFrom('users')
        .select(['id'])
        .where('email', '=', email)
        .executeTakeFirst();
      if (existing) throw conflictError('A user with this email already exists');

      const id = uuidv4();
      const now = new Date();
      const passwordHash = await hashPassword(body.password);

      await db
        .insertInto('users')
        .values({
          id,
          tenant_id: req.tenantId!,
          organization_id: req.organizationId!,
          branch_id: branchId,
          email,
          password_hash: passwordHash,
          full_name: body.fullName,
          phone: body.phone ?? null,
          role: body.role,
          status: body.status,
          last_login_at: null,
          settings: null,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        })
        .execute();

      const created = await scopedUserQuery(db, req).where('id', '=', id).executeTakeFirst();
      res.status(201).json({
        item: { ...created, permissions: permissionsForRole(body.role) },
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = updateUserSchema.parse(req.body);
      const db = getDb();
      const existing = await scopedUserQuery(db, req).where('id', '=', req.params.id).executeTakeFirst();
      if (!existing) throw notFoundError('User');

      const updates: Record<string, unknown> = { updated_at: new Date() };
      if (body.fullName !== undefined) updates.full_name = body.fullName;
      if (body.phone !== undefined) updates.phone = body.phone;
      if (body.status !== undefined) updates.status = body.status;

      let passwordChanged = false;
      if (body.password !== undefined) {
        const policy = validatePasswordStrength(body.password);
        if (!policy.valid) {
          throw badRequestError('Password does not meet the security policy', policy.errors);
        }
        updates.password_hash = await hashPassword(body.password);
        passwordChanged = true;
      }

      await db
        .updateTable('users')
        .set(updates)
        .where('id', '=', req.params.id)
        .where('tenant_id', '=', req.tenantId!)
        .where('organization_id', '=', req.organizationId!)
        .execute();

      // A password change or suspension invalidates every existing session.
      if (passwordChanged || (body.status !== undefined && body.status !== 'active')) {
        await revokeAllSessionsForUser(req.params.id, req.params.id === req.userId ? req.sessionId : undefined);
      }

      const updated = await scopedUserQuery(db, req).where('id', '=', req.params.id).executeTakeFirst();
      res.json({ item: { ...updated, permissions: permissionsForRole(updated?.role as string) } });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id/role', async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = changeRoleSchema.parse(req.body);

      // A user can never change their own role, regardless of their permissions.
      if (req.params.id === req.userId) {
        throw forbiddenError('your own role');
      }
      if (!canAssignRole(req.roleSlug, body.role)) {
        throw forbiddenError('this role');
      }

      const db = getDb();
      const target = await scopedUserQuery(db, req).where('id', '=', req.params.id).executeTakeFirst();
      if (!target) throw notFoundError('User');

      await db
        .updateTable('users')
        .set({ role: body.role, updated_at: new Date() })
        .where('id', '=', req.params.id)
        .where('tenant_id', '=', req.tenantId!)
        .where('organization_id', '=', req.organizationId!)
        .execute();

      // Force the target to re-authenticate so the new role takes effect immediately.
      await revokeAllSessionsForUser(req.params.id);

      const updated = await scopedUserQuery(db, req).where('id', '=', req.params.id).executeTakeFirst();
      res.json({ item: { ...updated, permissions: permissionsForRole(body.role) } });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/deactivate', async (req: AuthenticatedRequest, res, next) => {
    try {
      if (req.params.id === req.userId) {
        throw forbiddenError('your own account');
      }

      const db = getDb();
      const user = await scopedUserQuery(db, req).where('id', '=', req.params.id).executeTakeFirst();
      if (!user) throw notFoundError('User');

      await db
        .updateTable('users')
        .set({ status: 'inactive', updated_at: new Date() })
        .where('id', '=', req.params.id)
        .where('tenant_id', '=', req.tenantId!)
        .where('organization_id', '=', req.organizationId!)
        .execute();
      await revokeAllSessionsForUser(req.params.id);

      const updated = await scopedUserQuery(db, req).where('id', '=', req.params.id).executeTakeFirst();
      res.json({ item: updated });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

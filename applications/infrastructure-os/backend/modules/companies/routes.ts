import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/client.js';
import { assertProjectAccess, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { randomToken, sha256, uuid } from '../../lib/crypto.js';
import { ALL_PERMISSIONS, presetPermissions } from '../../lib/permissions.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/current',
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT c.*,
              (SELECT COUNT(*) FROM projects p WHERE p.company_id = c.id AND p.deleted_at IS NULL) AS project_count,
              (SELECT COUNT(*) FROM company_memberships m WHERE m.company_id = c.id AND m.status = 'active') AS member_count,
              (SELECT COUNT(*) FROM suppliers s WHERE s.company_id = c.id) AS supplier_count,
              (SELECT COUNT(*) FROM contractors ct WHERE ct.company_id = c.id) AS contractor_count
         FROM companies c WHERE c.id = $1`,
      [req.companyId],
    );
    if (!rows[0]) throw notFound('Workspace not found');
    res.json({ company: rows[0] });
  }),
);

router.patch(
  '/current',
  requirePermission('company.edit'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        name: z.string().trim().min(2).max(160).optional(),
        legalName: z.string().trim().max(200).optional().nullable(),
        registrationNumber: z.string().trim().max(80).optional().nullable(),
        taxId: z.string().trim().max(80).optional().nullable(),
        email: z.string().trim().email().optional().nullable(),
        phone: z.string().trim().max(40).optional().nullable(),
        website: z.string().trim().max(120).optional().nullable(),
        addressLine1: z.string().trim().max(200).optional().nullable(),
        addressLine2: z.string().trim().max(200).optional().nullable(),
        city: z.string().trim().max(80).optional().nullable(),
        region: z.string().trim().max(80).optional().nullable(),
        postalCode: z.string().trim().max(20).optional().nullable(),
        country: z.string().trim().max(80).optional().nullable(),
        logoUrl: z.string().trim().max(500).optional().nullable(),
        currency: z.string().trim().length(3).optional(),
        timezone: z.string().trim().max(60).optional(),
        stateCode: z.string().trim().max(4).optional().nullable(),
        district: z.string().trim().max(80).optional().nullable(),
        gstin: z.string().trim().max(15).optional().nullable(),
        pan: z.string().trim().max(10).optional().nullable(),
      })
      .parse(req.body);

    const mapping: Record<string, string> = {
      name: 'name',
      legalName: 'legal_name',
      registrationNumber: 'registration_number',
      taxId: 'tax_id',
      email: 'email',
      phone: 'phone',
      website: 'website',
      addressLine1: 'address_line1',
      addressLine2: 'address_line2',
      city: 'city',
      region: 'region',
      postalCode: 'postal_code',
      country: 'country',
      logoUrl: 'logo_url',
      currency: 'currency',
      timezone: 'timezone',
      stateCode: 'state_code',
      district: 'district',
      gstin: 'gstin',
      pan: 'pan',
    };
    const sets: string[] = [];
    const params: unknown[] = [];
    Object.entries(mapping).forEach(([key, column]) => {
      const value = (body as Record<string, unknown>)[key];
      if (value === undefined) return;
      params.push(value);
      sets.push(`"${column}" = $${params.length}`);
    });
    if (!sets.length) throw badRequest('Nothing to update');
    params.push(req.companyId);
    const { rows } = await db.query(
      `UPDATE companies SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length} RETURNING *`,
      params,
    );
    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'update',
      entityType: 'company',
      entityId: req.companyId,
      summary: 'Updated company profile',
      ip: req.ip,
    });
    res.json({ company: rows[0] });
  }),
);

router.get(
  '/audit',
  requirePermission('users.view'),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(200, Math.max(10, Number(req.query.limit ?? 50) || 50));
    const params: unknown[] = [req.companyId];
    const where: string[] = ['a.company_id = $1'];
    if (typeof req.query.projectId === 'string' && req.query.projectId) {
      await assertProjectAccess(req, req.query.projectId);
      params.push(req.query.projectId);
      where.push(`a.project_id = $${params.length}`);
    }
    if (typeof req.query.action === 'string' && req.query.action) {
      params.push(req.query.action);
      where.push(`a.action = $${params.length}`);
    }
    if (typeof req.query.q === 'string' && req.query.q.trim()) {
      params.push(`%${req.query.q.trim()}%`);
      where.push(`(a.summary ILIKE $${params.length} OR a.entity_type ILIKE $${params.length})`);
    }
    const count = await db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM audit_logs a WHERE ${where.join(' AND ')}`,
      params,
    );
    params.push(limit, (page - 1) * limit);
    const { rows } = await db.query(
      `SELECT a.*, u.full_name AS user_name, p.code AS project_code
         FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id LEFT JOIN projects p ON p.id = a.project_id
        WHERE ${where.join(' AND ')}
        ORDER BY a.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    res.json({ rows, total: Number(count.rows[0]?.count ?? 0), page, limit });
  }),
);

router.get(
  '/directory',
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT u.id, u.full_name, u.email, u.job_title, r.name AS role_name
         FROM company_memberships cm
         JOIN users u ON u.id = cm.user_id
         LEFT JOIN roles r ON r.id = cm.role_id
        WHERE cm.company_id = $1 AND cm.status = 'active'
        ORDER BY u.full_name`,
      [req.companyId],
    );
    res.json({ users: rows });
  }),
);

router.get(
  '/members',
  requirePermission('users.view'),
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT cm.id, cm.user_id, cm.title, cm.status, cm.role_id, cm.permissions_granted,
              cm.permissions_revoked, cm.created_at,
              u.email, u.full_name, u.job_title, u.avatar_url, u.is_active, u.last_login_at,
              r.name AS role_name, r.key AS role_key
         FROM company_memberships cm
         JOIN users u ON u.id = cm.user_id
         LEFT JOIN roles r ON r.id = cm.role_id
        WHERE cm.company_id = $1
        ORDER BY u.full_name`,
      [req.companyId],
    );
    res.json({ members: rows });
  }),
);

router.patch(
  '/members/:id',
  requirePermission('users.edit'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        roleId: z.string().uuid().optional().nullable(),
        title: z.string().trim().max(120).optional().nullable(),
        status: z.enum(['active', 'inactive']).optional(),
        permissionsGranted: z.array(z.string()).optional(),
        permissionsRevoked: z.array(z.string()).optional(),
      })
      .parse(req.body);

    const membership = await db.query<{ id: string; user_id: string; role_id: string | null }>(
      'SELECT id, user_id, role_id FROM company_memberships WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const row = membership.rows[0];
    if (!row) throw notFound('Member not found');
    if (row.user_id === req.user!.id && body.status === 'inactive') {
      throw badRequest('You cannot deactivate your own membership');
    }

    if (body.roleId) {
      const role = await db.query('SELECT 1 FROM roles WHERE id = $1 AND company_id = $2', [
        body.roleId,
        req.companyId,
      ]);
      if (!role.rows.length) throw badRequest('Role not found in this workspace');
    }

    const sets: string[] = [];
    const params: unknown[] = [];
    if (body.roleId !== undefined) {
      params.push(body.roleId);
      sets.push(`role_id = $${params.length}`);
    }
    if (body.title !== undefined) {
      params.push(body.title);
      sets.push(`title = $${params.length}`);
    }
    if (body.status !== undefined) {
      params.push(body.status);
      sets.push(`status = $${params.length}`);
    }
    if (body.permissionsGranted !== undefined) {
      params.push(JSON.stringify(body.permissionsGranted));
      sets.push(`permissions_granted = $${params.length}`);
    }
    if (body.permissionsRevoked !== undefined) {
      params.push(JSON.stringify(body.permissionsRevoked));
      sets.push(`permissions_revoked = $${params.length}`);
    }
    if (!sets.length) throw badRequest('Nothing to update');
    params.push(req.params.id, req.companyId);
    await db.query(
      `UPDATE company_memberships SET ${sets.join(', ')}, updated_at = now()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );

    if (body.permissionsGranted !== undefined || body.permissionsRevoked !== undefined) {
      await recordAudit({
        companyId: req.companyId,
        userId: req.user!.id,
        action: 'permissions.update',
        entityType: 'membership',
        entityId: req.params.id,
        summary: 'Changed member permission overrides',
        metadata: {
          granted: body.permissionsGranted ?? null,
          revoked: body.permissionsRevoked ?? null,
        },
        ip: req.ip,
      });
    } else {
      await recordAudit({
        companyId: req.companyId,
        userId: req.user!.id,
        action: 'update',
        entityType: 'membership',
        entityId: req.params.id,
        summary: 'Updated company member',
        ip: req.ip,
      });
    }

    res.json({ ok: true });
  }),
);

router.get(
  '/roles',
  requirePermission('roles.view'),
  asyncHandler(async (req, res) => {
    const roles = await db.query(
      `SELECT r.*, (SELECT COUNT(*) FROM company_memberships m WHERE m.role_id = r.id) AS member_count
         FROM roles r WHERE r.company_id = $1 ORDER BY r.created_at`,
      [req.companyId],
    );
    const links = await db.query<{ role_id: string; permission_key: string }>(
      'SELECT role_id, permission_key FROM role_permissions WHERE role_id IN (SELECT id FROM roles WHERE company_id = $1)',
      [req.companyId],
    );
    const byRole: Record<string, string[]> = {};
    links.rows.forEach((row) => {
      byRole[row.role_id] = byRole[row.role_id] ?? [];
      byRole[row.role_id].push(row.permission_key);
    });
    res.json({
      roles: roles.rows.map((role) => ({
        ...role,
        permissions: byRole[String(role.id)] ?? [],
      })),
      catalog: ALL_PERMISSIONS,
    });
  }),
);

router.post(
  '/roles',
  requirePermission('roles.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        name: z.string().trim().min(2).max(80),
        key: z
          .string()
          .trim()
          .regex(/^[a-z][a-z0-9_]{2,40}$/, 'Use lowercase letters, numbers and underscores')
          .optional(),
        description: z.string().trim().max(300).optional().nullable(),
        permissions: z.array(z.string()).default([]),
        basedOn: z.string().optional(),
      })
      .parse(req.body);

    const key =
      body.key ??
      body.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 40);

    const existing = await db.query('SELECT 1 FROM roles WHERE company_id = $1 AND key = $2', [
      req.companyId,
      key,
    ]);
    if (existing.rows.length) throw conflict('A role with that key already exists');

    let permissions = body.permissions;
    if (body.basedOn) permissions = presetPermissions(body.basedOn);
    const catalog = new Set(ALL_PERMISSIONS.map((p) => p.key));
    permissions = permissions.filter((p) => catalog.has(p));

    const roleId = uuid();
    await db.query(
      `INSERT INTO roles (id, company_id, key, name, description, is_system) VALUES ($1, $2, $3, $4, $5, false)`,
      [roleId, req.companyId, key, body.name, body.description ?? null],
    );
    for (const permission of permissions) {
      await db.query('INSERT INTO role_permissions (role_id, permission_key) VALUES ($1, $2)', [
        roleId,
        permission,
      ]);
    }
    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'create',
      entityType: 'role',
      entityId: roleId,
      summary: `Created role ${body.name}`,
      metadata: { permissions },
      ip: req.ip,
    });
    res.status(201).json({ roleId });
  }),
);

router.patch(
  '/roles/:id',
  requirePermission('roles.edit'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        name: z.string().trim().min(2).max(80).optional(),
        description: z.string().trim().max(300).optional().nullable(),
        permissions: z.array(z.string()).optional(),
      })
      .parse(req.body);

    const role = await db.query<{ id: string; key: string; is_system: boolean }>(
      'SELECT id, key, is_system FROM roles WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!role.rows[0]) throw notFound('Role not found');
    if (role.rows[0].key === 'company_owner' && body.permissions) {
      throw forbidden('The company owner role always keeps full access');
    }

    if (body.name || body.description !== undefined) {
      await db.query(
        'UPDATE roles SET name = COALESCE($1, name), description = $2, updated_at = now() WHERE id = $3',
        [body.name ?? null, body.description ?? null, req.params.id],
      );
    }
    if (body.permissions) {
      const catalog = new Set(ALL_PERMISSIONS.map((p) => p.key));
      const permissions = body.permissions.filter((p) => catalog.has(p));
      await db.query('DELETE FROM role_permissions WHERE role_id = $1', [req.params.id]);
      for (const permission of permissions) {
        await db.query('INSERT INTO role_permissions (role_id, permission_key) VALUES ($1, $2)', [
          req.params.id,
          permission,
        ]);
      }
      await recordAudit({
        companyId: req.companyId,
        userId: req.user!.id,
        action: 'permissions.update',
        entityType: 'role',
        entityId: req.params.id,
        summary: 'Updated role permissions',
        metadata: { permissions },
        ip: req.ip,
      });
    }
    res.json({ ok: true });
  }),
);

router.delete(
  '/roles/:id',
  requirePermission('roles.delete'),
  asyncHandler(async (req, res) => {
    const role = await db.query<{ id: string; is_system: boolean; member_count: string }>(
      `SELECT r.id, r.is_system,
              (SELECT COUNT(*)::text FROM company_memberships m WHERE m.role_id = r.id) AS member_count
         FROM roles r WHERE r.id = $1 AND r.company_id = $2`,
      [req.params.id, req.companyId],
    );
    const row = role.rows[0];
    if (!row) throw notFound('Role not found');
    if (row.is_system) throw forbidden('System roles cannot be deleted');
    if (Number(row.member_count) > 0) throw conflict('Reassign members before deleting this role');
    await db.query('DELETE FROM roles WHERE id = $1 AND company_id = $2', [req.params.id, req.companyId]);
    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'delete',
      entityType: 'role',
      entityId: req.params.id,
      summary: 'Deleted role',
      ip: req.ip,
    });
    res.json({ deleted: true });
  }),
);

router.get(
  '/invitations',
  requirePermission('users.view'),
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT i.id, i.email, i.status, i.expires_at, i.created_at, r.name AS role_name, i.role_id,
              u.full_name AS invited_by_name
         FROM invitations i
         LEFT JOIN roles r ON r.id = i.role_id
         LEFT JOIN users u ON u.id = i.invited_by
        WHERE i.company_id = $1 ORDER BY i.created_at DESC`,
      [req.companyId],
    );
    res.json({ invitations: rows });
  }),
);

router.post(
  '/invitations',
  requirePermission('users.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        email: z.string().trim().email(),
        roleId: z.string().uuid(),
        title: z.string().trim().max(120).optional(),
      })
      .parse(req.body);

    const email = body.email.toLowerCase();
    const role = await db.query<{ id: string; name: string }>(
      'SELECT id, name FROM roles WHERE id = $1 AND company_id = $2',
      [body.roleId, req.companyId],
    );
    if (!role.rows[0]) throw badRequest('Select a role from this workspace');

    const existingMember = await db.query(
      `SELECT 1 FROM company_memberships cm JOIN users u ON u.id = cm.user_id
        WHERE cm.company_id = $1 AND lower(u.email) = $2`,
      [req.companyId, email],
    );
    if (existingMember.rows.length) throw conflict('That person is already a member of this workspace');

    const token = randomToken(32);
    const id = uuid();
    await db.query(
      `INSERT INTO invitations (id, company_id, email, role_id, token_hash, invited_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, now() + interval '7 days')`,
      [id, req.companyId, email, body.roleId, sha256(token), req.user!.id],
    );
    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'invitation.create',
      entityType: 'invitation',
      entityId: id,
      summary: `Invited ${email} as ${role.rows[0].name}`,
      ip: req.ip,
    });

    res.status(201).json({
      invitationId: id,
      emailDelivery: process.env.SMTP_HOST ? 'queued' : 'not_configured',
      inviteUrl: process.env.NODE_ENV === 'production' ? null : `/accept-invite?token=${token}`,
    });
  }),
);

router.delete(
  '/invitations/:id',
  requirePermission('users.edit'),
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `UPDATE invitations SET status = 'revoked' WHERE id = $1 AND company_id = $2 RETURNING id`,
      [req.params.id, req.companyId],
    );
    if (!rows[0]) throw notFound('Invitation not found');
    res.json({ revoked: true });
  }),
);

export default router;

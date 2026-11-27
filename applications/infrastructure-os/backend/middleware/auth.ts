import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/client.js';
import { env } from '../config/env.js';
import { forbidden } from '../lib/errors.js';
import type { AuthUser, CompanySummary } from '../types.js';
import { ALL_PERMISSIONS } from '../lib/permissions.js';

/**
 * Local-first workspace context.
 *
 * ESSENZIAT no longer has accounts, sessions or sign-in. Every request is
 * resolved against the local workspace: the first company in the database and
 * the seeded member whose operational role matches the `x-demo-role` header.
 * The role header is a demonstration preview of workflows, not security.
 */

const ALL_KEYS = ALL_PERMISSIONS.map((p) => p.key);

interface MemberRow {
  user_id: string;
  email: string;
  full_name: string;
  job_title: string | null;
  avatar_url: string | null;
  is_super_admin: boolean;
  role_id: string | null;
  role_key: string | null;
  role_name: string | null;
  title: string | null;
  company_id: string;
  company_name: string;
  currency: string;
  is_sample: boolean;
  timezone: string;
}

export async function loadWorkspaceContext(req: Request, _res: Response, next: NextFunction) {
  try {
    // The login-free workspace is a loopback-only development mode. Without this
    // guard a public deployment would hand every visitor super-admin permissions.
    if (!env.allowPublicHost) {
      const host = String(req.headers.host ?? '').split(':')[0] ?? '';
      const loopback = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
      if (!loopback) {
        return next(forbidden('This workspace runs without sign-in and is restricted to loopback.'));
      }
    }
    const requestedCompany = req.header('x-company-id') || null;
    const companies = await db.query<{
      id: string;
      name: string;
      currency: string;
      is_sample: boolean;
      timezone: string;
    }>(
      `SELECT id, name, currency, is_sample, timezone FROM companies
        WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 20`,
    );
    if (!companies.rows.length) {
      req.permissions = new Set();
      return next();
    }
    const company = companies.rows.find((c) => c.id === requestedCompany) ?? companies.rows[0];

    const members = await db.query<MemberRow>(
      `SELECT cm.user_id, u.email, u.full_name, u.job_title, u.avatar_url, u.is_super_admin,
              cm.role_id, r.key AS role_key, r.name AS role_name, cm.title,
              c.id AS company_id, c.name AS company_name, c.currency, c.is_sample, c.timezone
         FROM company_memberships cm
         JOIN users u ON u.id = cm.user_id AND u.deleted_at IS NULL
         JOIN companies c ON c.id = cm.company_id AND c.deleted_at IS NULL
         LEFT JOIN roles r ON r.id = cm.role_id
        WHERE cm.company_id = $1 AND cm.status = 'active'
        ORDER BY u.is_super_admin DESC, cm.created_at ASC`,
      [company.id],
    );

    const requestedRole = (req.header('x-demo-role') ?? '').trim().toLowerCase();
    const active =
      members.rows.find((m) => (m.role_key ?? '').toLowerCase() === requestedRole) ??
      members.rows.find((m) => m.is_super_admin) ??
      members.rows[0];

    req.companyId = company.id;
    req.company = {
      id: company.id,
      name: company.name,
      currency: company.currency,
      isSample: company.is_sample,
      timezone: company.timezone ?? 'UTC',
    };
    req.memberships = companies.rows.map<CompanySummary>((c) => ({
      id: c.id,
      name: c.name,
      roleKey: active?.role_key ?? 'workspace',
      roleName: active?.role_name ?? 'Workspace member',
      isSample: c.is_sample,
      currency: c.currency,
    }));

    if (!active) {
      req.permissions = new Set();
      return next();
    }

    req.user = {
      id: active.user_id,
      email: active.email,
      fullName: active.full_name,
      jobTitle: active.title ?? active.job_title,
      avatarUrl: active.avatar_url,
      isSuperAdmin: active.is_super_admin,
      mustChangePassword: false,
    };
    req.demoRole = active.role_key ?? 'workspace';
    req.permissions = await resolvePermissions(active.is_super_admin, active.role_id, [], []);

    const projectRoles = await db.query<{ project_id: string; project_role: string }>(
      'SELECT project_id, project_role FROM project_memberships WHERE user_id = $1',
      [active.user_id],
    );
    req.projectRoles = projectRoles.rows.map((r) => ({ projectId: r.project_id, role: r.project_role }));
    return next();
  } catch (error) {
    return next(error);
  }
}

export async function resolvePermissions(
  isSuperAdmin: boolean,
  roleId: string | null,
  granted: string[],
  revoked: string[],
): Promise<Set<string>> {
  if (isSuperAdmin) return new Set(ALL_KEYS);
  const permissions = new Set<string>();
  if (roleId) {
    const { rows } = await db.query<{ permission_key: string }>(
      'SELECT permission_key FROM role_permissions WHERE role_id = $1',
      [roleId],
    );
    rows.forEach((r) => permissions.add(r.permission_key));
  }
  granted.forEach((key) => permissions.add(key));
  revoked.forEach((key) => permissions.delete(key));
  return permissions;
}

/** Kept for route compatibility: a workspace must resolve before handlers run. */
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.companyId) {
    return next(forbidden('No local workspace found. Run "npm run db:seed" to create one.'));
  }
  return next();
}

export function requirePermission(...keys: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(requireAuth(req, _res, next));
    if (req.user.isSuperAdmin) return next();
    const perms = req.permissions ?? new Set<string>();
    if (keys.some((key) => perms.has(key))) return next();
    return next(forbidden(`This workflow needs the "${keys[0]}" capability. Switch the role preview to one that has it.`));
  };
}

export function hasPermission(req: Request, key: string): boolean {
  if (req.user?.isSuperAdmin) return true;
  return req.permissions?.has(key) ?? false;
}

export function isClientUser(req: Request): boolean {
  return (req.demoRole ?? '') === 'client';
}

export function isRestrictedFieldRole(req: Request): boolean {
  return ['client', 'contractor'].includes(req.demoRole ?? '');
}

/**
 * Project access. Internal staff may open any project in the workspace;
 * client and contractor previews only see projects they are assigned to.
 */
export async function assertProjectAccess(req: Request, projectId: string): Promise<void> {
  if (!req.companyId) throw forbidden('No local workspace is available.');
  const { rows } = await db.query<{ id: string; company_id: string }>(
    'SELECT id, company_id FROM projects WHERE id = $1 AND deleted_at IS NULL',
    [projectId],
  );
  const project = rows[0];
  if (!project || project.company_id !== req.companyId) {
    throw forbidden('This project is not available in your workspace.');
  }
  if (req.user?.isSuperAdmin) return;

  const restricted = isRestrictedFieldRole(req);
  if (!restricted) {
    if (!req.permissions?.has('projects.view') && !req.permissions?.has('client.view')) {
      throw forbidden();
    }
    return;
  }

  const member = await db.query(
    'SELECT 1 FROM project_memberships WHERE project_id = $1 AND user_id = $2',
    [projectId, req.user!.id],
  );
  const portal = await db.query(
    'SELECT 1 FROM client_portal_access WHERE project_id = $1 AND user_id = $2',
    [projectId, req.user!.id],
  );
  if (!member.rows.length && !portal.rows.length) {
    throw forbidden('This project is not assigned to the previewed client role.');
  }
}

/** Project ids a restricted preview role may access, used to scope list queries. */
export async function accessibleProjectIds(req: Request): Promise<string[] | null> {
  if (!req.companyId) return [];
  if (req.user?.isSuperAdmin) return null;
  if (!isRestrictedFieldRole(req)) return null;
  const { rows } = await db.query<{ project_id: string }>(
    `SELECT project_id FROM project_memberships WHERE user_id = $1
     UNION SELECT project_id FROM client_portal_access WHERE user_id = $1`,
    [req.user!.id],
  );
  return rows.map((r) => r.project_id);
}

export function originGuard(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.header('origin');
  if (!origin) return next();
  const allowed = new Set(
    [env.appOrigin, `http://localhost:${env.port}`, `http://127.0.0.1:${env.port}`].filter(Boolean),
  );
  if (env.nodeEnv !== 'production') {
    allowed.add('http://localhost:5173');
    allowed.add('http://127.0.0.1:5173');
  }
  if (!allowed.has(origin.replace(/\/$/, ''))) {
    res.status(403).json({ error: { code: 'bad_origin', message: 'Request origin is not allowed.' } });
    return;
  }
  return next();
}

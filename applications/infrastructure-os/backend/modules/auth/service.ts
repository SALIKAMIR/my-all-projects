import { db, withTransaction, type SqlClient } from '../../db/client.js';
import { env } from '../../config/env.js';
import { hashPassword, randomToken, sha256, uuid } from '../../lib/crypto.js';
import { conflict, badRequest } from '../../lib/errors.js';
import { presetPermissions, ROLE_PRESETS } from '../../lib/permissions.js';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validatePassword(password: string): void {
  if (password.length < 10) throw badRequest('Password must be at least 10 characters long', [
    { path: 'password', message: 'Use at least 10 characters' },
  ]);
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw badRequest('Password must include at least one letter and one number', [
      { path: 'password', message: 'Include a letter and a number' },
    ]);
  }
}

/** Creates the standard configurable role set for a new company workspace. */
export async function createDefaultRoles(companyId: string, tx: SqlClient = db): Promise<Record<string, string>> {
  const roleIds: Record<string, string> = {};
  for (const preset of ROLE_PRESETS) {
    const id = uuid();
    roleIds[preset.key] = id;
    await tx.query(
      `INSERT INTO roles (id, company_id, key, name, description, is_system)
       VALUES ($1, $2, $3, $4, $5, true)`,
      [id, companyId, preset.key, preset.name, preset.description],
    );
    const permissions = presetPermissions(preset.key);
    for (const permission of permissions) {
      await tx.query(
        'INSERT INTO role_permissions (role_id, permission_key) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [id, permission],
      );
    }
  }
  return roleIds;
}

export interface CreateWorkspaceInput {
  userId: string;
  companyName: string;
  isSample?: boolean;
  currency?: string;
}

export async function createCompanyWorkspace(input: CreateWorkspaceInput) {
  return withTransaction(async (tx) => {
    const companyId = uuid();
    await tx.query(
      `INSERT INTO companies (id, name, currency, is_sample) VALUES ($1, $2, $3, $4)`,
      [companyId, input.companyName.trim(), input.currency ?? 'INR', Boolean(input.isSample)],
    );
    const roleIds = await createDefaultRoles(companyId, tx);
    await tx.query(
      `INSERT INTO company_memberships (id, company_id, user_id, role_id, title, status)
       VALUES ($1, $2, $3, $4, $5, 'active')`,
      [uuid(), companyId, input.userId, roleIds.company_owner, 'Company Owner'],
    );
    return { companyId, roleIds };
  });
}

export interface SessionResult {
  token: string;
  csrfToken: string;
  expiresAt: Date;
  sessionId: string;
}

export async function createSession(
  userId: string,
  companyId: string | null,
  meta: { ip?: string; userAgent?: string },
): Promise<SessionResult> {
  const token = randomToken(32);
  const csrfToken = randomToken(24);
  const sessionId = uuid();
  const expiresAt = new Date(Date.now() + env.sessionTtlHours * 3600 * 1000);
  await db.query(
    `INSERT INTO sessions (id, user_id, token_hash, active_company_id, ip, user_agent, csrf_token, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      sessionId,
      userId,
      sha256(token),
      companyId,
      meta.ip ?? null,
      meta.userAgent ?? null,
      csrfToken,
      expiresAt.toISOString(),
    ],
  );
  await db.query('UPDATE users SET last_login_at = now() WHERE id = $1', [userId]);
  return { token, csrfToken, expiresAt, sessionId };
}

export async function revokeSession(sessionId: string): Promise<void> {
  await db.query('UPDATE sessions SET revoked_at = now() WHERE id = $1', [sessionId]);
}

export async function findUserByEmail(email: string) {
  const { rows } = await db.query<{
    id: string;
    email: string;
    password_hash: string;
    full_name: string;
    is_active: boolean;
    is_super_admin: boolean;
  }>(
    `SELECT id, email, password_hash, full_name, is_active, is_super_admin
       FROM users WHERE lower(email) = lower($1) AND deleted_at IS NULL`,
    [email],
  );
  return rows[0] ?? null;
}

export async function findInvitation(token: string) {
  const { rows } = await db.query<{
    id: string;
    company_id: string;
    email: string;
    role_id: string | null;
    status: string;
    expires_at: string;
    company_name: string;
  }>(
    `SELECT i.id, i.company_id, i.email, i.role_id, i.status, i.expires_at, c.name AS company_name
       FROM invitations i JOIN companies c ON c.id = i.company_id
      WHERE i.token_hash = $1`,
    [sha256(token)],
  );
  return rows[0] ?? null;
}

export async function acceptInvitationForUser(invitationId: string, userId: string): Promise<string> {
  return withTransaction(async (tx) => {
    const invite = await tx.query<{ company_id: string; role_id: string | null; status: string; expires_at: string }>(
      'SELECT company_id, role_id, status, expires_at FROM invitations WHERE id = $1',
      [invitationId],
    );
    const row = invite.rows[0];
    if (!row || row.status !== 'pending') throw conflict('This invitation is no longer valid');
    if (new Date(row.expires_at) < new Date()) throw badRequest('This invitation has expired');

    const existing = await tx.query(
      'SELECT id FROM company_memberships WHERE company_id = $1 AND user_id = $2',
      [row.company_id, userId],
    );
    if (!existing.rows.length) {
      await tx.query(
        `INSERT INTO company_memberships (id, company_id, user_id, role_id, status)
         VALUES ($1, $2, $3, $4, 'active')`,
        [uuid(), row.company_id, userId, row.role_id],
      );
    }
    await tx.query(
      "UPDATE invitations SET status = 'accepted', accepted_at = now() WHERE id = $1",
      [invitationId],
    );
    return row.company_id;
  });
}

export async function registerUser(input: {
  email: string;
  password: string;
  fullName: string;
  companyName?: string;
  jobTitle?: string;
}) {
  const email = normalizeEmail(input.email);
  validatePassword(input.password);
  const existing = await findUserByEmail(email);
  if (existing) throw conflict('An account with this email already exists');

  const userId = uuid();
  await db.query(
    `INSERT INTO users (id, email, password_hash, full_name, job_title)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, email, hashPassword(input.password), input.fullName.trim(), input.jobTitle ?? null],
  );

  const workspace = await createCompanyWorkspace({
    userId,
    companyName: input.companyName?.trim() || `${input.fullName.split(' ')[0] || 'New'} Workspace`,
  });

  return { userId, companyId: workspace.companyId };
}

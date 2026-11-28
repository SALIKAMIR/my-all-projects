import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { getDb } from '@esenziat/db';
import { DEFAULT_SESSION_MAX_AGE_SECONDS } from '@esenziat/config';

/**
 * Server-side session storage.
 *
 * The raw token exists only in the browser's HttpOnly cookie. The database stores a
 * SHA-256 hash, so a database read cannot be replayed as a session.
 */
export const SESSION_TTL_SECONDS = DEFAULT_SESSION_MAX_AGE_SECONDS;

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export interface SessionUser {
  id: string;
  tenantId: string;
  organizationId: string;
  branchId: string | null;
  email: string;
  fullName: string | null;
  roleSlug: string;
  status: string;
}

export interface SessionContext {
  sessionId: string;
  user: SessionUser;
}

export interface CreateSessionInput {
  userId: string;
  ip?: string | null;
  userAgent?: string | null;
  ttlSeconds?: number;
}

export async function createSession(input: CreateSessionInput): Promise<{ token: string; expiresAt: Date }> {
  const db = getDb();
  const token = generateSessionToken();
  const ttlSeconds = input.ttlSeconds ?? SESSION_TTL_SECONDS;
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

  await db
    .insertInto('user_sessions')
    .values({
      id: randomUUID(),
      user_id: input.userId,
      token_hash: hashSessionToken(token),
      created_at: new Date(),
      expires_at: expiresAt,
      last_seen_at: new Date(),
      revoked_at: null,
      ip: input.ip ? input.ip.slice(0, 64) : null,
      user_agent: input.userAgent ? input.userAgent.slice(0, 512) : null,
    })
    .execute();

  return { token, expiresAt };
}

/**
 * Validates a session token and returns its user. Expired, revoked and inactive-user
 * sessions are rejected. Expired rows are deleted opportunistically.
 */
export async function validateSessionToken(token: string): Promise<SessionContext | null> {
  if (!token || token.length < 20 || token.length > 512) return null;

  const db = getDb();
  const tokenHash = hashSessionToken(token);
  const now = new Date();

  const row = await db
    .selectFrom('user_sessions as s')
    .innerJoin('users as u', 'u.id', 's.user_id')
    .select([
      's.id as session_id',
      's.expires_at as expires_at',
      'u.id as user_id',
      'u.tenant_id as tenant_id',
      'u.organization_id as organization_id',
      'u.branch_id as branch_id',
      'u.email as email',
      'u.full_name as full_name',
      'u.role as role',
      'u.status as status',
      'u.deleted_at as deleted_at',
    ])
    .where('s.token_hash', '=', tokenHash)
    .where('s.revoked_at', 'is', null)
    .executeTakeFirst();

  if (!row) return null;

  const expiresAt = new Date(row.expires_at as string | Date);
  if (!Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() <= now.getTime()) {
    await db.deleteFrom('user_sessions').where('token_hash', '=', tokenHash).execute();
    return null;
  }

  if (row.deleted_at || row.status !== 'active') return null;

  await db
    .updateTable('user_sessions')
    .set({ last_seen_at: now })
    .where('id', '=', row.session_id as string)
    .execute();

  return {
    sessionId: row.session_id as string,
    user: {
      id: row.user_id as string,
      tenantId: row.tenant_id as string,
      organizationId: row.organization_id as string,
      branchId: (row.branch_id as string | null) ?? null,
      email: row.email as string,
      fullName: (row.full_name as string | null) ?? null,
      roleSlug: row.role as string,
      status: row.status as string,
    },
  };
}

export async function revokeSessionByToken(token: string): Promise<boolean> {
  if (!token) return false;
  const db = getDb();
  const result = await db
    .updateTable('user_sessions')
    .set({ revoked_at: new Date() })
    .where('token_hash', '=', hashSessionToken(token))
    .where('revoked_at', 'is', null)
    .executeTakeFirst();
  return Number(result.numUpdatedRows ?? 0) > 0;
}

export async function revokeAllSessionsForUser(userId: string, exceptSessionId?: string): Promise<void> {
  const db = getDb();
  let query = db
    .updateTable('user_sessions')
    .set({ revoked_at: new Date() })
    .where('user_id', '=', userId)
    .where('revoked_at', 'is', null);

  if (exceptSessionId) {
    query = query.where('id', '!=', exceptSessionId);
  }

  await query.execute();
}

export async function listSessionsForUser(userId: string): Promise<
  Array<{ id: string; createdAt: Date; lastSeenAt: Date | null; expiresAt: Date; ip: string | null; userAgent: string | null }>
> {
  const db = getDb();
  const rows = await db
    .selectFrom('user_sessions')
    .select(['id', 'created_at', 'last_seen_at', 'expires_at', 'ip', 'user_agent'])
    .where('user_id', '=', userId)
    .where('revoked_at', 'is', null)
    .where('expires_at', '>', new Date())
    .orderBy('created_at', 'desc')
    .execute();

  return rows.map((row) => ({
    id: row.id as string,
    createdAt: new Date(row.created_at as string | Date),
    lastSeenAt: row.last_seen_at ? new Date(row.last_seen_at as string | Date) : null,
    expiresAt: new Date(row.expires_at as string | Date),
    ip: (row.ip as string | null) ?? null,
    userAgent: (row.user_agent as string | null) ?? null,
  }));
}

export async function revokeSessionForUser(sessionId: string, userId: string): Promise<boolean> {
  const db = getDb();
  const result = await db
    .updateTable('user_sessions')
    .set({ revoked_at: new Date() })
    .where('id', '=', sessionId)
    .where('user_id', '=', userId)
    .where('revoked_at', 'is', null)
    .executeTakeFirst();
  return Number(result.numUpdatedRows ?? 0) > 0;
}

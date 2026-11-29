import crypto from 'node:crypto';
import { get, run } from '../db.js';
import { isAdminUser } from '../lib/access.js';

/**
 * Session boundary for the Inventory OS API.
 *
 * There is no implicit administrator. A request is authorized by a valid session
 * token, or — only outside production and only from the loopback interface — by an
 * explicit local development session that is reported as such in `/me`.
 */

const SESSION_TTL_DAYS = Number(process.env.INVENTORY_SESSION_TTL_DAYS) || 7;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

export const LOCAL_DEV_USER = {
  id: 0,
  username: 'local-dev',
  full_name: 'Local development session',
  email: 'local-dev@localhost',
  role: 'Local Developer',
  app_inventory_access: 1,
  app_hrm_access: 0,
  app_crm_access: 0,
  can_view_salary: 0,
  is_local_dev: true,
};

export function parseBearer(header) {
  if (!header || typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() || null;
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function sessionExpiry() {
  return new Date(Date.now() + SESSION_TTL_DAYS * 86_400_000).toISOString();
}

function isLoopback(address) {
  const value = String(address ?? '');
  return value === '::1' || value.startsWith('127.') || value === '::ffff:127.0.0.1';
}

export function localDevSessionEnabled(req) {
  if (IS_PRODUCTION) return false;
  if (process.env.ALLOW_LOCAL_DEV_SESSION === '0') return false;
  return isLoopback(req.socket?.remoteAddress);
}

export function cleanupExpiredSessions() {
  run('DELETE FROM user_sessions WHERE expires_at <= ?', new Date().toISOString());
}

export function resolveSession(token) {
  if (!token) return null;
  const hashed = hashToken(token);
  const session = get(
    'SELECT token, user_id, expires_at FROM user_sessions WHERE token = ?',
    hashed,
  );
  if (!session) return null;

  if (new Date(session.expires_at).getTime() <= Date.now()) {
    run('DELETE FROM user_sessions WHERE token = ?', hashed);
    return null;
  }

  return get(
    `SELECT id, username, full_name, email, role, employee_id,
            app_inventory_access, app_hrm_access, app_crm_access, can_view_salary, is_active
       FROM users WHERE id = ? AND is_active = 1`,
    session.user_id,
  );
}

/** Attaches `req.user` or rejects the request. */
export function requireSession(req, res, next) {
  const token = parseBearer(req.headers.authorization);
  const user = resolveSession(token);

  if (user) {
    req.user = user;
    req.sessionToken = token;
    return next();
  }

  if (localDevSessionEnabled(req)) {
    req.user = LOCAL_DEV_USER;
    req.localDevSession = true;
    return next();
  }

  return res.status(401).json({ error: 'Authentication required' });
}

/** Requires a specific permission flag on the authenticated user. */
export function requirePermission(flag) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (req.localDevSession) return next();
    if (!req.user[flag]) return res.status(403).json({ error: `Missing permission: ${flag}` });
    next();
  };
}

/** Requires the Inventory application entitlement. */
export function requireInventoryAccess(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (req.localDevSession) return next();
  if (!req.user.app_inventory_access) {
    return res.status(403).json({ error: 'Inventory access is not enabled for this account' });
  }
  next();
}

/** Requires an administrator role; local development keeps its explicit bypass. */
export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (req.localDevSession) return next();
  if (!isAdminUser(req.user)) {
    return res.status(403).json({ error: 'Administrator access is required' });
  }
  next();
}

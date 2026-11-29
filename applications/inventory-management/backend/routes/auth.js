import { Router } from 'express';
import crypto from 'node:crypto';
import { all, get, run } from '../db.js';
import { bad, num, nowSql, requireFields, str } from '../utils.js';
import {
  LOCAL_DEV_USER,
  cleanupExpiredSessions,
  createSessionToken,
  hashToken,
  localDevSessionEnabled,
  parseBearer,
  requireAdmin,
  requireSession,
  resolveSession,
  sessionExpiry,
} from '../middleware/auth.js';
import {
  ROLES,
  assertPasswordStrength,
  isAdminUser,
  normalizeRole,
} from '../lib/access.js';
import {
  clearLoginFailures,
  loginKey,
  loginRetrySeconds,
  recordLoginFailure,
} from '../lib/login-rate-limit.js';

export const authRouter = Router();

const SCRYPT_KEYLEN = 64;
const LEGACY_SALT = 'essenziat_salt';

/** scrypt with a per-password salt; the algorithm marker allows future upgrades. */
export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function legacySha256(password) {
  return crypto.createHash('sha256').update(String(password) + LEGACY_SALT).digest('hex');
}

export function isLegacyHash(stored) {
  return typeof stored === 'string' && !stored.startsWith('scrypt$');
}

function timingSafeMatch(a, b) {
  const left = Buffer.from(String(a), 'hex');
  const right = Buffer.from(String(b), 'hex');
  return left.length === right.length && left.length > 0 && crypto.timingSafeEqual(left, right);
}

export function verifyPassword(password, stored) {
  if (!stored) return false;
  if (!isLegacyHash(stored)) {
    const [, salt, digest] = stored.split('$');
    if (!salt || !digest) return false;
    return timingSafeMatch(crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString('hex'), digest);
  }
  return timingSafeMatch(legacySha256(password), stored);
}

const SAFE_USER_COLUMNS = `id, username, full_name, email, role, employee_id,
  app_inventory_access, app_hrm_access, app_crm_access, can_view_salary, is_active,
  created_at, updated_at`;

const ADMIN_ROLE_SQL = `lower(role) IN ('super administrator', 'administrator', 'admin', 'owner')`;

function activeAdminCount() {
  return get(`SELECT COUNT(*) AS count FROM users WHERE is_active = 1 AND ${ADMIN_ROLE_SQL}`)?.count || 0;
}

function findUser(id) {
  const user = get(`SELECT ${SAFE_USER_COLUMNS} FROM users WHERE id = ?`, id);
  if (!user) bad('User account not found');
  return user;
}

function assertAdminSafety(target, currentUserId, nextIsAdmin, nextIsActive) {
  if (!isAdminUser(target) || !target.is_active || (nextIsAdmin && nextIsActive)) return;
  if (target.id === currentUserId) {
    bad('You cannot remove your own administrator access');
  }
  if (activeAdminCount() <= 1) {
    bad('At least one active administrator is required');
  }
}

/**
 * Ensures an administrator exists without shipping a default credential.
 *
 * The password comes from INVENTORY_ADMIN_PASSWORD. When it is absent the account
 * is created with a generated secret that is never logged, so a fresh install is
 * locked until the operator sets the variable.
 */
export function ensureAdminAccount() {
  const configured = process.env.INVENTORY_ADMIN_PASSWORD?.trim();
  const existing = get('SELECT id, username, password_hash FROM users ORDER BY id ASC LIMIT 1');

  if (!existing) {
    if (!configured) {
      hashPassword(crypto.randomBytes(24).toString('base64url'));
    }
    run(
      `INSERT INTO users (username, password_hash, full_name, email, role, app_inventory_access, app_hrm_access, app_crm_access, can_view_salary)
       VALUES (?, ?, 'Super Administrator', ?, 'Super Administrator', 1, 1, 1, 1)`,
      str(process.env.INVENTORY_ADMIN_USERNAME, 'salikamir'),
      hashPassword(configured || crypto.randomBytes(24).toString('base64url')),
      str(process.env.INVENTORY_ADMIN_EMAIL, 'admin@essenziat.local'),
    );
    console.warn(
      configured
        ? '[auth] Administrator account created from INVENTORY_ADMIN_PASSWORD.'
        : '[auth] Administrator account created with a generated password. Set INVENTORY_ADMIN_PASSWORD and restart to choose it.',
    );
    return;
  }

  // Existing installs may still carry the legacy seeded credential. Rotate it.
  if (isLegacyHash(existing.password_hash) && verifyPassword('admin123', existing.password_hash)) {
    const replacement = configured || crypto.randomBytes(24).toString('base64url');
    run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', hashPassword(replacement), nowSql(), existing.id);
    console.warn(
      configured
        ? '[auth] Rotated the seeded administrator password from the legacy default.'
        : '[auth] Rotated the seeded administrator password to a generated value. Set INVENTORY_ADMIN_PASSWORD and restart to choose it.',
    );
  }
}

authRouter.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) bad('Username and password are required');

  const key = loginKey(req, username);
  const retryAfter = loginRetrySeconds(key);
  if (retryAfter > 0) {
    return res
      .status(429)
      .set('Retry-After', String(retryAfter))
      .json({ error: `Too many sign-in attempts. Try again in ${retryAfter} seconds.`, retry_after_seconds: retryAfter });
  }

  cleanupExpiredSessions();
  const user = get(
    'SELECT * FROM users WHERE (username = ? OR email = ?) AND is_active = 1',
    str(username),
    str(username),
  );

  // Constant response for unknown user and wrong password.
  if (!user || !verifyPassword(password, user.password_hash)) {
    recordLoginFailure(key);
    bad('Invalid username or password');
  }

  clearLoginFailures(key);

  if (isLegacyHash(user.password_hash)) {
    run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', hashPassword(password), nowSql(), user.id);
  }

  const token = createSessionToken();
  run(
    'INSERT INTO user_sessions (token, user_id, expires_at) VALUES (?, ?, ?)',
    hashToken(token),
    user.id,
    sessionExpiry(),
  );

  res.json({ token, user: get(`SELECT ${SAFE_USER_COLUMNS} FROM users WHERE id = ?`, user.id) });
});

authRouter.post('/logout', (req, res) => {
  const token = parseBearer(req.headers.authorization);
  if (token) run('DELETE FROM user_sessions WHERE token = ?', hashToken(token));
  res.json({ ok: true });
});

/** Reports the caller's identity. Never falls back to an administrator. */
authRouter.get('/me', (req, res) => {
  const user = resolveSession(parseBearer(req.headers.authorization));
  if (user) return res.json({ user, session: 'authenticated' });

  if (localDevSessionEnabled(req)) {
    return res.json({ user: LOCAL_DEV_USER, session: 'local-development' });
  }

  return res.status(401).json({ error: 'Authentication required' });
});

authRouter.post('/change-password', requireSession, (req, res) => {
  if (req.localDevSession) bad('Password changes are unavailable for the local development session');
  const b = req.body || {};
  const currentPassword = str(b.current_password);
  const newPassword = assertPasswordStrength(b.new_password);
  const stored = get('SELECT password_hash FROM users WHERE id = ?', req.user.id);
  if (!stored || !verifyPassword(currentPassword, stored.password_hash)) {
    bad('Current password is incorrect');
  }
  if (currentPassword === newPassword) bad('New password must be different from the current password');

  run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', hashPassword(newPassword), nowSql(), req.user.id);
  if (req.sessionToken) {
    run('DELETE FROM user_sessions WHERE user_id = ? AND token <> ?', req.user.id, hashToken(req.sessionToken));
  }
  res.json({ ok: true, message: 'Password updated. Other sessions were signed out.' });
});

authRouter.post('/logout-all', requireSession, (req, res) => {
  if (req.localDevSession) return res.json({ ok: true });
  run('DELETE FROM user_sessions WHERE user_id = ?', req.user.id);
  res.json({ ok: true, message: 'All sessions have been revoked' });
});

authRouter.get('/roles', requireSession, requireAdmin, (_req, res) => {
  res.json({ items: ROLES });
});

authRouter.get('/users', requireSession, requireAdmin, (_req, res) => {
  const items = all(`SELECT ${SAFE_USER_COLUMNS} FROM users ORDER BY id ASC`);
  res.json({ items });
});

authRouter.post('/users', requireSession, requireAdmin, (req, res) => {
  const b = req.body || {};
  requireFields(b, ['username', 'email', 'full_name']);
  const username = str(b.username).toLowerCase();
  const email = str(b.email).toLowerCase();
  if (get('SELECT id FROM users WHERE username = ?', username)) bad('Username already taken');
  if (get('SELECT id FROM users WHERE lower(email) = ?', email)) bad('Email already registered');

  const initialPassword = assertPasswordStrength(b.password);
  const role = normalizeRole(b.role);

  const result = run(
    `INSERT INTO users (username, password_hash, full_name, email, role, employee_id, app_inventory_access, app_hrm_access, app_crm_access, can_view_salary)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    username,
    hashPassword(initialPassword),
    str(b.full_name),
    email,
    role,
    b.employee_id ? num(b.employee_id) : null,
    b.app_inventory_access ? 1 : 0,
    b.app_hrm_access ? 1 : 0,
    b.app_crm_access ? 1 : 0,
    b.can_view_salary ? 1 : 0,
  );

  res.status(201).json(get(`SELECT ${SAFE_USER_COLUMNS} FROM users WHERE id = ?`, result.lastId));
});

authRouter.put('/users/:id/permissions', requireSession, requireAdmin, (req, res) => {
  const id = num(req.params.id);
  const target = findUser(id);
  const b = req.body || {};
  const role = b.role === undefined ? target.role : normalizeRole(b.role);
  const flag = (key) => (b[key] === undefined ? target[key] : b[key] ? 1 : 0);
  const inventoryAccess = flag('app_inventory_access');

  if (id === req.user.id && !inventoryAccess) {
    bad('You cannot remove your own inventory access');
  }
  assertAdminSafety(target, req.user.id, isAdminUser({ role }), target.is_active);

  run(
    `UPDATE users SET
      app_inventory_access = ?,
      app_hrm_access = ?,
      app_crm_access = ?,
      can_view_salary = ?,
      role = ?,
      employee_id = ?,
      updated_at = ?
     WHERE id = ?`,
    inventoryAccess,
    flag('app_hrm_access'),
    flag('app_crm_access'),
    flag('can_view_salary'),
    role,
    b.employee_id === undefined ? target.employee_id : b.employee_id ? num(b.employee_id) : null,
    nowSql(),
    id,
  );

  res.json({ ok: true, message: 'Permissions updated' });
});

authRouter.patch('/users/:id/status', requireSession, requireAdmin, (req, res) => {
  const id = num(req.params.id);
  const target = findUser(id);
  const isActive = Boolean(req.body?.is_active);
  if (id === req.user.id && !isActive) bad('You cannot deactivate your own account');
  assertAdminSafety(target, req.user.id, isAdminUser(target), isActive);

  run('UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?', isActive ? 1 : 0, nowSql(), id);
  if (!isActive) run('DELETE FROM user_sessions WHERE user_id = ?', id);
  res.json({ ok: true, message: isActive ? 'Account reactivated' : 'Account deactivated and signed out' });
});

authRouter.post('/users/:id/revoke-sessions', requireSession, requireAdmin, (req, res) => {
  const target = findUser(num(req.params.id));
  run('DELETE FROM user_sessions WHERE user_id = ?', target.id);
  res.json({ ok: true, message: 'All sessions for this account were revoked' });
});

authRouter.post('/users/:id/reset-password', requireSession, requireAdmin, (req, res) => {
  const target = findUser(num(req.params.id));
  const newPassword = assertPasswordStrength(req.body?.password);
  run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', hashPassword(newPassword), nowSql(), target.id);
  run('DELETE FROM user_sessions WHERE user_id = ?', target.id);
  res.json({ ok: true, message: 'Password reset and all sessions revoked' });
});

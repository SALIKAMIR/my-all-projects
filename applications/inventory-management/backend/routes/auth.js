import { Router } from 'express';
import crypto from 'node:crypto';
import { all, get, run } from '../db.js';
import { bad, num, nowSql, requireFields, str } from '../utils.js';
import {
  LOCAL_DEV_USER,
  createSessionToken,
  hashToken,
  localDevSessionEnabled,
  parseBearer,
  requireSession,
  resolveSession,
  sessionExpiry,
} from '../middleware/auth.js';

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
  app_inventory_access, app_hrm_access, app_crm_access, can_view_salary, is_active`;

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
      str(process.env.INVENTORY_ADMIN_USERNAME, 'admin'),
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

  const user = get(
    'SELECT * FROM users WHERE (username = ? OR email = ?) AND is_active = 1',
    str(username),
    str(username),
  );

  // Constant response for unknown user and wrong password.
  if (!user || !verifyPassword(password, user.password_hash)) {
    bad('Invalid username or password');
  }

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

authRouter.get('/users', requireSession, (_req, res) => {
  const items = all(`SELECT ${SAFE_USER_COLUMNS} FROM users ORDER BY id ASC`);
  res.json({ items });
});

authRouter.post('/users', requireSession, (req, res) => {
  const b = req.body || {};
  requireFields(b, ['username', 'email', 'full_name']);
  const username = str(b.username).toLowerCase();
  if (get('SELECT id FROM users WHERE username = ?', username)) bad('Username already taken');

  const initialPassword = str(b.password);
  if (!initialPassword) bad('A password is required for a new user');

  const result = run(
    `INSERT INTO users (username, password_hash, full_name, email, role, employee_id, app_inventory_access, app_hrm_access, app_crm_access, can_view_salary)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    username,
    hashPassword(initialPassword),
    str(b.full_name),
    str(b.email),
    str(b.role, 'staff'),
    b.employee_id ? num(b.employee_id) : null,
    b.app_inventory_access ? 1 : 0,
    b.app_hrm_access ? 1 : 0,
    b.app_crm_access ? 1 : 0,
    b.can_view_salary ? 1 : 0,
  );

  res.status(201).json(get(`SELECT ${SAFE_USER_COLUMNS} FROM users WHERE id = ?`, result.lastId));
});

authRouter.put('/users/:id/permissions', requireSession, (req, res) => {
  const id = num(req.params.id);
  const b = req.body || {};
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
    b.app_inventory_access ? 1 : 0,
    b.app_hrm_access ? 1 : 0,
    b.app_crm_access ? 1 : 0,
    b.can_view_salary ? 1 : 0,
    str(b.role, 'staff'),
    b.employee_id ? num(b.employee_id) : null,
    nowSql(),
    id,
  );

  res.json({ ok: true, message: 'Permissions updated' });
});

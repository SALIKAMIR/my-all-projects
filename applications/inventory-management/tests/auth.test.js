import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { get, migrate, run } from '../backend/db.js';
import { authRouter, ensureAdminAccount } from '../backend/routes/auth.js';
import { settingsRouter } from '../backend/routes/settings.js';
import {
  hashToken,
  requireInventoryAccess,
  requireSession,
} from '../backend/middleware/auth.js';

console.log('--- Starting authentication & access control suite ---');

migrate();
process.env.ALLOW_LOCAL_DEV_SESSION = '0';
process.env.INVENTORY_ADMIN_PASSWORD = 'AdminPass12345!';
process.env.INVENTORY_ADMIN_USERNAME = 'admin';
ensureAdminAccount();

const app = express();
app.use(express.json());
app.use('/api/auth', authRouter);
app.use('/api', requireSession, requireInventoryAccess);
app.get('/api/protected', (_req, res) => res.json({ ok: true }));
app.use('/api/settings', settingsRouter);
app.use((err, _req, res, _next) => {
  res.status(err.status || 500).json({ error: err.message || 'Unexpected error' });
});

const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}/api`;

async function request(method, path, body, token) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  return { status: response.status, data };
}

const suffix = Date.now().toString(36);
const operatorUsername = `operator-${suffix}`;
const noInventoryUsername = `crm-only-${suffix}`;
const operatorPassword = 'OperatorPass123!';
const changedPassword = 'OperatorPass456!';

try {
  assert.equal((await request('GET', '/protected')).status, 401, 'anonymous business access is rejected');

  const adminLogin = await request('POST', '/auth/login', { username: 'admin', password: 'AdminPass12345!' });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.token;
  assert.equal(adminLogin.data.user.role, 'Super Administrator');

  const roles = await request('GET', '/auth/roles', undefined, adminToken);
  assert.equal(roles.status, 200);
  assert(roles.data.items.includes('Operator'));

  const created = await request('POST', '/auth/users', {
    username: operatorUsername,
    full_name: 'Access Test Operator',
    email: `${operatorUsername}@example.invalid`,
    password: operatorPassword,
    role: 'Operator',
    app_inventory_access: 1,
    app_hrm_access: 0,
    app_crm_access: 0,
  }, adminToken);
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.role, 'Operator');

  const weakPassword = await request('POST', '/auth/users', {
    username: `weak-${suffix}`,
    full_name: 'Weak Password',
    email: `weak-${suffix}@example.invalid`,
    password: 'password123',
    role: 'Operator',
    app_inventory_access: 1,
  }, adminToken);
  assert.equal(weakPassword.status, 400, 'short default-style passwords are rejected');

  const invalidRole = await request('POST', '/auth/users', {
    username: `role-${suffix}`,
    full_name: 'Invalid Role',
    email: `role-${suffix}@example.invalid`,
    password: operatorPassword,
    role: 'Superuser',
    app_inventory_access: 1,
  }, adminToken);
  assert.equal(invalidRole.status, 400, 'arbitrary roles are rejected');

  const operatorLogin = await request('POST', '/auth/login', { username: operatorUsername, password: operatorPassword });
  assert.equal(operatorLogin.status, 200);
  let operatorToken = operatorLogin.data.token;

  assert.equal((await request('GET', '/protected', undefined, operatorToken)).status, 200);
  assert.equal((await request('GET', '/auth/users', undefined, operatorToken)).status, 403, 'operators cannot list users');
  assert.equal((await request('PUT', '/settings', { company_name: 'Hijacked' }, operatorToken)).status, 403, 'operators cannot change settings');
  assert.equal((await request('POST', '/auth/users', {
    username: `hijack-${suffix}`,
    full_name: 'Hijack',
    email: `hijack-${suffix}@example.invalid`,
    password: operatorPassword,
    role: 'Administrator',
    app_inventory_access: 1,
  }, operatorToken)).status, 403, 'operators cannot create administrators');

  const noInventory = await request('POST', '/auth/users', {
    username: noInventoryUsername,
    full_name: 'CRM Only',
    email: `${noInventoryUsername}@example.invalid`,
    password: operatorPassword,
    role: 'Operator',
    app_inventory_access: 0,
    app_crm_access: 1,
  }, adminToken);
  assert.equal(noInventory.status, 201);
  const noInventoryLogin = await request('POST', '/auth/login', { username: noInventoryUsername, password: operatorPassword });
  assert.equal(noInventoryLogin.status, 200);
  assert.equal((await request('GET', '/protected', undefined, noInventoryLogin.data.token)).status, 403, 'inventory entitlement is enforced');

  const selfDemotion = await request('PUT', `/auth/users/${adminLogin.data.user.id}/permissions`, {
    role: 'Operator',
    app_inventory_access: 1,
  }, adminToken);
  assert.equal(selfDemotion.status, 400, 'an administrator cannot remove their own admin role');

  assert.equal((await request('PATCH', `/auth/users/${adminLogin.data.user.id}/status`, { is_active: false }, adminToken)).status, 400);

  const deactivate = await request('PATCH', `/auth/users/${created.data.id}/status`, { is_active: false }, adminToken);
  assert.equal(deactivate.status, 200);
  assert.equal((await request('GET', '/protected', undefined, operatorToken)).status, 401, 'deactivation revokes existing sessions');
  assert.equal((await request('POST', '/auth/login', { username: operatorUsername, password: operatorPassword })).status, 400);

  assert.equal((await request('PATCH', `/auth/users/${created.data.id}/status`, { is_active: true }, adminToken)).status, 200);
  const relogin = await request('POST', '/auth/login', { username: operatorUsername, password: operatorPassword });
  assert.equal(relogin.status, 200);
  operatorToken = relogin.data.token;

  const revoke = await request('POST', `/auth/users/${created.data.id}/revoke-sessions`, undefined, adminToken);
  assert.equal(revoke.status, 200);
  assert.equal((await request('GET', '/protected', undefined, operatorToken)).status, 401, 'revoked sessions stop working');

  const passwordLogin = await request('POST', '/auth/login', { username: operatorUsername, password: operatorPassword });
  assert.equal(passwordLogin.status, 200);
  const change = await request('POST', '/auth/change-password', {
    current_password: operatorPassword,
    new_password: changedPassword,
  }, passwordLogin.data.token);
  assert.equal(change.status, 200);
  assert.equal((await request('GET', '/protected', undefined, passwordLogin.data.token)).status, 200, 'current session survives a password change');
  assert.equal((await request('POST', '/auth/login', { username: operatorUsername, password: operatorPassword })).status, 400);
  assert.equal((await request('POST', '/auth/login', { username: operatorUsername, password: changedPassword })).status, 200);

  const reset = await request('POST', `/auth/users/${created.data.id}/reset-password`, { password: operatorPassword }, adminToken);
  assert.equal(reset.status, 200);
  assert.equal((await request('POST', '/auth/login', { username: operatorUsername, password: operatorPassword })).status, 200, 'admin reset replaces the password');

  const expiredToken = `expired-${suffix}`;
  run(
    'INSERT INTO user_sessions (token, user_id, expires_at) VALUES (?, ?, ?)',
    hashToken(expiredToken),
    created.data.id,
    new Date(Date.now() - 60_000).toISOString(),
  );
  assert.equal((await request('GET', '/auth/me', undefined, expiredToken)).status, 401);
  assert.equal(get('SELECT id FROM user_sessions WHERE token = ?', hashToken(expiredToken)), undefined, 'expired session row is deleted');

  for (let i = 0; i < 5; i += 1) {
    const failed = await request('POST', '/auth/login', { username: operatorUsername, password: 'WrongPassword123!' });
    assert.equal(failed.status, 400);
  }
  const throttled = await request('POST', '/auth/login', { username: operatorUsername, password: operatorPassword });
  assert.equal(throttled.status, 429, 'repeated failures lock the username/IP pair');
  assert(throttled.data.retry_after_seconds > 0);

  console.log('✓ Admin-only routes, role validation, entitlement gate and session controls verified');
  console.log('=== AUTHENTICATION & ACCESS CONTROL SUITE PASSED ===');
} finally {
  server.close();
}

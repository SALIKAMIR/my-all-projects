/**
 * Production-mode authentication E2E against the real PostgreSQL engine.
 *
 * The suite boots the real Express app (production env, no dev bypass) on an ephemeral
 * port and talks to it over HTTP with a real session cookie. It requires the isolated
 * test database to be migrated:
 *
 *   ESENZIAT_DATABASE_URL=postgres://postgres@127.0.0.1:55432/esenziat_auth_test \
 *     node bin/db-migrate.js    (from packages/db)
 */
process.env.NODE_ENV = 'production';
process.env.ESENZIAT_ENV = 'production';
process.env.ESENZIAT_DEV_SESSION_BYPASS = '0';
process.env.ESENZIAT_DATABASE_URL =
  process.env.ESENZIAT_TEST_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:55432/esenziat_auth_test';
process.env.ESENZIAT_DATABASE_LOG_QUERIES = '0';
process.env.ESENZIAT_LOGIN_RATE_LIMIT_MAX = '100';
process.env.ESENZIAT_AUTH_SECRET = 'integration-test-auth-secret-0123456789abcdef';
process.env.ESENZIAT_API_KEY = 'integration-test-api-key';
process.env.ESENZIAT_WEBHOOK_SIGNING_SECRET = 'integration-test-webhook-secret';
process.env.ESENZIAT_RAZORPAY_KEY_SECRET = 'integration-test-razorpay-secret';
process.env.ESENZIAT_RAZORPAY_WEBHOOK_SECRET = 'integration-test-razorpay-webhook-secret';

import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';

const { createApp, errorHandler } = await import('../src/app.js');
const { createV1Router } = await import('../src/router/index.js');
const { healthRouter } = await import('../src/health.js');
const { getDb, shutdownDb } = await import('@esenziat/db');
const { hashPassword } = await import('../src/auth/password.js');
const { hashSessionToken } = await import('../src/auth/session.js');

const PASSWORD = 'StrongPassw0rd!2026';
const runId = randomUUID().slice(0, 8);

interface CallOptions {
  method?: string;
  body?: unknown;
  cookie?: string | null;
  origin?: string;
  headers?: Record<string, string>;
}

let server: Server;
let origin = '';
let db: Awaited<ReturnType<typeof getDb>>;

const ids = {
  tenant: randomUUID(),
  organization: randomUUID(),
  branch: randomUUID(),
  otherTenant: randomUUID(),
  otherOrganization: randomUUID(),
  owner: randomUUID(),
  cashier: randomUUID(),
  kitchen: randomUUID(),
  otherOwner: randomUUID(),
};

function cookieFrom(response: Response): string | null {
  const cookies = response.headers.getSetCookie();
  const session = cookies.find((cookie) => cookie.startsWith('esz_rest_sid='));
  if (!session) return null;
  return session.split(';')[0];
}

async function call(path: string, options: CallOptions = {}) {
  const headers: Record<string, string> = {
    Origin: options.origin ?? origin,
    ...(options.headers ?? {}),
  };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.cookie) headers.Cookie = options.cookie;

  const response = await fetch(`${origin}/api/v1${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  let json: any = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
  }

  return { response, json, cookie: cookieFrom(response) };
}

async function login(email: string, password = PASSWORD) {
  return call('/auth/login', { method: 'POST', body: { email, password } });
}

async function seedSession(userId: string, ttlMs = 60 * 60 * 1000) {
  const token = randomBytes(32).toString('base64url');
  await db
    .insertInto('user_sessions')
    .values({
      id: randomUUID(),
      user_id: userId,
      token_hash: hashSessionToken(token),
      created_at: new Date(),
      expires_at: new Date(Date.now() + ttlMs),
      last_seen_at: new Date(),
      revoked_at: null,
      ip: '127.0.0.1',
      user_agent: 'integration-test',
    })
    .execute();
  return token;
}

before(async () => {
  db = getDb();
  const now = new Date();
  const passwordHash = await hashPassword(PASSWORD);

  await db
    .insertInto('platform_tenants')
    .values([
      { id: ids.tenant, slug: `it-tenant-${runId}`, name: 'Integration Tenant', status: 'active', settings: null, created_at: now, updated_at: now, deleted_at: null },
      { id: ids.otherTenant, slug: `it-tenant-other-${runId}`, name: 'Other Tenant', status: 'active', settings: null, created_at: now, updated_at: now, deleted_at: null },
    ])
    .execute();

  await db
    .insertInto('organizations')
    .values([
      { id: ids.organization, tenant_id: ids.tenant, slug: `it-org-${runId}`, name: `Integration Org ${runId}`, status: 'active', settings: null, created_at: now, updated_at: now, deleted_at: null },
      { id: ids.otherOrganization, tenant_id: ids.otherTenant, slug: `it-org-other-${runId}`, name: `Other Org ${runId}`, status: 'active', settings: null, created_at: now, updated_at: now, deleted_at: null },
    ])
    .execute();

  await db
    .insertInto('branches')
    .values({
      id: ids.branch,
      tenant_id: ids.tenant,
      organization_id: ids.organization,
      slug: `it-branch-${runId}`,
      name: 'Main Branch',
      status: 'active',
      settings: null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    })
    .execute();

  const user = (id: string, tenant: string, organization: string, role: string, email: string, fullName: string) => ({
    id,
    tenant_id: tenant,
    organization_id: organization,
    branch_id: null as string | null,
    email,
    password_hash: passwordHash,
    full_name: fullName,
    phone: null,
    role,
    status: 'active',
    last_login_at: null,
    settings: null,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  });

  await db
    .insertInto('users')
    .values([
      user(ids.owner, ids.tenant, ids.organization, 'organization_owner', `owner-${runId}@example.test`, 'Integration Owner'),
      user(ids.cashier, ids.tenant, ids.organization, 'cashier', `cashier-${runId}@example.test`, 'Integration Cashier'),
      user(ids.kitchen, ids.tenant, ids.organization, 'kitchen_staff', `kitchen-${runId}@example.test`, 'Integration Kitchen'),
      user(ids.otherOwner, ids.otherTenant, ids.otherOrganization, 'organization_owner', `other-${runId}@example.test`, 'Other Owner'),
    ])
    .execute();

  const app = createApp();
  app.use('/api/v1', createV1Router());
  app.get('/api/health', healthRouter());
  app.use(errorHandler);

  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  origin = `http://127.0.0.1:${port}`;
});

after(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (db) {
    await db.deleteFrom('platform_tenants').where('id', 'in', [ids.tenant, ids.otherTenant]).execute();
    await shutdownDb();
  }
});

test('health check is public; protected routes fail closed without a session', async () => {
  const health = await fetch(`${origin}/api/health`);
  assert.equal(health.status, 200);

  const me = await call('/auth/me');
  assert.equal(me.response.status, 401);

  const users = await call('/users');
  assert.equal(users.response.status, 401);
});

test('identity headers are ignored in production', async () => {
  const result = await call('/users', {
    headers: {
      'x-identity': ids.owner,
      'x-user-id': ids.owner,
      'x-tenant-id': ids.tenant,
      'x-organization-id': ids.organization,
      'x-role': 'organization_owner',
      'x-role-slug': 'organization_owner',
    },
  });

  assert.equal(result.response.status, 401);
});

test('invalid credentials are rejected with a generic message', async () => {
  const result = await login(`owner-${runId}@example.test`, 'DefinitelyWrong1!');
  assert.equal(result.response.status, 401);
  assert.equal(result.cookie, null);
  assert.equal(result.json.error.message, 'Invalid email or password');
});

test('login creates an HttpOnly production session and /me restores it', async () => {
  const result = await login(`owner-${runId}@example.test`);
  assert.equal(result.response.status, 200);
  assert.equal(result.json.user.id, ids.owner);
  assert.equal(result.json.user.roleSlug, 'organization_owner');
  assert.ok(result.json.user.permissions.includes('pos.operate'));
  assert.deepEqual(result.json.user.permissions.includes('platform.manage'), false);

  const setCookie = result.response.headers.getSetCookie().find((c) => c.startsWith('esz_rest_sid=')) ?? '';
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /Secure/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Path=\//);
  assert.match(setCookie, /Max-Age=/);
  assert.ok(result.cookie);

  const me = await call('/auth/me', { cookie: result.cookie });
  assert.equal(me.response.status, 200);
  assert.equal(me.json.user.email, `owner-${runId}@example.test`);
  assert.ok(me.json.session.id);

  // Simulates multiple browser refreshes: repeated restores keep working.
  const again = await call('/auth/me', { cookie: result.cookie });
  assert.equal(again.response.status, 200);
});

test('role-based access is enforced on the backend', async () => {
  const owner = await login(`owner-${runId}@example.test`);
  assert.ok(owner.cookie);

  const ownerUsers = await call('/users', { cookie: owner.cookie });
  assert.equal(ownerUsers.response.status, 200);
  assert.ok(Array.isArray(ownerUsers.json.items));

  const cashier = await login(`cashier-${runId}@example.test`);
  assert.ok(cashier.cookie);

  const cashierAdmin = await call('/users', {
    cookie: cashier.cookie,
    headers: { 'x-role': 'organization_owner', 'x-role-slug': 'organization_owner' },
  });
  assert.equal(cashierAdmin.response.status, 403, 'client-supplied role must not escalate access');

  const cashierReports = await call('/reports', { cookie: cashier.cookie });
  assert.equal(cashierReports.response.status, 403);

  const cashierFinance = await call('/expenses', { cookie: cashier.cookie });
  assert.equal(cashierFinance.response.status, 403);

  // Kitchen staff cannot operate the POS or touch billing.
  const kitchenToken = await seedSession(ids.kitchen);
  const kitchenPos = await call('/pos/menu', { cookie: `esz_rest_sid=${kitchenToken}` });
  assert.equal(kitchenPos.response.status, 403);

  const kitchenFinance = await call('/expenses', { cookie: `esz_rest_sid=${kitchenToken}` });
  assert.equal(kitchenFinance.response.status, 403);
});

test('a user cannot change their own role', async () => {
  const owner = await login(`owner-${runId}@example.test`);
  const result = await call(`/users/${ids.owner}/role`, {
    method: 'PATCH',
    cookie: owner.cookie,
    body: { role: 'restaurant_manager' },
  });
  assert.equal(result.response.status, 403);

  const cashier = await login(`cashier-${runId}@example.test`);
  const escalation = await call(`/users/${ids.cashier}/role`, {
    method: 'PATCH',
    cookie: cashier.cookie,
    body: { role: 'organization_owner' },
  });
  assert.equal(escalation.response.status, 403);
});

test('another restaurant cannot read this restaurant user', async () => {
  const other = await login(`other-${runId}@example.test`);
  assert.ok(other.cookie);

  const result = await call(`/users/${ids.owner}`, { cookie: other.cookie });
  assert.equal(result.response.status, 404);
});

test('cross-site cookie-authenticated mutations are rejected (CSRF)', async () => {
  const owner = await login(`owner-${runId}@example.test`);
  assert.ok(owner.cookie);

  const blocked = await call('/auth/logout', {
    method: 'POST',
    cookie: owner.cookie,
    origin: 'https://attacker.example',
  });
  assert.equal(blocked.response.status, 403);

  const stillValid = await call('/auth/me', { cookie: owner.cookie });
  assert.equal(stillValid.response.status, 200);
});

test('logout revokes the server-side session and blocks protected APIs', async () => {
  const owner = await login(`owner-${runId}@example.test`);
  assert.ok(owner.cookie);

  const logout = await call('/auth/logout', { method: 'POST', cookie: owner.cookie });
  assert.equal(logout.response.status, 204);
  assert.match(logout.response.headers.getSetCookie().join(';'), /Max-Age=0/);

  const me = await call('/auth/me', { cookie: owner.cookie });
  assert.equal(me.response.status, 401);

  const users = await call('/users', { cookie: owner.cookie });
  assert.equal(users.response.status, 401);
});

test('deleting a session revokes it immediately', async () => {
  const owner = await login(`owner-${runId}@example.test`);
  assert.ok(owner.cookie);

  const me = await call('/auth/me', { cookie: owner.cookie });
  assert.equal(me.response.status, 200);
  const sessionId = me.json.session.id as string;
  assert.ok(sessionId);

  const sessions = await call('/auth/sessions', { cookie: owner.cookie });
  assert.equal(sessions.response.status, 200);
  assert.ok(sessions.json.items.some((s: { id: string; current: boolean }) => s.id === sessionId && s.current));

  const revoked = await call(`/auth/sessions/${sessionId}`, { method: 'DELETE', cookie: owner.cookie });
  assert.equal(revoked.response.status, 204);

  const after = await call('/auth/me', { cookie: owner.cookie });
  assert.equal(after.response.status, 401);
});

test('expired and invalid sessions are rejected', async () => {
  const expiredToken = await seedSession(ids.owner, -60_000);
  const expired = await call('/auth/me', { cookie: `esz_rest_sid=${expiredToken}` });
  assert.equal(expired.response.status, 401);

  const invalid = await call('/auth/me', { cookie: 'esz_rest_sid=not-a-real-session-token-1234567890' });
  assert.equal(invalid.response.status, 401);
  assert.match(invalid.response.headers.getSetCookie().join(';'), /Max-Age=0/);
});

test('deactivating a user revokes their existing sessions', async () => {
  const owner = await login(`owner-${runId}@example.test`);
  const cashier = await login(`cashier-${runId}@example.test`);
  assert.ok(owner.cookie && cashier.cookie);

  const deactivate = await call(`/users/${ids.cashier}`, {
    method: 'PATCH',
    cookie: owner.cookie,
    body: { status: 'inactive' },
  });
  assert.equal(deactivate.response.status, 200);

  const me = await call('/auth/me', { cookie: cashier.cookie });
  assert.equal(me.response.status, 401);

  const loginAttempt = await login(`cashier-${runId}@example.test`);
  assert.equal(loginAttempt.response.status, 401);
});

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { prisma } from '../src/database/prisma.js';
import { env } from '../src/config/env.js';

/**
 * Integration coverage against the real PostgreSQL database and the real Express app.
 * Every test creates its own organization with unique addresses, so the demo seed is
 * never mutated. Created organizations are removed (cascade) after the suite.
 */

let app: Express;
const createdOrgIds: string[] = [];
const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

type Session = {
  agent: ReturnType<typeof request.agent>;
  csrf: string;
  orgId: string;
  userId: string;
  email: string;
  password: string;
};

async function registerOrg(label: string, password = 'StrongPass123'): Promise<Session> {
  const email = `qa-${stamp}-${label}@essenziat.test`;
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    organizationName: `QA ${label} ${stamp}`,
    name: `QA ${label}`,
    email,
    password,
    currency: 'USD',
  });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  createdOrgIds.push(res.body.organization.id);
  return {
    agent,
    csrf: res.body.csrfToken as string,
    orgId: res.body.organization.id as string,
    userId: res.body.user.id as string,
    email,
    password,
  };
}

async function createVenue(session: Session, name: string) {
  const res = await session.agent
    .post('/api/venues')
    .set('x-csrf-token', session.csrf)
    .send({ name, venueType: 'BALLROOM', capacity: 180, city: 'Lisbon', pricePerDay: 2400 });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.venue as { id: string; name: string };
}

async function createClient(session: Session, name: string) {
  const res = await session.agent
    .post('/api/clients')
    .set('x-csrf-token', session.csrf)
    .send({ name, email: `${name.toLowerCase().replace(/\W+/g, '.')}@example.com`, category: 'CORPORATE' });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.client as { id: string; name: string };
}

beforeAll(async () => {
  const { createApp } = await import('../src/app.js');
  app = createApp();
  await prisma.$queryRaw`SELECT 1`;
});

afterAll(async () => {
  if (createdOrgIds.length > 0) {
    await prisma.organization.deleteMany({ where: { id: { in: createdOrgIds } } });
  }
  await prisma.$disconnect();
});

describe('platform health', () => {
  it('reports the API as healthy without authentication', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, service: 'essenziat-api' });
  });

  it('requires authentication for organization data', async () => {
    const res = await request(app).get('/api/events');
    expect(res.status).toBe(401);
  });
});

describe('authentication, CSRF and sessions', () => {
  it('registers an owner, issues a session and exposes the org context', async () => {
    const session = await registerOrg('session');
    const me = await session.agent.get('/api/auth/session');
    expect(me.status).toBe(200);
    expect(me.body.authenticated).toBe(true);
    expect(me.body.activeOrganizationId).toBe(session.orgId);
    expect(me.body.role).toBe('OWNER');
    expect(me.body.permissions).toContain('settings.write');
    expect(me.body.organization.name).toContain('QA session');
  });

  it('rejects mutating requests without the CSRF header', async () => {
    const session = await registerOrg('csrf');
    const blocked = await session.agent.post('/api/venues').send({ name: 'No token venue', capacity: 10 });
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('FORBIDDEN');
  });

  it('logs a registered user back in with the correct password only', async () => {
    const session = await registerOrg('login');
    const wrong = await request(app).post('/api/auth/login').send({ email: session.email, password: 'WrongPass123' });
    expect(wrong.status).toBe(401);

    const agent = request.agent(app);
    const login = await agent.post('/api/auth/login').send({ email: session.email, password: session.password });
    expect(login.status).toBe(200);
    expect(login.body.csrfToken).toBeTruthy();
    const me = await agent.get('/api/auth/session');
    expect(me.body.authenticated).toBe(true);
    expect(me.body.user.email).toBe(session.email);
  });
});

describe('production authentication hardening', () => {
  it('ignores identity headers when no session cookie is present', async () => {
    const res = await request(app)
      .get('/api/events')
      .set('x-user-id', 'attacker-supplied-user')
      .set('x-org-id', 'attacker-supplied-org')
      .set('x-role', 'OWNER');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('issues a Secure, HttpOnly, SameSite session cookie in production and marks API responses no-store', async () => {
    const previous = env.isProduction;
    env.isProduction = true;
    try {
      const agent = request.agent(app);
      const res = await agent.post('/api/auth/register').send({
        organizationName: `QA secure ${stamp}`,
        name: 'QA secure',
        email: `qa-${stamp}-secure@essenziat.test`,
        password: 'StrongPass123',
      });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      createdOrgIds.push(res.body.organization.id);

      const cookies = (res.headers['set-cookie'] as unknown as string[]) ?? [];
      const sessionCookie = cookies.find((cookie) => cookie.startsWith(`${env.sessionCookie}=`));
      expect(sessionCookie).toBeTruthy();
      expect(sessionCookie).toMatch(/HttpOnly/i);
      expect(sessionCookie).toMatch(/Secure/i);
      expect(sessionCookie).toMatch(/SameSite=Lax/i);
      expect(res.headers['cache-control']).toBe('no-store');
    } finally {
      env.isProduction = previous;
    }
  });

  it('rejects login attempts from a hostile browser origin', async () => {
    const session = await registerOrg('login-csrf');
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'http://evil.example')
      .send({ email: session.email, password: session.password });
    expect(res.status).toBe(403);
  });

  it('rejects a cookie-authenticated mutation from a hostile browser origin', async () => {
    const session = await registerOrg('hostile-origin');
    const res = await session.agent
      .post('/api/venues')
      .set('Origin', 'http://evil.example')
      .set('x-csrf-token', session.csrf)
      .send({ name: 'Hostile origin venue', capacity: 20 });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('expires sessions server-side and clears the cookie', async () => {
    const session = await registerOrg('expiry');
    await prisma.session.updateMany({ where: { userId: session.userId }, data: { expiresAt: new Date(Date.now() - 1000) } });

    const me = await session.agent.get('/api/auth/session');
    expect(me.status).toBe(200);
    expect(me.body.authenticated).toBe(false);

    const events = await session.agent.get('/api/events');
    expect(events.status).toBe(401);
  });

  it('revokes access immediately when a membership is suspended', async () => {
    const session = await registerOrg('suspended');
    await prisma.membership.updateMany({
      where: { userId: session.userId, orgId: session.orgId },
      data: { status: 'SUSPENDED' },
    });
    const res = await session.agent.get('/api/events');
    expect(res.status).toBe(403);
  });

  it('prevents a user from changing their own role', async () => {
    const owner = await registerOrg('self-role');
    const res = await owner.agent
      .patch(`/api/team/${owner.userId}`)
      .set('x-csrf-token', owner.csrf)
      .send({ role: 'ADMIN' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/own role/i);
  });

  it('deletes the server session on logout', async () => {
    const session = await registerOrg('logout');
    const out = await session.agent.post('/api/auth/logout').set('x-csrf-token', session.csrf);
    expect(out.status).toBe(200);
    expect(await prisma.session.count({ where: { userId: session.userId } })).toBe(0);
    const me = await session.agent.get('/api/auth/session');
    expect(me.body.authenticated).toBe(false);
  });
});

describe('password reset email delivery', () => {
  it('sends a Resend password reset email and completes the full reset flow', async () => {
    const session = await registerOrg('reset-email');
    const previous = {
      emailProvider: env.emailProvider,
      resendApiKey: env.resendApiKey,
      resendApiUrl: env.resendApiUrl,
      emailFrom: env.emailFrom,
      appPublicUrl: env.appPublicUrl,
    };
    const requests: { url: string; authorization: string; body: Record<string, unknown> }[] = [];
    const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
      requests.push({
        url: String(input),
        authorization: String((init?.headers as Record<string, string> | undefined)?.Authorization ?? ''),
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      return new Response(JSON.stringify({ id: 'email_test_1' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    env.emailProvider = 'resend';
    env.resendApiKey = 're_test_key';
    env.resendApiUrl = 'http://127.0.0.1:4410';
    env.emailFrom = 'ESSENZIAT <no-reply@example.test>';
    env.appPublicUrl = 'http://127.0.0.1:4401';

    try {
      const forgot = await session.agent
        .post('/api/auth/forgot-password')
        .set('x-csrf-token', session.csrf)
        .send({ email: session.email });
      expect(forgot.status, JSON.stringify(forgot.body)).toBe(200);
      expect(forgot.body.emailDeliveryConfigured).toBe(true);
      expect(forgot.body.developmentResetUrl).toBeNull();

      for (let attempt = 0; attempt < 50 && requests.length === 0; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      expect(requests).toHaveLength(1);
      expect(requests[0].url).toBe('http://127.0.0.1:4410/emails');
      expect(requests[0].authorization).toBe('Bearer re_test_key');
      expect(requests[0].body.to).toEqual([session.email]);
      expect(requests[0].body.from).toBe('ESSENZIAT <no-reply@example.test>');
      expect(requests[0].body.subject).toMatch(/reset your essenziat password/i);
      expect(requests[0].body.html).toContain('Reset your password');
      expect(requests[0].body.text).toContain('expires in 30 minutes');

      const resetUrl = String(requests[0].body.text).match(/https?:\/\/\S+/)?.[0];
      expect(resetUrl).toBeTruthy();
      const token = new URL(resetUrl as string).searchParams.get('token');
      expect(token).toBeTruthy();
      expect(JSON.stringify(forgot.body)).not.toContain(token as string);

      const reset = await request(app)
        .post('/api/auth/reset-password')
        .send({ token, password: 'NewStrongPass456' });
      expect(reset.status, JSON.stringify(reset.body)).toBe(200);

      const oldLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: session.email, password: session.password });
      expect(oldLogin.status).toBe(401);

      const newLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: session.email, password: 'NewStrongPass456' });
      expect(newLogin.status, JSON.stringify(newLogin.body)).toBe(200);

      const afterReset = await session.agent.get('/api/auth/session');
      expect(afterReset.body.authenticated).toBe(false);

      const reuse = await request(app)
        .post('/api/auth/reset-password')
        .send({ token, password: 'AnotherStrongPass789' });
      expect(reuse.status).toBe(400);
      expect(await prisma.passwordResetToken.count({ where: { userId: session.userId } })).toBe(0);
    } finally {
      Object.assign(env, previous);
      vi.unstubAllGlobals();
    }
  });
});

describe('password reset email failure', () => {
  it('keeps the response generic and removes the token when the provider rejects', async () => {
    const session = await registerOrg('reset-email-fail');
    const previous = {
      emailProvider: env.emailProvider,
      resendApiKey: env.resendApiKey,
      resendApiUrl: env.resendApiUrl,
      emailFrom: env.emailFrom,
      appPublicUrl: env.appPublicUrl,
    };
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ message: 'provider unavailable' }), {
          status: 503,
          headers: { 'content-type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    env.emailProvider = 'resend';
    env.resendApiKey = 're_test_key';
    env.resendApiUrl = 'http://127.0.0.1:4410';
    env.emailFrom = 'ESSENZIAT <no-reply@example.test>';
    env.appPublicUrl = 'http://127.0.0.1:4401';

    try {
      const forgot = await session.agent
        .post('/api/auth/forgot-password')
        .set('x-csrf-token', session.csrf)
        .send({ email: session.email });
      expect(forgot.status, JSON.stringify(forgot.body)).toBe(200);
      expect(forgot.body.emailDeliveryConfigured).toBe(true);
      expect(forgot.body.developmentResetUrl).toBeNull();

      for (let attempt = 0; attempt < 50 && fetchMock.mock.calls.length === 0; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      expect(fetchMock).toHaveBeenCalledTimes(1);

      let remaining = 1;
      for (let attempt = 0; attempt < 50 && remaining !== 0; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        remaining = await prisma.passwordResetToken.count({ where: { userId: session.userId } });
      }
      expect(remaining).toBe(0);
    } finally {
      Object.assign(env, previous);
      vi.unstubAllGlobals();
    }
  });
});

describe('team invitation email delivery', () => {
  function configureTestEmail() {
    const previous = {
      emailProvider: env.emailProvider,
      resendApiKey: env.resendApiKey,
      resendApiUrl: env.resendApiUrl,
      emailFrom: env.emailFrom,
      appPublicUrl: env.appPublicUrl,
    };
    env.emailProvider = 'resend';
    env.resendApiKey = 're_test_key';
    env.resendApiUrl = 'http://127.0.0.1:4410';
    env.emailFrom = 'ESSENZIAT <no-reply@example.test>';
    env.appPublicUrl = 'http://127.0.0.1:4401';
    return previous;
  }

  it('emails a new invitation and withholds the temporary password on success', async () => {
    const owner = await registerOrg('invite-email');
    const invitedEmail = `qa-${stamp}-invited-email@essenziat.test`;
    const previous = configureTestEmail();
    const requests: { url: string; authorization: string; body: Record<string, unknown> }[] = [];
    const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
      requests.push({
        url: String(input),
        authorization: String((init?.headers as Record<string, string> | undefined)?.Authorization ?? ''),
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      return new Response(JSON.stringify({ id: 'invite_email_1' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    try {
      const invite = await owner.agent
        .post('/api/team')
        .set('x-csrf-token', owner.csrf)
        .send({ name: 'Invited Person', email: invitedEmail, role: 'VIEWER' });
      expect(invite.status, JSON.stringify(invite.body)).toBe(201);
      expect(invite.body.inviteEmailSent).toBe(true);
      expect(invite.body.temporaryPassword).toBeNull();

      for (let attempt = 0; attempt < 50 && requests.length === 0; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      expect(requests).toHaveLength(1);
      expect(requests[0].url).toBe('http://127.0.0.1:4410/emails');
      expect(requests[0].authorization).toBe('Bearer re_test_key');
      expect(requests[0].body.to).toEqual([invitedEmail]);
      expect(requests[0].body.from).toBe('ESSENZIAT <no-reply@example.test>');
      expect(requests[0].body.subject).toContain(`QA invite-email ${stamp}`);
      expect(requests[0].body.subject).toMatch(/invited/i);
      expect(requests[0].body.text).toContain('Invited Person');
      expect(requests[0].body.text).toContain('Viewer');
      expect(requests[0].body.text).toContain('http://127.0.0.1:4401/login');
      expect(requests[0].body.html).toContain('Temporary password');

      const temporaryPassword = String(requests[0].body.text).match(/Temporary password: (\S+)/)?.[1];
      expect(temporaryPassword).toBeTruthy();
      expect(JSON.stringify(invite.body)).not.toContain(temporaryPassword as string);

      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: invitedEmail, password: temporaryPassword });
      expect(login.status, JSON.stringify(login.body)).toBe(200);
    } finally {
      Object.assign(env, previous);
      vi.unstubAllGlobals();
    }
  });

  it('keeps the temporary password fallback when provider delivery fails', async () => {
    const owner = await registerOrg('invite-email-fail');
    const invitedEmail = `qa-${stamp}-invite-fail@essenziat.test`;
    const previous = configureTestEmail();
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ message: 'provider unavailable' }), {
          status: 503,
          headers: { 'content-type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    try {
      const invite = await owner.agent
        .post('/api/team')
        .set('x-csrf-token', owner.csrf)
        .send({ name: 'Fallback Person', email: invitedEmail, role: 'OPERATIONS_STAFF' });
      expect(invite.status, JSON.stringify(invite.body)).toBe(201);
      expect(invite.body.inviteEmailSent).toBe(false);
      expect(invite.body.temporaryPassword).toBeTruthy();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: invitedEmail, password: invite.body.temporaryPassword });
      expect(login.status, JSON.stringify(login.body)).toBe(200);
    } finally {
      Object.assign(env, previous);
      vi.unstubAllGlobals();
    }
  });

  it('notifies an existing account without issuing another temporary password', async () => {
    const owner = await registerOrg('invite-existing-owner');
    const existing = await registerOrg('invite-existing-user');
    const previous = configureTestEmail();
    const requests: { body: Record<string, unknown> }[] = [];
    const fetchMock = vi.fn(async (_input: string | URL, init?: RequestInit) => {
      requests.push({ body: JSON.parse(String(init?.body)) as Record<string, unknown> });
      return new Response(JSON.stringify({ id: 'invite_email_existing' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    try {
      const invite = await owner.agent
        .post('/api/team')
        .set('x-csrf-token', owner.csrf)
        .send({ name: 'Existing User', email: existing.email, role: 'VIEWER' });
      expect(invite.status, JSON.stringify(invite.body)).toBe(201);
      expect(invite.body.inviteEmailSent).toBe(true);
      expect(invite.body.temporaryPassword).toBeNull();

      for (let attempt = 0; attempt < 50 && requests.length === 0; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      expect(requests).toHaveLength(1);
      expect(requests[0].body.to).toEqual([existing.email]);
      expect(requests[0].body.text).toContain('Sign in with your existing password');
      expect(requests[0].body.text).not.toContain('Temporary password:');

      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: existing.email, password: existing.password });
      expect(login.status, JSON.stringify(login.body)).toBe(200);
    } finally {
      Object.assign(env, previous);
      vi.unstubAllGlobals();
    }
  });
});

describe('organization isolation', () => {
  it('never exposes one organization’s records to another', async () => {
    const alpha = await registerOrg('alpha');
    const beta = await registerOrg('beta');
    const venue = await createVenue(alpha, 'Alpha Grand Hall');

    const readOther = await beta.agent.get(`/api/venues/${venue.id}`);
    expect(readOther.status).toBe(404);

    const betaList = await beta.agent.get('/api/venues');
    expect(betaList.status).toBe(200);
    expect(betaList.body.items).toHaveLength(0);

    const spoofed = await beta.agent.get('/api/venues').set('x-org-id', alpha.orgId);
    expect(spoofed.status).toBe(403);
    expect(spoofed.body.error.code).toBe('FORBIDDEN');
  });

  it('refuses to attach a booking to another organization’s venue', async () => {
    const alpha = await registerOrg('alpha-rel');
    const beta = await registerOrg('beta-rel');
    const venue = await createVenue(alpha, 'Alpha Private Room');
    const betaClient = await createClient(beta, 'Beta Client');

    const res = await beta.agent
      .post('/api/bookings')
      .set('x-csrf-token', beta.csrf)
      .send({
        venueId: venue.id,
        clientId: betaClient.id,
        startAt: new Date(Date.now() + 500 * 86_400_000).toISOString(),
        endAt: new Date(Date.now() + 501 * 86_400_000).toISOString(),
        guestCount: 20,
        amount: 100,
        status: 'CONFIRMED',
      });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/venue/i);
  });
});

describe('role-based access control', () => {
  it('lets a viewer read but not write or see finance', async () => {
    const owner = await registerOrg('rbac');
    const invite = await owner.agent
      .post('/api/team')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'QA Viewer', email: `qa-${stamp}-viewer@essenziat.test`, role: 'VIEWER' });
    expect(invite.status, JSON.stringify(invite.body)).toBe(201);
    expect(invite.body.temporaryPassword).toBeTruthy();
    expect(invite.body.inviteEmailSent).toBe(false);

    const viewerAgent = request.agent(app);
    const login = await viewerAgent
      .post('/api/auth/login')
      .send({ email: `qa-${stamp}-viewer@essenziat.test`, password: invite.body.temporaryPassword });
    expect(login.status).toBe(200);
    const csrf = login.body.csrfToken as string;

    const read = await viewerAgent.get('/api/events');
    expect(read.status).toBe(200);

    const write = await viewerAgent
      .post('/api/events')
      .set('x-csrf-token', csrf)
      .send({
        title: 'Viewer should not create this',
        startAt: new Date(Date.now() + 600 * 86_400_000).toISOString(),
        endAt: new Date(Date.now() + 601 * 86_400_000).toISOString(),
      });
    expect(write.status).toBe(403);

    const finance = await viewerAgent.get('/api/finance/summary');
    expect(finance.status).toBe(403);

    const me = await viewerAgent.get('/api/auth/session');
    expect(me.body.role).toBe('VIEWER');
    expect(me.body.permissions).not.toContain('events.write');
  });
});

describe('bookings and venue availability', () => {
  it('creates a confirmed booking, reports conflicts and rejects overlapping ones', async () => {
    const session = await registerOrg('booking');
    const venue = await createVenue(session, 'Booking Test Hall');
    const client = await createClient(session, 'Booking Client');

    const start = new Date(Date.now() + 700 * 86_400_000);
    const end = new Date(start.getTime() + 8 * 3_600_000);
    const payload = {
      venueId: venue.id,
      clientId: client.id,
      startAt: start.toISOString(),
      endAt: end.toISOString(),
      guestCount: 120,
      amount: 5400,
      status: 'CONFIRMED',
    };

    const created = await session.agent.post('/api/bookings').set('x-csrf-token', session.csrf).send(payload);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body.booking.reference).toMatch(/^BKG-/);

    const available = await session.agent
      .get('/api/bookings/availability')
      .query({ venueId: venue.id, startAt: payload.startAt, endAt: payload.endAt });
    expect(available.status).toBe(200);
    expect(available.body.available).toBe(false);
    expect(available.body.conflicts).toHaveLength(1);

    const overlapStart = new Date(start.getTime() + 2 * 3_600_000);
    const overlapEnd = new Date(start.getTime() + 6 * 3_600_000);
    const conflict = await session.agent
      .post('/api/bookings')
      .set('x-csrf-token', session.csrf)
      .send({ ...payload, startAt: overlapStart.toISOString(), endAt: overlapEnd.toISOString() });
    expect(conflict.status).toBe(409);

    const nonOverlapStart = new Date(start.getTime() + 24 * 3_600_000);
    const nonOverlapEnd = new Date(nonOverlapStart.getTime() + 4 * 3_600_000);
    const second = await session.agent
      .post('/api/bookings')
      .set('x-csrf-token', session.csrf)
      .send({ ...payload, startAt: nonOverlapStart.toISOString(), endAt: nonOverlapEnd.toISOString() });
    expect(second.status, JSON.stringify(second.body)).toBe(201);
  });

  it('rejects a guest count above the venue capacity', async () => {
    const session = await registerOrg('capacity');
    const venue = await createVenue(session, 'Small Studio');
    const client = await createClient(session, 'Capacity Client');
    const start = new Date(Date.now() + 800 * 86_400_000);

    const res = await session.agent
      .post('/api/bookings')
      .set('x-csrf-token', session.csrf)
      .send({
        venueId: venue.id,
        clientId: client.id,
        startAt: start.toISOString(),
        endAt: new Date(start.getTime() + 3_600_000).toISOString(),
        guestCount: 5000,
        amount: 100,
        status: 'CONFIRMED',
      });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/capacity/i);
  });
});

describe('finance ledger', () => {
  it('records a manual payment, exposes the receipt and voids it', async () => {
    const session = await registerOrg('finance');
    const venue = await createVenue(session, 'Finance Hall');
    const client = await createClient(session, 'Finance Client');
    const start = new Date(Date.now() + 900 * 86_400_000);

    const bookingRes = await session.agent
      .post('/api/bookings')
      .set('x-csrf-token', session.csrf)
      .send({
        venueId: venue.id,
        clientId: client.id,
        startAt: start.toISOString(),
        endAt: new Date(start.getTime() + 5 * 3_600_000).toISOString(),
        guestCount: 40,
        amount: 9000,
        status: 'CONFIRMED',
      });
    expect(bookingRes.status, JSON.stringify(bookingRes.body)).toBe(201);
    const bookingId = bookingRes.body.booking.id as string;

    const paymentRes = await session.agent
      .post('/api/finance/payments')
      .set('x-csrf-token', session.csrf)
      .send({ amount: 3000, method: 'BANK_TRANSFER', reference: 'QA-TRANSFER-1', bookingId });
    expect(paymentRes.status, JSON.stringify(paymentRes.body)).toBe(201);
    expect(Number(paymentRes.body.payment.amount)).toBe(3000);

    const receipt = await session.agent.get(`/api/finance/payments/${paymentRes.body.payment.id}/receipt`);
    expect(receipt.status).toBe(200);
    expect(receipt.body.receipt.receiptNumber).toMatch(/^RCPT-/);
    expect(receipt.body.receipt.amount).toBe(3000);
    expect(receipt.body.receipt.client.name).toBe('Finance Client');

    const summary = await session.agent.get('/api/finance/summary');
    expect(summary.status).toBe(200);
    expect(summary.body.totals.revenue).toBeGreaterThanOrEqual(3000);

    const voided = await session.agent.delete(`/api/finance/payments/${paymentRes.body.payment.id}`).set('x-csrf-token', session.csrf);
    expect(voided.status).toBe(200);

    const after = await session.agent.get('/api/finance/payments');
    expect(after.body.items.find((p: { id: string }) => p.id === paymentRes.body.payment.id)).toBeFalsy();
  });
});

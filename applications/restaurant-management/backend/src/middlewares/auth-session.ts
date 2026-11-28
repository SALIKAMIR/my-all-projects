import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getEnv, ORGANIZATION_OWNER } from '@esenziat/config';
import { unauthorizedError, forbiddenError } from '../error-handler.js';
import { readSessionCookie, clearedSessionCookie } from '../auth/cookies.js';
import { validateSessionToken, type SessionUser } from '../auth/session.js';

/**
 * Development-only auth bypass.
 *
 * It is honoured only when the application explicitly runs in development AND the
 * bypass flag is enabled. Production/staging ignore it completely and fall through to
 * real session validation, so a missing session can never become a demo identity.
 */
const DEV_SESSION_BYPASS_ENABLED =
  getEnv().ESENZIAT_DEV_SESSION_BYPASS === '1' || getEnv().ESENZIAT_DEV_SESSION_BYPASS === 'true';

const DEMO_USER = {
  id: '00000000-0000-0000-0000-000000000001',
  tenantId: '00000000-0000-0000-0000-000000000001',
  organizationId: '00000000-0000-0000-0000-000000000002',
  branchId: null,
  email: 'admin@essenziat.demo',
  name: 'Essenziat Demo Admin',
  roleSlug: ORGANIZATION_OWNER,
};

export interface AuthenticatedRequest extends Request {
  userId?: string;
  tenantId?: string;
  organizationId?: string;
  branchId?: string | null;
  roleSlug?: string;
  sessionId?: string;
  user?: SessionUser;
  demoBypass?: boolean;
}

const PUBLIC_PATHS = new Set(['/api/health', '/api/v1/auth/login', '/api/v1/auth/config']);

function isPublicRequest(req: Request): boolean {
  if (req.method === 'OPTIONS' || req.method === 'HEAD') return true;
  if (PUBLIC_PATHS.has(req.path)) return true;
  if (req.path === '/api/v1/public' || req.path.startsWith('/api/v1/public/')) return true;
  return false;
}

/**
 * Attaches the authenticated identity.
 *
 * Production: validates the HttpOnly session cookie against `user_sessions`, checking
 * expiry, revocation and the owning user's status. Any failure is a 401; there is no
 * fallback identity, and headers such as `x-identity`/`x-user-id` are never consulted.
 */
export async function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const env = getEnv();

  if (isPublicRequest(req)) {
    return next();
  }

  // Development bypass (explicitly impossible in staging/production).
  if (DEV_SESSION_BYPASS_ENABLED && env.ESENZIAT_ENV === 'development') {
    req.userId = DEMO_USER.id;
    req.tenantId = DEMO_USER.tenantId;
    req.organizationId = DEMO_USER.organizationId;
    req.branchId = DEMO_USER.branchId;
    req.roleSlug = DEMO_USER.roleSlug;
    req.demoBypass = true;
    return next();
  }

  const token = readSessionCookie(req.headers.cookie);
  if (!token) {
    return next(unauthorizedError('Authentication required'));
  }

  try {
    const session = await validateSessionToken(token);
    if (!session) {
      res.setHeader('Set-Cookie', clearedSessionCookie());
      return next(unauthorizedError('Your session is invalid or has expired'));
    }

    req.userId = session.user.id;
    req.tenantId = session.user.tenantId;
    req.organizationId = session.user.organizationId;
    req.branchId = session.user.branchId;
    req.roleSlug = session.user.roleSlug;
    req.sessionId = session.sessionId;
    req.user = session.user;
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Ensures every business request has a resolvable tenant + optional branch.
 * Authentication has already succeeded by the time this runs.
 */
export async function tenantContextMiddleware(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  // Public endpoints (health, login, public ordering) have no identity yet.
  // Protected endpoints have already been rejected by authMiddleware.
  if (!req.userId) return next();

  if (!req.tenantId) {
    return next(unauthorizedError('No tenant context'));
  }
  if (!req.organizationId) {
    return next(forbiddenError('No organization context'));
  }
  next();
}

/**
 * Development-only impersonation for local role testing.
 * Never runs outside ESENZIAT_ENV=development with the bypass flag enabled.
 */
export const devImpersonationSchema = z.object({
  userId: z.string().uuid().optional(),
  roleSlug: z.string().optional(),
  branchId: z.string().uuid().nullable().optional(),
});

export async function devImpersonationMiddleware(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  const env = getEnv();

  if (!DEV_SESSION_BYPASS_ENABLED || env.ESENZIAT_ENV !== 'development') {
    return next();
  }

  const header = req.headers['x-essenziat-dev-impersonate'] as string | undefined;
  if (!header) {
    return next();
  }

  try {
    const parsed = devImpersonationSchema.parse(JSON.parse(header));
    if (parsed.userId) req.userId = parsed.userId;
    if (parsed.roleSlug) req.roleSlug = parsed.roleSlug;
    if (parsed.branchId !== undefined) req.branchId = parsed.branchId;
    req.demoBypass = true;
  } catch {
    // ignore malformed impersonation header
  }

  next();
}

import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getEnv, ORGANIZATION_OWNER } from '@esenziat/config';
import { logger } from '../logger.js';
import { unauthorizedError, forbiddenError } from '../error-handler.js';

/**
 * Development-only auth bypass.
 *
 * When ESENZIAT_DEV_SESSION_BYPASS=1 (default in local dev), the app opens directly
 * on the dashboard using a preconfigured demo identity. This does NOT weaken tenant
 * isolation or backend authorization: every request still goes through the same
 * tenant-context + permission checks as a real session, it just starts from a fixed
 * dev user instead of a login screen.
 *
 * In production this is expected to be disabled.
 */
const DEV_SESSION_BYPASS_ENABLED = getEnv().ESENZIAT_DEV_SESSION_BYPASS === '1' || getEnv().ESENZIAT_DEV_SESSION_BYPASS === 'true';

/**
 * Fixed demo identity used when dev bypass is enabled.
 * In production this code path is not used; real auth validates sessions from the DB.
 */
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
  demoBypass?: boolean;
}

/**
 * Attach auth context to request.
 *
 * Production behavior (not used in local dev):
 *  - Read session cookie/token
 *  - Validate against DB sessions table
 *  - Resolve user + tenant + organization + branch
 *  - Enforce session expiry/revocation
 *
 * Dev behavior:
 *  - If bypass enabled, attach DEMO_USER context
 *  - Otherwise require a development API key header for local tests (so we keep
 *    an auth boundary even when login is bypassed)
 */
export async function authMiddleware(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  const env = getEnv();

  // Dev bypass
  if (DEV_SESSION_BYPASS_ENABLED && env.ESENZIAT_ENV === 'development') {
    req.userId = DEMO_USER.id;
    req.tenantId = DEMO_USER.tenantId;
    req.organizationId = DEMO_USER.organizationId;
    req.branchId = DEMO_USER.branchId;
    req.roleSlug = DEMO_USER.roleSlug;
    req.demoBypass = true;
    return next();
  }

  // Production path placeholder
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return next(unauthorizedError('Authentication required'));
  }

  try {
    // In production we would validate a session token/JWT here and load the session
    // from the DB, including revocation and expiry checks.
    logger.debug({ authHeader: authHeader.slice(0, 8) }, 'auth header received (production flow placeholder)');
    return next(unauthorizedError('Production authentication is not configured in this build'));
  } catch (err) {
    return next(err);
  }
}

/**
 * Tenant context middleware.
 *
 * Ensures every business request has a resolvable tenant + optional branch.
 * Does not grant permissions by itself; authorization checks are separate.
 */
export async function tenantContextMiddleware(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  if (!req.tenantId) {
    return next(unauthorizedError('No tenant context'));
  }
  if (!req.organizationId) {
    return next(forbiddenError('No organization context'));
  }
  next();
}

/**
 * Optional lightweight auth for local tests that want to impersonate another user
 * without disabling the whole bypass.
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

  // Allow overriding demo identity via a dev-only header for testing different roles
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
  } catch (_) {
    // ignore malformed impersonation header
  }

  next();
}

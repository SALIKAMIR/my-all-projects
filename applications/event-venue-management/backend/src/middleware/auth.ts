import type { Role } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../database/prisma.js';
import { env } from '../config/env.js';
import { ApiError, asyncHandler } from '../utils/http.js';
import { hashToken } from '../utils/crypto.js';
import { roleHasPermission, type Permission } from '../utils/permissions.js';

export type AuthContext = {
  userId: string;
  orgId: string;
  role: Role;
  user: { id: string; email: string; name: string; avatarUrl: string | null; jobTitle: string | null };
  sessionId: string;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/**
 * Loads the session cookie, verifies the DB session, resolves the active organization
 * from the x-org-id header (validating that the user is an active member) and attaches
 * the auth context. Every request is re-checked server-side, so a tampered header or
 * URL cannot reach another organization's data.
 */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const raw = req.cookies?.[env.sessionCookie];
  if (!raw) throw ApiError.unauthorized();

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(raw) },
    include: {
      user: { select: { id: true, email: true, name: true, avatarUrl: true, jobTitle: true } },
    },
  });

  if (!session || session.expiresAt.getTime() < Date.now()) {
    if (session) await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    throw ApiError.unauthorized('Your session has expired. Please sign in again.');
  }

  const requestedOrg = String(req.header('x-org-id') ?? session.orgId ?? '');
  const membership = await prisma.membership.findFirst({
    where: {
      userId: session.userId,
      status: 'ACTIVE',
      ...(requestedOrg ? { orgId: requestedOrg } : {}),
    },
    orderBy: { createdAt: 'asc' },
    include: { organization: { select: { id: true, name: true, currency: true, currencySymbol: true } } },
  });

  if (!membership) throw ApiError.forbidden('You are not an active member of this organization.');

  req.auth = {
    userId: session.userId,
    orgId: membership.orgId,
    role: membership.role,
    user: session.user,
    sessionId: session.id,
  };
  next();
});

export function requirePermission(...permissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(ApiError.unauthorized());
    const allowed = permissions.some((permission) => roleHasPermission(req.auth!.role, permission));
    if (!allowed) {
      return next(ApiError.forbidden(`Your role (${req.auth.role}) cannot perform this action.`));
    }
    next();
  };
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) return next(ApiError.unauthorized());
    if (!roles.includes(req.auth.role)) return next(ApiError.forbidden());
    next();
  };
}

export function auth(req: Request): AuthContext {
  if (!req.auth) throw ApiError.unauthorized();
  return req.auth;
}

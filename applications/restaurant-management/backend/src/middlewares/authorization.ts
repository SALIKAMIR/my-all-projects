import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './auth-session.js';
import { forbiddenError, unauthorizedError } from '../error-handler.js';
import { hasAnyPermission, hasPermission, type Permission } from '../auth/rbac.js';

/** Requires an authenticated identity (defence in depth for routes mounted outside the global chain). */
export function requireAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  if (!req.userId || !req.tenantId || !req.organizationId) {
    return next(unauthorizedError('Authentication required'));
  }
  next();
}

export function requirePermission(permission: Permission) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.userId) return next(unauthorizedError('Authentication required'));
    if (!hasPermission(req.roleSlug, permission)) {
      return next(forbiddenError('this resource'));
    }
    next();
  };
}

export function requireAnyPermission(permissions: Permission[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.userId) return next(unauthorizedError('Authentication required'));
    if (!hasAnyPermission(req.roleSlug, permissions)) {
      return next(forbiddenError('this resource'));
    }
    next();
  };
}

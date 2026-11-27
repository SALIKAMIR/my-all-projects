/**
 * Authorization guards. Framework-agnostic core plus a tiny express-compatible
 * middleware factory so every backend enforces the same rules.
 */

import { buildPermission, hasPermission, type PermissionString } from '@essenziat/permissions';

export type { PermissionString } from '@essenziat/permissions';

export class AuthorizationError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, options: { status?: number; code?: string } = {}) {
    super(message);
    this.name = 'AuthorizationError';
    this.status = options.status ?? 403;
    this.code = options.code ?? 'FORBIDDEN';
  }
}

export interface Principal {
  userId: string;
  organizationId: string | null;
  permissions: readonly string[];
  isPlatformAdmin?: boolean;
}

export function assertPermission(principal: Principal, required: PermissionString): void {
  if (!hasPermission(principal.permissions, required)) {
    throw new AuthorizationError(`Missing permission: ${required}`);
  }
}

export function assertAnyPermission(principal: Principal, required: readonly PermissionString[]): void {
  if (!required.some((permission) => hasPermission(principal.permissions, permission))) {
    throw new AuthorizationError(`Missing one of: ${required.join(', ')}`);
  }
}

export function assertOrganizationScope(principal: Principal, organizationId: string): void {
  if (!organizationId) {
    throw new AuthorizationError('Organization context is required');
  }
  if (principal.organizationId && principal.organizationId !== organizationId) {
    throw new AuthorizationError('Cross-organization access is not allowed');
  }
}

type ExpressLikeRequest = { principal?: Principal; headers?: Record<string, unknown> };
type NextFunction = (error?: unknown) => void;

/**
 * Express middleware factory. The principal must already have been attached from
 * a *verified* session by the application's authentication middleware.
 */
export function requirePermission(resource: string, action: string) {
  const required = buildPermission(resource, action);
  return (request: ExpressLikeRequest, _response: unknown, next: NextFunction): void => {
    try {
      if (!request.principal) {
        next(new AuthorizationError('Authentication required', { status: 401, code: 'UNAUTHORIZED' }));
        return;
      }
      assertPermission(request.principal, required);
      next();
    } catch (error) {
      next(error);
    }
  };
}

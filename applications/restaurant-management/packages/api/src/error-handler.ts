import { z } from 'zod';
import { ERR_CODE_VALIDATION, ERR_CODE_NOT_FOUND, ERR_CODE_FORBIDDEN, ERR_CODE_UNAUTHORIZED, ERR_CODE_CONFLICT, ERR_CODE_TENANT_ISOLATION, ERR_CODE_IDEMPOTENCY, ERR_CODE_PAYMENT, ERR_CODE_OUT_OF_SCOPE, ERR_CODE_INTERNAL } from '@esenziat/config';
export class AppError extends Error {
  constructor(public readonly code: string, message: string, public readonly statusCode: number = 500, public readonly details?: unknown) {
    super(message);
    this.name = 'AppError';
  }
}
export function errorFromZod(zodError: z.ZodError): AppError {
  return new AppError(ERR_CODE_VALIDATION, 'Invalid input', 400, zodError.errors.map((e) => ({ path: e.path.join('.'), message: e.message })));
}
export const notFoundError = (resource: string) => new AppError(ERR_CODE_NOT_FOUND, `${resource} not found`, 404);
export const forbiddenError = (resource: string) => new AppError(ERR_CODE_FORBIDDEN, `You are not allowed to access ${resource}`, 403);
export const unauthorizedError = (message = 'Authentication required') => new AppError(ERR_CODE_UNAUTHORIZED, message, 401);
export const conflictError = (message: string, details?: unknown) => new AppError(ERR_CODE_CONFLICT, message, 409, details);
export const tenantIsolationError = (message = 'Cross-tenant access denied') => new AppError(ERR_CODE_TENANT_ISOLATION, message, 403);
export const idempotencyError = (message = 'Duplicate request detected') => new AppError(ERR_CODE_IDEMPOTENCY, message, 409);
export const paymentError = (message: string, details?: unknown) => new AppError(ERR_CODE_PAYMENT, message, 402, details);
export const outOfScopeError = (message = 'Requested scope is not available') => new AppError(ERR_CODE_OUT_OF_SCOPE, message, 403);
export const internalError = (message = 'Internal server error') => new AppError(ERR_CODE_INTERNAL, message, 500);

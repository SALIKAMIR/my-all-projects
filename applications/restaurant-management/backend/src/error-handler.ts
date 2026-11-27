import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { logger } from './logger.js';

/** Re-exported so route modules log through the same configured logger. */
export { logger };
import { ERR_CODE_INTERNAL, ERR_CODE_UNAUTHORIZED, ERR_CODE_FORBIDDEN, ERR_CODE_NOT_FOUND, ERR_CODE_CONFLICT, ERR_CODE_TENANT_ISOLATION, ERR_CODE_VALIDATION, ERR_CODE_IDEMPOTENCY, ERR_CODE_PAYMENT, ERR_CODE_OUT_OF_SCOPE, ERR_CODE_RATE_LIMITED } from '@esenziat/config';

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number = 500,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function errorFromZod(zodError: z.ZodError): AppError {
  return new AppError(
    ERR_CODE_VALIDATION,
    'Invalid input',
    400,
    zodError.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
  );
}

export function notFoundError(resource: string): AppError {
  return new AppError(ERR_CODE_NOT_FOUND, `${resource} not found`, 404);
}

export function badRequestError(message: string, details?: unknown): AppError {
  return new AppError(ERR_CODE_VALIDATION, message, 400, details);
}

export function forbiddenError(resource: string): AppError {
  return new AppError(ERR_CODE_FORBIDDEN, `You are not allowed to access ${resource}`, 403);
}

export function unauthorizedError(message = 'Authentication required'): AppError {
  return new AppError(ERR_CODE_UNAUTHORIZED, message, 401);
}

export function conflictError(message: string, details?: unknown): AppError {
  return new AppError(ERR_CODE_CONFLICT, message, 409, details);
}

export function tenantIsolationError(message = 'Cross-tenant access denied'): AppError {
  return new AppError(ERR_CODE_TENANT_ISOLATION, message, 403);
}

export function idempotencyError(message = 'Duplicate request detected'): AppError {
  return new AppError(ERR_CODE_IDEMPOTENCY, message, 409);
}

export function paymentError(message: string, details?: unknown): AppError {
  return new AppError(ERR_CODE_PAYMENT, message, 402, details);
}

export function outOfScopeError(message = 'Requested scope is not available'): AppError {
  return new AppError(ERR_CODE_OUT_OF_SCOPE, message, 403);
}

export function rateLimitError(retryAfterSeconds = 60): AppError {
  return new AppError(ERR_CODE_RATE_LIMITED, 'Too many requests', 429, { retryAfterSeconds });
}

export function internalError(message = 'Internal server error'): AppError {
  return new AppError(ERR_CODE_INTERNAL, message, 500);
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  const correlationId = (req.headers['x-correlation-id'] as string) || uuidv4();

  if (err instanceof AppError) {
    logger.warn({ err, correlationId, code: err.code, statusCode: err.statusCode }, 'app error');
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        correlationId,
        details: err.details,
      },
    });
  }

  if (err instanceof z.ZodError) {
    const appErr = errorFromZod(err);
    return res.status(appErr.statusCode).json({
      error: {
        code: appErr.code,
        message: appErr.message,
        correlationId,
        details: appErr.details,
      },
    });
  }

  logger.error({ err, correlationId, req: { method: req.method, url: req.url, ip: req.ip } }, 'unhandled error');
  return res.status(500).json({
    error: {
      code: ERR_CODE_INTERNAL,
      message: 'Internal server error',
      correlationId,
    },
  });
}

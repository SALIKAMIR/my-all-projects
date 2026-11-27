import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';

export class AppError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = 'error', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, message, 'bad_request', details);
export const unauthorized = (message = 'Authentication required') =>
  new AppError(401, message, 'unauthorized');
export const forbidden = (message = 'You do not have permission to perform this action') =>
  new AppError(403, message, 'forbidden');
export const notFound = (message = 'Record not found') => new AppError(404, message, 'not_found');
export const conflict = (message: string, details?: unknown) =>
  new AppError(409, message, 'conflict', details);
export const unavailable = (message: string, details?: unknown) =>
  new AppError(503, message, 'unavailable', details);

export function asyncHandler<T extends Request>(
  handler: (req: T, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req as T, res, next)).catch(next);
  };
}

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof ZodError) {
    res.status(422).json({
      error: {
        code: 'validation_error',
        message: 'Some fields need attention',
        details: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (error instanceof AppError) {
    res.status(error.status).json({
      error: { code: error.code, message: error.message, details: error.details ?? null },
    });
    return;
  }

  const anyError = error as { code?: string; message?: string; detail?: string };
  if (anyError?.code === '23503') {
    res.status(409).json({
      error: {
        code: 'reference_violation',
        message: 'This record is referenced by other records and cannot be changed or removed.',
        details: anyError.detail ?? null,
      },
    });
    return;
  }
  if (anyError?.code === '23505' || anyError?.code === '23514') {
    res.status(409).json({
      error: {
        code: 'constraint_violation',
        message:
          anyError.code === '23505'
            ? 'A record with these unique values already exists.'
            : 'The stored values violate a database rule.',
        details: anyError.detail ?? null,
      },
    });
    return;
  }

  const message = anyError?.message ?? 'Unexpected server error';
  // Structured server logging is intentional: never silently swallow errors.
  console.error(
    JSON.stringify({
      level: 'error',
      at: new Date().toISOString(),
      method: req.method,
      path: req.originalUrl,
      userId: (req as Request & { user?: { id: string } }).user?.id ?? null,
      message,
      stack: env.isProduction ? undefined : (error as Error)?.stack,
    }),
  );

  res.status(500).json({
    error: {
      code: 'internal_error',
      message: 'Something went wrong on our side. The error has been logged.',
    },
  });
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: { code: 'not_found', message: `No API route for ${req.method} ${req.originalUrl}` },
  });
}

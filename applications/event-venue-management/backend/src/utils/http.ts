import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = 'REQUEST_FAILED', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message = 'Invalid request', details?: unknown) {
    return new ApiError(400, message, 'BAD_REQUEST', details);
  }
  static unauthorized(message = 'Authentication required') {
    return new ApiError(401, message, 'UNAUTHORIZED');
  }
  static forbidden(message = 'You do not have permission to perform this action') {
    return new ApiError(403, message, 'FORBIDDEN');
  }
  static notFound(message = 'Resource not found') {
    return new ApiError(404, message, 'NOT_FOUND');
  }
  static conflict(message = 'Resource conflict', details?: unknown) {
    return new ApiError(409, message, 'CONFLICT', details);
  }
}

export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(new ApiError(404, `Route ${req.method} ${req.originalUrl} does not exist`, 'NOT_FOUND'));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(422).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Some fields need your attention.',
        fields: err.flatten().fieldErrors,
      },
    });
  }

  if (err instanceof ApiError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
  }

  // Prisma known errors: unique + foreign-key violations get friendly messages.
  const prismaError = err as { code?: string; meta?: { target?: string[] } };
  if (prismaError?.code === 'P2002') {
    const target = prismaError.meta?.target?.join(', ') ?? 'value';
    return res.status(409).json({
      error: { code: 'DUPLICATE', message: `A record with this ${target} already exists.` },
    });
  }
  if (prismaError?.code === 'P2003') {
    return res.status(409).json({
      error: { code: 'IN_USE', message: 'This record is referenced by other records and cannot be changed.' },
    });
  }
  if (prismaError?.code === 'P2025') {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Resource not found' } });
  }

  // PostgreSQL exclusion constraint (venue double-booking) or CHECK constraint violation.
  const rawMessage = (err as { message?: string })?.message ?? '';
  if (rawMessage.includes('23P01')) {
    return res.status(409).json({
      error: {
        code: 'VENUE_CONFLICT',
        message: 'This venue already has a confirmed booking that overlaps this period.',
      },
    });
  }
  if (rawMessage.includes('23514')) {
    return res.status(400).json({
      error: { code: 'INVALID_RANGE', message: 'The end time must be after the start time.' },
    });
  }

  console.error('[api] unhandled error', err);
  return res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side. Please try again.' },
  });
}

export function parsePagination(query: Request['query']) {
  const page = Math.max(1, Number(query.page ?? 1) || 1);
  const pageSizeRaw = Number(query.pageSize ?? 20) || 20;
  const pageSize = Math.min(100, Math.max(1, pageSizeRaw));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function parseSort(query: Request['query'], allowed: string[], fallback: string) {
  const sort = String(query.sort ?? fallback);
  const [fieldRaw, dirRaw] = sort.split(':');
  const field = allowed.includes(fieldRaw) ? fieldRaw : fallback.split(':')[0];
  const dir = dirRaw === 'asc' ? 'asc' : 'desc';
  return { field, dir } as { field: string; dir: 'asc' | 'desc' };
}

export function num(value: unknown): number {
  if (value == null) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function dateRange(query: Request['query'], fallbackDays = 30) {
  const to = query.to ? new Date(String(query.to)) : new Date();
  const from = query.from
    ? new Date(String(query.from))
    : new Date(to.getTime() - fallbackDays * 24 * 60 * 60 * 1000);
  return { from, to };
}

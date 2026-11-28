import cors, { CorsOptions } from 'cors';
import type { NextFunction, Request, Response } from 'express';
import { env } from './env.js';

function parseAllowedOrigins(): string[] {
  return env.ESENZIAT_ALLOWED_ORIGINS
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

export const corsOptions: CorsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (e.g., mobile apps, curl) in development
    if (!origin) {
      callback(null, true);
      return;
    }

    const allowed = parseAllowedOrigins();
    if (allowed.includes(origin)) {
      callback(null, true);
      return;
    }

    // Do not error: the browser simply receives no CORS grant. Cookie-authenticated
    // unsafe requests are still rejected by the CSRF origin check with a 403.
    callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Correlation-Id', 'Idempotency-Key'],
  exposedHeaders: ['X-Request-Id', 'X-RateLimit-Limit', 'X-RateLimit-Remaining'],
  maxAge: 86400,
};

const corsHandler = cors(corsOptions);

/**
 * Same-origin requests (the frontend served from the API origin) do not need CORS
 * headers and must not be rejected just because the origin is absent from the explicit
 * allow-list used for separate frontend deployments.
 */
export function corsMiddleware(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  const requestOrigin = `${req.protocol}://${req.get('host')}`;
  if (origin && origin === requestOrigin) {
    return next();
  }
  return corsHandler(req, res, next);
}

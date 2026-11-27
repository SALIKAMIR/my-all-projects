import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { randomToken, timingSafeEqual } from '../utils/crypto.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit cookie CSRF protection. The readable csrf cookie is paired with an
 * x-csrf-token header on every mutating request; both must match.
 * Requests without any session cookie are exempt (login/register bootstrap).
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();
  if (!req.cookies?.[env.sessionCookie]) return next();

  const cookieToken = req.cookies?.[env.csrfCookie];
  const headerToken = req.header('x-csrf-token');
  if (!cookieToken || !headerToken || !timingSafeEqual(String(cookieToken), String(headerToken))) {
    return next(ApiError.forbidden('Your security token is missing or expired. Refresh the page and try again.'));
  }
  next();
}

export function issueCsrfToken(res: Response): string {
  const existing = res.req?.cookies?.[env.csrfCookie];
  const token = typeof existing === 'string' && existing.length > 20 ? existing : randomToken(24);
  res.cookie(env.csrfCookie, token, {
    httpOnly: false,
    sameSite: 'lax',
    secure: env.isProduction,
    path: '/',
    maxAge: 1000 * 60 * 60 * 24 * 7,
  });
  return token;
}

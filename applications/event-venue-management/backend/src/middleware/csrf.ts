import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { randomToken, timingSafeEqual } from '../utils/crypto.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Origin of the browser request, derived from Origin or Referer. */
function requestOrigin(req: Request): string | null {
  const origin = req.header('origin');
  if (origin) return origin;
  const referer = req.header('referer');
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return 'invalid';
  }
}

/**
 * Double-submit cookie CSRF protection. The readable csrf cookie is paired with an
 * x-csrf-token header on every mutating request; both must match. Browser-originated
 * mutations must also come from an allowlisted origin, so a leaked token cannot be
 * replayed from a hostile site.
 * Requests without any session cookie skip the double-submit token (login/register
 * bootstrap) but the origin allowlist still applies, which prevents login CSRF.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();

  const origin = requestOrigin(req);
  if (origin && !env.appOrigins.includes(origin)) {
    return next(ApiError.forbidden('This request did not come from an allowed application origin.'));
  }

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

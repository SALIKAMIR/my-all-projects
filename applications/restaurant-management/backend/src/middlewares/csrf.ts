import { Request, Response, NextFunction } from 'express';
import { getEnv } from '@esenziat/config';
import { forbiddenError } from '../error-handler.js';
import { readSessionCookie } from '../auth/cookies.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function allowedOrigins(): string[] {
  return getEnv()
    .ESENZIAT_ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * CSRF defence for cookie-based authentication.
 *
 * SameSite=Lax already blocks cross-site form posts, and this adds an Origin check:
 *  - a supplied Origin (or Referer) must be allow-listed;
 *  - cookie-authenticated unsafe requests must carry an allowed Origin, so a
 *    cross-site form cannot silently mutate data.
 * Non-browser clients without a session cookie (e.g. public ordering, login) are
 * unaffected.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();

  const originHeader = req.headers.origin;
  const referer = req.headers.referer;
  let origin = typeof originHeader === 'string' ? originHeader : null;

  if (!origin && typeof referer === 'string') {
    try {
      origin = new URL(referer).origin;
    } catch {
      origin = null;
    }
  }

  // Same-origin requests are inherently safe (an attacker's page has a different origin).
  const requestOrigin = `${req.protocol}://${req.get('host')}`;
  if (origin && origin !== requestOrigin && !allowedOrigins().includes(origin)) {
    return next(forbiddenError('this origin'));
  }

  const hasSession = Boolean(readSessionCookie(req.headers.cookie));
  if (hasSession && !origin) {
    return next(forbiddenError('this origin'));
  }

  next();
}

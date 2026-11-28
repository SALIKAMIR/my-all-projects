import express, { Application } from 'express';
import { json, urlencoded } from 'express';
import compression from 'compression';
import helmet from 'helmet';
import { corsMiddleware } from './cors.js';
import { requestIdMiddleware } from './middlewares/request-id.js';
import { rateLimiter, resetRateLimitStore } from './middlewares/rate-limit.js';
import { authMiddleware, tenantContextMiddleware, devImpersonationMiddleware } from './middlewares/auth-session.js';
import { csrfProtection } from './middlewares/csrf.js';
import { errorHandler } from './error-handler.js';
import { env } from './env.js';

export function createApp(): Application {
  const app = express();

  // Security headers
  app.use(
    helmet({
      contentSecurityPolicy: false, // site-specific; tighten per route in production
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      referrerPolicy: { policy: 'no-referrer-when-downgrade' },
    }),
  );

  // Trust proxy in production only
  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(corsMiddleware);
  app.use(requestIdMiddleware);
  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ extended: true, limit: '1mb' }));
  app.use(compression({ level: 6 }));
  app.use(csrfProtection);

  // Dev impersonation must run after auth bypass but before authorization
  app.use(authMiddleware);
  app.use(devImpersonationMiddleware);
  app.use(tenantContextMiddleware);

  // Rate limiting
  app.use(rateLimiter({ windowMs: 60_000, maxRequests: 300 }));

  return app;
}

export { errorHandler, resetRateLimitStore };

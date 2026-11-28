import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { apiRouter } from './routes/index.js';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './utils/http.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );
  app.use(
    cors({
      origin(origin, callback) {
        // Same-origin/no-origin (curl, server-to-server) is allowed; browser origins must be whitelisted.
        // Disallowed origins receive no CORS grant instead of an error, so the request reaches
        // the CSRF/origin guard and fails closed with a 403 rather than a 500.
        if (!origin || env.appOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'x-csrf-token', 'x-org-id'],
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());

  // API responses carry session-scoped data and must never be stored by browsers or proxies.
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(csrfProtection);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'essenziat-api', version: '1.0.0', time: new Date().toISOString() });
  });

  app.use('/api', apiRouter);
  // Unknown API paths must stay JSON 404s; otherwise the SPA catch-all below would
  // answer them with index.html and a 200, hiding client and integration mistakes.
  app.use('/api', notFoundHandler);

  // In production the API also serves the built SPA, so the whole product runs on one
  // origin and the browser never needs a hardcoded API URL.
  if (env.isProduction) {
    const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { index: false, maxAge: '1h' }));
      app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
    } else {
      console.warn(`[api] Frontend build not found at ${distDir}. Run \`npm run build\` first.`);
    }
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

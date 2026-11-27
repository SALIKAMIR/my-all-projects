import { createServer } from 'node:http';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createApp, errorHandler, resetRateLimitStore } from './app.js';
import { healthRouter } from './health.js';
import { createV1Router } from './router/index.js';
import { env } from './env.js';
import { logger } from './logger.js';
import { shutdownDb } from '@esenziat/db';
import { resetRateLimitStore as _reset } from './middlewares/rate-limit.js';

const app = createApp();

// API
app.use('/api/v1', createV1Router());

// Health
app.get('/api/health', healthRouter());
app.head('/api/health', (_req, res) => res.sendStatus(200));

// Auth is already attached in createApp via authMiddleware.

// Error handling must be last
app.use(errorHandler);

// Favicon / static noop
app.use((_req, res) => res.sendStatus(404));

// Dynamic port binding
const desiredPort = Number(process.env.PORT ?? 0);
const host = process.env.HOST ?? '127.0.0.1';
const server = createServer(app);

server.on('error', (err) => {
  logger.error({ err }, 'server error');
  process.exitCode = 1;
});

server.listen(desiredPort, host, () => {
  const address = server.address();
  const actualPort = address && typeof address !== 'string' ? address.port : null;
  if (!actualPort || typeof actualPort !== 'number') {
    logger.error({ port: desiredPort, host }, 'could not determine bound port');
    process.exitCode = 1;
    return;
  }

  const appUrl = `http://${host}:${actualPort}`;
  const apiUrl = `${appUrl}/api/v1`;
  const healthUrl = `${appUrl}/api/health`;

  logger.info({ host, port: actualPort, appUrl, apiUrl, healthUrl, environment: env.ESENZIAT_ENV }, 'server ready');

  // Write a marker file so the launcher/PWA workflow can read the real URL
  try {
    const runDir = process.env.ESENZIAT_RUN_DIR ?? process.cwd();
    const dir = runDir;
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    const urlFile = path.join(dir, 'esenziat-url.txt');
    writeFileSync(urlFile, `${appUrl}\n`, 'utf8');
    logger.info({ urlFile }, 'wrote application URL marker');
  } catch (err) {
    logger.warn({ err }, 'could not write application URL marker');
  }

  // Write global port marker for DB launcher interoperability
  try {
    const portMarker = process.env.ESENZIAT_APP_PORT_MARKER;
    if (portMarker) {
      const { writeFileSync, mkdirSync, existsSync } = require('node:fs');
      const dir = path.dirname(portMarker);
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
      writeFileSync(portMarker, String(actualPort), 'utf8');
    }
  } catch {}
});

const shutdown = async (signal: string) => {
  logger.info({ signal }, 'shutdown initiated');
  try {
    server.close(() => {
      logger.info('http server closed');
    });
  } catch {}

  // Allow in-flight requests to finish briefly
  await new Promise((resolve) => setTimeout(resolve, 1500));

  try {
    await shutdownDb();
  } catch {}

  resetRateLimitStore();
  logger.info('shutdown complete');
  process.exit(0);
};

// Owned shutdown signals only — never kill unrelated processes
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('uncaughtException', (err) => {
  logger.error({ err }, 'uncaught exception');
  process.exitCode = 1;
});

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'unhandled rejection');
  process.exitCode = 1;
});

// TEMPORARY: log unhandled rejections to a file for debugging
process.on('unhandledRejection', (reason) => {
  const fs = require('fs');
  const path = require('path');
  const logFile = path.join(process.cwd(), 'unhandled-rejection.log');
  try {
    fs.appendFileSync(logFile, `UNHANDLED REJECTION at ${new Date().toISOString()}:\n${String(reason)}\n${reason && typeof reason === 'object' ? JSON.stringify(reason, null, 2) : ''}\n---\n`);
  } catch (e) {}
});

import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const nodeEnv = process.env.NODE_ENV ?? 'development';

export const env = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: required('DATABASE_URL'),
  /** Comma separated list of allowed browser origins (frontend dev server origins). */
  appOrigins: (process.env.APP_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  sessionCookie: process.env.SESSION_COOKIE_NAME ?? 'essenziat_session',
  csrfCookie: process.env.CSRF_COOKIE_NAME ?? 'essenziat_csrf',
  sessionDays: Number(process.env.SESSION_TTL_DAYS ?? 14),
  passwordResetMinutes: Number(process.env.PASSWORD_RESET_TTL_MINUTES ?? 30),
  uploadsDir: process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : path.resolve(here, '../../uploads'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 15),
  /**
   * Dev-only helper: when no email provider is configured, password reset links are
   * printed to the API console instead of being emailed. Never enabled in production.
   */
  logResetLinks: (process.env.LOG_RESET_LINKS ?? (nodeEnv === 'production' ? 'false' : 'true')) === 'true',
  seedDemoData: (process.env.SEED_DEMO_DATA ?? 'true') === 'true',
};

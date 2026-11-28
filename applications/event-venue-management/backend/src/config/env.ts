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
const isProduction = nodeEnv === 'production';

/**
 * Production must list its browser origins explicitly. Falling back to localhost
 * (the development default) would silently reject every real same-origin mutation
 * and turn a deployment mistake into a runtime authentication failure.
 */
function parseAppOrigins(): string[] {
  const raw = process.env.APP_ORIGINS;
  if (isProduction && !raw) {
    throw new Error('Missing required environment variable: APP_ORIGINS (required in production)');
  }
  const origins = (raw ?? 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (isProduction && (origins.length === 0 || origins.includes('*'))) {
    throw new Error('APP_ORIGINS must list explicit browser origins in production.');
  }
  return origins;
}

const sessionDays = Number(process.env.SESSION_TTL_DAYS ?? 14);
if (!Number.isFinite(sessionDays) || sessionDays <= 0) {
  throw new Error('SESSION_TTL_DAYS must be a positive number.');
}

export const env = {
  nodeEnv,
  isProduction,
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: required('DATABASE_URL'),
  /** Comma separated list of allowed browser origins (frontend dev server origins). */
  appOrigins: parseAppOrigins(),
  sessionCookie: process.env.SESSION_COOKIE_NAME ?? 'essenziat_session',
  csrfCookie: process.env.CSRF_COOKIE_NAME ?? 'essenziat_csrf',
  sessionDays,
  passwordResetMinutes: Number(process.env.PASSWORD_RESET_TTL_MINUTES ?? 30),
  uploadsDir: process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : path.resolve(here, '../../uploads'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 15),
  /**
   * Dev-only helper: when no email provider is configured, password reset links are
   * printed to the API console instead of being emailed. Production always disables it,
   * even if LOG_RESET_LINKS=true is present in the environment.
   */
  logResetLinks: !isProduction && (process.env.LOG_RESET_LINKS ?? 'true') === 'true',
  /** Demo data is never seeded in production; development keeps the convenience default. */
  seedDemoData: !isProduction && (process.env.SEED_DEMO_DATA ?? 'true') === 'true',
};

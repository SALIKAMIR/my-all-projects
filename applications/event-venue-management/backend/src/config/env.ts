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

const appOrigins = parseAppOrigins();

/** Canonical origin used in emailed links. Must be one of the allowed browser origins. */
function parseAppPublicUrl(): string {
  const raw = process.env.APP_PUBLIC_URL ?? appOrigins[0] ?? 'http://localhost:5173';
  try {
    const parsed = new URL(raw);
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('unsupported protocol');
    if (isProduction && !appOrigins.includes(parsed.origin)) {
      throw new Error('origin must be listed in APP_ORIGINS');
    }
    return parsed.origin;
  } catch (error) {
    throw new Error(`APP_PUBLIC_URL must be an absolute http(s) URL: ${(error as Error).message}`);
  }
}

const appPublicUrl = parseAppPublicUrl();

const emailProvider = (process.env.EMAIL_PROVIDER ?? (process.env.RESEND_API_KEY ? 'resend' : 'none'))
  .trim()
  .toLowerCase();
if (emailProvider !== 'resend' && emailProvider !== 'none') {
  throw new Error('EMAIL_PROVIDER must be either "resend" or "none".');
}
const resendApiKey = process.env.RESEND_API_KEY?.trim() ?? '';
const emailFrom = process.env.EMAIL_FROM?.trim() ?? '';
const resendApiUrl = (process.env.RESEND_API_URL ?? 'https://api.resend.com').replace(/\/+$/, '');
if (emailProvider === 'resend') {
  if (!resendApiKey) throw new Error('RESEND_API_KEY is required when EMAIL_PROVIDER=resend.');
  if (!emailFrom) throw new Error('EMAIL_FROM is required when EMAIL_PROVIDER=resend.');
  try {
    const parsed = new URL(resendApiUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('unsupported protocol');
    const loopback = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(parsed.hostname);
    // Production must use HTTPS; loopback is permitted only for the isolated test harness.
    if (isProduction && parsed.protocol !== 'https:' && !loopback) {
      throw new Error('RESEND_API_URL must use HTTPS in production');
    }
  } catch (error) {
    throw new Error(`RESEND_API_URL must be an absolute URL: ${(error as Error).message}`);
  }
}

export const env = {
  nodeEnv,
  isProduction,
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: required('DATABASE_URL'),
  /** Comma separated list of allowed browser origins (frontend dev server origins). */
  appOrigins,
  /** Canonical browser URL used in emailed links (defaults to the first allowed origin). */
  appPublicUrl,
  sessionCookie: process.env.SESSION_COOKIE_NAME ?? 'essenziat_session',
  csrfCookie: process.env.CSRF_COOKIE_NAME ?? 'essenziat_csrf',
  sessionDays,
  passwordResetMinutes: Number(process.env.PASSWORD_RESET_TTL_MINUTES ?? 30),
  /** Transactional email. `resend` sends password-reset and invitation mail through the Resend API. */
  emailProvider: emailProvider as 'resend' | 'none',
  resendApiKey,
  resendApiUrl,
  emailFrom,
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

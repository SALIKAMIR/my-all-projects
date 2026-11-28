import { z } from 'zod';

/**
 * Centralized environment validation for ESSENZIAT.
 *
 * Local development uses a bypass session so the app can open directly on the dashboard
 * without login screens. Production builds should leave this disabled and wire real auth.
 */
export const envSchema = z.object({
  // Application identity
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),

  ESENZIAT_APP_URL: z
    .string()
    .url()
    .default('http://localhost:3000'),

  ESENZIAT_PUBLIC_APP_URL: z
    .string()
    .url()
    .default('http://localhost:3000'),

  ESENZIAT_ENV: z
    .enum(['development', 'staging', 'production'])
    .default('development'),

  // Development session bypass (NOT for production)
  ESENZIAT_DEV_SESSION_BYPASS: z
    .enum(['1', '0', 'true', 'false'])
    .default('1'),

  // Database
  ESENZIAT_DATABASE_URL: z
    .string()
    .url()
    .default('postgres://postgres:esenziat_dev_pwd@localhost:5432/esenziat'),

  ESENZIAT_DATABASE_POOL_MIN: z
    .string()
    .regex(/^\d+$/)
    .default('2'),

  ESENZIAT_DATABASE_POOL_MAX: z
    .string()
    .regex(/^\d+$/)
    .default('10'),

  ESENZIAT_DATABASE_LOG_QUERIES: z
    .enum(['1', '0', 'true', 'false'])
    .default('1'),

  // Redis / job queue (optional in local dev; used for background jobs in production)
  ESENZIAT_REDIS_URL: z
    .string()
    .url()
    .nullable()
    .default(null),

  // Auth
  ESENZIAT_AUTH_SECRET: z
    .string()
    .min(32)
    .default('esenziat-dev-auth-secret-do-not-use-in-production-32ch'),

  ESENZIAT_ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:3000,http://localhost:5173'),

  // Login attempts allowed per client IP per minute (in-memory limiter).
  ESENZIAT_LOGIN_RATE_LIMIT_MAX: z.string().regex(/^\d+$/).default('10'),

  // Email
  ESENZIAT_EMAIL_PROVIDER: z
    .enum(['log', 'sendgrid', 'ses', 'custom'])
    .default('log'),

  ESENZIAT_EMAIL_FROM: z
    .string()
    .email()
    .default('noreply@essenziat.com'),

  ESENZIAT_SMTP_URL: z.string().url().nullable().default(null),

  // SMS
  ESENZIAT_SMS_PROVIDER: z
    .enum(['log', 'twilio', 'msg91', 'custom'])
    .default('log'),

  ESENZIAT_SMS_FROM: z.string().default('ESSENZIAT'),

  // WhatsApp
  ESENZIAT_WHATSAPP_PROVIDER: z
    .enum(['log', 'twilio', 'wati', 'custom'])
    .default('log'),

  ESENZIAT_WHATSAPP_BUSINESS_ID: z.string().default('essenziat-dev'),

  // Payments
  ESENZIAT_PAYMENT_PROVIDER: z
    .enum(['razorpay', 'log'])
    .default('log'),

  ESENZIAT_RAZORPAY_KEY_ID: z.string().default('rzp_test_esenziat_dev'),
  ESENZIAT_RAZORPAY_KEY_SECRET: z.string().default('esenziat_dev_razorpay_key_secret_placeholder'),
  ESENZIAT_RAZORPAY_WEBHOOK_SECRET: z.string().default('esenziat_dev_webhook_secret_placeholder'),

  ESENZIAT_PAYMENT_SANDBOX: z
    .enum(['1', '0', 'true', 'false'])
    .default('1'),

  // Webhooks + idempotency
  ESENZIAT_API_KEY: z.string().default('esenziat-api-key-dev-only'),
  ESENZIAT_WEBHOOK_SIGNING_SECRET: z.string().default('esenziat-webhook-signing-secret-dev'),

  // Files
  ESENZIAT_STORAGE_PROVIDER: z
    .enum(['local', 's3', 'r2'])
    .default('local'),

  ESENZIAT_STORAGE_LOCAL_DIR: z.string().default('storage/uploads'),

  // Feature flags
  ESENZIAT_FEATURE_PWA: z.enum(['1', '0']).default('1'),
  ESENZIAT_FEATURE_OFFLINE: z.enum(['1', '0']).default('1'),
  ESENZIAT_FEATURE_DIGITAL_MENU: z.enum(['1', '0']).default('1'),
  ESENZIAT_FEATURE_CUSTOMER_SELF_ORDER: z.enum(['1', '0', 'true', 'false']).default('1'),

  // Reporting / exports
  ESENZIAT_DEFAULT_TIMEZONE: z.string().default('Asia/Kolkata'),
  ESENZIAT_DEFAULT_CURRENCY: z.string().default('INR'),
  ESENZIAT_DEFAULT_LANGUAGE: z.string().default('en'),

  // Platform SaaS billing defaults (configurable by platform admin in production)
  ESENZIAT_PLAN_TRIAL_DAYS: z.string().regex(/^\d+$/).default('7'),
  ESENZIAT_PLAN_GRANT_STORAGE_MB: z.string().regex(/^\d+$/).default('512'),
  ESENZIAT_PLAN_GRANT_MAX_BRANCHES: z.string().regex(/^\d+$/).default('5'),
  ESENZIAT_PLAN_GRANT_MAX_STAFF: z.string().regex(/^\d+$/).default('50'),
  ESENZIAT_PLAN_GRANT_MAX_ORDERS_PER_DAY: z.string().regex(/^\d+$/).default('5000'),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Parse env once at startup. In production this should fail loud if required values are wrong.
 * In development we allow the defaults above so local testing is not blocked by missing secrets.
 */
export function loadEnv(): Env {
  const raw: Record<string, string | undefined> = {};

  for (const key of Object.keys(envSchema.shape)) {
    raw[key] = process.env[key] ?? undefined;
  }

  const parsed = envSchema.safeParse(raw);

  if (!parsed.success) {
    console.error(
      '[esenziat] invalid environment:',
      JSON.stringify(parsed.error.flatten().fieldErrors, null, 2),
    );
    // In development we still continue using defaults where possible.
    if (process.env.NODE_ENV === 'development') {
      console.warn('[esenziat] continuing in development mode with fallback defaults.');
      return envSchema.parse({
        ...raw,
        NODE_ENV: 'development',
        ESENZIAT_ENV: 'development',
      });
    }
    throw new Error('Invalid application environment');
  }

  if (parsed.data.NODE_ENV === 'production') {
    const weak: string[] = [
      ['ESENZIAT_AUTH_SECRET', 'esenziat-dev-auth-secret-do-not-use-in-production-32ch'],
      ['ESENZIAT_API_KEY', 'esenziat-api-key-dev-only'],
      ['ESENZIAT_WEBHOOK_SIGNING_SECRET', 'esenziat-webhook-signing-secret-dev'],
      ['ESENZIAT_RAZORPAY_KEY_SECRET', 'esenziat_dev_razorpay_key_secret_placeholder'],
    ]
      .filter(([key, fallback]) => !process.env[key] || process.env[key] === fallback)
      .map(([key]) => key);
    if (weak.length) {
      throw new Error(`Production requires explicit values for: ${weak.join(', ')}`);
    }
  }

  return parsed.data;
}

// Singleton-ish export
let _env: Env | null = null;
export function getEnv(): Env {
  if (!_env) {
    _env = loadEnv();
  }
  return _env;
}

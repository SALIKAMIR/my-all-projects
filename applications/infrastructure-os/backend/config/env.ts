import 'dotenv/config';
import path from 'node:path';

function bool(value: string | undefined, fallback = false): boolean {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

const root = process.cwd();

function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: num(process.env.PORT, 4000),
  host: (process.env.HOST ?? '127.0.0.1').trim() || '127.0.0.1',
  allowPublicHost: bool(process.env.ALLOW_PUBLIC_EXPOSURE, false),
  appOrigin: (process.env.APP_ORIGIN ?? 'http://localhost:5173').replace(/\/$/, ''),
  databaseUrl: (process.env.DATABASE_URL ?? '').trim() || null,
  pgliteDir: path.resolve(root, process.env.PGLITE_DIR ?? '.data/pglite'),
  storageDir: path.resolve(root, process.env.STORAGE_DIR ?? '.data/storage'),
  storageDriver: process.env.STORAGE_DRIVER ?? 'local',

  sessionTtlHours: num(process.env.SESSION_TTL_HOURS, 12),
  seed: {
    adminEmail: process.env.SEED_ADMIN_EMAIL ?? 'admin@essenziat.dev',
    adminPassword: process.env.SEED_ADMIN_PASSWORD ?? 'Essenziat!2026',
    sampleData: bool(process.env.SEED_SAMPLE_DATA, true),
  },
  ai: {
    provider: process.env.AI_PROVIDER ?? 'freebuff',
    baseUrl: (process.env.AI_BASE_URL ?? 'https://freebuff.com/api/v1/paid').replace(/\/$/, ''),
    apiKey: (process.env.AI_API_KEY ?? '').trim(),
    model: (process.env.AI_MODEL ?? '').trim(),
    timeoutMs: num(process.env.AI_TIMEOUT_MS, 45000),
    maxOutputTokens: num(process.env.AI_MAX_OUTPUT_TOKENS, 1200),
  },
  smtp: {
    host: (process.env.SMTP_HOST ?? '').trim(),
    port: num(process.env.SMTP_PORT, 587),
    user: (process.env.SMTP_USER ?? '').trim(),
    password: (process.env.SMTP_PASSWORD ?? '').trim(),
    from: process.env.SMTP_FROM ?? 'no-reply@essenziat.local',
  },
  uploadMaxBytes: 25 * 1024 * 1024,
  automationEnabled: bool(process.env.AUTOMATION_ENABLED, true),
};

export type AppEnv = typeof env;

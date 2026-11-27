/**
 * Platform configuration.
 *
 * One loader for the gateway/identity/events services. It fails closed in
 * production: no default secret, no default origin.
 */

import { z } from 'zod'
import { ConfigurationError } from '@essenziat/authentication'

export const platformEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PLATFORM_GATEWAY_PORT: z.coerce.number().int().min(1).max(65_535).default(8080),
  PLATFORM_GATEWAY_ORIGIN: z.string().url().optional(),
  PLATFORM_SERVICE_TOKEN_SECRET: z.string().optional(),
  PLATFORM_ALLOWED_ORIGINS: z.string().default(''),
  PLATFORM_EVENT_BATCH_SIZE: z.coerce.number().int().min(1).max(500).default(50),
  PLATFORM_HEALTH_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(2500),
})

export type PlatformEnv = z.infer<typeof platformEnvSchema>

export interface PlatformConfig {
  environment: PlatformEnv['NODE_ENV']
  isProduction: boolean
  gateway: { port: number; origin: string | null; allowedOrigins: string[] }
  serviceTokenSecret: string
  events: { batchSize: number }
  health: { timeoutMs: number }
}

export function parseOrigins(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

export function loadPlatformConfig(source: Record<string, string | undefined> = process.env): PlatformConfig {
  const parsed = platformEnvSchema.safeParse(source)
  if (!parsed.success) {
    const fields = parsed.error.flatten().fieldErrors
    throw new ConfigurationError(`Invalid platform environment: ${JSON.stringify(fields)}`)
  }

  const env = parsed.data
  const isProduction = env.NODE_ENV === 'production'
  const secret = env.PLATFORM_SERVICE_TOKEN_SECRET?.trim()

  if (!secret && isProduction) {
    throw new ConfigurationError('PLATFORM_SERVICE_TOKEN_SECRET is required in production')
  }
  if (secret && secret.length < 32) {
    throw new ConfigurationError('PLATFORM_SERVICE_TOKEN_SECRET must be at least 32 characters')
  }

  const allowedOrigins = parseOrigins(env.PLATFORM_ALLOWED_ORIGINS)
  if (isProduction && allowedOrigins.length === 0) {
    throw new ConfigurationError('PLATFORM_ALLOWED_ORIGINS must list at least one origin in production')
  }

  return {
    environment: env.NODE_ENV,
    isProduction,
    gateway: {
      port: env.PLATFORM_GATEWAY_PORT,
      origin: env.PLATFORM_GATEWAY_ORIGIN ?? null,
      allowedOrigins,
    },
    serviceTokenSecret: secret ?? 'development-only-service-token-secret-change-me',
    events: { batchSize: env.PLATFORM_EVENT_BATCH_SIZE },
    health: { timeoutMs: env.PLATFORM_HEALTH_TIMEOUT_MS },
  }
}

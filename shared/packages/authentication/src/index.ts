/**
 * Server-side session primitives.
 *
 * Deliberately Node-only (`node:crypto`). Frontends must never import this module.
 */

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

/** Session tokens are stored as SHA-256 hashes so a database leak cannot be replayed. */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

export function createSessionToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url')
}

export function safeEqualHex(left: string, right: string): boolean {
  if (typeof left !== 'string' || typeof right !== 'string') return false
  if (left.length !== right.length || left.length === 0) return false
  const a = Buffer.from(left, 'hex')
  const b = Buffer.from(right, 'hex')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConfigurationError'
  }
}

export interface SecretResolutionOptions {
  isProduction: boolean
  minLength?: number
  /** Development only: generate an ephemeral secret when none is configured. */
  allowEphemeral?: boolean
}

let ephemeralSecret: string | null = null

/**
 * Resolves a signing secret from configuration.
 *
 * Production fails closed: a missing or weak secret is a startup error, never a
 * silent default. Development may generate an ephemeral secret, which invalidates
 * existing sessions on restart instead of shipping a hardcoded key.
 */
export function resolveSigningSecret(
  name: string,
  value: string | undefined,
  options: SecretResolutionOptions,
): string {
  const minLength = options.minLength ?? 32
  const secret = value?.trim()

  if (secret) {
    if (secret.length < minLength) {
      throw new ConfigurationError(`${name} must be at least ${minLength} characters.`)
    }
    return secret
  }

  if (options.isProduction) {
    throw new ConfigurationError(`${name} is required in production.`)
  }

  if (!options.allowEphemeral) {
    throw new ConfigurationError(`${name} is required.`)
  }

  if (!ephemeralSecret) {
    ephemeralSecret = randomBytes(48).toString('base64url')
  }
  return ephemeralSecret
}

export function parseBearerToken(header: string | undefined | null): string | null {
  if (!header) return null
  const match = /^Bearer\s+(.+)$/i.exec(header.trim())
  return match?.[1]?.trim() || null
}

export interface SessionCookieOptions {
  secure: boolean
  sameSite?: 'lax' | 'strict' | 'none'
  maxAgeSeconds?: number
  path?: string
}

export function sessionCookieAttributes(options: SessionCookieOptions) {
  return {
    httpOnly: true,
    secure: options.secure,
    sameSite: options.sameSite ?? 'lax',
    path: options.path ?? '/',
    ...(options.maxAgeSeconds ? { maxAge: options.maxAgeSeconds } : {}),
  } as const
}

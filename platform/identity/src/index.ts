/**
 * Service identity.
 *
 * Applications authenticate to each other with short-lived HMAC-signed service
 * tokens. A service token identifies the *calling application*; it never grants a
 * user's permissions and never replaces the target application's authorization.
 */

import { createHmac, timingSafeEqual } from 'node:crypto'
import { ConfigurationError } from '@essenziat/authentication'

export interface ServiceTokenPayload {
  /** Application id of the caller. */
  sub: string
  /** Application id of the intended receiver. */
  aud: string
  /** Organization the call is scoped to, when the target requires one. */
  org?: string
  /** Issued-at, seconds since epoch. */
  iat: number
  /** Expiry, seconds since epoch. */
  exp: number
  /** Request id for tracing across services. */
  jti: string
}

export class ServiceTokenError extends Error {
  constructor(message: string, readonly code = 'SERVICE_TOKEN_INVALID') {
    super(message)
    this.name = 'ServiceTokenError'
  }
}

function sign(secret: string, encodedPayload: string): string {
  return createHmac('sha256', secret).update(encodedPayload).digest('base64url')
}

export function createServiceToken(input: {
  subject: string
  audience: string
  secret: string
  organizationId?: string
  ttlSeconds?: number
  requestId?: string
  now?: Date
}): string {
  if (!input.secret || input.secret.length < 32) {
    throw new ConfigurationError('Service token secret must be at least 32 characters')
  }
  const issuedAt = Math.floor((input.now ?? new Date()).getTime() / 1000)
  const payload: ServiceTokenPayload = {
    sub: input.subject,
    aud: input.audience,
    iat: issuedAt,
    exp: issuedAt + (input.ttlSeconds ?? 60),
    jti: input.requestId ?? `${input.subject}-${issuedAt}-${Math.random().toString(36).slice(2, 10)}`,
    ...(input.organizationId ? { org: input.organizationId } : {}),
  }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  return `${encoded}.${sign(input.secret, encoded)}`
}

export function verifyServiceToken(
  token: string,
  options: { secret: string; audience?: string; clockToleranceSeconds?: number; now?: Date },
): ServiceTokenPayload {
  const [encoded, signature] = token.split('.')
  if (!encoded || !signature) throw new ServiceTokenError('Malformed service token')

  const expected = sign(options.secret, encoded)
  const left = Buffer.from(signature)
  const right = Buffer.from(expected)
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    throw new ServiceTokenError('Invalid service token signature')
  }

  let payload: ServiceTokenPayload
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as ServiceTokenPayload
  } catch {
    throw new ServiceTokenError('Malformed service token payload')
  }

  if (options.audience && payload.aud !== options.audience) {
    throw new ServiceTokenError('Service token audience mismatch', 'SERVICE_TOKEN_AUDIENCE')
  }

  const now = Math.floor((options.now ?? new Date()).getTime() / 1000)
  const tolerance = options.clockToleranceSeconds ?? 5
  if (payload.exp + tolerance < now) {
    throw new ServiceTokenError('Service token expired', 'SERVICE_TOKEN_EXPIRED')
  }
  if (payload.iat - tolerance > now) {
    throw new ServiceTokenError('Service token issued in the future', 'SERVICE_TOKEN_CLOCK_SKEW')
  }

  return payload
}

/** Headers a caller must send. The organization header is a *request*, re-validated upstream. */
export function serviceHeaders(token: string, organizationId?: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    'X-Service-Token': token,
    ...(organizationId ? { 'X-Organization-Id': organizationId } : {}),
  }
}

/**
 * Security helpers used by the gateway and by application backends.
 *
 * These are deliberately small, dependency-free and testable: origin checks,
 * CSRF double-submit tokens and the header set every response should carry.
 */

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export interface RequestOrigin {
  origin?: string | null
  host?: string | null
  forwardedHost?: string | null
}

export function normalizeOrigin(value: string): string {
  try {
    const url = new URL(value)
    return `${url.protocol}//${url.host}`
  } catch {
    return ''
  }
}

/**
 * Same-origin check for state-mutating requests.
 *
 * A missing Origin is allowed only for non-browser clients that also send no
 * cookie; the caller decides that by passing `allowMissingOrigin`.
 */
export function isSameOrigin(
  request: RequestOrigin,
  options: { allowedOrigins?: readonly string[]; allowMissingOrigin?: boolean } = {},
): boolean {
  const origin = request.origin ? normalizeOrigin(request.origin) : ''
  if (!origin) return options.allowMissingOrigin ?? false

  const allowed = new Set((options.allowedOrigins ?? []).map(normalizeOrigin).filter(Boolean))
  if (allowed.has(origin)) return true

  const host = request.forwardedHost || request.host
  if (!host) return false

  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

export function assertSameOrigin(
  request: RequestOrigin,
  options: { allowedOrigins?: readonly string[]; allowMissingOrigin?: boolean } = {},
): void {
  if (!isSameOrigin(request, options)) {
    const error = new Error('Cross-site request rejected')
    ;(error as Error & { status?: number }).status = 403
    throw error
  }
}

export function createCsrfToken(secret: string, sessionId: string): string {
  const nonce = randomBytes(18).toString('base64url')
  const signature = createHmac('sha256', secret).update(`${sessionId}.${nonce}`).digest('base64url')
  return `${nonce}.${signature}`
}

export function verifyCsrfToken(secret: string, sessionId: string, token: string | undefined | null): boolean {
  if (!token) return false
  const [nonce, signature] = token.split('.')
  if (!nonce || !signature) return false
  const expected = createHmac('sha256', secret).update(`${sessionId}.${nonce}`).digest('base64url')
  const left = Buffer.from(signature)
  const right = Buffer.from(expected)
  return left.length === right.length && timingSafeEqual(left, right)
}

/** Baseline response headers. CSP stays application-specific. */
export function securityHeaders(): Record<string, string> {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Resource-Policy': 'same-site',
    'Cache-Control': 'private, no-store',
  }
}

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
])

/** Strips hop-by-hop and spoofable identity headers before proxying a request. */
export function sanitizeProxyHeaders(headers: Record<string, string | undefined>): Record<string, string> {
  const blocked = /^(x-forwarded-|x-real-ip|x-identity|x-tenant|x-organization-id|x-user-id)/i
  const output: Record<string, string> = {}
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) continue
    const lower = key.toLowerCase()
    if (HOP_BY_HOP.has(lower) || blocked.test(lower)) continue
    output[lower] = value
  }
  return output
}

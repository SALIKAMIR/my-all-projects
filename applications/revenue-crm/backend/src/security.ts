// Cloudflare Worker Security Middleware & Utilities
import type { Context, MiddlewareHandler } from 'hono'
import type { AppContext } from './env'

// Sliding window in-memory rate limiting map
const rateLimitMap = new Map<string, { count: number; expiresAt: number }>()

export const rateLimiter = (limit: number = 300, windowMs: number = 60_000): MiddlewareHandler<AppContext> => {
  return async (c: Context<AppContext>, next) => {
    const ip = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || '127.0.0.1'
    const now = Date.now()

    let record = rateLimitMap.get(ip)
    if (!record || record.expiresAt < now) {
      record = { count: 1, expiresAt: now + windowMs }
      rateLimitMap.set(ip, record)
    } else {
      record.count += 1
    }

    // Set standard rate limit headers
    c.header('X-RateLimit-Limit', String(limit))
    c.header('X-RateLimit-Remaining', String(Math.max(0, limit - record.count)))

    if (record.count > limit) {
      c.header('Retry-After', String(Math.ceil((record.expiresAt - now) / 1000)))
      return c.json({ error: 'Too many requests. Please slow down.' }, 429)
    }

    await next()
  }
}

// Request size & payload sanity middleware
export const payloadProtection: MiddlewareHandler<AppContext> = async (c, next) => {
  const contentLength = c.req.header('content-length')
  if (contentLength && Number(contentLength) > 5 * 1024 * 1024) {
    return c.json({ error: 'Payload too large. Maximum size is 5MB.' }, 413)
  }
  await next()
}

// Request audit ID and structured logger
export const requestContextMiddleware: MiddlewareHandler<AppContext> = async (c, next) => {
  const requestId = crypto.randomUUID()
  c.header('X-Request-ID', requestId)

  const start = Date.now()
  await next()
  const duration = Date.now() - start

  const status = c.res.status
  if (status >= 400) {
    console.warn(
      JSON.stringify({
        requestId,
        method: c.req.method,
        path: c.req.path,
        status,
        durationMs: duration,
        user: c.get('user')?.sub || 'anonymous',
        timestamp: new Date().toISOString(),
      }),
    )
  }
}

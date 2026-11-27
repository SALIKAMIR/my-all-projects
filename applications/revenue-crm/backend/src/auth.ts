import type { Context, MiddlewareHandler } from 'hono'
import type { AppContext, AppUser, Env } from './env'

/**
 * Authentication boundary.
 *
 * Requests are only authenticated by a verified Freebuff session. There is no
 * default workspace identity and no client-supplied tenant header: both were
 * removed because either one lets an unauthenticated caller read another
 * organization's data.
 */

interface FreebuffAuth {
  getUser(request: Request): Promise<{
    sub: string
    name?: string | null
    email?: string | null
    email_verified?: boolean
    picture?: string | null
  } | null>
}

let freebuffAuth: FreebuffAuth | null | undefined

async function getFreebuffAuth(env: Env): Promise<FreebuffAuth | null> {
  if (!env.FREEBUFF_CLIENT_ID) return null
  if (freebuffAuth !== undefined) return freebuffAuth

  try {
    // Dynamic import: this module is ESM and `require` is not available in a Worker.
    const mod = (await import('@freebuff/auth')) as { createFreebuffAuth?: (options: unknown) => FreebuffAuth }
    if (!mod.createFreebuffAuth) throw new Error('createFreebuffAuth is not exported')
    freebuffAuth = mod.createFreebuffAuth({
      clientId: env.FREEBUFF_CLIENT_ID,
      issuer: env.FREEBUFF_ISSUER,
      baseUrl: env.APP_ORIGIN,
    })
  } catch (error) {
    console.error('[auth] Freebuff authentication is unavailable:', error instanceof Error ? error.message : error)
    freebuffAuth = null
  }

  return freebuffAuth
}

export async function currentUser(env: Env, request: Request): Promise<AppUser | null> {
  const auth = await getFreebuffAuth(env)
  if (!auth) return null

  try {
    const user = await auth.getUser(request)
    if (!user?.sub) return null
    return {
      sub: user.sub,
      name: user.name || user.email || 'Workspace user',
      email: user.email || '',
      email_verified: Boolean(user.email_verified),
      ...(user.picture ? { picture: user.picture } : {}),
    }
  } catch {
    return null
  }
}

/** Injects the verified user or rejects the request with 401. */
export const requireUser: MiddlewareHandler<AppContext> = async (c, next) => {
  const user = await currentUser(c.env, c.req.raw)
  if (!user) {
    c.header('Cache-Control', 'private, no-store')
    return c.json({ error: 'Authentication required.' }, 401)
  }
  c.set('user', user)
  await next()
}

function normalizeOrigin(value: string): string {
  try {
    const url = new URL(value)
    return `${url.protocol}//${url.host}`
  } catch {
    return ''
  }
}

/** CSRF protection for state-mutating requests: same-origin (or configured origin) only. */
export const csrfProtection: MiddlewareHandler<AppContext> = async (c, next) => {
  const method = c.req.method.toUpperCase()
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    if (c.req.header('sec-fetch-site') === 'cross-site') {
      return c.json({ error: 'CSRF violation: cross-site request rejected.' }, 403)
    }

    const origin = c.req.header('origin')
    if (origin) {
      const requestOrigin = normalizeOrigin(origin)
      const host = c.req.header('host')
      const allowed = new Set(
        [c.env.APP_ORIGIN, host ? `https://${host}` : '', host ? `http://${host}` : '']
          .filter((value): value is string => Boolean(value))
          .map(normalizeOrigin),
      )
      if (!requestOrigin || !allowed.has(requestOrigin)) {
        return c.json({ error: 'CSRF violation: untrusted mutation origin.' }, 403)
      }
    }
  }
  await next()
}

export function privateJson<T>(c: Context<AppContext>, body: T, status = 200) {
  c.header('Cache-Control', 'private, no-store')
  return c.json(body as never, status as never)
}

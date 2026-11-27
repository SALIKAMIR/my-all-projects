/**
 * API gateway primitives.
 *
 * The gateway is deliberately thin: it resolves an application from the registry,
 * forwards the request to that application's own API and never performs business
 * logic or tenant authorization itself. The target application re-authenticates
 * and re-authorizes every forwarded request.
 */

import type { ApplicationDescriptor, ApplicationRegistry } from '@essenziat/integration-registry'
import { findApplication } from '@essenziat/integration-registry'
import { sanitizeProxyHeaders } from '@essenziat/platform-security'
import type { HealthReport } from '@essenziat/contracts'

export interface GatewayTarget {
  application: ApplicationDescriptor
  upstreamPath: string
}

export const GATEWAY_PREFIX = '/apps'

/**
 * `/apps/revenue-crm/api/leads` → revenue-crm + `/api/leads`.
 * Anything outside the prefix is not routable through the gateway.
 */
export function resolveGatewayPath(registry: ApplicationRegistry, requestPath: string): GatewayTarget | null {
  if (!requestPath.startsWith(`${GATEWAY_PREFIX}/`)) return null
  const remainder = requestPath.slice(GATEWAY_PREFIX.length + 1)
  const slash = remainder.indexOf('/')
  const applicationId = slash === -1 ? remainder : remainder.slice(0, slash)
  const rest = slash === -1 ? '/' : remainder.slice(slash)

  let application: ApplicationDescriptor
  try {
    application = findApplication(registry, applicationId)
  } catch {
    return null
  }

  if (!application.apiBasePath) return null
  if (!rest.startsWith(application.apiBasePath)) return null

  return { application, upstreamPath: rest }
}

export interface GatewayForwardOptions {
  origin: string
  serviceToken?: string
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

/**
 * Forwards a request. The caller's own Authorization header is preserved; a service
 * token, when supplied, is added separately so the target can distinguish a user
 * session from a service call.
 */
export async function forwardRequest(
  request: Request,
  target: GatewayTarget,
  options: GatewayForwardOptions,
): Promise<Response> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const url = new URL(target.upstreamPath + new URL(request.url).search, options.origin)
  const headers = sanitizeProxyHeaders(Object.fromEntries(request.headers.entries()))

  if (options.serviceToken) headers['x-service-token'] = options.serviceToken

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 20_000)

  try {
    return await fetchImpl(url, {
      method: request.method,
      headers,
      signal: controller.signal,
      ...(request.method === 'GET' || request.method === 'HEAD' ? {} : { body: await request.text() }),
    })
  } finally {
    clearTimeout(timer)
  }
}

export interface HealthTarget {
  id: string
  origin: string
  healthPath: string | null
}

/** Queries every application health endpoint concurrently; one failure never hides the rest. */
export async function aggregateHealth(
  targets: readonly HealthTarget[],
  options: { timeoutMs?: number; fetchImpl?: typeof fetch; now?: Date } = {},
): Promise<{ overall: 'ok' | 'degraded' | 'down'; checkedAt: string; applications: Record<string, HealthReport> }> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const checkedAt = (options.now ?? new Date()).toISOString()

  const entries = await Promise.all(
    targets.map(async (target): Promise<[string, HealthReport]> => {
      if (!target.healthPath) {
        return [target.id, { status: 'degraded', checkedAt, detail: { reason: 'no health endpoint' } }]
      }
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 2500)
      try {
        const response = await fetchImpl(new URL(target.healthPath, target.origin), {
          signal: controller.signal,
          headers: { accept: 'application/json' },
        })
        if (!response.ok) {
          return [target.id, { status: 'down', checkedAt, detail: { httpStatus: response.status } }]
        }
        const body = (await response.json().catch(() => ({}))) as Record<string, unknown>
        return [target.id, { status: 'ok', checkedAt, detail: body }]
      } catch (error) {
        return [
          target.id,
          { status: 'down', checkedAt, detail: { error: error instanceof Error ? error.message : 'unreachable' } },
        ]
      } finally {
        clearTimeout(timer)
      }
    }),
  )

  const applications = Object.fromEntries(entries)
  const statuses = Object.values(applications).map((report) => report.status)
  const overall = statuses.every((status) => status === 'ok')
    ? 'ok'
    : statuses.every((status) => status === 'down')
      ? 'down'
      : 'degraded'

  return { overall, checkedAt, applications }
}

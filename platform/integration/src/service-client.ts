/**
 * Service-to-service client.
 *
 * Resolves the target from the registry, signs a short-lived service token and
 * calls the target's own API. Business data always comes from the producer's API —
 * never from another application's database.
 */

import { createApiClient, ApiRequestError, type ApiClient } from '@essenziat/api-client'
import { createServiceToken, serviceHeaders } from '@essenziat/platform-identity'
import type { ApplicationDescriptor, ApplicationRegistry } from './registry.js'
import { findApplication } from './registry.js'

export interface ServiceClientOptions {
  registry: ApplicationRegistry
  /** Application id of the caller. */
  callerId: string
  /** Shared HMAC secret used to sign service tokens. */
  secret: string
  /** Origin for each application id, e.g. from environment configuration. */
  origins: Record<string, string>
  fetchImpl?: typeof fetch
  timeoutMs?: number
  now?: Date
}

export interface ServiceCallOptions {
  organizationId?: string
  query?: Record<string, string | number | boolean | null | undefined>
  body?: unknown
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
}

export class IntegrationError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 0,
  ) {
    super(message)
    this.name = 'IntegrationError'
  }
}

export function createServiceClient(options: ServiceClientOptions) {
  const { registry, callerId, secret, origins } = options

  function clientFor(targetId: string): { client: ApiClient; descriptor: ApplicationDescriptor } {
    const descriptor = findApplication(registry, targetId)
    if (!descriptor.apiBasePath) {
      throw new IntegrationError(`${targetId} does not expose an HTTP API`, 'NO_API')
    }
    const origin = origins[targetId]
    if (!origin) {
      throw new IntegrationError(`No origin configured for ${targetId}`, 'NO_ORIGIN')
    }
    return {
      descriptor,
      client: createApiClient({ baseUrl: origin, fetchImpl: options.fetchImpl, timeoutMs: options.timeoutMs }),
    }
  }

  return {
    async call<T>(targetId: string, path: string, callOptions: ServiceCallOptions = {}): Promise<T> {
      const { client, descriptor } = clientFor(targetId)

      const token = createServiceToken({
        subject: callerId,
        audience: targetId,
        secret,
        ...(callOptions.organizationId ? { organizationId: callOptions.organizationId } : {}),
        ...(options.now ? { now: options.now } : {}),
      })

      const method = callOptions.method ?? 'GET'

      try {
        return await client.request<T>(method, `${descriptor.apiBasePath}${path}`, {
          headers: serviceHeaders(token, callOptions.organizationId),
          ...(callOptions.query ? { query: callOptions.query } : {}),
          ...(callOptions.body === undefined ? {} : { body: callOptions.body }),
        })
      } catch (error) {
        if (error instanceof ApiRequestError) {
          throw new IntegrationError(
            `${targetId} rejected the call: ${error.message}`,
            error.code,
            error.status,
          )
        }
        throw new IntegrationError(
          `${targetId} is unreachable: ${error instanceof Error ? error.message : 'unknown error'}`,
          'UPSTREAM_UNAVAILABLE',
        )
      }
    },
  }
}

/** Registry-driven capability check before a call is even attempted. */
export function canConsume(registry: ApplicationRegistry, callerId: string, capability: string): boolean {
  const caller = findApplication(registry, callerId)
  return caller.consumes.includes(capability)
}

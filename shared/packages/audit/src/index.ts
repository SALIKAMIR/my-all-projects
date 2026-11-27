/**
 * Audit event contracts.
 *
 * An audit event records *who did what to which record in which organization*.
 * Sinks are pluggable so an application can write to its database, a log stream or
 * both without changing the call sites.
 */

import { redactSecrets } from '@essenziat/common-utilities'

export interface AuditActor {
  userId: string
  email?: string
  type: 'user' | 'service' | 'system'
}

export interface AuditEvent {
  id: string
  action: string
  organizationId: string | null
  actor: AuditActor
  target?: { type: string; id: string }
  outcome: 'success' | 'failure'
  occurredAt: string
  ip?: string
  userAgent?: string
  metadata?: Record<string, unknown>
}

export function createAuditEvent(input: {
  id: string
  action: string
  actor: AuditActor
  organizationId?: string | null
  target?: { type: string; id: string }
  outcome?: 'success' | 'failure'
  ip?: string
  userAgent?: string
  metadata?: Record<string, unknown>
  occurredAt?: Date
}): AuditEvent {
  return {
    id: input.id,
    action: input.action,
    organizationId: input.organizationId ?? null,
    actor: input.actor,
    ...(input.target ? { target: input.target } : {}),
    outcome: input.outcome ?? 'success',
    occurredAt: (input.occurredAt ?? new Date()).toISOString(),
    ...(input.ip ? { ip: input.ip } : {}),
    ...(input.userAgent ? { userAgent: input.userAgent } : {}),
    ...(input.metadata ? { metadata: redactSecrets(input.metadata) as Record<string, unknown> } : {}),
  }
}

export type AuditSink = (event: AuditEvent) => void | Promise<void>

export function createJsonAuditSink(write: (line: string) => void): AuditSink {
  return (event) => {
    write(JSON.stringify(event))
  }
}

export interface AuditDispatcherOptions {
  /** A failing sink must not break the request path. */
  onSinkError?: (error: unknown, event: AuditEvent) => void
}

export function createAuditDispatcher(sinks: readonly AuditSink[], options: AuditDispatcherOptions = {}) {
  const onSinkError =
    options.onSinkError ??
    ((error: unknown) => {
      console.error('[audit] sink failed', error)
    })

  return async (event: AuditEvent): Promise<void> => {
    await Promise.all(
      sinks.map(async (sink) => {
        try {
          await sink(event)
        } catch (error) {
          onSinkError(error, event)
        }
      }),
    )
  }
}

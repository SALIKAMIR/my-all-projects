/**
 * Integration event system.
 *
 * Producing applications write an event to an outbox inside their own transaction;
 * a relay delivers it to subscribers. Events are announcements only — consumers
 * fetch authoritative state through the producer's API.
 */

import type { IntegrationEvent } from '@essenziat/contracts'

export type EventHandler<T = unknown> = (event: IntegrationEvent<T>) => void | Promise<void>

export interface OutboxRecord {
  event: IntegrationEvent
  attempts: number
  nextAttemptAt: string
  deliveredAt?: string
  lastError?: string
}

export interface EventOutbox {
  enqueue(event: IntegrationEvent): Promise<void>
  pending(limit?: number, now?: Date): Promise<OutboxRecord[]>
  markDelivered(eventId: string, at?: Date): Promise<void>
  markFailed(eventId: string, error: string, retryAt: Date): Promise<void>
}

/** Development/test outbox. Durable production outboxes belong to each application's database. */
export class InMemoryOutbox implements EventOutbox {
  private readonly records = new Map<string, OutboxRecord>()

  async enqueue(event: IntegrationEvent): Promise<void> {
    if (this.records.has(event.id)) return
    this.records.set(event.id, {
      event,
      attempts: 0,
      nextAttemptAt: new Date().toISOString(),
    })
  }

  async pending(limit = 50, now = new Date()): Promise<OutboxRecord[]> {
    return [...this.records.values()]
      .filter((record) => !record.deliveredAt && new Date(record.nextAttemptAt) <= now)
      .sort((a, b) => a.event.occurredAt.localeCompare(b.event.occurredAt))
      .slice(0, limit)
  }

  async markDelivered(eventId: string, at = new Date()): Promise<void> {
    const record = this.records.get(eventId)
    if (record) record.deliveredAt = at.toISOString()
  }

  async markFailed(eventId: string, error: string, retryAt: Date): Promise<void> {
    const record = this.records.get(eventId)
    if (!record) return
    record.attempts += 1
    record.lastError = error
    record.nextAttemptAt = retryAt.toISOString()
  }

  size(): number {
    return this.records.size
  }
}

/** Exponential backoff with a cap, jitter-free so retries stay predictable in tests. */
export function nextRetryDelay(attempts: number, baseMs = 1000, maxMs = 5 * 60_000): number {
  return Math.min(maxMs, baseMs * 2 ** Math.max(0, attempts))
}

export interface EventBusOptions {
  onHandlerError?: (error: unknown, event: IntegrationEvent) => void
}

export class EventBus {
  private readonly handlers = new Map<string, EventHandler[]>()

  constructor(private readonly options: EventBusOptions = {}) {}

  subscribe<T>(type: string, handler: EventHandler<T>): () => void {
    const existing = this.handlers.get(type) ?? []
    this.handlers.set(type, [...existing, handler as EventHandler])
    return () => {
      this.handlers.set(type, (this.handlers.get(type) ?? []).filter((entry) => entry !== handler))
    }
  }

  /** A failing subscriber never prevents other subscribers from receiving the event. */
  async publish(event: IntegrationEvent): Promise<{ delivered: number; failed: number }> {
    const handlers = [...(this.handlers.get(event.type) ?? []), ...(this.handlers.get('*') ?? [])]
    let delivered = 0
    let failed = 0

    for (const handler of handlers) {
      try {
        await handler(event)
        delivered += 1
      } catch (error) {
        failed += 1
        this.options.onHandlerError?.(error, event)
      }
    }

    return { delivered, failed }
  }

  subscriberCount(type?: string): number {
    if (type) return (this.handlers.get(type) ?? []).length
    return [...this.handlers.values()].reduce((total, list) => total + list.length, 0)
  }
}

/** Drains an outbox into a bus, recording delivery or scheduled retry. */
export async function relayOutbox(outbox: EventOutbox, bus: EventBus, limit = 50): Promise<number> {
  const records = await outbox.pending(limit)
  let delivered = 0

  for (const record of records) {
    const result = await bus.publish(record.event)
    if (result.failed === 0) {
      await outbox.markDelivered(record.event.id)
      delivered += 1
    } else {
      await outbox.markFailed(record.event.id, `${result.failed} subscriber(s) failed`, new Date(Date.now() + nextRetryDelay(record.attempts)))
    }
  }

  return delivered
}

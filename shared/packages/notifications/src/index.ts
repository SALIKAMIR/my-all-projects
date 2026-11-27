/**
 * Channel-agnostic notifications.
 *
 * Applications describe *what* to notify and *where*; transports decide how. A
 * failing channel never blocks the others and never throws into the caller.
 */

export type NotificationChannel = 'in_app' | 'email' | 'sms' | 'whatsapp' | 'webhook'

export interface NotificationMessage {
  id: string
  channel: NotificationChannel
  to: string
  subject?: string
  body: string
  organizationId?: string
  metadata?: Record<string, unknown>
  createdAt?: string
}

export interface NotificationResult {
  channel: NotificationChannel
  ok: boolean
  providerId?: string
  error?: string
}

export interface NotificationTransport {
  channel: NotificationChannel
  send(message: NotificationMessage): Promise<{ id?: string }>
}

/** Replaces `{{key}}` placeholders; unknown keys are left untouched. */
export function renderTemplate(template: string, variables: Record<string, string | number>): string {
  return template.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (match, key: string) => {
    const value = variables[key]
    return value === undefined ? match : String(value)
  })
}

export function createNotificationMessage(input: {
  id: string
  channel: NotificationChannel
  to: string
  body: string
  subject?: string
  organizationId?: string
  metadata?: Record<string, unknown>
}): NotificationMessage {
  return {
    id: input.id,
    channel: input.channel,
    to: input.to,
    body: input.body,
    ...(input.subject ? { subject: input.subject } : {}),
    ...(input.organizationId ? { organizationId: input.organizationId } : {}),
    ...(input.metadata ? { metadata: input.metadata } : {}),
    createdAt: new Date().toISOString(),
  }
}

export class NotificationDispatcher {
  private readonly transports: Map<NotificationChannel, NotificationTransport>

  constructor(transports: readonly NotificationTransport[]) {
    this.transports = new Map(transports.map((transport) => [transport.channel, transport]))
  }

  supportedChannels(): NotificationChannel[] {
    return [...this.transports.keys()]
  }

  async send(message: NotificationMessage): Promise<NotificationResult> {
    const transport = this.transports.get(message.channel)
    if (!transport) {
      return { channel: message.channel, ok: false, error: `No transport registered for ${message.channel}` }
    }

    try {
      const result = await transport.send(message)
      return {
        channel: message.channel,
        ok: true,
        ...(result.id ? { providerId: result.id } : {}),
      }
    } catch (error) {
      return {
        channel: message.channel,
        ok: false,
        error: error instanceof Error ? error.message : 'Transport failed',
      }
    }
  }

  async sendAll(messages: readonly NotificationMessage[]): Promise<NotificationResult[]> {
    return Promise.all(messages.map((message) => this.send(message)))
  }
}

/**
 * Structured JSON logging shared by the backends.
 *
 * One line per event, secret-redacted, with a pluggable sink so tests can capture
 * output instead of writing to stdout.
 */

import { redactSecrets } from '@essenziat/common-utilities'

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 }

export interface LogEntry {
  ts: string
  level: LogLevel
  service?: string
  message: string
  [key: string]: unknown
}

export interface LoggerOptions {
  level?: LogLevel
  service?: string
  base?: Record<string, unknown>
  sink?: (entry: LogEntry) => void
}

export interface Logger {
  debug(message: string, meta?: Record<string, unknown>): void
  info(message: string, meta?: Record<string, unknown>): void
  warn(message: string, meta?: Record<string, unknown>): void
  error(message: string, meta?: Record<string, unknown>): void
  child(bindings: Record<string, unknown>): Logger
  level: LogLevel
}

function defaultSink(entry: LogEntry): void {
  const line = JSON.stringify(entry)
  if (entry.level === 'error') console.error(line)
  else if (entry.level === 'warn') console.warn(line)
  else console.log(line)
}

export function createLogger(options: LoggerOptions = {}): Logger {
  const level = options.level ?? 'info'
  const threshold = LEVEL_ORDER[level] ?? 20
  const sink = options.sink ?? defaultSink
  const base = options.base ?? {}

  const emit = (entryLevel: LogLevel, message: string, meta?: Record<string, unknown>): void => {
    if (LEVEL_ORDER[entryLevel] < threshold) return
    const entry: LogEntry = {
      ts: new Date().toISOString(),
      level: entryLevel,
      ...(options.service ? { service: options.service } : {}),
      ...(redactSecrets(base) as Record<string, unknown>),
      message,
      ...(meta ? (redactSecrets(meta) as Record<string, unknown>) : {}),
    }
    sink(entry)
  }

  return {
    level,
    debug: (message, meta) => emit('debug', message, meta),
    info: (message, meta) => emit('info', message, meta),
    warn: (message, meta) => emit('warn', message, meta),
    error: (message, meta) => emit('error', message, meta),
    child: (bindings) => createLogger({ ...options, base: { ...base, ...bindings } }),
  }
}

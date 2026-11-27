/**
 * Transport contracts shared by every ESSENZIAT application.
 *
 * A single response envelope keeps the gateway, the API clients and the
 * application backends talking the same language without sharing domain models.
 */

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
  fields?: Record<string, string>;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: PageMeta;
}

export interface ApiFailure {
  success: false;
  error: ApiErrorBody;
}

export type ApiEnvelope<T> = ApiSuccess<T> | ApiFailure;

export const ERROR_CODES = {
  unauthorized: 'UNAUTHORIZED',
  forbidden: 'FORBIDDEN',
  notFound: 'NOT_FOUND',
  validation: 'VALIDATION_ERROR',
  conflict: 'CONFLICT',
  rateLimited: 'RATE_LIMITED',
  internal: 'INTERNAL_ERROR',
  upstream: 'UPSTREAM_UNAVAILABLE',
} as const;

export type KnownErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
export type ErrorCode = KnownErrorCode | (string & {});

export function ok<T>(data: T, meta?: PageMeta): ApiSuccess<T> {
  return meta ? { success: true, data, meta } : { success: true, data };
}

export function fail(
  code: ErrorCode,
  message: string,
  extra?: { details?: unknown; fields?: Record<string, string> },
): ApiFailure {
  return { success: false, error: { code, message, ...(extra ?? {}) } };
}

export function isApiFailure(value: unknown): value is ApiFailure {
  return (
    typeof value === 'object' &&
    value !== null &&
    'success' in value &&
    (value as { success?: unknown }).success === false
  );
}

export function isApiSuccess<T>(value: unknown): value is ApiSuccess<T> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'success' in value &&
    (value as { success?: unknown }).success === true
  );
}

export interface HealthReport {
  status: 'ok' | 'degraded' | 'down';
  checkedAt: string;
  detail?: Record<string, unknown>;
}

/**
 * An integration event is the only supported way to *announce* a business fact to
 * another application. Consumers must still fetch authoritative data through the
 * producer's API; the event payload is a notification, not a shared database row.
 */
export interface IntegrationEvent<T = unknown> {
  id: string;
  type: string;
  source: string;
  version: number;
  occurredAt: string;
  organizationId?: string;
  subject?: string;
  data: T;
}

export function createIntegrationEvent<T>(input: {
  id: string;
  type: string;
  source: string;
  data: T;
  version?: number;
  organizationId?: string;
  subject?: string;
  occurredAt?: Date;
}): IntegrationEvent<T> {
  return {
    id: input.id,
    type: input.type,
    source: input.source,
    version: input.version ?? 1,
    occurredAt: (input.occurredAt ?? new Date()).toISOString(),
    ...(input.organizationId ? { organizationId: input.organizationId } : {}),
    ...(input.subject ? { subject: input.subject } : {}),
    data: input.data,
  };
}

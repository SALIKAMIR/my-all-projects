/**
 * Typed fetch client shared by ESSENZIAT frontends and service callers.
 *
 * Handles both envelope shapes used in the ecosystem (`{success,data,error}` and
 * a bare `{error}`), timeouts, abort signals and CSRF headers.
 */

import { ERROR_CODES, isApiSuccess, type ApiFailure } from '@essenziat/contracts'

export class ApiRequestError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown
  readonly fields?: Record<string, string>

  constructor(
    message: string,
    options: { status: number; code: string; details?: unknown; fields?: Record<string, string> },
  ) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = options.status
    this.code = options.code
    this.details = options.details
    this.fields = options.fields
  }
}

/** `RequestCredentials` lives in the DOM lib; shared code must run on Workers too. */
export type CredentialsMode = 'omit' | 'same-origin' | 'include'

export interface ApiClientOptions {
  baseUrl?: string
  fetchImpl?: typeof fetch
  credentials?: CredentialsMode
  timeoutMs?: number
  defaultHeaders?: Record<string, string>
  /** Called before every mutating request; return a CSRF token or null. */
  getCsrfToken?: () => string | null | undefined
}

export interface RequestOptions {
  body?: unknown
  query?: Record<string, string | number | boolean | null | undefined>
  headers?: Record<string, string>
  signal?: AbortSignal
  timeoutMs?: number
}

type Query = RequestOptions['query']

function buildUrl(baseUrl: string, path: string, query: Query): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null) continue
    search.set(key, String(value))
  }
  const suffix = search.toString()
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${baseUrl}${normalizedPath}${suffix ? `?${suffix}` : ''}`
}

function parseBody(text: string): unknown {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function toError(status: number, payload: unknown): ApiRequestError {
  if (payload && typeof payload === 'object') {
    const failure = payload as Partial<ApiFailure> & { error?: unknown }
    if (failure.error && typeof failure.error === 'object') {
      const body = failure.error as { code?: string; message?: string; details?: unknown; fields?: Record<string, string> }
      return new ApiRequestError(body.message ?? 'Request failed', {
        status,
        code: body.code ?? ERROR_CODES.internal,
        details: body.details,
        fields: body.fields,
      })
    }
    if (typeof failure.error === 'string') {
      return new ApiRequestError(failure.error, { status, code: ERROR_CODES.internal })
    }
  }
  return new ApiRequestError(`Request failed (${status})`, { status, code: ERROR_CODES.internal })
}

export function createApiClient(options: ApiClientOptions = {}) {
  const baseUrl = (options.baseUrl ?? '').replace(/\/+$/, '')
  const fetchImpl = options.fetchImpl ?? globalThis.fetch?.bind(globalThis)
  const timeoutMs = options.timeoutMs ?? 20_000
  const credentials = options.credentials ?? 'same-origin'
  const defaultHeaders = options.defaultHeaders ?? {}

  if (!fetchImpl) {
    throw new Error('createApiClient requires a fetch implementation')
  }

  async function request<T>(method: string, path: string, requestOptions: RequestOptions = {}): Promise<T> {
    const mutating = method !== 'GET' && method !== 'HEAD'
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...defaultHeaders,
      ...requestOptions.headers,
    }

    if (requestOptions.body !== undefined) headers['Content-Type'] = 'application/json'

    if (mutating && options.getCsrfToken) {
      const token = options.getCsrfToken()
      if (token) headers['X-CSRF-Token'] = token
    }

    const controller = new AbortController()
    const budget = requestOptions.timeoutMs ?? timeoutMs
    const timer = setTimeout(() => controller.abort(), budget)
    const abortFromCaller = () => controller.abort()
    requestOptions.signal?.addEventListener('abort', abortFromCaller, { once: true })

    try {
      const response = await fetchImpl(buildUrl(baseUrl, path, requestOptions.query), {
        method,
        headers,
        credentials,
        signal: requestOptions.signal ?? controller.signal,
        ...(requestOptions.body === undefined ? {} : { body: JSON.stringify(requestOptions.body) }),
      })

      const payload = parseBody(await response.text())

      if (!response.ok) throw toError(response.status, payload)

      if (isApiSuccess<T>(payload)) return payload.data
      if (payload && typeof payload === 'object' && 'strictEnvelope' in payload) {
        throw toError(response.status, payload)
      }
      return payload as T
    } catch (error) {
      if (error instanceof ApiRequestError) throw error
      if (error instanceof Error && error.name === 'AbortError') {
        throw new ApiRequestError('Request timed out', { status: 408, code: 'TIMEOUT' })
      }
      throw new ApiRequestError(error instanceof Error ? error.message : 'Network request failed', {
        status: 0,
        code: 'NETWORK_ERROR',
      })
    } finally {
      clearTimeout(timer)
      requestOptions.signal?.removeEventListener('abort', abortFromCaller)
    }
  }

  return {
    request,
    get: <T>(path: string, requestOptions?: RequestOptions) => request<T>('GET', path, requestOptions),
    post: <T>(path: string, body?: unknown, requestOptions?: RequestOptions) =>
      request<T>('POST', path, { ...requestOptions, body }),
    patch: <T>(path: string, body?: unknown, requestOptions?: RequestOptions) =>
      request<T>('PATCH', path, { ...requestOptions, body }),
    put: <T>(path: string, body?: unknown, requestOptions?: RequestOptions) =>
      request<T>('PUT', path, { ...requestOptions, body }),
    delete: <T>(path: string, requestOptions?: RequestOptions) => request<T>('DELETE', path, requestOptions),
  }
}

export type ApiClient = ReturnType<typeof createApiClient>

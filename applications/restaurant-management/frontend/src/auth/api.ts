import { webConfig } from '../env';

export const AUTH_UNAUTHORIZED_EVENT = 'esenziat:auth-unauthorized';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function apiPath(path: string): string {
  const base = webConfig.apiUrl.replace(/\/+$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

/**
 * Authenticated API client.
 * Cookies are HttpOnly, so the browser must include credentials explicitly whenever the
 * API is served from another origin (the production build can inject an absolute API_URL).
 */
export async function apiFetch<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  const response = await fetch(apiPath(path), {
    credentials: 'include',
    ...rest,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(headers ?? {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  if (response.status === 401) {
    // Do not bounce the login screen's own failed attempt through the global handler.
    if (path !== '/auth/login') {
      window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
    }
  }

  if (response.status === 204) return undefined as T;

  const contentType = response.headers.get('content-type') ?? '';
  const payload = contentType.includes('application/json') ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    const error = (payload as { error?: { message?: string; code?: string; details?: unknown } } | null)?.error;
    throw new ApiError(error?.message ?? `Request failed (${response.status})`, response.status, error?.code, error?.details);
  }

  return payload as T;
}

/**
 * Existing pages call `fetch(apiUrl + '/path')` directly. This one-time wrapper makes every
 * API request send the HttpOnly session cookie and funnels 401 responses into the auth
 * provider, without rewriting each page in this batch.
 */
let installed = false;
export function installApiClient(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof Request
          ? input.url
          : input instanceof URL
            ? input.toString()
            : String(input);

    const isApiRequest = url.startsWith(webConfig.apiUrl) || url.startsWith('/api/');
    if (!isApiRequest) return originalFetch(input, init);

    const nextInit: RequestInit = { credentials: 'include', ...init };
    return originalFetch(input, nextInit).then((response) => {
      if (response.status === 401 && !url.includes('/auth/login')) {
        window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
      }
      return response;
    });
  };
}

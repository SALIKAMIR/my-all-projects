/**
 * Single API client for the whole product.
 *
 * The base path is always same-origin `/api`: Vite proxies it to the dynamically chosen
 * backend port in development, and Express serves the built SPA in production.
 */
const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api';
const ORG_STORAGE_KEY = 'essenziat.org';

/**
 * The CSRF token is kept in memory, never in localStorage. Every session/login
 * response carries a fresh token, so a rename of CSRF_COOKIE_NAME on the server does
 * not silently break mutations in the browser.
 */
let csrfToken: string | null = null;

export class ApiError extends Error {
  status: number;
  code: string;
  fields?: Record<string, string[]>;
  details?: unknown;

  constructor(status: number, message: string, code = 'REQUEST_FAILED', fields?: Record<string, string[]>, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.details = details;
  }
}

export function getActiveOrgId(): string | null {
  return localStorage.getItem(ORG_STORAGE_KEY);
}

export function setActiveOrgId(orgId: string | null) {
  if (orgId) localStorage.setItem(ORG_STORAGE_KEY, orgId);
  else localStorage.removeItem(ORG_STORAGE_KEY);
}

function readCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  formData?: FormData;
  query?: Record<string, string | number | boolean | null | undefined>;
};

function buildQuery(query?: RequestOptions['query']) {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const string = params.toString();
  return string ? `?${string}` : '';
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const csrf = csrfToken ?? readCookie('essenziat_csrf');
  if (csrf) headers['x-csrf-token'] = csrf;
  const orgId = getActiveOrgId();
  if (orgId) headers['x-org-id'] = orgId;
  if (!options.formData) headers['content-type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}${buildQuery(options.query)}`, {
      method: options.method ?? 'GET',
      headers,
      credentials: 'include',
      cache: 'no-store',
      body: options.formData ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
      signal: options.signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(0, 'Cannot reach the server. Check that the API is running.', 'NETWORK_ERROR');
  }

  if (response.status === 204) return undefined as T;

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? await response.json().catch(() => null) : null;

  if (typeof payload?.csrfToken === 'string' && payload.csrfToken.length > 0) {
    csrfToken = payload.csrfToken;
  }
  if (response.ok && path === '/auth/logout') csrfToken = null;

  if (!response.ok) {
    if (response.status === 401) {
      window.dispatchEvent(new CustomEvent('essenziat:unauthorized'));
    }
    const error = payload?.error ?? {};
    throw new ApiError(
      response.status,
      error.message ?? `Request failed (${response.status})`,
      error.code ?? 'REQUEST_FAILED',
      error.fields,
      error.details,
    );
  }

  return payload as T;
}

export const api = {
  get: <T>(path: string, query?: RequestOptions['query'], signal?: AbortSignal) => request<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  upload: <T>(path: string, formData: FormData) => request<T>(path, { method: 'POST', formData }),
};

export function documentUrl(id: string, download = false) {
  return `${API_BASE}/documents/${id}${download ? '?download=1' : ''}`;
}

export { API_BASE };

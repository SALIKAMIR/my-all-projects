const API_BASE = '/api/v1';

interface ApiRequestOptions extends Omit<RequestInit, 'params'> {
  params?: Record<string, string | number | boolean | undefined> | URLSearchParams;
}

export interface ApiResult<T = any> {
  success: boolean;
  data?: T;
  error?: { code?: string; message?: string } | any;
}

function normalizeBody(data: unknown): BodyInit {
  if (data === undefined || data === null) {
    return '';
  }
  if (typeof data === 'string') {
    return data;
  }
  return JSON.stringify(data);
}

function buildUrl(endpoint: string, params?: ApiRequestOptions['params']): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
  const url = new URL(`${API_BASE}${endpoint}`, origin);

  if (params instanceof URLSearchParams) {
    url.search = params.toString();
  } else if (params && typeof params === 'object') {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        search.append(key, String(value));
      }
    }
    url.search = search.toString();
  }

  return typeof window !== 'undefined' ? url.pathname + url.search : url.toString();
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<ApiResult<T>> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };

  const providedHeaders = options.headers as Record<string, string> | undefined;
  if (providedHeaders) {
    for (const [key, value] of Object.entries(providedHeaders)) {
      headers[key] = String(value);
    }
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const method = (options.method ?? 'GET').toUpperCase();

  const fetchOptions: RequestInit = {
    method,
    headers,
    credentials: 'include',
  };

  if (method !== 'GET' && method !== 'HEAD') {
    fetchOptions.body = normalizeBody(options.body);
  }

  const res = await fetch(buildUrl(endpoint, options.params), fetchOptions);

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    json = undefined;
  }

  const body = (json ?? {}) as { success?: boolean; data?: unknown; error?: any; message?: string };

  if (!res.ok) {
    const message =
      body?.error?.message ||
      body?.message ||
      (res.status === 401 ? 'Your session has expired. Please sign in again.' : `Request failed with status ${res.status}`);
    throw new Error(message);
  }

  return {
    success: body.success === true,
    data: body.data as T | undefined,
    error: body.error,
  };
}

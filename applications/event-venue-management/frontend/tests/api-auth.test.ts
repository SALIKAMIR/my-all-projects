import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '../src/services/api';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('authenticated API transport', () => {
  it('uses the CSRF token returned by the session endpoint on the next mutation', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ authenticated: false, csrfToken: 'session-token' }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await api.get('/auth/session');
    await api.post('/auth/logout');

    const [, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(init.credentials).toBe('include');
    expect(init.cache).toBe('no-store');
    expect((init.headers as Record<string, string>)['x-csrf-token']).toBe('session-token');
  });

  it('signals expired sessions when the API answers 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Your session has expired.' } }, 401),
      ),
    );
    const onUnauthorized = vi.fn();
    window.addEventListener('essenziat:unauthorized', onUnauthorized);

    await expect(api.get('/events')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    window.removeEventListener('essenziat:unauthorized', onUnauthorized);
  });
});

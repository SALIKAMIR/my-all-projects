import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AUTH_UNAUTHORIZED_EVENT, apiFetch } from './api';
import type { AuthState, AuthUser } from './session';

interface LoginResponse {
  user: AuthUser;
}

interface AuthContextValue {
  state: AuthState;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  const refresh = useCallback(async () => {
    try {
      const data = await apiFetch<LoginResponse>('/auth/me');
      if (data?.user?.id) {
        setState({ status: 'authenticated', user: data.user });
      } else {
        setState({ status: 'anonymous' });
      }
    } catch {
      // A missing, expired or revoked session is an anonymous state, not an error page.
      setState({ status: 'anonymous' });
    }
  }, []);

  // Restore the session once on boot (browser refresh).
  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Any protected API 401 (expired/revoked session) drops the UI to the login screen.
  useEffect(() => {
    const onUnauthorized = () => setState({ status: 'anonymous' });
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiFetch<LoginResponse>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setState({ status: 'authenticated', user: data.user });
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } finally {
      // The server revokes the session; the UI clears regardless of network errors.
      setState({ status: 'anonymous' });
    }
  }, []);

  const value = useMemo(() => ({ state, login, logout, refresh }), [state, login, logout, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}

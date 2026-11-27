import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Role, Session } from '../types';
import { api, setActiveOrgId, getActiveOrgId } from '../services/api';
import { fetchSession, sessionKey, type LoginInput, type RegisterInput } from '../services/session';

type AuthContextValue = {
  session: Session | undefined;
  isLoading: boolean;
  isAuthenticated: boolean;
  user: Session['user'];
  organization: Session['organization'];
  role: Role | undefined;
  organizations: NonNullable<Session['organizations']>;
  permissions: string[];
  can: (permission: string) => boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  switchOrganization: (orgId: string) => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const sessionQuery = useQuery({
    queryKey: sessionKey,
    queryFn: ({ signal }) => fetchSession(signal),
    retry: false,
    staleTime: 60_000,
  });

  // Keep the organization header aligned with the active membership returned by the server.
  useEffect(() => {
    const session = sessionQuery.data;
    if (!session?.authenticated) return;
    const stored = getActiveOrgId();
    const valid = session.organizations?.some((org) => org.id === stored);
    if (!valid && session.activeOrganizationId) setActiveOrgId(session.activeOrganizationId);
  }, [sessionQuery.data]);

  useEffect(() => {
    const onUnauthorized = () => {
      queryClient.setQueryData<Session>(sessionKey, (current) =>
        current ? { ...current, authenticated: false, user: undefined, organization: null } : { authenticated: false },
      );
    };
    window.addEventListener('essenziat:unauthorized', onUnauthorized);
    return () => window.removeEventListener('essenziat:unauthorized', onUnauthorized);
  }, [queryClient]);

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: sessionKey });
  }, [queryClient]);

  const login = useCallback(
    async (input: LoginInput) => {
      await api.post('/auth/login', input);
      await refresh();
    },
    [refresh],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      await api.post('/auth/register', input);
      await refresh();
    },
    [refresh],
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setActiveOrgId(null);
      queryClient.clear();
      await queryClient.invalidateQueries({ queryKey: sessionKey });
    }
  }, [queryClient]);

  const switchOrganization = useCallback(
    async (orgId: string) => {
      setActiveOrgId(orgId);
      queryClient.clear();
      await queryClient.invalidateQueries({ queryKey: sessionKey });
    },
    [queryClient],
  );

  const session = sessionQuery.data;
  const permissions = useMemo(() => session?.permissions ?? [], [session?.permissions]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      isLoading: sessionQuery.isLoading,
      isAuthenticated: Boolean(session?.authenticated),
      user: session?.user,
      organization: session?.organization ?? null,
      role: session?.role,
      organizations: session?.organizations ?? [],
      permissions,
      can: (permission: string) => permissions.includes(permission),
      login,
      register,
      logout,
      switchOrganization,
      refresh,
    }),
    [session, sessionQuery.isLoading, permissions, login, register, logout, switchOrganization, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}

export function usePermission(permission: string) {
  const { can } = useAuth();
  return can(permission);
}

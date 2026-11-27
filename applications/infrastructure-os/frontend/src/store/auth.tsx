import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, setDemoRole } from '@/lib/api';
import type { Me, RoleOption } from '@/lib/types';

interface WorkspaceContextValue {
  me: Me | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  setRole: (roleKey: string) => void;
  roles: RoleOption[];
  activeRole: string | null;
  has: (permission: string) => boolean;
  isClient: boolean;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

/**
 * Local workspace provider. There is no login, session or logout: the app
 * resolves the local workspace on load and keeps only an operational role
 * preview in localStorage.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await api.get<Me>('/api/session');
      setMe(data);
      setDemoRole(data.activeRole);
      setError(null);
    } catch (err) {
      setMe(null);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setRole = useCallback((roleKey: string) => {
    localStorage.setItem('ess.demoRole', roleKey);
    setDemoRole(roleKey);
    window.location.reload();
  }, []);

  const has = useCallback(
    (permission: string) => {
      if (!me) return false;
      if (me.user?.isSuperAdmin) return true;
      return me.permissions.includes(permission);
    },
    [me],
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      me,
      loading,
      error,
      refresh,
      setRole,
      roles: me?.roles ?? [],
      activeRole: me?.activeRole ?? null,
      has,
      isClient: me?.activeRole === 'client',
    }),
    [me, loading, error, refresh, setRole, has],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useAuth(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}

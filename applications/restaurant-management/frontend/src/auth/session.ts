/**
 * Pure authentication state helpers.
 *
 * Kept free of React so the login/logout/restore rules can be unit-tested without a DOM.
 */
export interface AuthUser {
  id: string;
  tenantId: string;
  organizationId: string;
  branchId: string | null;
  email: string | null;
  fullName: string | null;
  roleSlug: string;
  status: string;
  permissions: string[];
}

export type AuthState =
  | { status: 'loading' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; user: AuthUser };

export type RouteDecision =
  | { kind: 'loading' }
  | { kind: 'login' }
  | { kind: 'redirect'; to: string }
  | { kind: 'app' };

export const LOGIN_PATH = '/login';

export function isAuthenticated(state: AuthState): state is { status: 'authenticated'; user: AuthUser } {
  return state.status === 'authenticated';
}

export function hasUiPermission(state: AuthState, permission: string): boolean {
  return isAuthenticated(state) && state.user.permissions.includes(permission);
}

/**
 * Route-level decision used by the app shell:
 * - unauthenticated users always land on /login (preserving no redirect loops);
 * - authenticated users visiting /login are sent to the dashboard;
 * - everything else renders the app shell.
 */
export function resolveRoute(state: AuthState, pathname: string): RouteDecision {
  const path = pathname.split('?')[0].split('#')[0] || '/';

  if (state.status === 'loading') return { kind: 'loading' };

  if (state.status === 'anonymous') {
    return path === LOGIN_PATH ? { kind: 'login' } : { kind: 'redirect', to: LOGIN_PATH };
  }

  return path === LOGIN_PATH ? { kind: 'redirect', to: '/' } : { kind: 'app' };
}

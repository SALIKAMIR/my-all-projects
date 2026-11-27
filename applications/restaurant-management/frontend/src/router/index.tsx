import React, { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react';

export interface RouterLocation {
  pathname: string;
  search: string;
  hash: string;
}

export interface NavigateOptions {
  replace?: boolean;
}

interface RouterContextValue {
  location: RouterLocation;
  navigate: (to: string, options?: NavigateOptions) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

function readLocation(): RouterLocation {
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
    hash: window.location.hash || '',
  };
}

function toUrlString(to: string): string {
  const next = new URL(to, window.location.origin);
  return `${next.pathname}${next.search}${next.hash}`;
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used within Router');
  return ctx;
}

export function Router({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useState<RouterLocation>(readLocation);

  const navigate = useCallback((to: string, options?: NavigateOptions) => {
    if (!to || typeof to !== 'string') return;

    const target = toUrlString(to);
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;

    if (target !== current) {
      if (options?.replace) {
        window.history.replaceState({}, '', target);
      } else {
        window.history.pushState({}, '', target);
      }
    }

    setLocation(readLocation());
  }, []);

  useEffect(() => {
    const handler = () => setLocation(readLocation());
    window.addEventListener('popstate', handler);
    return () => window.removeEventListener('popstate', handler);
  }, []);

  const value = useMemo(() => ({ location, navigate }), [location, navigate]);

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

function matchWildcard(pattern: string, path: string): boolean {
  const parts = pattern.split('*');
  if (parts.length === 1) return pattern === path;
  if (!path.startsWith(parts[0])) return false;

  let index = parts[0].length;
  for (let i = 1; i < parts.length; i += 1) {
    const part = parts[i];
    if (part === '') {
      if (i === parts.length - 1) return true;
      continue;
    }
    const found = path.indexOf(part, index);
    if (found === -1) return false;
    index = found + part.length;
  }

  return index === path.length;
}

/**
 * Matches a route pattern against a pathname.
 * - `/` matches only the root path
 * - `/orders` matches `/orders` and nested `/orders/:id`
 * - `/orders/*` matches `/orders/anything/deeper`
 * - `*` matches everything (only used by <Routes> as a fallback)
 */
export function matchPath(pattern: string, pathname: string): boolean {
  const path = pathname.split('?')[0].split('#')[0] || '/';
  const normalized = pattern.startsWith('/') ? pattern : `/${pattern}`;

  if (normalized === '*') return true;
  if (normalized === '/') return path === '/';

  if (normalized.includes('*')) return matchWildcard(normalized, path);

  return path === normalized || path.startsWith(`${normalized}/`);
}

export interface RouteProps {
  path: string;
  element: React.ReactNode;
}

export function Route({ path, element }: RouteProps) {
  const { location } = useRouter();

  // Wildcard routes are resolved by <Routes> as a fallback only, so a standalone
  // wildcard route never swallows every page.
  if (path === '*') return null;

  return matchPath(path, location.pathname) ? <>{element}</> : null;
}

export function Routes({ children }: { children: React.ReactNode }) {
  const { location } = useRouter();

  const routes = React.Children.toArray(children).filter(
    (child): child is React.ReactElement<RouteProps> =>
      React.isValidElement<RouteProps>(child) && typeof child.props.path === 'string',
  );

  const matched = routes.find(
    (route) => route.props.path !== '*' && matchPath(route.props.path, location.pathname),
  );
  if (matched) return <>{matched.props.element}</>;

  const fallback = routes.find((route) => route.props.path === '*');
  return fallback ? <>{fallback.props.element}</> : null;
}

export { Link } from './Link';

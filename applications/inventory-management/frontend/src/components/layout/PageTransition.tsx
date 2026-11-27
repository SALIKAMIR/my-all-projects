import { useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';

/** Replays a short, calm entrance whenever the route changes. */
export default function PageTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className="route-enter">
      {children}
    </div>
  );
}

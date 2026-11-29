import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { ALL_NAV_ITEMS } from './navigation';

/**
 * Directional route transition: moving forward in the module order enters
 * from the right, moving back enters from the left. Only transform/opacity
 * animate, and reduced-motion users get the static page.
 */
export default function PageTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const currentIndex = Math.max(0, ALL_NAV_ITEMS.findIndex((item) =>
    item.to === '/' ? pathname === '/' : pathname === item.to || pathname.startsWith(`${item.to}/`),
  ));
  const previousIndex = useRef(currentIndex);
  const directionRef = useRef<'is-forward' | 'is-back'>('is-forward');

  if (previousIndex.current !== currentIndex) {
    directionRef.current = currentIndex < previousIndex.current ? 'is-back' : 'is-forward';
  }

  const direction = directionRef.current;

  useEffect(() => {
    previousIndex.current = currentIndex;
  }, [currentIndex]);

  return (
    <div key={pathname} className={`route-enter ${direction}`}>
      {children}
    </div>
  );
}

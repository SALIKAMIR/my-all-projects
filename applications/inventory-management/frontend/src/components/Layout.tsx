import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import AuroraBackground from './background/AuroraBackground';
import CommandPalette from './CommandPalette';
import AccountSecurityModal from './AccountSecurityModal';
import FloatingSidebar from './layout/FloatingSidebar';
import Topbar from './layout/Topbar';
import MobileDrawer from './layout/MobileDrawer';
import ModuleTabs from './layout/ModuleTabs';
import PageTransition from './layout/PageTransition';
import { findNavItem } from './layout/navigation';
import { useApi } from '../lib/useApi';
import { api } from '../api';
import { useAuth } from '../providers/AuthProvider';

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/**
 * Application shell: atmospheric background, floating navigation rail,
 * inset workspace, contextual topbar and animated route content.
 */
export default function Layout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const now = useClock();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const drawerWasOpen = useRef(false);
  const { data: notificationData } = useApi(api.notifications, []);
  const { user, logout } = useAuth();
  const active = findNavItem(location.pathname);

  useEffect(() => {
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  /* Return keyboard focus to the trigger once the drawer has left the DOM. */
  useEffect(() => {
    if (drawerWasOpen.current && !drawerOpen) {
      document.querySelector<HTMLButtonElement>('.mobile-menu-trigger')?.focus();
    }
    drawerWasOpen.current = drawerOpen;
  }, [drawerOpen]);

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to workspace content
      </a>
      <AuroraBackground />
      <CommandPalette />

      <div className="app">
        <FloatingSidebar />

        <main id="main-content" className="main route-shell" tabIndex={-1}>
          <Topbar
            active={active}
            now={now}
            unread={notificationData?.unreadCount ?? 0}
            user={user}
            onLogout={() => void logout()}
            onOpenSecurity={() => setSecurityOpen(true)}
            onOpenMenu={() => setDrawerOpen(true)}
            menuOpen={drawerOpen}
          />
          <ModuleTabs />
          <div className="content">
            <PageTransition>{children}</PageTransition>
          </div>
        </main>
      </div>

      {drawerOpen ? <MobileDrawer onClose={closeDrawer} /> : null}
      <AccountSecurityModal open={securityOpen} onClose={() => setSecurityOpen(false)} />
    </>
  );
}

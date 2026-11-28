import React, { useState } from 'react';
import { useRouter } from '../router';
import { Link } from '../router/Link';
import { webConfig } from '../env';
import { useAuth } from '../auth/AuthContext';
import { navPathsForRole, roleLabel } from '../auth/navigation';

interface LayoutProps {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  children: React.ReactNode;
}

interface NavItem {
  to: string;
  label: string;
  icon: string;
}

const navItems: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: 'dashboard' },
  { to: '/pos', label: 'Point of Sale', icon: 'orders' },
  { to: '/tables', label: 'Floor & Tables', icon: 'dashboard' },
  { to: '/orders', label: 'Orders', icon: 'orders' },
  { to: '/kitchen', label: 'Kitchen Display', icon: 'kitchen' },
  { to: '/menu', label: 'Menu Catalog', icon: 'menu' },
  { to: '/inventory', label: 'Inventory & Costing', icon: 'inventory' },
  { to: '/purchasing', label: 'Purchasing & GRN', icon: 'inventory' },
  { to: '/taxes', label: 'Taxes & GST', icon: 'reports' },
  { to: '/reports', label: 'Reports & Analytics', icon: 'reports' },
  { to: '/customers', label: 'Customers', icon: 'customers' },
  { to: '/loyalty', label: 'Loyalty Rewards', icon: 'loyalty' },
  { to: '/reservations', label: 'Reservations', icon: 'reservations' },
  { to: '/staff', label: 'Staff Directory', icon: 'staff' },
  { to: '/shifts', label: 'Shifts & Registers', icon: 'shifts' },
  { to: '/expenses', label: 'Expenses', icon: 'expenses' },
  { to: '/branches', label: 'Branches', icon: 'branches' },
  { to: '/organizations', label: 'Organizations', icon: 'organizations' },
  { to: '/subscription', label: 'Subscription', icon: 'subscription' },
  { to: '/public-ordering', label: 'Public Ordering', icon: 'public-ordering' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
];

export function Layout({ sidebarOpen, onToggleSidebar, children }: LayoutProps) {
  const { location } = useRouter();
  const { state, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const user = state.status === 'authenticated' ? state.user : null;
  const scopes = navPathsForRole(user?.roleSlug);
  const filteredNav = navItems.filter((n) => scopes.includes(n.to));
  const displayName = user?.fullName || user?.email || 'Staff';
  const initials = displayName.trim().charAt(0).toUpperCase();

  async function handleLogout() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside className={`${sidebarOpen ? 'w-56' : 'w-16'} flex flex-col border-r border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)] transition-all duration-200`}>
        <div className="flex h-14 items-center border-b border-[var(--color-esenziat-border)] px-3">
          <Link to="/" className="flex items-center gap-2 overflow-hidden">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--color-essenziat-accent)] text-[#0b0d0f] text-xs font-bold">E</div>
            {sidebarOpen && <span className="truncate text-sm font-semibold text-[var(--color-esenziat-text)]">{webConfig.brandName}</span>}
          </Link>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 p-2">
          {filteredNav.map((item) => {
            const isActive = item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`group flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[var(--color-essenziat-accent-soft)] text-[var(--color-essenziat-accent)]'
                    : 'text-[var(--color-esenziat-text-muted)] hover:bg-[var(--color-esenziat-surface-2)] hover:text-[var(--color-esenziat-text)]'
                }`}
              >
                <NavIcon name={item.icon} className={sidebarOpen ? '' : 'mx-auto'} />
                {sidebarOpen && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>
        {sidebarOpen && (
          <div className="border-t border-[var(--color-esenziat-border)] p-3">
            <div className="text-xs font-medium text-[var(--color-esenziat-text-muted)]">{webConfig.brandCompany}</div>
          </div>
        )}
      </aside>

      {/* Main */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Topbar */}
        <header className="flex h-14 items-center justify-between border-b border-[var(--color-esenziat-border)] px-4">
          <div className="flex items-center gap-3">
            <button type="button" onClick={onToggleSidebar} className="rounded-md p-1.5 text-[var(--color-esenziat-text-muted)] hover:bg-[var(--color-esenziat-surface-2)] hover:text-[var(--color-esenziat-text)]">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12h18M3 6h18M3 18h18" /></svg>
            </button>
            <div className="text-sm font-medium text-[var(--color-esenziat-text)]">{webConfig.brandName}</div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-full bg-[var(--color-esenziat-surface-2)] px-2.5 py-1 text-sm border border-[var(--color-esenziat-border)]">
              <div className="h-6 w-6 rounded-full bg-[var(--color-essenziat-accent)] text-white text-xs font-bold flex items-center justify-center">
                {initials}
              </div>
              <div className="truncate max-w-[160px]">
                <div className="text-[var(--color-esenziat-text)] font-medium truncate">{displayName}</div>
                <div className="text-[var(--color-esenziat-text-muted)] text-[10px]">
                  {roleLabel(user?.roleSlug)} • Light Mode
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="rounded-md border border-[var(--color-esenziat-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-esenziat-text-muted)] hover:bg-[var(--color-esenziat-surface-2)] hover:text-[var(--color-esenziat-text)] disabled:opacity-60"
            >
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </header>

        {/* Content */}
        <main className="flex flex-1 flex-col overflow-auto p-4">
          {children}
        </main>
      </div>
    </div>
  );
}

function NavIcon({ name, className }: { name: string; className?: string }) {
  const icons: Record<string, React.ReactNode> = {
    dashboard: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="7" height="9" rx="1" />
        <rect x="14" y="3" width="7" height="5" rx="1" />
        <rect x="14" y="12" width="7" height="9" rx="1" />
        <rect x="3" y="16" width="7" height="5" rx="1" />
      </svg>
    ),
    organizations: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
        <path d="M9 22V12h6v10" />
      </svg>
    ),
    branches: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
    menu: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 4H4v16M18 4h2M19 13h2M7 20h10" />
      </svg>
    ),
    orders: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z" />
        <path d="M3 6h18" />
        <path d="M16 10a4 4 0 01-8 0" />
      </svg>
    ),
    kitchen: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 3h18v18H3z" />
        <path d="M3 12h18" />
        <path d="M12 3v18" />
      </svg>
    ),
    inventory: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 17l8 4 8-4" />
      </svg>
    ),
    customers: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 00-3-3.87" />
        <path d="M16 3.13a4 4 0 010 7.75" />
      </svg>
    ),
    loyalty: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.86L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
      </svg>
    ),
    reservations: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
    ),
    staff: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 00-3-3.87" />
        <path d="M16 3.13a4 4 0 010 7.75" />
      </svg>
    ),
    shifts: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </svg>
    ),
    expenses: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
      </svg>
    ),
    reports: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 20V10M12 20V4M6 20v-6" />
      </svg>
    ),
    subscription: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="3" width="20" height="14" rx="2" />
        <path d="M8 21h8" />
        <path d="M12 17v4" />
      </svg>
    ),
    'public-ordering': (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3" />
      </svg>
    ),
    settings: (
      <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" />
      </svg>
    ),
  };
  return icons[name] ?? icons.dashboard;
}

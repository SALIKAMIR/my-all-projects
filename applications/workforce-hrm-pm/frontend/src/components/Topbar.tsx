import React, { useEffect, useState } from 'react';
import { Search, Bell, Menu } from 'lucide-react';
import { GlobalSearch } from './GlobalSearch';

interface TopbarProps {
  pageTitle: string;
  breadcrumb?: string;
  user: string;
  unreadNotificationsCount: number;
  pendingApprovals: number;
  onNavigate?: (tab: string) => void;
  onOpenMobileNav?: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({
  pageTitle,
  breadcrumb,
  user,
  unreadNotificationsCount,
  pendingApprovals,
  onNavigate,
  onOpenMobileNav,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <header className="h-15 flex items-center justify-between px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 backdrop-blur-xl shrink-0 sticky top-0 z-20">
      {/* Page title */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          onClick={onOpenMobileNav}
          className="lg:hidden p-2 -ml-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.04] rounded-lg transition shrink-0"
          aria-label="Open navigation"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)] capitalize leading-tight">
              {pageTitle}
            </h2>
            {breadcrumb && (
              <span className="text-[11px] text-[var(--text-muted)]">/ {breadcrumb}</span>
            )}
          </div>
          <span className="text-xs text-[var(--text-muted)] block leading-tight mt-0.5 truncate">
            ESSENZIAT WORKSPACE · UNIFIED OPERATIONS
          </span>
        </div>
      </div>

      {/* Global controls */}
      <div className="flex items-center gap-2.5">
        {/* Global search */}
        <button
          onClick={() => setSearchOpen(true)}
          className="relative hidden md:flex items-center gap-2 w-56 px-3 py-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-1)] text-[var(--text-muted)] hover:text-[var(--text-secondary)] hover:border-[var(--border-strong)] transition"
          aria-label="Search workspace"
        >
          <Search className="w-4 h-4 shrink-0" />
          <span className="text-xs flex-1 text-left truncate">Search workspace…</span>
          <kbd className="text-[10px] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-2)]">⌘K</kbd>
        </button>

        {/* Notifications */}
        <button
          onClick={() => onNavigate?.('notifications')}
          className="relative p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.04] rounded-lg transition"
          title="Notifications"
        >
          <Bell className="w-4.5 h-4.5" />
          {unreadNotificationsCount > 0 && (
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[var(--accent)] shadow-sm" />
          )}
        </button>

        {/* Approvals count pill */}
        <div className="flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--bg-surface-1)] border border-[var(--border-subtle)] text-xs font-medium">
          <span className="text-[var(--accent)]">{pendingApprovals}</span>
          <span className="text-[var(--text-muted)]/60">items awaiting approval</span>
        </div>

        {/* User pill */}
        <div className="flex items-center gap-2 pl-2 border-l border-[var(--border-subtle)] min-w-0">
          <div className="w-8 h-8 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center text-xs font-bold shrink-0">
            {user.charAt(0).toUpperCase()}
          </div>
          <div className="hidden lg:block text-left min-w-0">
            <span className="text-xs font-medium text-[var(--text-primary)] block leading-tight truncate">{user}</span>
          </div>
        </div>
      </div>

      <GlobalSearch
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={(tab) => (onNavigate ? onNavigate(tab) : undefined)}
      />
    </header>
  );
};
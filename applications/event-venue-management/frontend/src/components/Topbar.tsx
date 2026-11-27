import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, ChevronRight, LogOut, Menu, Search, Settings2, UserRound } from 'lucide-react';
import { NAV_GROUPS } from '../design-system/tokens';
import { Dropdown, DropdownItem, DropdownLabel, DropdownSeparator } from '../design-system/Dropdown';
import { notificationsApi } from '../services/misc';
import { useAuth } from '../providers/AuthProvider';
import { initials, relativeTime } from '../utils/format';
import { cn } from '../utils/cn';
import { CommandPalette } from './CommandPalette';

type NavItem = { to: string; label: string; icon: string };

function currentLabel(pathname: string) {
  const flat: NavItem[] = NAV_GROUPS.flatMap((group) => group.items.map((item) => ({ ...item })));
  if (pathname === '/') return { group: 'Workspace', label: 'Dashboard' };
  const match = flat.find((item) => item.to !== '/' && pathname.startsWith(item.to));
  if (!match) return { group: 'Workspace', label: 'Page' };
  const group = NAV_GROUPS.find((g) => g.items.some((item) => item.to === match.to))?.label ?? 'Workspace';
  return { group, label: match.label };
}

export function Topbar({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { group, label } = currentLabel(location.pathname);

  const notifications = useQuery({
    queryKey: ['notifications', 'topbar'],
    queryFn: () => notificationsApi.list({ pageSize: 5 }),
    staleTime: 30_000,
    refetchInterval: 90_000,
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const unread = notifications.data?.unreadCount ?? 0;

  return (
    <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-4 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-lg border border-line bg-elevated p-2 text-muted transition-colors hover:text-ink lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="flex min-w-0 items-center gap-1.5 text-[12px]">
          <span className="hidden text-faint sm:inline">{group}</span>
          <ChevronRight className="hidden h-3 w-3 text-faint sm:inline" />
          <span className="truncate font-medium text-ink">{label}</span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="hidden h-9 items-center gap-2 rounded-[10px] border border-line bg-elevated px-3 text-[12px] text-faint shadow-card transition-colors hover:border-line-strong hover:text-muted sm:flex"
        >
          <Search className="h-3.5 w-3.5" />
          <span>Search workspace</span>
          <kbd className="ml-6 rounded border border-line bg-[#faf8f5] px-1.5 py-0.5 text-[10px] text-faint">⌘K</kbd>
        </button>
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="rounded-lg border border-line bg-elevated p-2 text-muted transition-colors hover:text-ink sm:hidden"
          aria-label="Search workspace"
        >
          <Search className="h-4 w-4" />
        </button>

        <Dropdown
          width={320}
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              className="relative rounded-lg border border-line bg-elevated p-2 text-muted shadow-card transition-colors hover:text-ink"
              aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`}
            >
              <Bell className="h-4 w-4" />
              {unread > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 text-[9px] font-medium text-[#f7f5f1]">
                  {unread > 9 ? '9+' : unread}
                </span>
              ) : null}
            </button>
          )}
        >
          {({ close }) => (
            <>
              <div className="flex items-center justify-between px-2.5 py-2">
                <span className="text-[12px] font-medium text-ink">Notifications</span>
                {unread > 0 ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await notificationsApi.markAllRead();
                      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
                    }}
                    className="text-[11px] text-muted hover:text-ink"
                  >
                    Mark all read
                  </button>
                ) : null}
              </div>
              <DropdownSeparator />
              {notifications.isLoading ? (
                <div className="px-3 py-4 text-[12px] text-faint">Loading…</div>
              ) : notifications.data && notifications.data.items.length > 0 ? (
                notifications.data.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={async () => {
                      close();
                      if (!item.readAt) {
                        await notificationsApi.markRead(item.id);
                        await queryClient.invalidateQueries({ queryKey: ['notifications'] });
                      }
                    }}
                    className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[#f7f5f1]"
                  >
                    <span className={cn('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full', item.readAt ? 'bg-line-strong' : 'bg-ink')} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-medium text-ink">{item.title}</span>
                      {item.body ? <span className="block truncate text-[11px] text-muted">{item.body}</span> : null}
                      <span className="mt-0.5 block text-[10.5px] text-faint">{relativeTime(item.createdAt)}</span>
                    </span>
                  </button>
                ))
              ) : (
                <div className="px-3 py-6 text-center text-[12px] text-faint">You are all caught up.</div>
              )}
              <DropdownSeparator />
              <DropdownItem onClick={() => { close(); navigate('/notifications'); }}>View all notifications</DropdownItem>
            </>
          )}
        </Dropdown>

        <Dropdown
          width={230}
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/15 bg-ink text-[10.5px] font-medium text-[#f7f5f1] transition-transform hover:scale-[1.03]"
              aria-label="Account menu"
            >
              {initials(user?.name)}
            </button>
          )}
        >
          {({ close }) => (
            <>
              <DropdownLabel>{user?.name}</DropdownLabel>
              <DropdownItem icon={<UserRound className="h-3.5 w-3.5" />} onClick={() => { close(); navigate('/settings?tab=profile'); }}>
                My profile
              </DropdownItem>
              <DropdownItem icon={<Settings2 className="h-3.5 w-3.5" />} onClick={() => { close(); navigate('/settings'); }}>
                Workspace settings
              </DropdownItem>
              <DropdownSeparator />
              <DropdownItem danger icon={<LogOut className="h-3.5 w-3.5" />} onClick={() => { close(); void logout(); }}>
                Sign out
              </DropdownItem>
            </>
          )}
        </Dropdown>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </header>
  );
}


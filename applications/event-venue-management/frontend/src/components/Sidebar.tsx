import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  CalendarDays,
  CalendarRange,
  ChevronsLeft,
  ClipboardCheck,
  FolderClosed,
  LayoutDashboard,
  Layers,
  ListChecks,
  ListTodo,
  LogOut,
  Settings2,
  Store,
  Users,
  UsersRound,
  Wallet,
  X,
  Check,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { NAV_GROUPS } from '../design-system/tokens';
import { Wordmark } from './Wordmark';
import { useAuth } from '../providers/AuthProvider';
import { cn } from '../utils/cn';
import { initials, titleCase } from '../utils/format';
import { Dropdown, DropdownItem, DropdownLabel, DropdownSeparator } from '../design-system/Dropdown';

const icons = {
  dashboard: LayoutDashboard,
  calendar: CalendarDays,
  events: CalendarRange,
  venues: Building2,
  bookings: ClipboardCheck,
  clients: Users,
  vendors: Store,
  catalogue: Layers,
  operations: ListChecks,
  tasks: ListTodo,
  team: UsersRound,
  finance: Wallet,
  reports: BarChart3,
  documents: FolderClosed,
  settings: Settings2,
} as const;

export function Sidebar({
  mobileOpen,
  onCloseMobile,
  collapsed,
  onToggleCollapsed,
}: {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}) {
  const { user, organization, role, organizations, switchOrganization, logout } = useAuth();
  const location = useLocation();

  useEffect(() => {
    onCloseMobile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const content = (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-[68px] items-center border-b border-line px-4', collapsed ? 'justify-center' : 'justify-between')}>
        {collapsed ? <Wordmark compact /> : <Wordmark />}
        <button
          type="button"
          onClick={onToggleCollapsed}
          className={cn(
            'hidden rounded-lg p-1.5 text-faint transition-colors hover:bg-subtle hover:text-ink lg:flex',
            collapsed && 'absolute -right-3 top-[26px] z-20 border border-line bg-elevated shadow-card',
          )}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <ChevronsLeft className={cn('h-3.5 w-3.5 transition-transform duration-300', collapsed && 'rotate-180')} />
        </button>
        <button type="button" onClick={onCloseMobile} className="rounded-lg p-1.5 text-faint hover:bg-subtle lg:hidden" aria-label="Close navigation">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className={cn('px-3 pt-4', collapsed && 'px-2')}>
        <Dropdown
          width={240}
          align="left"
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-[10px] border border-transparent px-2 py-2 text-left transition-colors hover:border-line hover:bg-elevated',
                collapsed && 'justify-center px-1',
              )}
              aria-label="Switch organization"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-line bg-elevated text-[10.5px] font-semibold text-muted">
                {initials(organization?.name ?? 'E')}
              </span>
              {collapsed ? null : (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium text-ink">{organization?.name ?? 'Workspace'}</span>
                  <span className="block truncate text-[10.5px] text-faint">{role ? titleCase(role) : 'Member'}</span>
                </span>
              )}
            </button>
          )}
        >
          {({ close }) => (
            <>
              <DropdownLabel>Organizations</DropdownLabel>
              {organizations.map((org) => (
                <DropdownItem
                  key={org.id}
                  onClick={async () => {
                    close();
                    if (org.id !== organization?.id) await switchOrganization(org.id);
                  }}
                  icon={org.id === organization?.id ? <Check className="h-3.5 w-3.5" /> : <span className="block h-3.5 w-3.5" />}
                >
                  <span className="flex-1 truncate">{org.name}</span>
                </DropdownItem>
              ))}
              <DropdownSeparator />
              <DropdownItem onClick={() => { close(); void logout(); }} icon={<LogOut className="h-3.5 w-3.5" />}>
                Sign out
              </DropdownItem>
            </>
          )}
        </Dropdown>

        <nav className={cn('mt-4 space-y-5 pb-4', collapsed && 'space-y-4')} aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {collapsed ? (
                <div className="mx-auto mb-2 h-px w-6 bg-line" />
              ) : (
                <div className="mb-1.5 px-2.5 text-[9.5px] uppercase tracking-[0.13em] text-faint">{group.label}</div>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = icons[item.icon as keyof typeof icons] ?? LayoutDashboard;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.to === '/'}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            'group relative flex items-center gap-2.5 rounded-[9px] px-2.5 py-[7px] text-[12.5px] transition-all duration-200',
                            collapsed && 'justify-center px-1.5',
                            isActive
                              ? 'bg-ink text-[#f7f5f1] shadow-card'
                              : 'text-[#55504a] hover:bg-[#efebe4] hover:text-ink',
                          )
                        }
                      >
                        <Icon className="h-[15px] w-[15px] shrink-0 opacity-80" strokeWidth={1.7} />
                        {collapsed ? null : <span className="truncate">{item.label}</span>}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="mt-auto border-t border-line p-3">
        <Dropdown
          align="left"
          width={230}
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              className={cn('flex w-full items-center gap-2.5 rounded-[10px] px-2 py-2 text-left transition-colors hover:bg-[#efebe4]', collapsed && 'justify-center px-1')}
              aria-label="Account menu"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-[10px] font-medium text-[#f7f5f1]">
                {initials(user?.name)}
              </span>
              {collapsed ? null : (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium text-ink">{user?.name}</span>
                  <span className="block truncate text-[10.5px] text-faint">{user?.email}</span>
                </span>
              )}
            </button>
          )}
        >
          {({ close }) => (
            <>
              <DropdownLabel>{user?.email}</DropdownLabel>
              <DropdownItem onClick={() => { close(); window.location.assign('/settings?tab=profile'); }} icon={<Settings2 className="h-3.5 w-3.5" />}>
                Profile settings
              </DropdownItem>
              <DropdownSeparator />
              <DropdownItem danger onClick={() => { close(); void logout(); }} icon={<LogOut className="h-3.5 w-3.5" />}>
                Sign out
              </DropdownItem>
            </>
          )}
        </Dropdown>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden border-r border-line bg-surface transition-[width] duration-300 lg:block',
          collapsed ? 'w-[76px]' : 'w-[260px]',
        )}
      >
        {content}
      </aside>

      <AnimatePresence>
        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              className="absolute inset-0 bg-[#171614]/35 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
              className="absolute inset-y-0 left-0 w-[272px] border-r border-line bg-surface"
            >
              {content}
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

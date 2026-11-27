import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Compass,
  Menu,
  Palette,
  PanelLeft,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '@/store/auth';
import { CLIENT_NAVIGATION, NAVIGATION, type NavGroup } from '@/lib/navigation';
import { moduleForPath, readAppearance, applyAppearance } from '@/lib/theme';
import { titleCase } from '@/lib/format';
import { Modal } from '@/components/ui/overlay';
import { CommandPalette } from './CommandPalette';
import { NotificationBell } from './NotificationBell';
import { AppearancePanel } from './AppearancePanel';
import { GuideOverlay } from './GuideOverlay';

function groupHasPath(group: NavGroup, pathname: string): boolean {
  return group.items.some((item) =>
    item.to === '/' ? pathname === '/' : pathname === item.to || pathname.startsWith(`${item.to}/`),
  );
}

export function AppShell() {
  const { me, has, isClient, setRole, activeRole } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('ess.sidebar') === 'collapsed');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [filter, setFilter] = useState('');
  const [closedGroups, setClosedGroups] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('ess.nav.groups') ?? '[]') as string[];
    } catch {
      return [];
    }
  });

  const groups = isClient ? CLIENT_NAVIGATION : NAVIGATION;
  const workspace = moduleForPath(location.pathname);

  useEffect(() => {
    document.documentElement.dataset.module = workspace.key;
    applyAppearance(readAppearance());
  }, [workspace.key]);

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

  useEffect(() => {
    setMobileOpen(false);
    setUserMenu(false);
    setFilter('');
  }, [location.pathname]);

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      localStorage.setItem('ess.sidebar', current ? 'expanded' : 'collapsed');
      return !current;
    });
  };

  const toggleGroup = (label: string) => {
    setClosedGroups((current) => {
      const next = current.includes(label) ? current.filter((entry) => entry !== label) : [...current, label];
      localStorage.setItem('ess.nav.groups', JSON.stringify(next));
      return next;
    });
  };

  const breadcrumbs = useMemo(() => {
    const segments = location.pathname.split('/').filter(Boolean);
    if (!segments.length) return [{ label: 'Executive Dashboard', to: '/' }];
    const crumbs = [{ label: 'Home', to: '/' }];
    let path = '';
    segments.forEach((segment) => {
      path += `/${segment}`;
      const navMatch = groups.flatMap((group) => group.items).find((item) => item.to === path);
      const isIdentifier = /^[0-9a-f]{8}-[0-9a-f]{4}/i.test(segment) || segment.length > 24;
      crumbs.push({
        label: navMatch?.label ?? (isIdentifier ? 'Selected record' : titleCase(decodeURIComponent(segment))),
        to: path,
      });
    });
    return crumbs;
  }, [location.pathname, groups]);

  const currentTitle = breadcrumbs[breadcrumbs.length - 1]?.label ?? 'Dashboard';

  useEffect(() => {
    document.title = `${currentTitle} · ESSENZIAT`;
  }, [currentTitle]);

  const initials = (me?.user?.fullName ?? 'EW')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const filterValue = filter.trim().toLowerCase();

  return (
    <div className="app-ambient min-h-screen">
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-30 bg-black/65 backdrop-blur-sm lg:hidden"
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col overflow-hidden border-r border-hairline/70 bg-[#0b141d]/97 transition-[width,transform] duration-300 no-print lg:bottom-2.5 lg:left-2.5 lg:top-2.5 lg:h-auto lg:rounded-2xl lg:border lg:border-hairline-strong/50 lg:bg-[#0c1620]/88 lg:shadow-[0_24px_60px_-30px_rgba(0,0,0,0.9)] lg:backdrop-blur-xl ${
          collapsed ? 'w-0 border-r-0' : 'w-[272px] lg:w-[264px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
        aria-label="Workspace navigation"
        data-guide="sidebar"
      >
        <div className="relative flex h-16 shrink-0 items-center gap-2.5 border-b border-hairline/60 px-3.5">
          <span className="pointer-events-none absolute inset-x-0 top-0 h-px accent-gradient opacity-60" aria-hidden />
          <Link to="/" className="group flex min-w-0 items-center gap-2.5" aria-label="Essenziat home">
            <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[11px] accent-gradient shadow-lg shadow-black/40">
              <span className="font-display text-[14px] font-bold tracking-tight text-[#06101a]">E</span>
              <span className="absolute inset-x-0 bottom-0 h-px bg-white/40" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-display text-[13.5px] font-bold tracking-[0.03em] text-ink">
                ESSENZIAT
              </span>
              <span className="block truncate text-[9.5px] uppercase tracking-[0.2em] text-ink-faint">
                Construction OS
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="ml-auto rounded-md p-1.5 text-ink-muted hover:bg-surface-hover lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative mx-2.5 mt-2.5 overflow-hidden rounded-xl border border-hairline/60 bg-surface-raised/45 px-2.5 py-2">
          <p className="text-[9px] uppercase tracking-[0.18em] text-ink-faint">Active workspace</p>
          <div className="mt-0.5 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full accent-bg shadow-[0_0_8px_var(--accent)]" aria-hidden />
            <p className="truncate text-[11.5px] font-medium text-ink-soft">{workspace.label}</p>
          </div>
        </div>

        {!collapsed ? (
          <div className="px-2.5 pb-1 pt-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
              <input
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder="Filter navigation"
                aria-label="Filter navigation"
                className="h-7 w-full rounded-md border border-hairline/60 bg-surface/50 pl-8 pr-2 text-[11.5px] text-ink placeholder:text-ink-faint focus:border-[var(--accent)]/60 focus:outline-none"
              />
            </div>
          </div>
        ) : null}

        <nav className="flex-1 overflow-y-auto px-2 py-1.5 scroll-thin" aria-label="Modules">
          {groups.map((group) => {
            const permitted = group.items.filter((item) => (item.permission ? has(item.permission) : true));
            const items = permitted.filter(
              (item) => !filterValue || item.label.toLowerCase().includes(filterValue),
            );
            if (!items.length) return null;
            const groupActive = groupHasPath(group, location.pathname);
            const isOpen = Boolean(filterValue) || groupActive || !closedGroups.includes(group.label);
            return (
              <div key={group.label} className="mb-1">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.label)}
                  aria-expanded={isOpen}
                  className={`group flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors ${
                    groupActive ? 'text-ink' : 'text-ink-faint hover:text-ink-muted'
                  }`}
                >
                  <span
                    className={`h-1 w-1 rounded-full ${groupActive ? 'accent-bg' : 'bg-ink-faint/60'}`}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 truncate text-[9.5px] font-semibold uppercase tracking-[0.16em]">
                    {group.label}
                  </span>
                  <ChevronRight
                    className={`h-3 w-3 transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`}
                    aria-hidden
                  />
                </button>

                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ${
                    isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <ul className="space-y-[1px] overflow-hidden pb-0.5">
                    {items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <li key={`${group.label}-${item.label}`}>
                          <NavLink
                            to={item.to}
                            end={item.to === '/'}
                            title={item.label}
                            data-guide={item.to}
                            className={({ isActive }) =>
                              `group relative flex items-center gap-2.5 rounded-lg px-2 py-[7px] text-[12.5px] transition-all duration-150 ${
                                isActive
                                  ? 'nav-active font-medium text-ink'
                                  : 'text-ink-muted hover:bg-surface-hover/50 hover:text-ink-soft'
                              }`
                            }
                          >
                            {({ isActive }) => (
                              <>
                                {isActive ? (
                                  <span
                                    className="absolute inset-y-1.5 left-0 w-[3px] rounded-full accent-gradient"
                                    aria-hidden
                                  />
                                ) : null}
                                <Icon
                                  className={`h-[15px] w-[15px] shrink-0 transition-colors ${
                                    isActive ? 'accent-text' : 'text-ink-faint group-hover:text-ink-muted'
                                  }`}
                                  aria-hidden
                                />
                                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                                {item.badge === 'notifications' ? <NotificationDot /> : null}
                              </>
                            )}
                          </NavLink>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 space-y-1 border-t border-hairline/60 p-2">
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            data-guide="guide"
            className="group relative flex w-full items-center gap-2 overflow-hidden rounded-lg border border-[var(--accent)]/35 bg-[var(--accent)]/10 px-2 py-2 text-[11.5px] font-semibold text-ink shadow-[0_0_18px_-4px_var(--accent)] transition-all hover:border-[var(--accent)]/70 hover:shadow-[0_0_24px_-2px_var(--accent)]"
          >
            <span
              className="pointer-events-none absolute inset-0 opacity-70"
              style={{
                background:
                  'radial-gradient(120% 140% at 0% 0%, color-mix(in srgb, var(--accent) 32%, transparent), transparent 62%)',
              }}
              aria-hidden
            />
            <Compass className="relative h-4 w-4 accent-text" aria-hidden />
            <span className="relative tracking-wide">GUIDE</span>
            <span className="relative ml-auto rounded-full border border-[var(--accent)]/30 px-1.5 py-[1px] text-[9px] font-normal uppercase tracking-[0.1em] text-ink-faint">
              Walkthrough
            </span>
          </button>
          <div className="flex items-center gap-2 rounded-lg px-2 py-1.5">
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-approve text-approve" aria-hidden />
            <span className="text-[10px] uppercase tracking-[0.14em] text-ink-faint">Local workspace</span>
          </div>
          <button
            type="button"
            onClick={() => setAppearanceOpen(true)}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[11.5px] text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <Palette className="h-4 w-4" aria-hidden />
            <span>Appearance</span>
          </button>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[11.5px] text-ink-faint transition-colors hover:bg-surface-hover hover:text-ink-soft"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            <span>Collapse sidebar</span>
          </button>
        </div>
      </aside>

      <div
        className={`flex min-h-screen min-w-0 flex-col transition-[margin] duration-300 ${
          collapsed ? 'lg:ml-0' : 'lg:ml-[274px]'
        }`}
      >
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-hairline/60 bg-[#0a121b]/72 px-3 backdrop-blur-xl md:px-6 no-print">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-md p-2 text-ink-muted transition-colors hover:bg-surface-hover lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="hidden rounded-md p-2 text-ink-faint transition-colors hover:bg-surface-hover hover:text-ink lg:block"
            aria-label={collapsed ? 'Show sidebar' : 'Hide sidebar'}
          >
            <PanelLeft className="h-4 w-4" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="hidden items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-ink-faint md:flex">
              <span className="h-1 w-1 rounded-full accent-bg" aria-hidden />
              <span className="truncate">{workspace.label}</span>
            </div>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[11.5px]">
              {breadcrumbs.map((crumb, index) => (
                <span key={`${crumb.to}-${index}`} className="flex min-w-0 items-center gap-1">
                  {index > 0 ? <ChevronRight className="h-3 w-3 shrink-0 text-ink-faint/70" aria-hidden /> : null}
                  {index === breadcrumbs.length - 1 ? (
                    <span className="truncate font-medium text-ink-soft">{crumb.label}</span>
                  ) : (
                    <Link to={crumb.to} className="hidden truncate text-ink-faint transition-colors hover:text-ink sm:block">
                      {crumb.label}
                    </Link>
                  )}
                </span>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="group flex h-8 items-center gap-2 rounded-lg border border-hairline-strong/70 bg-surface-raised/60 px-2.5 text-[11.5px] text-ink-muted transition-colors hover:border-[var(--accent)]/40 hover:text-ink-soft"
              aria-label="Open global search"
              data-guide="search"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Search workspace</span>
              <kbd className="ml-1 hidden rounded border border-hairline-strong/60 px-1 py-[1px] font-mono text-[9px] text-ink-faint sm:inline">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setAppearanceOpen(true)}
              className="hidden h-8 w-8 items-center justify-center rounded-lg border border-transparent text-ink-muted transition-colors hover:border-hairline-strong/70 hover:bg-surface-hover hover:text-ink sm:flex"
              aria-label="Appearance settings"
              title="Appearance"
            >
              <Palette className="h-4 w-4" />
            </button>

            <NotificationBell />

            <span className="mx-1 hidden h-5 w-px bg-hairline-strong/70 sm:block" aria-hidden />

            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenu((open) => !open)}
                className="flex h-8 items-center gap-2 rounded-lg border border-hairline-strong/70 bg-surface-raised/60 px-1.5 pr-2 text-[11.5px] text-ink-soft transition-colors hover:border-hairline-strong"
                aria-haspopup="menu"
                aria-expanded={userMenu}
                title="Role preview"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-md accent-gradient text-[9px] font-bold text-[#06101a]">
                  {initials}
                </span>
                <span className="hidden max-w-[130px] truncate sm:block">
                  {me?.roles.find((role) => role.key === activeRole)?.name ?? 'Workspace'}
                </span>
                <ChevronDown className="h-3 w-3 text-ink-faint" />
              </button>
              {userMenu ? (
                <div
                  role="menu"
                  className="animate-scale-in absolute right-0 mt-1.5 w-72 overflow-hidden rounded-xl border border-hairline-strong/80 bg-[#111c28]/98 shadow-2xl backdrop-blur-xl"
                >
                  <div className="border-b border-hairline/70 px-3 py-2.5">
                    <p className="truncate text-[12px] font-medium text-ink">{me?.company?.name ?? 'Local workspace'}</p>
                    <p className="truncate text-[10.5px] text-ink-muted">
                      {me?.user?.fullName ?? 'Workspace operator'}
                    </p>
                  </div>
                  <p className="px-3 pb-1 pt-2 text-[9px] uppercase tracking-[0.16em] text-ink-faint">Role preview</p>
                  <div className="max-h-64 overflow-y-auto pb-1 scroll-thin">
                    {me?.roles.map((role) => (
                      <button
                        key={role.key}
                        type="button"
                        role="menuitemradio"
                        aria-checked={role.key === activeRole}
                        onClick={() => {
                          setUserMenu(false);
                          if (role.key !== activeRole) setRole(role.key);
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11.5px] text-ink-soft transition-colors hover:bg-surface-hover"
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${role.key === activeRole ? 'accent-bg' : 'bg-ink-faint/50'}`} aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{role.name}</span>
                        {role.key === activeRole ? <Check className="h-3.5 w-3.5 accent-text" /> : null}
                      </button>
                    ))}
                  </div>
                  <p className="border-t border-hairline/70 px-3 py-2 text-[10px] leading-relaxed text-ink-faint">
                    Changes workflow permissions for preview. This is not a security boundary.
                  </p>
                  <Link
                    to="/settings/company"
                    role="menuitem"
                    className="flex items-center gap-2 border-t border-hairline/70 px-3 py-2 text-[11.5px] text-ink-soft transition-colors hover:bg-surface-hover"
                  >
                    <Settings className="h-3.5 w-3.5" /> Workspace settings
                  </Link>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-3 py-5 sm:px-5 md:px-7 md:py-6">
          <div key={location.pathname} data-guide="page" className="page-enter mx-auto w-full max-w-[1680px]">
            <Outlet />
          </div>
        </main>

        <footer className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-hairline/50 px-4 py-3 text-[10px] text-ink-faint no-print md:px-7">
          <span>
            ESSENZIAT Construction &amp; Infrastructure OS · {me?.company?.name ?? 'Workspace'} · Local workspace
          </span>
          <span className="max-w-xl text-right leading-relaxed">
            AI outputs require human verification. Engineering approvals must be validated by qualified professionals.
          </span>
        </footer>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <GuideOverlay open={guideOpen} onClose={() => setGuideOpen(false)} />
      <Modal
        open={appearanceOpen}
        onClose={() => setAppearanceOpen(false)}
        title="Workspace appearance"
        description="Theme identity, density and motion for this workstation."
        size="md"
      >
        <AppearancePanel />
      </Modal>
    </div>
  );
}

function NotificationDot() {
  return (
    <span className="ml-auto flex h-4 min-w-4 items-center justify-center rounded-full bg-amber/15 px-1 text-[9px] font-semibold text-amber" aria-hidden>
      •
    </span>
  );
}

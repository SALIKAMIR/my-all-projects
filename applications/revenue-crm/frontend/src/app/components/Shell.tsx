import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Building2,
  CheckSquare,
  CreditCard,
  FileText,
  Handshake,
  History,
  Layers,
  LayoutGrid,
  Menu as MenuIcon,
  Package,
  Plus,
  Receipt,
  Search,
  Settings,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  Workflow,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'

import { useAIStatus, useMe, useNotifications } from '../lib/api'
import { cx } from '../lib/cx'
import { CommandPalette } from './CommandPalette'
import { Avatar } from './ui'

const navGroups = [
  {
    title: 'Revenue',
    items: [
      { to: '/', label: 'Overview', icon: LayoutGrid, end: true },
      { to: '/leads', label: 'Leads & Inbound', icon: UserCheck },
      { to: '/deals', label: 'Deals & Pipeline', icon: Handshake },
      { to: '/forecast', label: 'Revenue Forecast', icon: BarChart3 },
    ],
  },
  {
    title: 'Customers',
    items: [
      { to: '/contacts', label: 'Contacts', icon: Users },
      { to: '/companies', label: 'Companies & Accounts', icon: Building2 },
    ],
  },
  {
    title: 'Sales & Commerce',
    items: [
      { to: '/products', label: 'Product Catalog', icon: Layers },
      { to: '/quotations', label: 'Quotations', icon: Receipt },
      { to: '/proposals', label: 'Proposals', icon: FileText },
      { to: '/sales-orders', label: 'Sales Orders', icon: Package },
      { to: '/invoices', label: 'Invoices', icon: FileText },
      { to: '/payments', label: 'Payments & Receipts', icon: CreditCard },
    ],
  },
  {
    title: 'Productivity',
    items: [
      { to: '/tasks', label: 'Tasks & Follow-ups', icon: CheckSquare },
    ],
  },
  {
    title: 'Management & Ops',
    items: [
      { to: '/team', label: 'Team & Targets', icon: Target },
      { to: '/reports', label: 'Reports & Analytics', icon: TrendingUp },
      { to: '/automation', label: 'Automation Engine', icon: Workflow },
      { to: '/audit-logs', label: 'Audit Logs', icon: History },
      { to: '/settings', label: 'Workspace Settings', icon: Settings },
    ],
  },
]

export function Shell() {
  const { data: me } = useMe()
  const { data: notifData } = useNotifications()
  const { data: aiStatus } = useAIStatus()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()

  useEffect(() => setMobileOpen(false), [location.pathname])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

  const sidebar = (
    <div className="flex h-full flex-col bg-[#090D16] text-[#F8FAFC] border-r border-white/10 select-none">
      {/* Brand Header */}
      <div className="flex h-15 items-center gap-2.5 border-b border-white/10 px-4 bg-[#0E1424]/60">
        <span className="grid size-8.5 place-items-center rounded-[7px] bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-[0_1px_4px_rgba(37,99,235,0.4)] font-bold text-[14px]">
          <Activity className="size-4.5 text-white" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="block truncate text-[13.5px] font-bold tracking-tight text-white">
              ESSENZIAT
            </span>
            <span className="rounded bg-[#3B82F6]/20 px-1 py-0.2 text-[9px] font-bold text-[#60A5FA] border border-[#3B82F6]/30">
              REVENUE OS
            </span>
          </div>
          <span className="block truncate text-[11px] font-medium text-[#64748B]">
            {me?.workspace.name ?? 'Commercial Operations'}
          </span>
        </div>
      </div>

      {/* Quick Search Trigger */}
      <div className="p-3">
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="flex h-8.5 w-full items-center gap-2 rounded-[6px] border border-white/10 bg-[#0E1424] px-2.5 text-[12.5px] text-[#94A3B8] transition-colors hover:border-white/20 hover:text-white group"
        >
          <Search className="size-3.5 text-[#64748B] group-hover:text-[#94A3B8]" />
          <span className="flex-1 text-left">Quick Search...</span>
          <kbd className="rounded bg-white/10 px-1.5 py-0.2 font-sans text-[10px] font-medium text-white/70">
            {isMac ? '⌘' : 'Ctrl'} K
          </kbd>
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 py-2">
        {navGroups.map((group) => (
          <div key={group.title}>
            <div className="px-2 text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
              {group.title}
            </div>
            <div className="mt-1 space-y-0.5">
              {group.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    cx(
                      'flex h-8 items-center gap-2.5 rounded-[5px] px-2 text-[13px] font-medium transition-colors',
                      isActive
                        ? 'bg-[#2563EB] text-white font-semibold shadow-[0_1px_3px_rgba(37,99,235,0.3)]'
                        : 'text-[#94A3B8] hover:bg-white/5 hover:text-white',
                    )
                  }
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Sidebar Footer with Tenant Profile & AI Status */}
      <div className="border-t border-white/10 p-3 space-y-2.5 bg-[#0E1424]/40">
        {/* AI System Badge */}
        <div className="flex items-center justify-between px-1 text-[11px]">
          <span className="flex items-center gap-1.5 text-[#94A3B8]">
            <Bot className="size-3 text-[#3B82F6]" />
            Sales Intelligence
          </span>
          <span
            className={cx(
              'rounded px-1.5 py-0.5 text-[9.5px] font-semibold uppercase',
              aiStatus?.isLlmConfigured
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-white/10 text-white/70 border border-white/15',
            )}
            title={aiStatus?.notice}
          >
            {aiStatus?.isLlmConfigured ? 'LLM Active' : 'Heuristic'}
          </span>
        </div>

        {me && (
          <div className="flex items-center gap-2.5 rounded-[6px] border border-white/10 bg-[#0E1424] p-2">
            <Avatar name={me.user.name ?? me.user.email ?? 'You'} hue={215} src={me.user.picture} size={28} />
            <div className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-semibold text-white">{me.user.name ?? 'Admin Workspace'}</span>
              <span className="block truncate text-[10.5px] text-[#64748B]">{me.user.email}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div className="flex h-full w-full bg-[#090D16] text-[#F8FAFC]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[240px] shrink-0 lg:block">
        {sidebar}
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#090D16]">
        {/* Top Navbar */}
        <header className="flex h-13 shrink-0 items-center justify-between border-b border-white/10 bg-[#0E1424]/80 backdrop-blur-md px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              className="grid size-8 place-items-center rounded-[6px] border border-white/10 lg:hidden text-[#94A3B8] hover:text-white"
            >
              <MenuIcon className="size-4.5" />
            </button>
            <div className="flex items-center gap-2 text-[12.5px] text-[#64748B]">
              <span className="font-medium text-[#94A3B8]">Essenziat</span>
              <span>/</span>
              <span className="font-semibold text-white capitalize">
                {location.pathname === '/' ? 'Revenue Overview' : location.pathname.slice(1).replace('-', ' ')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Notifications Pill */}
            <Link
              to="/notifications"
              className="relative grid size-8 place-items-center rounded-[6px] border border-white/10 bg-[#141C30]/50 text-[#94A3B8] hover:border-white/20 hover:text-white transition-colors"
              title="Notifications"
            >
              <Bell className="size-3.5" />
              {(notifData?.unreadCount ?? 0) > 0 && (
                <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-[#EF4444] text-[9.5px] font-bold text-white shadow-sm">
                  {notifData?.unreadCount}
                </span>
              )}
            </Link>

            {/* Quick Action Button */}
            <Link
              to="/deals"
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-[#2563EB] px-3 text-[12px] font-semibold text-white shadow-subtle hover:bg-[#1D4ED8] transition-colors"
            >
              <Plus className="size-3.5" />
              New Deal
            </Link>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setMobileOpen(false)}>
            <div className="absolute inset-0 bg-black/70 backdrop-blur-xs" />
            <div className="absolute inset-y-0 left-0 w-[260px]" onClick={(e) => e.stopPropagation()}>
              {sidebar}
            </div>
          </div>
        )}

        {/* Page Content Viewport */}
        <main className="scrollbar-thin flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  )
}

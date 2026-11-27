import React from 'react';
import {
  LayoutDashboard,
  Users,
  UserPlus,
  Building2,
  Briefcase,
  CalendarCheck,
  CalendarOff,
  ClipboardCheck,
  CheckSquare,
  Kanban,
  Clock,
  Bell,
  BarChart3,
  Wallet,
  MessageSquare,
  Sparkles,
} from 'lucide-react';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  organizationName?: string;
  pendingApprovals?: number;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  userInitials?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  collapsed,
  setCollapsed,
  organizationName = 'Acme Global Enterprises',
  pendingApprovals = 0,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const navSections = [
    {
      group: 'WORKSPACE',
      items: [
        { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
        { id: 'approvals', label: 'Approvals', icon: ClipboardCheck, badge: pendingApprovals },
      ],
    },
    {
      group: 'PEOPLE & HR',
      items: [
        { id: 'employees', label: 'Employees', icon: Users },
        { id: 'departments', label: 'Departments & Teams', icon: Building2 },
        { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
        { id: 'leave', label: 'Leave Management', icon: CalendarOff },
        { id: 'payroll', label: 'Payroll', icon: Wallet },
        { id: 'recruitment', label: 'Recruitment', icon: UserPlus },
      ],
    },
    {
      group: 'PROJECT MANAGEMENT',
      items: [
        { id: 'projects', label: 'All Projects', icon: Briefcase },
        { id: 'tasks', label: 'My Tasks', icon: CheckSquare },
        { id: 'kanban', label: 'Task Board', icon: Kanban },
        { id: 'timesheets', label: 'Timesheets', icon: Clock },
      ],
    },
    {
      group: 'COLLABORATION & INSIGHTS',
      items: [
        { id: 'notifications', label: 'Notifications', icon: Bell, badge: pendingApprovals },
        { id: 'chat', label: 'Team Chat', icon: MessageSquare },
        { id: 'ai', label: 'AI Assistant', icon: Sparkles },
        { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
      ],
    },
  ];

  const expandedWidth = 'var(--sidebar-width)';
  const collapsedWidth = 'var(--sidebar-collapsed-width)';

  return (
    <aside
      className={`fixed top-0 left-0 h-full flex flex-col z-30 transition-all duration-200 ease-out border-r border-[var(--border-subtle)] bg-[var(--bg-surface-2)] backdrop-blur-xl transition-transform ${
        mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      }`}
      style={{ width: collapsed ? collapsedWidth : expandedWidth }}
      aria-hidden={!mobileOpen ? undefined : false}
    >
      <div className="flex flex-col h-full">
        <header className="h-15 flex items-center justify-between px-3 border-b border-[var(--border-subtle)]">
          {!collapsed && (
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-xl bg-[var(--accent)] flex items-center justify-center font-bold text-xs text-[#06231f] shadow-sm shrink-0">
                EW
              </div>
              <div className="truncate">
                <span className="font-bold text-sm tracking-tight text-[var(--text-primary)] block truncate">ESSENZIAT</span>
                <span className="text-[11px] text-[var(--text-muted)] block truncate">
                  {organizationName}
                </span>
              </div>
            </div>
          )}

          {collapsed && (
            <div className="w-8 h-8 rounded-xl bg-[var(--accent)] mx-auto flex items-center justify-center font-bold text-xs text-[#06231f] shadow-sm">
              EW
            </div>
          )}

          <button
            onClick={() => setCollapsed(!collapsed)}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1.5 rounded-lg transition"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg> : <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>}
          </button>
        </header>

        <nav className="px-3 pt-4 space-y-5 overflow-y-auto flex-1">
          {navSections.map((section) => (
            <div key={section.group}>
              {!collapsed && (
                <div className="text-[11px] font-semibold text-[var(--text-muted)] px-3 mb-1.5 tracking-wider uppercase">
                  {section.group}
                </div>
              )}
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;

                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        onCloseMobile?.();
                      }}
                      className={`group relative flex items-center gap-3 w-full rounded-lg text-sm font-medium transition cursor-pointer ${
                        isActive
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'text-[var(--text-secondary)] hover:bg-white/[0.04] hover:text-[var(--text-primary)]'
                      } ${collapsed ? 'justify-center px-0' : 'px-3 py-2'}`}>
                      <Icon className="w-4.5 h-4.5 shrink-0 transition" />
                      {!collapsed && (
                        <div className="flex-1 flex items-center justify-between truncate">
                          <span className="truncate">{item.label}</span>
                          {item.badge !== undefined && item.badge > 0 ? (
                            <span className="badge badge-accent text-xs">{item.badge}</span>
                          ) : null}
                        </div>
                      )}
                      {collapsed && (
                        <span
                          className="absolute left-full ml-2 px-2 py-1 rounded-lg bg-[var(--bg-surface-3)] border border-[var(--border-default)] text-[11px] text-[var(--text-primary)] shadow-md whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none z-40"
                          style={{ top: '50%', transform: 'translateY(-50%)' }}
                        >
                          {item.label}
                          {item.badge !== undefined && item.badge > 0 ? ` (${item.badge})` : ''}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <footer className="border-t border-[var(--border-subtle)] p-3 space-y-2">
          {collapsed ? (
            <div className="flex flex-col items-center text-center text-[11px] text-[var(--text-muted)]">
              <div className="w-7 h-7 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center text-xs font-semibold mb-1">
                {/* user initials would be injected by the caller */}
              </div>
              <span className="truncate max-w-full">{'Salik Amir'.slice(0, 10)}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center text-xs font-semibold shrink-0">
                { /* user initials */}
                S
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-xs font-medium text-[var(--text-primary)] block truncate">Salik Amir</span>
                <span className="text-[11px] text-[var(--text-muted)] block leading-tight truncate">Admin</span>
              </div>
              <button
                onClick={() => setCollapsed(true)}
                className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-lg transition"
                title="Collapse sidebar"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}
        </footer>
      </div>
    </aside>
  );
};
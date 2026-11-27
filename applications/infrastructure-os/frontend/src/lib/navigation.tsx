import {
  Activity,
  AlertTriangle,
  Banknote,
  Bell,
  BookOpen,
  Boxes,
  Building2,
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  FileStack,
  FileText,
  FolderKanban,
  Gauge,
  HardHat,
  LayoutDashboard,
  MessageSquare,
  Package,
  PenTool,
  Plug,
  Receipt,
  Ruler,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  permission?: string;
  badge?: 'notifications';
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/**
 * Seven workspaces, one destination per capability.
 *
 * Consolidation decisions:
 *  - Engineering capabilities live behind one Engineering Studio entry; its tab
 *    bar (EngineeringLayout) exposes Register, Studio, Model, BIM, Quantities,
 *    Library and Revisions. There is no second "3D viewer" menu item: the legacy
 *    viewer route redirects into Model Studio.
 *  - Site dashboard and daily progress reports are one workspace; the report
 *    tab is inside the site page.
 *  - Quality and safety are one workspace with internal tabs.
 *  - Finance and billing are one workspace with internal tabs.
 *  - Planning, Gantt, milestones and resources stay distinct because they are
 *    distinct working surfaces, not duplicate destinations.
 */
export const NAVIGATION: NavGroup[] = [
  {
    label: 'Command Center',
    items: [
      { label: 'Executive Dashboard', to: '/', icon: LayoutDashboard, permission: 'reports.view' },
      { label: 'My Workspace', to: '/workspace', icon: Gauge },
      { label: 'Notifications', to: '/notifications', icon: Bell, badge: 'notifications' },
    ],
  },
  {
    label: 'Projects',
    items: [
      { label: 'Project Portfolio', to: '/projects', icon: FolderKanban, permission: 'projects.view' },
      { label: 'Buildings & Levels', to: '/structure', icon: Building2, permission: 'drawings.view' },
      { label: 'Planning & Scheduling', to: '/schedule', icon: CalendarDays, permission: 'schedule.view' },
      { label: 'Risk Register', to: '/risks', icon: AlertTriangle, permission: 'projects.view' },
      { label: 'India Compliance', to: '/compliance', icon: ShieldCheck, permission: 'projects.view' },
    ],
  },
  {
    label: 'Building & Models',
    items: [
      // One workspace, not three products: 2D drafting, 3D modelling, BIM,
      // quantities, components and versions are sections inside Building Studio.
      // The old URLs still redirect (see App.tsx) so saved links keep working.
      { label: 'Building Studio', to: '/studio', icon: Boxes, permission: 'drawings.view' },
    ],
  },
  {
    label: 'Site & Resources',
    items: [
      { label: 'Site & Progress', to: '/site', icon: HardHat, permission: 'site.view' },
      { label: 'Labour & Workforce', to: '/labour', icon: Users, permission: 'labour.view' },
      { label: 'Equipment & Plant', to: '/equipment', icon: Wrench, permission: 'equipment.view' },
      { label: 'Quality & Safety', to: '/quality', icon: ClipboardCheck, permission: 'quality.view' },
      { label: 'Sustainability & Carbon', to: '/sustainability', icon: Sparkles, permission: 'reports.view' },
    ],
  },
  {
    label: 'Commercial & Supply Chain',
    items: [
      { label: 'Quantity Measurement', to: '/takeoff', icon: Ruler, permission: 'boq.view' },
      { label: 'Work & Material List', to: '/boq', icon: Receipt, permission: 'boq.view' },
      { label: 'Purchasing', to: '/procurement', icon: ShoppingCart, permission: 'procurement.view' },
      { label: 'Stock', to: '/inventory', icon: Boxes, permission: 'inventory.view' },
      { label: 'Contracts & Suppliers', to: '/resources/contracts', icon: ScrollText, permission: 'contracts.view' },
      { label: 'Finance & Billing', to: '/finance', icon: Wallet, permission: 'finance.view' },
    ],
  },
  {
    label: 'Collaboration & Documents',
    items: [
      { label: 'Documents & Drawings', to: '/documents', icon: FileText, permission: 'documents.view' },
      { label: 'Approvals', to: '/approvals', icon: CalendarCheck, permission: 'approvals.view' },
      { label: 'RFIs & Questions', to: '/rfis', icon: MessageSquare, permission: 'rfis.view' },
      { label: 'Messages', to: '/messages', icon: MessageSquare, permission: 'documents.view' },
      { label: 'Reports', to: '/reports', icon: FileStack, permission: 'reports.view' },
      { label: 'Client Portal', to: '/client-portal', icon: Building2, permission: 'client.view' },
      { label: 'AI Assistant', to: '/assistant', icon: Sparkles, permission: 'ai.view' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Company & Preferences', to: '/settings/company', icon: Settings, permission: 'company.view' },
      { label: 'Users & Permissions', to: '/settings/users', icon: Users, permission: 'users.view' },
      { label: 'Integrations', to: '/settings/integrations', icon: Plug, permission: 'integrations.view' },
      { label: 'Audit Logs', to: '/settings/audit', icon: ScrollText, permission: 'audit.view' },
      { label: 'Workflow Automation', to: '/automation', icon: Sparkles, permission: 'automation.view' },
      { label: 'Backup & Recovery', to: '/settings/backup', icon: Package, permission: 'company.edit' },
    ],
  },
];

export const CLIENT_NAVIGATION: NavGroup[] = [
  {
    label: 'Client Portal',
    items: [
      { label: 'Project Overview', to: '/client-portal', icon: Building2, permission: 'client.view' },
      { label: 'Approved Drawings', to: '/client-portal/drawings', icon: FileStack, permission: 'drawings.view' },
      { label: 'Documents', to: '/documents', icon: FileText, permission: 'documents.view' },
      { label: 'Notifications', to: '/notifications', icon: Bell, badge: 'notifications' },
    ],
  },
];

// Re-exported from the studio so the shell and the module cannot disagree.
export { ENGINEERING_TABS } from '@studio/workspace/navigation';

export const EXTRA_ICONS = { Banknote, MapPin: Building2, Activity, BookOpen, ClipboardList };

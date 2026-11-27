import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Boxes,
  Building2,
  Calendar,
  ClipboardList,
  Compass,
  Factory,
  FileCheck,
  FolderKanban,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Lightbulb,
  Network,
  Receipt,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sliders,
  Truck,
  Users,
  Warehouse,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export type NavItem = {
  to: string;
  /** Full module name, shown in the expanded rail and command surfaces */
  label: string;
  /** Group label used in the topbar breadcrumb */
  kicker: string;
  icon: LucideIcon;
};

export type NavGroup = { title: string; items: NavItem[] };

export const NAVIGATION_GROUPS: NavGroup[] = [
  {
    title: 'Core Business',
    items: [
      { to: '/', label: 'Executive Dashboard', kicker: 'Core Business', icon: LayoutDashboard },
      { to: '/inventory', label: 'Inventory & Catalog', kicker: 'Core Business', icon: Boxes },
      { to: '/movements', label: 'Stock Movements', kicker: 'Core Business', icon: ArrowLeftRight },
      { to: '/warehouses', label: 'Warehouse Management', kicker: 'Core Business', icon: Warehouse },
      { to: '/customers', label: 'Customer Management', kicker: 'Core Business', icon: Users },
    ],
  },
  {
    title: 'Business Management',
    items: [
      { to: '/pos', label: 'Point of Sale', kicker: 'Business Management', icon: ShoppingCart },
      { to: '/purchases', label: 'Procurement & Purchase Orders', kicker: 'Business Management', icon: ClipboardList },
      { to: '/suppliers', label: 'Supplier Directory', kicker: 'Business Management', icon: Truck },
      { to: '/batches', label: 'Batches & Expiry', kicker: 'Business Management', icon: Layers },
      { to: '/returns', label: 'Returns & Credit Notes', kicker: 'Business Management', icon: RotateCcw },
      { to: '/manufacturing', label: 'Manufacturing & BOM', kicker: 'Business Management', icon: Factory },
      { to: '/expenses', label: 'Operating Expenses', kicker: 'Business Management', icon: Receipt },
      { to: '/gst', label: 'GST Compliance & Tax', kicker: 'Business Management', icon: ShieldCheck },
      { to: '/reports', label: 'Business Performance', kicker: 'Business Management', icon: BarChart3 },
    ],
  },
  {
    title: 'Workspace & Growth',
    items: [
      { to: '/workspace', label: 'Workspace & Collaboration', kicker: 'Workspace & Growth', icon: Users },
      { to: '/projects', label: 'Projects & Initiatives', kicker: 'Workspace & Growth', icon: FolderKanban },
      { to: '/knowledge', label: 'Knowledge & SOP Centre', kicker: 'Workspace & Growth', icon: BookOpen },
      { to: '/servicedesk', label: 'Service Desk & Support', kicker: 'Workspace & Growth', icon: LifeBuoy },
      { to: '/innovation', label: 'Product & Innovation Lab', kicker: 'Workspace & Growth', icon: Lightbulb },
      { to: '/contracts', label: 'Contracts & Commitments', kicker: 'Workspace & Growth', icon: FileCheck },
      { to: '/calendar', label: 'Business Calendar & Events', kicker: 'Workspace & Growth', icon: Calendar },
      { to: '/market', label: 'Market & Research Observatory', kicker: 'Workspace & Growth', icon: Compass },
      { to: '/simulation', label: 'Scenario & Simulation Studio', kicker: 'Workspace & Growth', icon: Sliders },
      { to: '/integrations', label: 'Integration & Data Exchange', kicker: 'Workspace & Growth', icon: Network },
    ],
  },
  {
    title: 'Platform & Governance',
    items: [
      { to: '/automation', label: 'Workflow Engine & Rules', kicker: 'Platform & Governance', icon: Zap },
      { to: '/ecosystem', label: 'Activity Centre & Audit Events', kicker: 'Platform & Governance', icon: Activity },
      { to: '/organization', label: 'Company Organization', kicker: 'Platform & Governance', icon: Building2 },
      { to: '/settings', label: 'Settings & Diagnostics', kicker: 'Platform & Governance', icon: Settings },
    ],
  },
];

export const ALL_NAV_ITEMS = NAVIGATION_GROUPS.flatMap((group) => group.items);

export function findNavItem(pathname: string): NavItem | undefined {
  return ALL_NAV_ITEMS.find((item) => (item.to === '/' ? pathname === '/' : pathname.startsWith(item.to)));
}

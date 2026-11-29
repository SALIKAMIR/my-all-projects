import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  Calendar,
  ClipboardList,
  Factory,
  FolderKanban,
  Layers,
  LayoutDashboard,
  BookOpen,
  RotateCcw,
  Receipt,
  ShieldCheck,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';

export type NavItem = {
  to: string;
  /** Full page name, shown in the topbar and command surfaces */
  label: string;
  /** Module label used in the topbar breadcrumb */
  kicker: string;
  icon: LucideIcon;
};

export type NavModule = {
  id: string;
  label: string;
  kicker: string;
  to: string;
  icon: LucideIcon;
  items: NavItem[];
};

/**
 * Six primary modules with clear categorization.
 * Every screen remains accessible through the module switcher under the topbar.
 * Features unchanged; structure simplified for intuitive workflow.
 */
export const NAV_MODULES: NavModule[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    kicker: 'Command centre',
    to: '/',
    icon: LayoutDashboard,
    items: [
      { to: '/', label: 'Executive Dashboard', kicker: 'Command centre', icon: LayoutDashboard },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    kicker: 'Stock & Catalog',
    to: '/inventory',
    icon: Boxes,
    items: [
      { to: '/inventory', label: 'Inventory & Catalog', kicker: 'Inventory', icon: Boxes },
      { to: '/movements', label: 'Stock Movements', kicker: 'Inventory', icon: ArrowLeftRight },
      { to: '/warehouses', label: 'Warehouse Management', kicker: 'Inventory', icon: Warehouse },
      { to: '/batches', label: 'Batches & Expiry', kicker: 'Inventory', icon: Layers },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    kicker: 'Buy & Sell',
    to: '/pos',
    icon: ShoppingCart,
    items: [
      { to: '/pos', label: 'Point of Sale', kicker: 'Sales', icon: ShoppingCart },
      { to: '/customers', label: 'Customer Management', kicker: 'Sales', icon: Users },
      { to: '/returns', label: 'Returns & Credit Notes', kicker: 'Sales', icon: RotateCcw },
      { to: '/purchases', label: 'Procurement & Purchase Orders', kicker: 'Purchasing', icon: ClipboardList },
      { to: '/suppliers', label: 'Supplier Directory', kicker: 'Purchasing', icon: Truck },
      { to: '/manufacturing', label: 'Manufacturing & BOM', kicker: 'Purchasing', icon: Factory },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    kicker: 'Tax & Reports',
    to: '/reports',
    icon: BarChart3,
    items: [
      { to: '/reports', label: 'Business Performance', kicker: 'Finance', icon: BarChart3 },
      { to: '/gst', label: 'GST Compliance & Tax', kicker: 'Finance', icon: ShieldCheck },
      { to: '/expenses', label: 'Operating Expenses', kicker: 'Finance', icon: Receipt },
    ],
  },
  {
    id: 'workspace',
    label: 'Workspace',
    kicker: 'Collaboration',
    to: '/workspace',
    icon: Users,
    items: [
      { to: '/workspace', label: 'Workspace & Collaboration', kicker: 'Workspace', icon: Users },
      { to: '/projects', label: 'Projects & Initiatives', kicker: 'Workspace', icon: FolderKanban },
      { to: '/knowledge', label: 'Knowledge & SOP Centre', kicker: 'Workspace', icon: BookOpen },
      { to: '/calendar', label: 'Business Calendar & Events', kicker: 'Workspace', icon: Calendar },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    kicker: 'Administration',
    to: '/settings',
    icon: Settings,
    items: [
      { to: '/settings', label: 'Settings & Diagnostics', kicker: 'Settings', icon: Settings },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_MODULES.flatMap((module) => module.items);

function itemMatches(item: NavItem, pathname: string) {
  return item.to === '/' ? pathname === '/' : pathname === item.to || pathname.startsWith(`${item.to}/`);
}

export function findNavItem(pathname: string): NavItem | undefined {
  return ALL_NAV_ITEMS.find((item) => itemMatches(item, pathname));
}

export function findNavModule(pathname: string): NavModule | undefined {
  return NAV_MODULES.find((module) => module.items.some((item) => itemMatches(item, pathname)));
}
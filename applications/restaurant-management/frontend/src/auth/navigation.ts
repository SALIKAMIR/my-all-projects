/**
 * Role-aware navigation for the restaurant shell.
 * Backend authorization remains authoritative; this only avoids showing unusable links.
 */
const OWNER_ROLES = new Set([
  'organization_owner',
  'corporate_administrator',
  'brand_administrator',
  'franchise_administrator',
  'restaurant_owner',
]);

const MANAGER_ROLES = new Set(['restaurant_manager', 'outlet_manager', 'operations_manager']);

const STAFF_PATHS = ['/', '/pos', '/tables', '/orders', '/kitchen', '/reservations', '/notifications'];

const ROLE_PATHS: Record<string, string[]> = {
  cashier: ['/', '/pos', '/tables', '/orders', '/customers', '/shifts'],
  receptionist_host: ['/', '/tables', '/orders', '/reservations', '/customers'],
  waiter: ['/', '/pos', '/tables', '/orders', '/reservations', '/customers'],
  chef: ['/', '/kitchen', '/orders', '/inventory'],
  kitchen_manager: ['/', '/kitchen', '/orders', '/inventory'],
  kitchen_staff: ['/', '/kitchen', '/orders'],
  inventory_manager: ['/', '/inventory', '/purchasing', '/reports'],
  procurement_manager: ['/', '/inventory', '/purchasing'],
  accountant: ['/', '/reports', '/expenses', '/taxes', '/orders'],
  finance_manager: ['/', '/reports', '/expenses', '/taxes', '/orders'],
  marketing_manager: ['/', '/customers', '/loyalty'],
  customer_support_operator: ['/', '/customers', '/orders'],
  shift_manager: ['/', '/pos', '/tables', '/orders', '/kitchen', '/reservations', '/shifts'],
  platform_super_admin: ['/', '/organizations', '/branches', '/subscription', '/staff', '/settings'],
  platform_support_operator: ['/', '/organizations', '/branches', '/subscription', '/settings'],
};

const OWNER_PATHS = [
  '/',
  '/pos',
  '/tables',
  '/orders',
  '/kitchen',
  '/menu',
  '/inventory',
  '/purchasing',
  '/taxes',
  '/reports',
  '/customers',
  '/loyalty',
  '/reservations',
  '/staff',
  '/shifts',
  '/expenses',
  '/branches',
  '/organizations',
  '/subscription',
  '/public-ordering',
  '/settings',
];

const MANAGER_PATHS = OWNER_PATHS.filter((path) => path !== '/organizations' && path !== '/subscription');

export function navPathsForRole(roleSlug: string | null | undefined): string[] {
  if (!roleSlug) return ['/'];
  if (OWNER_ROLES.has(roleSlug)) return OWNER_PATHS;
  if (MANAGER_ROLES.has(roleSlug)) return MANAGER_PATHS;
  return ROLE_PATHS[roleSlug] ?? STAFF_PATHS.filter((path) => path !== '/');
}

export function roleLabel(roleSlug: string | null | undefined): string {
  if (!roleSlug) return 'Staff';
  return roleSlug
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

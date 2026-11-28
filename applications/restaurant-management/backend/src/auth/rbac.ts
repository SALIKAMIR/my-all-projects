import {
  ACCOUNTANT,
  BRAND_ADMINISTRATOR,
  CASHIER,
  CHEF,
  CORPORATE_ADMINISTRATOR,
  CUSTOMER_SUPPORT_OPERATOR,
  FINANCE_MANAGER,
  FRANCHISE_ADMINISTRATOR,
  INVENTORY_MANAGER,
  KITCHEN_MANAGER,
  KITCHEN_STAFF,
  MARKETING_MANAGER,
  OPERATIONS_MANAGER,
  ORGANIZATION_OWNER,
  OUTLET_MANAGER,
  PLATFORM_SUPER_ADMIN,
  PLATFORM_SUPPORT_OPERATOR,
  PROCUREMENT_MANAGER,
  RECEPTIONIST_HOST,
  RESTAURANT_MANAGER,
  RESTAURANT_OWNER,
  SHIFT_MANAGER,
  WAITER,
} from '@esenziat/config';

/**
 * Permission model for the existing role constants.
 *
 * Roles are flat (the schema stores one `users.role` slug), so permissions are derived
 * from the role on every request rather than trusted from the client.
 */
export type Permission =
  | 'pos.operate'
  | 'orders.manage'
  | 'kitchen.operate'
  | 'tables.manage'
  | 'reservations.manage'
  | 'menu.manage'
  | 'inventory.manage'
  | 'purchasing.manage'
  | 'finance.manage'
  | 'reports.view'
  | 'customers.manage'
  | 'staff.manage'
  | 'shifts.manage'
  | 'settings.manage'
  | 'platform.manage'
  | 'delivery.manage'
  | 'approvals.manage'
  | 'files.manage';

const OPERATIONAL: Permission[] = [
  'pos.operate',
  'orders.manage',
  'kitchen.operate',
  'tables.manage',
  'reservations.manage',
];

const OWNER_PERMISSIONS: Permission[] = [
  ...OPERATIONAL,
  'menu.manage',
  'inventory.manage',
  'purchasing.manage',
  'finance.manage',
  'reports.view',
  'customers.manage',
  'staff.manage',
  'shifts.manage',
  'settings.manage',
  'delivery.manage',
  'approvals.manage',
  'files.manage',
];

const MANAGER_PERMISSIONS: Permission[] = OWNER_PERMISSIONS.filter((p) => p !== 'settings.manage');

const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  [PLATFORM_SUPER_ADMIN]: ['platform.manage'],
  [PLATFORM_SUPPORT_OPERATOR]: ['platform.manage'],

  [ORGANIZATION_OWNER]: OWNER_PERMISSIONS,
  [CORPORATE_ADMINISTRATOR]: OWNER_PERMISSIONS,
  [BRAND_ADMINISTRATOR]: OWNER_PERMISSIONS,
  [FRANCHISE_ADMINISTRATOR]: OWNER_PERMISSIONS,
  [RESTAURANT_OWNER]: OWNER_PERMISSIONS,

  [RESTAURANT_MANAGER]: MANAGER_PERMISSIONS,
  [OUTLET_MANAGER]: MANAGER_PERMISSIONS,
  [OPERATIONS_MANAGER]: MANAGER_PERMISSIONS,

  [SHIFT_MANAGER]: [
    ...OPERATIONAL,
    'customers.manage',
    'shifts.manage',
    'delivery.manage',
    'approvals.manage',
  ],
  [CASHIER]: ['pos.operate', 'orders.manage', 'tables.manage', 'customers.manage', 'shifts.manage', 'delivery.manage', 'files.manage'],
  [RECEPTIONIST_HOST]: ['orders.manage', 'tables.manage', 'reservations.manage', 'customers.manage'],
  [WAITER]: ['pos.operate', 'orders.manage', 'tables.manage', 'reservations.manage', 'customers.manage'],

  [CHEF]: ['kitchen.operate', 'orders.manage', 'inventory.manage'],
  [KITCHEN_MANAGER]: ['kitchen.operate', 'orders.manage', 'inventory.manage'],
  [KITCHEN_STAFF]: ['kitchen.operate', 'orders.manage'],

  [INVENTORY_MANAGER]: ['inventory.manage', 'purchasing.manage', 'reports.view'],
  [PROCUREMENT_MANAGER]: ['inventory.manage', 'purchasing.manage'],
  [ACCOUNTANT]: ['finance.manage', 'reports.view'],
  [FINANCE_MANAGER]: ['finance.manage', 'reports.view'],
  [MARKETING_MANAGER]: ['customers.manage'],
  [CUSTOMER_SUPPORT_OPERATOR]: ['customers.manage', 'orders.manage'],
};

/** Roles that may be assigned inside a restaurant/tenant (platform roles excluded). */
export const ORGANIZATION_ROLES: string[] = [
  ORGANIZATION_OWNER,
  CORPORATE_ADMINISTRATOR,
  BRAND_ADMINISTRATOR,
  FRANCHISE_ADMINISTRATOR,
  RESTAURANT_OWNER,
  RESTAURANT_MANAGER,
  OUTLET_MANAGER,
  OPERATIONS_MANAGER,
  SHIFT_MANAGER,
  CASHIER,
  RECEPTIONIST_HOST,
  WAITER,
  CHEF,
  KITCHEN_MANAGER,
  KITCHEN_STAFF,
  INVENTORY_MANAGER,
  PROCUREMENT_MANAGER,
  ACCOUNTANT,
  FINANCE_MANAGER,
  MARKETING_MANAGER,
  CUSTOMER_SUPPORT_OPERATOR,
];

const OWNER_TIER = new Set([
  ORGANIZATION_OWNER,
  CORPORATE_ADMINISTRATOR,
  BRAND_ADMINISTRATOR,
  FRANCHISE_ADMINISTRATOR,
  RESTAURANT_OWNER,
]);

const MANAGER_TIER = new Set([RESTAURANT_MANAGER, OUTLET_MANAGER, OPERATIONS_MANAGER]);

export function isOwnerRole(roleSlug: string): boolean {
  return OWNER_TIER.has(roleSlug);
}

export function isManagerRole(roleSlug: string): boolean {
  return MANAGER_TIER.has(roleSlug);
}

export function permissionsForRole(roleSlug: string | null | undefined): Permission[] {
  if (!roleSlug) return [];
  return ROLE_PERMISSIONS[roleSlug] ?? [];
}

export function hasPermission(roleSlug: string | null | undefined, permission: Permission): boolean {
  return permissionsForRole(roleSlug).includes(permission);
}

export function hasAnyPermission(roleSlug: string | null | undefined, permissions: Permission[]): boolean {
  return permissions.some((permission) => hasPermission(roleSlug, permission));
}

/**
 * A manager may create staff accounts but cannot mint owners/administrators or hand out
 * roles above their own scope. Owners may assign any organization role.
 */
export function canAssignRole(actorRole: string | null | undefined, targetRole: string): boolean {
  if (!actorRole || !ORGANIZATION_ROLES.includes(targetRole)) return false;
  if (!hasPermission(actorRole, 'staff.manage')) return false;
  if (isOwnerRole(actorRole)) return true;
  if (isManagerRole(actorRole)) {
    return !OWNER_TIER.has(targetRole) && !MANAGER_TIER.has(targetRole);
  }
  return false;
}

/** Roles that a manager/owner may refresh in the staff console. */
export function assignableRolesFor(actorRole: string | null | undefined): string[] {
  if (!hasPermission(actorRole, 'staff.manage')) return [];
  return ORGANIZATION_ROLES.filter((role) => canAssignRole(actorRole, role));
}

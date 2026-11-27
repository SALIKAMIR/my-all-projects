import { PLATFORM_SUPER_ADMIN, PLATFORM_SUPPORT_OPERATOR, ORGANIZATION_OWNER, CORPORATE_ADMINISTRATOR, BRAND_ADMINISTRATOR, FRANCHISE_ADMINISTRATOR, RESTAURANT_OWNER, RESTAURANT_MANAGER, OUTLET_MANAGER, OPERATIONS_MANAGER, SHIFT_MANAGER, CASHIER, RECEPTIONIST_HOST, WAITER, CHEF, KITCHEN_MANAGER, KITCHEN_STAFF, INVENTORY_MANAGER, PROCUREMENT_MANAGER, ACCOUNTANT, FINANCE_MANAGER, MARKETING_MANAGER, CUSTOMER_SUPPORT_OPERATOR } from '@esenziat/config';

export const roleList = [
  PLATFORM_SUPER_ADMIN,
  PLATFORM_SUPPORT_OPERATOR,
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

export const systemRoles = {
  [PLATFORM_SUPER_ADMIN]: {
    name: 'ESSENZIAT Platform Super Admin',
    scope: 'platform',
    description: 'Full access to ESSENZIAT platform administration.',
  },
  [PLATFORM_SUPPORT_OPERATOR]: {
    name: 'Platform Support Operator',
    scope: 'platform',
    description: 'Limited support access with explicit grants only.',
  },
  [ORGANIZATION_OWNER]: {
    name: 'Organization Owner',
    scope: 'organization',
    description: 'Full owner access to a restaurant organization.',
  },
  [RESTAURANT_OWNER]: {
    name: 'Restaurant Owner',
    scope: 'organization',
    description: 'Restaurant-level owner access.',
  },
  [RESTAURANT_MANAGER]: {
    name: 'Restaurant Manager',
    scope: 'organization',
    description: 'Manager access across an organization.',
  },
  [OUTLET_MANAGER]: {
    name: 'Outlet Manager',
    scope: 'branch',
    description: 'Manager access to specific outlets/branches.',
  },
  [CASHIER]: {
    name: 'Cashier',
    scope: 'branch',
    description: 'POS and billing operations at assigned outlets.',
  },
  [KITCHEN_MANAGER]: {
    name: 'Kitchen Manager',
    scope: 'branch',
    description: 'Kitchen operations and KDS oversight.',
  },
  [KITCHEN_STAFF]: {
    name: 'Kitchen Staff',
    scope: 'branch',
    description: 'Kitchen preparation and station work.',
  },
  [INVENTORY_MANAGER]: {
    name: 'Inventory Manager',
    scope: 'branch',
    description: 'Inventory, stock and procurement oversight.',
  },
  [PROCUREMENT_MANAGER]: {
    name: 'Procurement Manager',
    scope: 'organization',
    description: 'Vendor and purchase management.',
  },
  [ACCOUNTANT]: {
    name: 'Accountant',
    scope: 'organization',
    description: 'Financial records and reporting access.',
  },
  [FINANCE_MANAGER]: {
    name: 'Finance Manager',
    scope: 'organization',
    description: 'Financial oversight and approvals.',
  },
  [CUSTOMER_SUPPORT_OPERATOR]: {
    name: 'Customer Support Operator',
    scope: 'organization',
    description: 'Customer support with scoped access grants.',
  },
};

import type { UserAccount } from '../types';

export const ROLE_OPTIONS = [
  'Super Administrator',
  'Administrator',
  'Inventory Manager',
  'Operator',
  'Auditor',
] as const;

const ADMIN_ROLES = new Set(['super administrator', 'administrator', 'admin', 'owner']);

export function isAdminUser(user: UserAccount | null | undefined) {
  return Boolean(user && ADMIN_ROLES.has(String(user.role || '').toLowerCase()));
}

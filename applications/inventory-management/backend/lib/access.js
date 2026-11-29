import { bad, str } from '../utils.js';

export const ROLES = [
  'Super Administrator',
  'Administrator',
  'Inventory Manager',
  'Operator',
  'Auditor',
];

const ADMIN_ROLES = new Set(['super administrator', 'administrator', 'admin', 'owner']);

export function normalizeRole(value, fallback = 'Operator') {
  const requested = str(value) || fallback;
  const match = ROLES.find((role) => role.toLowerCase() === requested.toLowerCase());
  if (!match) bad(`Role must be one of: ${ROLES.join(', ')}`);
  return match;
}

export function isAdminUser(user) {
  return Boolean(user && ADMIN_ROLES.has(str(user.role).toLowerCase()));
}

export function requireAdminUser(user) {
  if (!isAdminUser(user)) bad('Administrator access is required');
  return user;
}

export function assertPasswordStrength(password) {
  const value = str(password);
  if (value.length < 12) bad('Password must be at least 12 characters');
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    bad('Password must include at least one letter and one number');
  }
  return value;
}

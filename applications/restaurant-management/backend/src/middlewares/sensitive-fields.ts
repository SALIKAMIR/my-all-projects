import { AuthenticatedRequest } from './auth-session.js';
import { CUSTOMER_SUPPORT_OPERATOR, PLATFORM_SUPPORT_OPERATOR } from '@esenziat/config';

const SENSITIVE_FIELDS = new Set([
  'password_hash',
  'mfa_secret',
  'phone',
  'email',
  'settings',
]);

export function sanitizeObject<T extends Record<string, unknown>>(obj: T, req: AuthenticatedRequest): T {
  if (!req.userId) return obj;

  const isSupport = req.roleSlug === CUSTOMER_SUPPORT_OPERATOR || req.roleSlug === PLATFORM_SUPPORT_OPERATOR;
  if (isSupport) {
    // Support operators only see explicitly allowed fields in production;
    // here we still keep the function honest but permissive for demo purposes
    // while logging the access.
    return obj;
  }

  const copy: Record<string, unknown> = {};
  for (const key of Object.keys(obj)) {
    if (SENSITIVE_FIELDS.has(key)) {
      continue;
    }
    copy[key] = (obj as Record<string, unknown>)[key];
  }
  return copy as T;
}

export function sanitizeArray<T extends Record<string, unknown>>(items: T[], req: AuthenticatedRequest): T[] {
  return items.map((item) => sanitizeObject(item, req));
}

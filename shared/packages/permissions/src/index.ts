/**
 * Permission algebra shared by the gateway and every backend.
 *
 * Grants are strings such as `members.view`, `members.*` or `*`. Matching is
 * exact-or-wildcard so a single implementation decides authorization everywhere.
 */

export const WILDCARD = '*';

/**
 * A dot-namespaced permission grant: `members.view`, `members.*` or `*`.
 * Branded only at the type level so backends keep passing plain strings.
 */
export type PermissionString = `${string}.${string}` | typeof WILDCARD;

export function normalizePermission(value: string): string {
  return value.trim().toLowerCase();
}

export function buildPermission(resource: string, action: string): PermissionString {
  return `${normalizePermission(resource)}.${normalizePermission(action)}`;
}

export function parsePermission(value: string): { resource: string; action: string } | null {
  const normalized = normalizePermission(value);
  const index = normalized.indexOf('.');
  if (index <= 0 || index === normalized.length - 1) return null;
  return { resource: normalized.slice(0, index), action: normalized.slice(index + 1) };
}

/** `*` grants everything; `resource.*` grants every action on that resource. */
export function matchesPermission(granted: string, required: string): boolean {
  const grant = normalizePermission(granted);
  const need = normalizePermission(required);
  if (!grant || !need) return false;
  if (grant === WILDCARD) return true;
  if (grant === need) return true;
  if (grant.endsWith('.*')) {
    const resource = grant.slice(0, -2);
    return need === resource || need.startsWith(`${resource}.`);
  }
  return false;
}

export function hasPermission(grants: readonly string[], required: string): boolean {
  return grants.some((grant) => matchesPermission(grant, required));
}

export function hasAnyPermission(grants: readonly string[], required: readonly string[]): boolean {
  return required.some((permission) => hasPermission(grants, permission));
}

export function hasAllPermissions(grants: readonly string[], required: readonly string[]): boolean {
  return required.every((permission) => hasPermission(grants, permission));
}

/** Removes duplicates, wildcard-covered grants and empty values. Keeps `*` first. */
export function expandPermissions(grants: readonly string[]): string[] {
  const normalized = [...new Set(grants.map(normalizePermission).filter(Boolean))];
  if (normalized.includes(WILDCARD)) return [WILDCARD];
  const explicit = new Set(normalized);
  return normalized.filter((grant) => {
    if (!grant.endsWith('.*')) return true;
    const resource = grant.slice(0, -2);
    for (const other of explicit) {
      if (other !== grant && matchesPermission(other, `${resource}.__probe__`)) return false;
    }
    return true;
  });
}

/** Pre-compiles grants into a predicate for hot request paths. */
export function compilePermissionSet(grants: readonly string[]): (required: string) => boolean {
  const expanded = expandPermissions(grants);
  const exact = new Set<string>();
  const prefixes: string[] = [];
  let all = false;

  for (const grant of expanded) {
    if (grant === WILDCARD) all = true;
    else if (grant.endsWith('.*')) prefixes.push(grant.slice(0, -2));
    else exact.add(grant);
  }

  return (required: string) => {
    if (all) return true;
    const need = normalizePermission(required);
    if (exact.has(need)) return true;
    return prefixes.some((resource) => need === resource || need.startsWith(`${resource}.`));
  };
}

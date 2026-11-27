/**
 * Organization scope resolution.
 *
 * Application backends receive an organization id from the *verified session* and
 * may receive a requested organization from a header or route. This module decides
 * whether the requested scope is allowed; it never trusts the request on its own.
 */

import type { Organization, TenantContext, OrganizationMembership } from '@essenziat/types'

export class OrganizationScopeError extends Error {
  readonly code: string

  constructor(message: string, code = 'ORGANIZATION_SCOPE_VIOLATION') {
    super(message)
    this.name = 'OrganizationScopeError'
    this.code = code
  }
}

export interface MembershipLike {
  organizationId: string
  status: string
}

/**
 * Picks the active membership for a request. An explicit request is honoured only
 * when the user holds an active membership for it; otherwise the first active
 * membership wins and, failing that, the request is rejected.
 */
export function resolveActiveOrganization<T extends MembershipLike>(
  memberships: readonly T[],
  requestedOrganizationId?: string | null,
): T {
  const active = memberships.filter((membership) => membership.status === 'active')

  if (requestedOrganizationId) {
    const match = active.find((membership) => membership.organizationId === requestedOrganizationId)
    if (!match) {
      throw new OrganizationScopeError('You are not an active member of this organization')
    }
    return match
  }

  const first = active[0]
  if (!first) {
    throw new OrganizationScopeError('Your account is not linked to an organization', 'NO_ORGANIZATION')
  }
  return first
}

export function assertOrganizationMatch(sessionOrganizationId: string, requestedOrganizationId: string): void {
  if (!requestedOrganizationId) {
    throw new OrganizationScopeError('Organization context is required')
  }
  if (sessionOrganizationId !== requestedOrganizationId) {
    throw new OrganizationScopeError('Cross-organization access is not allowed')
  }
}

export function createTenantContext(input: {
  user: { id: string; email: string; name: string; emailVerified: boolean; picture?: string }
  organization: Organization
  roleKeys: string[]
  permissions: string[]
}): TenantContext {
  return {
    user: {
      id: input.user.id,
      email: input.user.email,
      name: input.user.name,
      emailVerified: input.user.emailVerified,
      ...(input.user.picture ? { picture: input.user.picture } : {}),
    },
    organization: input.organization,
    roleKeys: [...new Set(input.roleKeys)],
    permissions: [...new Set(input.permissions)],
  }
}

export function hasActiveMembership(
  memberships: readonly OrganizationMembership[],
  organizationId: string,
): boolean {
  return memberships.some(
    (membership) => membership.organizationId === organizationId && membership.status === 'active',
  )
}

/** Cache keys are namespaced by organization so no cache entry can cross tenants. */
export function tenantCacheKey(organizationId: string, resource: string, id?: string): string {
  if (!organizationId) throw new OrganizationScopeError('Organization context is required')
  return ['org', organizationId, resource, ...(id ? [id] : [])].join(':')
}

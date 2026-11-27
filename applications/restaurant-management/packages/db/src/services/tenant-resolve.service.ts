import type { Database } from '../db.js';
import { getPlatformTenantById } from '../repositories/platform-tenant.repository.js';
import { getOrganizationById } from '../repositories/organization.repository.js';
import { getBranchById } from '../repositories/branch.repository.js';

export interface ResolvedTenant {
  platformTenantId: string;
  organizationId: string;
  branchId: string | null;
  isSuspended: boolean;
}

/**
 * Resolve the full tenant path from a platform tenant id and an
 * optional organization/branch id. In production this would be called after
 * session validation; here it is the authoritative source of tenant identity.
 */
export async function resolveTenantContext(
  db: Database,
  platformTenantId: string,
  organizationId?: string,
  branchId?: string,
): Promise<ResolvedTenant> {
  const platformTenant = await getPlatformTenantById(db, platformTenantId);
  if (!platformTenant) {
    throw new Error('Platform tenant not found');
  }

  if (platformTenant.status === 'suspended') {
    throw new Error('Tenant suspended');
  }

  const organization = organizationId
    ? await getOrganizationById(db, organizationId)
    : undefined;

  if (organization && organization.deleted_at) {
    throw new Error('Organization not found');
  }

  const branch = branchId
    ? await getBranchById(db, branchId)
    : undefined;

  if (branch && branch.deleted_at) {
    throw new Error('Branch not found');
  }

  if (!organization) {
    throw new Error('Organization required');
  }

  return {
    platformTenantId,
    organizationId: organization.id,
    branchId: branch?.id ?? null,
    isSuspended: String(platformTenant.status) === 'suspended',
  };
}

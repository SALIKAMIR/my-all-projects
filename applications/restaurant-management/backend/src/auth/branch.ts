import { getDb } from '@esenziat/db';
import { AuthenticatedRequest } from '../middlewares/auth-session.js';
import { badRequestError, forbiddenError } from '../error-handler.js';

/**
 * Branch isolation.
 *
 * Users may be pinned to a single branch. A pinned user may only operate on that branch;
 * unpinned users may operate on any branch that belongs to their organization. The
 * requested branch must always belong to the authenticated organization, which prevents
 * cross-restaurant access even if a client supplies an arbitrary id.
 */
export async function resolveAuthorizedBranchId(
  req: AuthenticatedRequest,
  requestedBranchId?: string | null,
): Promise<string> {
  const branchId = requestedBranchId || req.branchId;
  if (!branchId) throw badRequestError('branch_id is required');

  if (req.branchId && branchId !== req.branchId) {
    throw forbiddenError('this branch');
  }

  if (!req.organizationId) throw forbiddenError('this organization');

  const db = getDb();
  const branch = await db
    .selectFrom('branches')
    .select(['id'])
    .where('id', '=', branchId)
    .where('organization_id', '=', req.organizationId)
    .executeTakeFirst();

  if (!branch) {
    // Same response for "missing" and "belongs to another restaurant": no oracle.
    throw forbiddenError('this branch');
  }

  return branchId;
}

/** Confirms an organization-scoped resource id is inside the caller's organization. */
export function assertSameOrganization(req: AuthenticatedRequest, organizationId: string | null | undefined): void {
  if (!organizationId || organizationId !== req.organizationId) {
    throw forbiddenError('this organization');
  }
}

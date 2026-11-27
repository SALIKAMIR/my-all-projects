/**
 * Canonical identity, tenancy and pagination primitives.
 *
 * These are *shapes*, not business models: every application keeps its own domain
 * entities (guests, students, members, employees) and only shares the identity
 * envelope used to authenticate and scope a request.
 */

export type UserId = string;
export type OrganizationId = string;
export type RoleKey = string;
export type Permission = string;

export type EnvironmentName = 'development' | 'test' | 'staging' | 'production';

/** A verified human identity. Never build this from unverified client headers. */
export interface AppUser {
  id: UserId;
  email: string;
  name: string;
  emailVerified: boolean;
  picture?: string;
}

export interface Organization {
  id: OrganizationId;
  name: string;
  slug: string;
  timezone: string;
  currency: string;
}

export interface OrganizationMembership {
  organizationId: OrganizationId;
  userId: UserId;
  roleKeys: RoleKey[];
  status: 'invited' | 'active' | 'suspended';
}

/** Verified server-side request identity plus its organization scope. */
export interface TenantContext {
  user: AppUser;
  organization: Organization;
  roleKeys: RoleKey[];
  permissions: Permission[];
}

export interface PaginationQuery {
  page?: number;
  limit?: number;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Page<T> {
  items: T[];
  meta: PageMeta;
}

/** Machine-readable result used by service-to-service calls. */
export type ServiceResult<T> = { ok: true; data: T } | { ok: false; error: string };

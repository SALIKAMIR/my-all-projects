import { z } from 'zod';

/**
 * Tenant/branch context required on almost every business mutation/query.
 * This is NOT authorization; it is the contract for multi-tenant scoping.
 */
export const TenantContextSchema = z.object({
  organizationId: z.string().uuid(),
  branchId: z.string().uuid().nullable(),
  userId: z.string().uuid(),
  roleSlug: z.string(),
  impersonatorId: z.string().uuid().nullable(),
});

export type TenantContext = z.infer<typeof TenantContextSchema>;

/**
 * Pagination contract used by list endpoints.
 */
export const PaginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(25),
});

export type Pagination = z.infer<typeof PaginationSchema>;

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  hasNextPage: boolean;
}

/**
 * Common API error envelope.
 */
export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
  correlationId: string;
}

/**
 * Standardized list query shape shared across modules.
 */
export const ListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(25),
  sortBy: z.string().optional(),
  sortDir: z.enum(['asc', 'desc']).default('desc').optional(),
  search: z.string().optional(),
});

export type ListQuery = z.infer<typeof ListQuerySchema>;


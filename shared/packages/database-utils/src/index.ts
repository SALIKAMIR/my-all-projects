/**
 * Engine-agnostic database helpers.
 *
 * Deliberately tiny: pagination maths, tenant guards and placeholder generation for
 * parameterised SQL. No driver, no ORM and no query builder lives here.
 */

export class TenantScopeError extends Error {
  readonly code = 'TENANT_SCOPE_REQUIRED'

  constructor(message = 'Organization context is required for this query') {
    super(message)
    this.name = 'TenantScopeError'
  }
}

export interface Pagination {
  page: number
  limit: number
  offset: number
}

export function resolvePagination(
  query: { page?: unknown; limit?: unknown },
  options: { defaultLimit?: number; maxLimit?: number } = {},
): Pagination {
  const defaultLimit = options.defaultLimit ?? 25
  const maxLimit = options.maxLimit ?? 100

  const rawLimit = Number(query.limit)
  const rawPage = Number(query.page)

  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), maxLimit) : defaultLimit
  const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1

  return { page, limit, offset: (page - 1) * limit }
}

export function buildPageMeta(page: number, limit: number, total: number) {
  const safeTotal = Number.isFinite(total) && total > 0 ? total : 0
  return {
    page,
    limit,
    total: safeTotal,
    totalPages: limit > 0 ? Math.ceil(safeTotal / limit) : 0,
  }
}

/** Rejects empty tenant ids before they can reach a query. */
export function requireOrganizationId(value: string | null | undefined): string {
  const id = value?.trim()
  if (!id) throw new TenantScopeError()
  return id
}

/** `pgPlaceholders(2, 3)` → `['$2', '$3', '$4']`. */
export function pgPlaceholders(startIndex: number, count: number): string[] {
  if (!Number.isInteger(startIndex) || startIndex < 1) {
    throw new RangeError('startIndex must be a positive integer')
  }
  if (count < 0) throw new RangeError('count must not be negative')
  return Array.from({ length: count }, (_, index) => `$${startIndex + index}`)
}

/** Escapes LIKE/ILIKE wildcards so user input is matched literally. */
export function buildLikePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (match) => `\\${match}`)}%`
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  if (size <= 0) throw new RangeError('Chunk size must be positive')
  const output: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    output.push(items.slice(index, index + size))
  }
  return output
}

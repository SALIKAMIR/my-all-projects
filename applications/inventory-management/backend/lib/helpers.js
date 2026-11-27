/** Shared helpers for Nexus inventory modules. Thin wrappers — keep business logic in module services. */

/** Pagination helper: returns { limit, offset, page } from raw query values. */
export function paginate(q, defaults = {}) {
  const page = Math.max(1, Number(q.page) || defaults.page || 1);
  const limit = Math.max(1, Math.min(defaults.max || 200, Number(q.limit) || defaults.limit || 24));
  return { page, limit, offset: (page - 1) * limit };
}

/** Build a LIKE search clause for the given columns, returning [sql, params]. */
export function likeSearch(q, columns) {
  if (!q.trim()) return ['', []];
  const term = '%' + q.trim() + '%';
  const sql = columns.map((c) => `${c} LIKE ?`).join(' OR ');
  return [sql, columns.map(() => term)];
}

/** Parse a sort specifier "field:dir" into [column, direction]. */
export function parseSort(raw, allowed, fallback = 'id', defaultDir = 'ASC') {
  const parts = raw.split(':');
  const field = parts[0];
  const dir = parts[1];
  const col = allowed[field] || allowed[fallback];
  const direction = (dir || defaultDir).toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
  return [col, direction];
}

/** ISO-8601 datetime to SQLite datetime string (no T). */
export function toSqlDate(iso) {
  return iso.replace('T', ' ').slice(0, 19);
}

/** SQLite datetime string to ISO-8601 date only. */
export function sqlToDate(sql) {
  return sql.slice(0, 10);
}

/** India Pincode: 6 digits. */
export function isValidPincode(v) {
  return /^\d{6}$/.test(String(v).trim());
}

/** GSTIN: 15 chars, first 2 = state code. */
export function isValidGstin(v) {
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[0-9A-Z]{1}[Z]{1}[0-9A-Z]{1}$/.test(String(v).trim().toUpperCase());
}

/** HSN: 4-8 digits. */
export function isValidHsn(v) {
  return /^\d{4,8}$/.test(String(v).trim());
}

/** Money to ₹ string for logs/messages. */
export function moneyDisplay(n) {
  return '₹' + (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Pretty customer type label. */
export function customerTypeLabel(t) {
  if (t === 'business') return 'B2B';
  if (t === 'company') return 'Company';
  return 'Individual';
}

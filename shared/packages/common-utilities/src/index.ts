/**
 * Cross-application helpers with no framework, DOM or Node dependency.
 *
 * Only genuinely identical behaviour lives here. Currency and date formatting keep
 * locale/currency parameters so each application can present its own market.
 */

const SECRET_KEY_PATTERN = /secret|password|passwd|token|api[_-]?key|authorization|cookie|session/i;

/** Recursively replaces secret-looking values so they never reach logs or audits. */
export function redactSecrets(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(redactSecrets);
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== 'object') return value;

  const output: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    output[key] = SECRET_KEY_PATTERN.test(key) ? '[redacted]' : redactSecrets(entry);
  }
  return output;
}

/** Joins truthy class names without pulling a dependency into every package. */
export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function initials(name: string | null | undefined, fallback = '?'): string {
  if (!name) return fallback;
  const parts = name.split(/\s+/).filter(Boolean).slice(0, 2);
  const result = parts.map((part) => part[0]?.toUpperCase() ?? '').join('');
  return result || fallback;
}

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function percent(value: number, total: number): number {
  if (!total) return 0;
  return clamp(Math.round((value / total) * 100), 0, 100);
}

export function formatNumber(value: number | string | null | undefined, locale = 'en-IN'): string {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? new Intl.NumberFormat(locale).format(amount) : '0';
}

export function formatCompactNumber(value: number | string | null | undefined, locale = 'en-IN'): string {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return '0';
  return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(amount);
}

export function formatCurrency(
  value: number | string | null | undefined,
  options: { currency?: string; locale?: string; precise?: boolean } = {},
): string {
  const amount = Number(value ?? 0);
  const { currency = 'INR', locale = 'en-IN', precise = false } = options;
  if (!Number.isFinite(amount)) {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 }).format(0);
  }
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: precise ? 2 : 0,
    maximumFractionDigits: precise ? 2 : 0,
  }).format(amount);
}

/** `YYYY-MM-DD` in the *local* calendar, safe for `<input type="date">`. */
export function isoDate(value: Date | string | number = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function addDays(value: Date | string, days: number): Date {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  date.setDate(date.getDate() + days);
  return date;
}

export function daysBetween(from: Date | string, to: Date | string): number {
  const start = new Date(from).getTime();
  const end = new Date(to).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.round((end - start) / 86_400_000);
}

export function safeJsonParse<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

export function truncate(value: string, max: number, suffix = '…'): string {
  if (max <= 0) return '';
  return value.length <= max ? value : `${value.slice(0, Math.max(0, max - suffix.length))}${suffix}`;
}

import { CURRENCY, CURRENCY_SYMBOL, LOCALE, TIMEZONE } from './india';

/**
 * Centralised India formatting.
 *
 * Every module must format money, numbers, dates and quantities through this
 * file. Nothing else should call `toLocaleString` with its own options, and no
 * component should hardcode a currency symbol.
 */

const inrFormatter = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const inrWholeFormatter = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** Indian digit grouping: 1,25,00,000. */
export function formatIndianNumber(value: unknown, digits = 0): string {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) return '—';
  return new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(parsed);
}

/** Lakh/crore shorthand used where a full figure would not fit. */
export function indianCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_00_00_000) {
    const crore = abs / 1_00_00_000;
    return `${sign}${crore >= 100 ? crore.toFixed(0) : crore.toFixed(2).replace(/\.?0+$/, '')} Cr`;
  }
  if (abs >= 1_00_000) {
    const lakh = abs / 1_00_000;
    return `${sign}${lakh >= 100 ? lakh.toFixed(0) : lakh.toFixed(2).replace(/\.?0+$/, '')} L`;
  }
  if (abs >= 1_000) return `${sign}${formatIndianNumber(abs / 1_000, 1)} K`;
  return `${sign}${formatIndianNumber(abs)}`;
}

/**
 * Currency formatting.
 *
 * @param value   amount in major units (rupees)
 * @param code    ISO code, defaults to INR
 * @param compact when true, uses lakh/crore shorthand (₹1.25 Cr)
 */
export function formatCurrency(value: unknown, code: string = CURRENCY, compact = false): string {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return '—';
  const currencyCode = (code || CURRENCY).toUpperCase();
  const symbol = currencyCode === 'INR' ? CURRENCY_SYMBOL : `${currencyCode} `;
  if (compact) return `${symbol}${indianCompact(amount)}`;
  const formatter = currencyCode === 'INR' ? inrFormatter : new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });
  const formatted = formatter.format(Math.abs(amount));
  return `${amount < 0 ? '-' : ''}${symbol}${formatted}`;
}

/** Whole-rupee currency, used for dense tables and chart axes. */
export function formatMoneyWhole(value: unknown): string {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return '—';
  return `${amount < 0 ? '-' : ''}${CURRENCY_SYMBOL}${inrWholeFormatter.format(Math.abs(amount))}`;
}

/** Accepts "₹1,25,000", "125000.50", "1.25 Cr", "12 L" and returns rupees. */
export function parseCurrency(input: unknown): number {
  if (typeof input === 'number') return Number.isFinite(input) ? input : 0;
  const raw = String(input ?? '').trim();
  if (!raw) return 0;
  const negative = /^-|\(.*\)/.test(raw);
  const cleaned = raw.replace(/[₹,\s()]/g, '').replace(/[^0-9.\-]/gi, '');
  const multiplier = /cr\b/i.test(raw) ? 1_00_00_000 : /\bl\b|lakh/i.test(raw) ? 1_00_000 : /\bk\b/i.test(raw) ? 1_000 : 1;
  const digits = cleaned.replace(/-/g, '');
  const amount = Number(digits);
  if (!Number.isFinite(amount)) return 0;
  return (negative ? -1 : 1) * amount * multiplier;
}

export function formatPercentage(value: unknown, digits = 1): string {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) return '—';
  return `${parsed.toFixed(digits)}%`;
}

/**
 * Quantity formatting with an explicit unit. Values are grouped in the Indian
 * style and never silently change unit.
 */
export function formatQuantity(value: unknown, unit?: string, digits = 2): string {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) return '—';
  const rounded = Number(parsed.toFixed(digits));
  const text = new Intl.NumberFormat(LOCALE, {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(rounded);
  return unit ? `${text} ${unit}` : text;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

/** DD-MM-YYYY for dates; timestamps are converted to Asia/Kolkata first. */
export function formatDate(value: unknown): string {
  if (!value) return '—';
  const raw = String(value);
  if (DATE_ONLY.test(raw)) {
    const parsed = parseDateOnly(raw);
    if (Number.isNaN(parsed.getTime())) return raw;
    return `${String(parsed.getDate()).padStart(2, '0')}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${parsed.getFullYear()}`;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
    .format(parsed)
    .replaceAll('/', '-');
}

/** DD-MM-YYYY, HH:MM (24-hour) in Asia/Kolkata. */
export function formatDateTime(value: unknown, hour12 = false): string {
  if (!value) return '—';
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) return String(value);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12,
  }).formatToParts(parsed);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  const period = get('dayPeriod');
  return `${get('day')}-${get('month')}-${get('year')}, ${get('hour')}:${get('minute')}${period ? ` ${period}` : ''}`;
}

/** Date in the workspace timezone as YYYY-MM-DD, for inputs and API calls. */
export function isoDate(value: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value);
  return parts;
}

/* ------------------------------------------------------------------ *
 * Compatibility surface
 *
 * The application used these names before the India-first pass. They now
 * delegate to the utilities above so every call site gains Indian formatting
 * without a mass rename.
 * ------------------------------------------------------------------ */

export function currency(value: unknown, code: string = CURRENCY, compact = false): string {
  return formatCurrency(value, code, compact);
}

export function number(value: unknown, digits = 0): string {
  return formatIndianNumber(value, digits);
}

export function percent(value: unknown, digits = 1): string {
  return formatPercentage(value, digits);
}

export function date(value: unknown): string {
  return formatDate(value);
}

export function dateTime(value: unknown): string {
  return formatDateTime(value);
}

export function monthLabel(value: unknown): string {
  const raw = String(value ?? '');
  if (!raw) return '—';
  const iso = raw.match(/^(\d{4})-(\d{1,2})/);
  const parsed = iso ? new Date(Number(iso[1]), Number(iso[2]) - 1, 1) : new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString(LOCALE, { month: 'short', year: 'numeric' });
}

export function relative(value: unknown): string {
  if (!value) return '—';
  const parsed = new Date(String(value));
  const diff = Date.now() - parsed.getTime();
  const minutes = Math.round(diff / 60000);
  if (Math.abs(minutes) < 1) return 'just now';
  if (Math.abs(minutes) < 60) return `${Math.abs(minutes)}m ${minutes > 0 ? 'ago' : 'from now'}`;
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return `${Math.abs(hours)}h ${hours > 0 ? 'ago' : 'from now'}`;
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return `${Math.abs(days)}d ${days > 0 ? 'ago' : 'from now'}`;
  return formatDate(value);
}

/** Today in Asia/Kolkata, as YYYY-MM-DD. */
export function today(): string {
  return isoDate();
}

export function addDays(value: string, days: number): string {
  const base = new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  const first = new Date(`${String(a).slice(0, 10)}T00:00:00Z`).getTime();
  const second = new Date(`${String(b).slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((second - first) / 86_400_000);
}

export function titleCase(value: string): string {
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function statusTone(status: string | null | undefined): 'neutral' | 'positive' | 'warning' | 'danger' | 'info' {
  const value = String(status ?? '').toLowerCase();
  if (['approved', 'completed', 'paid', 'verified', 'pass', 'connected', 'active', 'on_track', 'closed', 'received', 'received_in_full'].includes(value)) {
    return 'positive';
  }
  if (['rejected', 'failed', 'fail', 'overdue', 'critical', 'cancelled', 'error', 'lost_time', 'blocked', 'breakdown'].includes(value)) {
    return 'danger';
  }
  if (['pending', 'submitted', 'in_review', 'partially_paid', 'at_risk', 'maintenance', 'action_required', 'conditional', 'in_progress', 'investigating', 'mitigating', 'verification', 'draft', 'planning', 'requested', 'on_hold', 'sent', 'issued'].includes(value)) {
    return 'warning';
  }
  if (['planned', 'not_assessed', 'not_configured', 'scheduled', 'available'].includes(value)) return 'neutral';
  return 'info';
}

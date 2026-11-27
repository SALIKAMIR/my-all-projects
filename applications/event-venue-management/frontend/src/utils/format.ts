/** API numbers may arrive as strings (Prisma Decimal) — always coerce before formatting. */
export function num(value: unknown): number {
  if (value == null) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function money(value: unknown, currency = 'USD', options: { compact?: boolean; decimals?: boolean } = {}) {
  const amount = num(value);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    notation: options.compact ? 'compact' : 'standard',
    maximumFractionDigits: options.decimals === false || options.compact ? 0 : 2,
    minimumFractionDigits: options.decimals === false || options.compact ? 0 : 2,
  }).format(amount);
}

export function number(value: unknown) {
  return new Intl.NumberFormat('en-US').format(num(value));
}

export function percent(value: unknown, digits = 0) {
  return `${num(value).toFixed(digits)}%`;
}

export function formatDate(value: string | Date | null | undefined, format: 'long' | 'short' | 'day' = 'long') {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  if (format === 'short') return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (format === 'day') return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatTime(value: string | Date | null | undefined) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function formatDateTime(value: string | Date | null | undefined) {
  if (!value) return '—';
  return `${formatDate(value)} · ${formatTime(value)}`;
}

export function formatRange(start: string | Date | null | undefined, end: string | Date | null | undefined) {
  if (!start) return '—';
  const sameDay = end && new Date(start).toDateString() === new Date(end).toDateString();
  return sameDay ? `${formatDate(start)} · ${formatTime(start)} – ${formatTime(end)}` : `${formatDate(start)} – ${formatDate(end)}`;
}

export function relativeTime(value: string | Date | null | undefined) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  const diff = date.getTime() - Date.now();
  const abs = Math.abs(diff);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31_536_000_000],
    ['month', 2_592_000_000],
    ['week', 604_800_000],
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
  ];
  const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  for (const [unit, ms] of units) {
    if (abs >= ms) return formatter.format(Math.round(diff / ms), unit);
  }
  return 'just now';
}

export function toInputDate(value?: string | Date | null) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function toInputDateTime(value?: string | Date | null) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function initials(name?: string | null) {
  if (!name) return '—';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function titleCase(value?: string | null) {
  if (!value) return '—';
  return value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function compactList(values?: string[] | null, limit = 3) {
  if (!values || values.length === 0) return '—';
  if (values.length <= limit) return values.join(', ');
  return `${values.slice(0, limit).join(', ')} +${values.length - limit}`;
}

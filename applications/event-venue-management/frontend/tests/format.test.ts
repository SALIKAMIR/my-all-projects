import { describe, expect, it } from 'vitest';
import { formatDate, formatRange, formatTime, money, num, number, percent, relativeTime } from '../src/utils/format';

describe('number and money formatting', () => {
  it('coerces Prisma Decimal strings and rejects junk', () => {
    expect(num('1250.50')).toBe(1250.5);
    expect(num(null)).toBe(0);
    expect(num('not-a-number')).toBe(0);
  });

  it('formats currency with the active organization currency', () => {
    expect(money(1250, 'USD')).toBe('$1,250.00');
    expect(money('1250.5', 'EUR')).toBe('€1,250.50');
    expect(money(1250, 'USD', { decimals: false })).toBe('$1,250');
  });

  it('formats counts and percentages', () => {
    expect(number(12000)).toBe('12,000');
    expect(percent(72.4, 1)).toBe('72.4%');
  });
});

describe('date formatting', () => {
  it('returns an em dash for missing or invalid dates', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('not-a-date')).toBe('—');
  });

  it('formats a same-day range with both times', () => {
    const start = new Date('2026-08-14T09:00:00');
    const end = new Date('2026-08-14T17:30:00');
    const range = formatRange(start, end);
    expect(range).toContain('Aug 14, 2026');
    expect(range).toContain(formatTime(start));
    expect(range).toContain(formatTime(end));
  });

  it('formats ranges that span several days as two dates', () => {
    expect(formatRange('2026-08-14T09:00:00', '2026-08-16T17:00:00')).toBe('Aug 14, 2026 – Aug 16, 2026');
  });

  it('describes nearby times relatively', () => {
    expect(relativeTime(new Date(Date.now() - 2 * 3_600_000))).toMatch(/2 hours ago/);
    expect(relativeTime(new Date(Date.now() + 3 * 86_400_000))).toMatch(/in 3 days/);
  });
});

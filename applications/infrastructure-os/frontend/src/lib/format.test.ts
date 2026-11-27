import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, today } from './format';

describe('date arithmetic', () => {
  it('works with plain ISO dates', () => {
    expect(addDays('2026-01-01', 10)).toBe('2026-01-11');
    expect(daysBetween('2026-01-01', '2026-01-11')).toBe(10);
  });

  it('normalises database timestamps before parsing', () => {
    // PostgreSQL date columns arrive as "2026-01-01T00:00:00.000Z" through JSON.
    expect(addDays('2026-01-01T00:00:00.000Z', 1)).toBe('2026-01-02');
    expect(daysBetween('2026-01-01T00:00:00.000Z', '2026-01-03T00:00:00.000Z')).toBe(2);
  });

  it('handles month and leap-year boundaries', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('returns a plain ISO day for today', () => {
    expect(today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

import { describe, expect, it } from 'vitest';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatIndianNumber,
  formatPercentage,
  formatQuantity,
  parseCurrency,
} from './format';
import { financialYear, financialYearRange, stateName } from './india';

describe('Indian financial formatting', () => {
  it('groups digits in the Indian style', () => {
    expect(formatIndianNumber(1_000)).toBe('1,000');
    expect(formatIndianNumber(1_25_000)).toBe('1,25,000');
    expect(formatIndianNumber(12_50_00_000)).toBe('12,50,00,000');
  });

  it('formats rupees with the INR symbol', () => {
    expect(formatCurrency(1_000)).toBe('₹1,000');
    expect(formatCurrency(1_25_00_000)).toBe('₹1,25,00,000');
    expect(formatCurrency(-2_500)).toBe('-₹2,500');
    expect(formatCurrency(0)).toBe('₹0');
    expect(formatCurrency(1_25_00_000, 'INR', true)).toBe('₹1.25 Cr');
    expect(formatCurrency(4_50_000, 'INR', true)).toBe('₹4.5 L');
  });

  it('parses Indian currency strings', () => {
    expect(parseCurrency('₹1,25,000')).toBe(1_25_000);
    expect(parseCurrency('1.25 Cr')).toBe(1_25_00_000);
    expect(parseCurrency('12 L')).toBe(12_00_000);
    expect(parseCurrency('-₹4,500.50')).toBe(-4_500.5);
    expect(parseCurrency('')).toBe(0);
  });

  it('formats percentages and quantities with explicit units', () => {
    expect(formatPercentage(48.256)).toBe('48.3%');
    expect(formatQuantity(12_345.678, 'm3', 2)).toBe('12,345.68 m3');
    expect(formatQuantity(2_50_000, 'mm', 0)).toBe('2,50,000 mm');
  });
});

describe('Indian date and time handling', () => {
  it('renders plain dates as DD-MM-YYYY without timezone drift', () => {
    expect(formatDate('2026-11-20')).toBe('20-11-2026');
    expect(formatDate('2026-01-05')).toBe('05-01-2026');
    expect(formatDate(null)).toBe('—');
  });

  it('converts timestamps to Asia/Kolkata', () => {
    // 18:30 UTC is 00:00 IST on the following day.
    expect(formatDateTime('2026-11-20T18:30:00.000Z')).toBe('21-11-2026, 00:00');
  });
});

describe('Indian financial year', () => {
  it('starts in April', () => {
    expect(financialYear('2026-03-31')).toBe('2025-26');
    expect(financialYear('2026-04-01')).toBe('2026-27');
    expect(financialYearRange('2026-27')).toEqual({ from: '2026-04-01', to: '2027-03-31' });
  });

  it('resolves state codes to names', () => {
    expect(stateName('MH')).toBe('Maharashtra');
    expect(stateName('TG')).toBe('Telangana');
  });
});

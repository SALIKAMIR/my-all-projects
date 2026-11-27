import { describe, expect, it } from 'vitest';
import { financialYearOf, isGstinShape, isPanShape, splitGst, summariseGst, toPaise } from './india';

describe('GST calculation', () => {
  it('splits intra-state tax into CGST and SGST on paise', () => {
    const split = splitGst({ taxableValue: 1_25_000, ratePercent: 18, intraState: true });
    expect(split.cgst).toBe(11_250);
    expect(split.sgst).toBe(11_250);
    expect(split.igst).toBe(0);
    expect(split.totalTax).toBe(22_500);
    expect(split.total).toBe(1_47_500);
  });

  it('charges IGST for inter-state supply', () => {
    const split = splitGst({ taxableValue: 4_50_000.55, ratePercent: 12, intraState: false });
    expect(split.igst).toBe(54_000.07);
    expect(split.cgst).toBe(0);
    expect(split.total).toBe(5_04_000.62);
  });

  it('applies no tax to exempt and non-GST lines', () => {
    expect(splitGst({ taxableValue: 10_000, ratePercent: 18, treatment: 'exempt' }).totalTax).toBe(0);
    expect(splitGst({ taxableValue: 10_000, ratePercent: 18, treatment: 'non_gst' }).totalTax).toBe(0);
  });

  it('sums document lines without losing paise', () => {
    const total = summariseGst([
      { taxableValue: 33_333.33, ratePercent: 18 },
      { taxableValue: 66_666.67, ratePercent: 18 },
      { taxableValue: 10_000, ratePercent: 18, treatment: 'exempt' },
    ]);
    expect(total.taxableValue).toBe(1_10_000);
    expect(total.totalTax).toBe(18_000);
    expect(total.cgst + total.sgst + total.igst).toBe(total.totalTax);
    expect(total.total).toBe(1_28_000);
  });

  it('converts rupees to integer paise', () => {
    expect(toPaise(0.1 + 0.2)).toBe(30);
    expect(toPaise('1234.565')).toBe(123_457);
  });
});

describe('Indian identifier shape checks', () => {
  it('accepts a well-formed fictional GSTIN and rejects malformed input', () => {
    expect(isGstinShape('27ABCDE1234F1Z5')).toBe(true);
    expect(isGstinShape('27ABCDE1234F1Z')).toBe(false);
  });

  it('checks PAN shape', () => {
    expect(isPanShape('ABCDE1234F')).toBe(true);
    expect(isPanShape('ABCD1234F')).toBe(false);
  });

  it('derives the Indian financial year', () => {
    expect(financialYearOf('2026-02-15')).toBe('2025-26');
    expect(financialYearOf('2026-05-15')).toBe('2026-27');
  });
});

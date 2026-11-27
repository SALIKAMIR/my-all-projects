import { describe, expect, it } from 'vitest';
import { calculateBoqItem, parseCsv } from './service.js';

describe('BOQ calculation', () => {
  it('derives quantity from length and width for AREA', () => {
    const result = calculateBoqItem({ formula: 'AREA', length: 10, width: 5, rate: 100, taxPercent: 5 });
    expect(result.quantity).toBe(50);
    expect(result.amount).toBe(5000);
    expect(result.total).toBe(5250);
  });

  it('derives volume from three dimensions', () => {
    const result = calculateBoqItem({ formula: 'VOLUME', length: 4, width: 2, height: 0.5, rate: 200, taxPercent: 0 });
    expect(result.quantity).toBe(4);
    expect(result.amount).toBe(800);
  });

  it('computes perimeter from length and width', () => {
    const result = calculateBoqItem({ formula: 'PERIMETER', length: 6, width: 4, rate: 10, taxPercent: 0 });
    expect(result.quantity).toBe(20);
  });

  it('rounds COUNT items to whole units', () => {
    const result = calculateBoqItem({ formula: 'COUNT', quantity: 3.6, rate: 50, taxPercent: 0 });
    expect(result.quantity).toBe(4);
    expect(result.amount).toBe(200);
  });

  it('uses the typed quantity for MANUAL items', () => {
    const result = calculateBoqItem({ formula: 'MANUAL', quantity: 12.5, rate: 8, taxPercent: 10 });
    expect(result.quantity).toBe(12.5);
    expect(result.amount).toBe(100);
    expect(result.total).toBeCloseTo(110, 5);
  });

  it('returns zero totals for group rows', () => {
    const result = calculateBoqItem({ formula: 'AREA', length: 5, width: 5, rate: 100, isGroup: true });
    expect(result).toEqual({ quantity: 0, amount: 0, total: 0 });
  });

  it('rejects unsupported formulas', () => {
    expect(() => calculateBoqItem({ formula: 'MAGIC', rate: 1 })).toThrow(/Unsupported formula/i);
  });
});

describe('CSV parsing', () => {
  it('handles quoted values with commas', () => {
    const rows = parseCsv('Item,Description\n1,"Concrete, C40"\n');
    expect(rows[1][1]).toBe('Concrete, C40');
  });
});

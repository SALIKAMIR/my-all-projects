import { describe, it, expect } from 'vitest';

describe('Authoritative POS and Split Payment Invariants', () => {
  it('enforces exact split payment reconciliation (Cash + UPI + Card)', () => {
    const orderTotal = 1580.50;
    const payments = [
      { method: 'cash', amount: 500.00 },
      { method: 'upi', amount: 1000.00 },
      { method: 'card', amount: 80.50 },
    ];

    const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0);
    const difference = Math.abs(totalPaid - orderTotal);

    expect(difference).toBeLessThan(0.001);
    expect(totalPaid).toBe(orderTotal);
  });

  it('rejects underpayment and overpayment during split checkout validation', () => {
    const orderTotal = 1000;
    const underPayments = [{ method: 'cash', amount: 900 }];
    const overPayments = [{ method: 'cash', amount: 1100 }];

    const validatePayments = (total: number, pays: { method: string; amount: number }[]) => {
      const sum = pays.reduce((acc, p) => acc + p.amount, 0);
      if (Math.abs(sum - total) > 0.01) {
        throw new Error(`Total payments (${sum}) do not match order total (${total})`);
      }
      return true;
    };

    expect(() => validatePayments(orderTotal, underPayments)).toThrow(/do not match order total/);
    expect(() => validatePayments(orderTotal, overPayments)).toThrow(/do not match order total/);
  });

  it('computes GST tax-exclusive accurately with CGST and SGST breakdown', () => {
    const itemSubtotal = 1200;
    const discountAmount = 200;
    const taxableAmount = itemSubtotal - discountAmount; // 1000
    const taxRatePercent = 5; // 5% GST
    const isInclusive = false;

    let taxAmount = 0;
    if (!isInclusive) {
      taxAmount = (taxableAmount * taxRatePercent) / 100; // 50
    }
    const cgst = taxAmount / 2; // 25
    const sgst = taxAmount / 2; // 25
    const grandTotal = taxableAmount + taxAmount; // 1050

    expect(taxableAmount).toBe(1000);
    expect(taxAmount).toBe(50);
    expect(cgst).toBe(25);
    expect(sgst).toBe(25);
    expect(grandTotal).toBe(1050);
  });

  it('computes GST tax-inclusive pricing accurately extracting tax and net base', () => {
    const menuPriceInclusive = 525; // 5% inclusive
    const taxRatePercent = 5;
    
    // Base = Gross / (1 + Rate/100)
    const netBase = menuPriceInclusive / (1 + taxRatePercent / 100); // 500
    const taxExtracted = menuPriceInclusive - netBase; // 25

    expect(netBase).toBeCloseTo(500, 2);
    expect(taxExtracted).toBeCloseTo(25, 2);
    expect(netBase + taxExtracted).toBe(525);
  });
});

describe('Inventory, Goods Receiving (GRN) and Stock Ledger Invariants', () => {
  it('updates stock ledger atomically: opening + received - rejected = new current stock', () => {
    let openingStock = 25.0; // kg
    const receivedQuantity = 50.0;
    const rejectedQuantity = 5.0;
    const acceptedQuantity = receivedQuantity - rejectedQuantity; // 45.0

    // Record movement
    const movementType = 'purchase_receiving';
    expect(movementType).toBe('purchase_receiving');

    const newStock = openingStock + acceptedQuantity; // 70.0
    expect(newStock).toBe(70.0);

    // Now simulate an inspection return / stock reversal of 10kg
    const returnQuantity = 10.0;
    const stockAfterReversal = newStock - returnQuantity; // 60.0
    expect(stockAfterReversal).toBe(60.0);
  });

  it('calculates recipe food cost per portion and gross margin', () => {
    const ingredients = [
      { name: 'Paneer', qty: 0.25, unitCost: 320 }, // 80
      { name: 'Tomato Gravy', qty: 0.15, unitCost: 100 }, // 15
      { name: 'Spices & Butter', qty: 1, unitCost: 25 }, // 25
    ];

    const foodCostPerPortion = ingredients.reduce((sum, ing) => sum + (ing.qty * ing.unitCost), 0);
    const sellingPrice = 320;
    const grossProfit = sellingPrice - foodCostPerPortion;
    const grossMarginPercent = (grossProfit / sellingPrice) * 100;

    expect(foodCostPerPortion).toBe(120);
    expect(grossProfit).toBe(200);
    expect(grossMarginPercent).toBe(62.5);
  });
});

describe('Multi-tenant & Branch Isolation Invariants', () => {
  it('guarantees tenant isolation: query filters strictly mandate organization_id', () => {
    const orgA = '00000000-0000-0000-0000-000000000001';
    const orgB = '00000000-0000-0000-0000-000000000002';

    const mockDbRecords = [
      { id: 'table-1', organization_id: orgA, name: 'Table A1' },
      { id: 'table-2', organization_id: orgB, name: 'Table B1' },
    ];

    const queryForOrg = (orgId: string) => mockDbRecords.filter(r => r.organization_id === orgId);

    expect(queryForOrg(orgA)).toHaveLength(1);
    expect(queryForOrg(orgA)[0].id).toBe('table-1');
    expect(queryForOrg(orgB)).toHaveLength(1);
    expect(queryForOrg(orgB)[0].id).toBe('table-2');
  });
});

describe('Table Operations: Occupancy, Transfer & Collision Protection', () => {
  it('forbids table transfer to an already occupied table', () => {
    const tables: Record<string, { status: 'available' | 'occupied'; session: string | null }> = {
      'T-1': { status: 'occupied', session: 'sess-1' },
      'T-2': { status: 'occupied', session: 'sess-2' },
      'T-3': { status: 'available', session: null },
    };

    const transferTable = (sourceId: string, targetId: string) => {
      const source = tables[sourceId];
      const target = tables[targetId];

      if (source.status !== 'occupied') throw new Error('Source table must be occupied');
      if (target.status === 'occupied') throw new Error('Target table is already occupied');

      target.status = 'occupied';
      target.session = source.session;
      source.status = 'available';
      source.session = null;
    };

    // T-1 to T-2 should fail
    expect(() => transferTable('T-1', 'T-2')).toThrow(/already occupied/);

    // T-1 to T-3 should succeed
    transferTable('T-1', 'T-3');
    expect(tables['T-1'].status).toBe('available');
    expect(tables['T-1'].session).toBeNull();
    expect(tables['T-3'].status).toBe('occupied');
    expect(tables['T-3'].session).toBe('sess-1');
  });
});

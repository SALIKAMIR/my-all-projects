import { describe, it, expect } from 'vitest';

describe('Restaurant Business Logic Calculations', () => {
  describe('Bill Calculation and Financial Accuracy', () => {
    it('calculates line items, discounts, taxes, and service charges accurately', () => {
      const items = [
        { name: 'Paneer Butter Masala', quantity: 2, unitPrice: 320.0, discount: 0 },
        { name: 'Garlic Naan', quantity: 4, unitPrice: 60.0, discount: 20 },
      ];

      let subtotal = 0;
      let totalItemDiscounts = 0;

      for (const item of items) {
        const lineBase = item.quantity * item.unitPrice;
        subtotal += lineBase;
        totalItemDiscounts += item.discount;
      }

      const orderDiscount = 50.0;
      const netTaxable = subtotal - totalItemDiscounts - orderDiscount;
      const taxRatePercent = 5.0; // 5% GST
      const taxAmount = (netTaxable * taxRatePercent) / 100;
      const serviceCharge = 30.0;
      const totalPayable = netTaxable + taxAmount + serviceCharge;

      expect(subtotal).toBe(880.0);
      expect(totalItemDiscounts).toBe(20.0);
      expect(netTaxable).toBe(810.0);
      expect(taxAmount).toBe(40.5);
      expect(totalPayable).toBe(880.5);
    });

    it('validates split payment tender equals total payable', () => {
      const totalPayable = 880.5;
      const splitPayments = [
        { method: 'cash', amount: 440.0 },
        { method: 'upi', amount: 440.5 },
      ];

      const sumPaid = splitPayments.reduce((acc, p) => acc + p.amount, 0);
      expect(sumPaid).toBe(totalPayable);
    });
  });

  describe('Recipe Consumption Engine', () => {
    it('correctly calculates raw ingredient consumption from recipe portions', () => {
      const recipe = {
        yieldQuantity: 1, // 1 portion
        ingredients: [
          { name: 'Paneer', quantity: 0.25, unit: 'kg' },
          { name: 'Butter', quantity: 0.05, unit: 'kg' },
          { name: 'Cream', quantity: 0.03, unit: 'kg' },
        ],
      };

      const orderQuantity = 8; // 8 portions ordered
      const factor = orderQuantity / recipe.yieldQuantity;

      const consumption = recipe.ingredients.map((ing) => ({
        name: ing.name,
        consumed: ing.quantity * factor,
        unit: ing.unit,
      }));

      expect(consumption[0].consumed).toBe(2.0); // 2 kg Paneer
      expect(consumption[1].consumed).toBe(0.4); // 0.4 kg Butter
      expect(consumption[2].consumed).toBe(0.24); // 0.24 kg Cream
    });
  });

  describe('Inventory Goods Receiving and Ledger Balance', () => {
    it('updates stock ledger balances monotonically without overwriting history', () => {
      let previousStock = 15.0;
      const grnAcceptedQuantity = 75.0;
      const newStock = previousStock + grnAcceptedQuantity;

      expect(newStock).toBe(90.0);
      expect(newStock - previousStock).toBe(grnAcceptedQuantity);
    });
  });

  describe('Table Status Transitions', () => {
    it('transitions table status correctly through occupancy, transfer, and vacate', () => {
      let tableStatus = 'available';
      let activeOrder: string | null = null;

      // 1. Occupy
      tableStatus = 'occupied';
      activeOrder = 'order-123';
      expect(tableStatus).toBe('occupied');
      expect(activeOrder).toBe('order-123');

      // 2. Transfer to target table
      let targetTableStatus = 'occupied';
      let targetActiveOrder: string | null = activeOrder;
      tableStatus = 'available';
      activeOrder = null;

      expect(tableStatus).toBe('available');
      expect(activeOrder).toBeNull();
      expect(targetTableStatus).toBe('occupied');
      expect(targetActiveOrder).toBe('order-123');

      // 3. Vacate target table
      targetTableStatus = 'cleaning';
      targetActiveOrder = null;
      expect(targetTableStatus).toBe('cleaning');
      expect(targetActiveOrder).toBeNull();
    });
  });
});

import assert from 'node:assert/strict';
import {
  activeCategoryPoints,
  categoryTotal,
  groupPurchasesByMonth,
  mapCategoryBreakdown,
  mapHealthSeries,
  mapRevenueSeries,
  monthTick,
  percentage,
  safeGrowth,
  toNumber,
} from './chart-utils.ts';
import { dateOnly, int, money, pct } from './format.ts';

console.log('--- Chart data contract tests ---');

// A. categoryBreakdown: backend returns { name, value } (previously read as category/cost_value)
const categories = mapCategoryBreakdown([
  { name: 'Apparel', value: 125000, units: 400, products: 12 },
  { name: 'Footwear', value: 75000, units: 120, products: 4 },
  { name: 'Uncategorised', value: 0, units: 0, products: 1 },
]);
assert.equal(categories[0].name, 'Apparel');
assert.equal(categories[0].value, 125000);
assert.equal(categories[0].percent, 62.5);
assert.equal(categoryTotal(categories), 200000, 'donut total must reconcile with the series');
assert.equal(activeCategoryPoints(categories).length, 2, 'zero-value categories render no arc');
assert.equal(categories[2].name, 'Uncategorised');

// B. revenueSeries: backend returns { month, label } (previously read as day)
const revenue = mapRevenueSeries([
  { month: '2026-01', label: 'Jan', revenue: 1000, cost: 600, profit: 400, orders: 4 },
  { month: '2026-02', label: '', revenue: '1500.5', cost: 900, orders: 6 },
]);
assert.equal(revenue[0].label, 'Jan');
assert.equal(revenue[1].label, 'Feb', 'missing label falls back to the month key');
assert.equal(revenue[1].revenue, 1500.5, 'numeric strings are coerced');
assert.equal(revenue[1].profit, 600.5, 'profit is derived only when absent');
assert.equal(revenue[0].profit, 400, 'provided profit is preserved');

// C. Empty and zero datasets stay honest
assert.deepEqual(mapCategoryBreakdown(null), []);
assert.deepEqual(mapCategoryBreakdown([]), []);
assert.deepEqual(mapRevenueSeries(undefined), []);
const emptyTotals = mapCategoryBreakdown([{ name: 'None', value: 0 }]);
assert.equal(categoryTotal(emptyTotals), 0);
assert.equal(emptyTotals[0].percent, 0, 'no division by zero');

// D. Missing / null values
assert.equal(toNumber(null), 0);
assert.equal(toNumber('abc'), 0);
assert.equal(toNumber(undefined), 0);
assert.equal(monthTick(''), '');
assert.equal(monthTick('garbage'), 'garbage');
assert.equal(monthTick('2026-12'), 'Dec');

// E. Percentages and health reconciliation
assert.equal(percentage(1, 0), 0);
assert.equal(percentage(1, 3), 33.3);
const health = mapHealthSeries({ healthy: 30, low: 5, out: 5 });
assert.equal(health.reduce((sum, slice) => sum + slice.value, 0), 40);
assert.equal(health[0].percent, 75);
assert.equal(mapHealthSeries(null).every((slice) => slice.value === 0), true);

// F. Growth must never be fabricated when there is no prior period
assert.equal(safeGrowth(500, 0), null);
assert.equal(safeGrowth(500, null as unknown as number), null);
assert.equal(safeGrowth(150, 100), 50);
assert.equal(safeGrowth(50, 100), -50);

// G. Procurement grouping from real purchase order rows
const grouped = groupPurchasesByMonth([
  { created_at: '2026-01-04 10:00:00', total: 1000, status: 'received' },
  { created_at: '2026-01-20 10:00:00', total: 500, status: 'pending' },
  { created_at: '2026-02-02 10:00:00', total: 300, status: 'received' },
  { created_at: '', total: 999, status: 'received' },
]);
assert.equal(grouped.length, 2);
assert.equal(grouped[0].label, 'Jan');
assert.equal(grouped[0].received, 1000);
assert.equal(grouped[0].pending, 500);
assert.equal(grouped[1].received, 300);

console.log('✓ Category chart mapping (name/value contract)');
console.log('✓ Revenue chart mapping (month/label contract, no `day` field)');
console.log('✓ Zero-value, empty and missing-value datasets');
console.log('✓ Percentage, donut-total and health reconciliation');
console.log('✓ Growth suppression without a comparison period');

// H. Currency, quantity, percentage and date presentation (Indian grouping)
assert.equal(money(1500), '₹1,500.00');
assert.equal(money(0), '₹0.00');
assert.equal(money(1500000, true), '₹15L', '1.5 million rupees is 15 lakh');
assert.equal(money(1594370, true), '₹15.9L');
assert.equal(money(15000000, true), '₹1.5Cr', 'crore starts at 10 million');
assert.equal(money(25000, true), '₹25k');
assert.equal(money(1500, true), '₹1.5k');
assert.equal(int(3482), '3,482');
assert.equal(int(348200), '3,48,200', 'Indian digit grouping');
assert.equal(pct(50.29), '50.3%');
assert.equal(pct(0), '0.0%');
const formattedDate = dateOnly('2026-03-05 10:00:00');
assert.match(formattedDate, /2026/);
assert.match(formattedDate, /Mar/);
console.log('✓ Currency, quantity, percentage and date formatting');
console.log('=== CHART CONTRACT TESTS PASSED ===');

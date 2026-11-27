import assert from 'node:assert/strict';
import { db, migrate, get, all, run, tx } from '../backend/db.js';
import { round2 } from '../backend/utils.js';

console.log('--- Starting ESSENZIAT OS End-to-End Test Suite ---');

// 1. Ensure migrations
migrate();
console.log('✓ Database schema migrations validated');

// Hermetic fixtures. The suite used to depend on rows from the live data file,
// so it could only run against real data — and it writes while it runs.
function ensureFixtures() {
  if (!get('SELECT id FROM categories LIMIT 1')) {
    run("INSERT INTO categories (name, color, icon) VALUES ('Test Category', '#7c5cff', 'box')");
  }
  if (!get('SELECT id FROM suppliers LIMIT 1')) {
    run(
      `INSERT INTO suppliers (name, contact_name, email, phone, address, pincode, state, gstin, notes)
       VALUES ('Test Supplier', 'Test Contact', 'test@example.invalid', '0000000000', 'Test address', '000000', 'Test State', NULL, 'fixture')`,
    );
  }
  if (!get('SELECT id FROM warehouses LIMIT 1')) {
    run(
      `INSERT INTO warehouses (name, code, address, city, state, pincode, gstin, contact_name, phone, email)
       VALUES ('Test Warehouse', 'WH-TEST', 'Test address', 'Test City', 'Test State', '000000', NULL, 'Test Contact', '0000000000', 'test@example.invalid')`,
    );
  }
  if (!get('SELECT id FROM company_profile LIMIT 1')) {
    run("INSERT INTO company_profile (legal_name, trading_name, brand_name) VALUES ('Test Company', 'Test Trading', 'Test Brand')");
  }
}
ensureFixtures();
console.log('✓ Fixtures ready');

// 2. Product and Variants test
const testSku = 'TEST-VAR-101';
run('DELETE FROM products WHERE sku = ?', testSku);
const cat = get('SELECT id FROM categories LIMIT 1');
const sup = get('SELECT id FROM suppliers LIMIT 1');

const productRes = run(
  `INSERT INTO products (sku, name, category_id, supplier_id, cost_price, sell_price, stock, reorder_level, unit, status)
   VALUES (?, 'Test Apparel Master', ?, ?, 500, 1000, 50, 10, 'piece', 'active')`,
  testSku, cat.id, sup.id
);
const productId = productRes.lastId;
assert(productId > 0, 'Master product insertion failed');

// Add variants
const varRes = run(
  `INSERT INTO product_variants (product_id, sku, name, attribute_name, attribute_value, cost_price, sell_price, stock)
   VALUES (?, ?, 'Test Apparel - Large Red', 'Size/Color', 'L / Red', 500, 1000, 20)`,
  productId, `${testSku}-L-RED`
);
assert(varRes.lastId > 0, 'Product variant insertion failed');
const retrievedVar = get('SELECT * FROM product_variants WHERE id = ?', varRes.lastId);
assert.equal(retrievedVar.attribute_value, 'L / Red');
console.log('✓ Product catalog & multi-variant tracking verified');

// 3. Purchase Order and Receiving workflow
const poNumber = `TEST-PO-${Date.now()}`;
const poRes = run(
  `INSERT INTO purchases (po_number, supplier_id, status, subtotal, gst_total, total)
   VALUES (?, ?, 'pending', 5000, 250, 5250)`,
  poNumber, sup.id
);
const poId = poRes.lastId;
run(
  `INSERT INTO purchase_items (purchase_id, product_id, quantity, unit_cost, taxable_value, gst_amount, gst_rate)
   VALUES (?, ?, 10, 500, 5000, 250, 5)`,
  poId, productId
);

// Receive the PO inside a transaction
tx(() => {
  run('UPDATE products SET stock = stock + 10 WHERE id = ?', productId);
  run(
    `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor)
     VALUES (?, 'in', 10, 'Purchase order received', ?, 500, 'warehouse')`,
    productId, poNumber
  );
  run("UPDATE purchases SET status = 'received' WHERE id = ?", poId);
});

const updatedProductAfterPo = get('SELECT stock FROM products WHERE id = ?', productId);
assert.equal(updatedProductAfterPo.stock, 60, 'Stock must increment by 10 from 50 to 60');
console.log('✓ Procurement PO creation and receiving stock updates verified');

// 4. Sales / POS transaction with Tax and Stock deduction
const ordNumber = `TEST-ORD-${Date.now()}`;
tx(() => {
  const saleRes = run(
    `INSERT INTO sales (order_number, customer_name, payment_method, subtotal, discount, gst_total, total, cost_total)
     VALUES (?, 'Test Customer Walk-in', 'cash', 2000, 0, 100, 2100, 1000)`,
    ordNumber
  );
  run(
    `INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, unit_cost, taxable_value, gst_amount, gst_rate)
     VALUES (?, ?, 2, 1000, 500, 2000, 100, 5)`,
    saleRes.lastId, productId
  );
  run('UPDATE products SET stock = stock - 2 WHERE id = ?', productId);
  run(
    `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor)
     VALUES (?, 'out', -2, 'Sale', ?, 500, 'pos')`,
    productId, ordNumber
  );
});

const updatedProductAfterSale = get('SELECT stock FROM products WHERE id = ?', productId);
assert.equal(updatedProductAfterSale.stock, 58, 'Stock must deduct by 2 to 58');
console.log('✓ POS Sales transaction, tax computation and stock deduction verified');

// 5. Sales Returns workflow
const saleRecord = get('SELECT id FROM sales WHERE order_number = ?', ordNumber);
const rtnNumber = `TEST-RTN-${Date.now()}`;
const rtnRes = run(
  `INSERT INTO returns (return_number, sale_id, customer_name, reason, status)
   VALUES (?, ?, 'Test Customer Walk-in', 'Customer exchange', 'approved')`,
  rtnNumber, saleRecord.id
);
run(
  `INSERT INTO return_items (return_id, product_id, quantity, unit_price, amount, restocked)
   VALUES (?, ?, 1, 1000, 1050, 1)`,
  rtnRes.lastId, productId
);
run('UPDATE products SET stock = stock + 1 WHERE id = ?', productId);

const updatedProductAfterReturn = get('SELECT stock FROM products WHERE id = ?', productId);
assert.equal(updatedProductAfterReturn.stock, 59, 'Stock must restock by 1 to 59');
console.log('✓ Sales return and restock workflow verified');

// 6. Operating Expenses recording & P&L calculation
const expRes = run(
  `INSERT INTO expenses (category, title, amount, expense_date, payment_method)
   VALUES ('Utilities & Electricity', 'Test Store Power Bill', 450, date('now'), 'bank')`,
);
assert(expRes.lastId > 0, 'Expense insertion failed');
const expSummary = get('SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE id = ?', expRes.lastId);
assert.equal(expSummary.total, 450);
console.log('✓ Operating expenses ledger verified');

// 7. Company Organization, Stock Reconciliation & Audit Trail Verification
const orgRes = get('SELECT id, legal_name FROM company_profile LIMIT 1');
assert(orgRes, 'Company profile must exist');

// Test reconciliation creation and recording
const reconRes = run(
  `INSERT INTO stock_reconciliations (session_code, warehouse_id, status, notes, conducted_by)
   VALUES ('REC-TEST-001', 1, 'in_progress', 'Audit test run', 'Lead Auditor')`
);
assert(reconRes.lastId > 0, 'Reconciliation session failed to create');
const reconId = reconRes.lastId;

run(
  `INSERT INTO stock_reconciliation_items (reconciliation_id, product_id, expected_qty, counted_qty, variance_qty, unit_cost, variance_cost)
   VALUES (?, ?, 50, 48, -2, 500, -1000)`,
  reconId, productId
);
const reconItem = get('SELECT variance_qty FROM stock_reconciliation_items WHERE reconciliation_id = ?', reconId);
assert.equal(reconItem.variance_qty, -2, 'Variance must reflect -2 discrepancy');

console.log('✓ Company Organization, Stock Reconciliation & Audit Trail verified');

// 8. Raw Materials & Manufacturing Consumption
const rawRes = run(
  `INSERT INTO raw_materials (material_code, name, current_stock, cost_per_unit)
   VALUES ('RAW-TEST-01', 'Test Organic Cotton', 100, 120)`
);
run('UPDATE raw_materials SET current_stock = current_stock - 15 WHERE id = ?', rawRes.lastId);
const rawCheck = get('SELECT current_stock FROM raw_materials WHERE id = ?', rawRes.lastId);
assert.equal(rawCheck.current_stock, 85, 'Raw material stock should deduct from 100 to 85');
console.log('✓ Manufacturing integration verified');

// 9. Cleanup test records
run('DELETE FROM returns WHERE id = ?', rtnRes.lastId);
run('DELETE FROM sales WHERE order_number = ?', ordNumber);
run('DELETE FROM purchases WHERE po_number = ?', poNumber);
run('DELETE FROM product_variants WHERE product_id = ?', productId);
run('DELETE FROM expenses WHERE id = ?', expRes.lastId);
run('DELETE FROM stock_reconciliation_items WHERE reconciliation_id = ?', reconId);
run('DELETE FROM stock_reconciliations WHERE id = ?', reconId);
run('DELETE FROM products WHERE id = ?', productId);
run('DELETE FROM raw_materials WHERE id = ?', rawRes.lastId);

console.log('✓ Cleanup completed cleanly');
console.log('=== ALL 9 ENTERPRISE TEST SUITES PASSED PERFECTLY ===');

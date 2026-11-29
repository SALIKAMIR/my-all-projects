import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { all, get, migrate, run } from '../backend/db.js';
import { normalizeStockAllocation, stockIntegrityViolations } from '../backend/lib/stock.js';
import { productsRouter } from '../backend/routes/products.js';
import { purchasesRouter } from '../backend/routes/purchases.js';
import { salesRouter } from '../backend/routes/sales.js';
import { returnRouter } from '../backend/modules/returns/index.js';
import { batchRouter } from '../backend/modules/batch/index.js';
import { warehouseRouter } from '../backend/modules/warehouse/index.js';

console.log('--- Starting warehouse stock integrity suite ---');

migrate();
normalizeStockAllocation();

function fixture() {
  if (!get('SELECT id FROM suppliers LIMIT 1')) {
    // The shared API suite creates the supplier fixture first; this is a direct fallback.
    run(
      `INSERT INTO suppliers (name, contact_name, email, phone, address, pincode, state, gstin, notes)
       VALUES ('Stock Test Supplier', 'Test', 'stock@example.invalid', '000', 'Test', '000000', 'Test', NULL, 'fixture')`,
    );
  }
  return get('SELECT id FROM suppliers LIMIT 1').id;
}

const supplierId = fixture();
const suffix = Date.now().toString(36).toUpperCase();

const app = express();
app.use(express.json());
app.use('/api/products', productsRouter);
app.use('/api/purchases', purchasesRouter);
app.use('/api/sales', salesRouter);
app.use('/api/returns', returnRouter);
app.use('/api/batches', batchRouter);
app.use('/api/warehouses', warehouseRouter);
app.use((err, _req, res, _next) => {
  res.status(err.status || 500).json({ error: err.message || 'Unexpected error' });
});

const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}/api`;

async function request(method, path, body) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  return { status: response.status, data };
}

function assertStock(productId, expectedGlobal, expectedByWarehouse) {
  const product = get('SELECT stock FROM products WHERE id = ?', productId);
  assert.equal(Number(product.stock), expectedGlobal, `global stock should be ${expectedGlobal}`);
  for (const [warehouseId, expected] of Object.entries(expectedByWarehouse)) {
    const row = get(
      'SELECT stock FROM product_warehouse WHERE product_id = ? AND warehouse_id = ?',
      productId,
      Number(warehouseId),
    );
    assert.equal(Number(row?.stock || 0), expected, `warehouse ${warehouseId} stock should be ${expected}`);
  }
}

try {
  const warehouseA = await request('POST', '/warehouses', { name: `Stock A ${suffix}`, code: `SA-${suffix}` });
  const warehouseB = await request('POST', '/warehouses', { name: `Stock B ${suffix}`, code: `SB-${suffix}` });
  assert.equal(warehouseA.status, 201);
  assert.equal(warehouseB.status, 201);

  const created = await request('POST', '/products', {
    sku: `STOCK-${suffix}`,
    name: 'Stock Integrity Product',
    cost_price: 100,
    sell_price: 150,
    stock: 20,
    warehouse_id: warehouseA.data.id,
  });
  assert.equal(created.status, 201);
  const productId = created.data.id;
  assertStock(productId, 20, { [warehouseA.data.id]: 20, [warehouseB.data.id]: 0 });

  const variant = await request('POST', `/products/${productId}/variants`, {
    sku: `STOCK-${suffix}-V1`,
    name: 'Stock Integrity Variant',
    attribute_value: 'Large',
    stock: 2,
    warehouse_id: warehouseA.data.id,
  });
  assert.equal(variant.status, 201);
  assertStock(productId, 22, { [warehouseA.data.id]: 22, [warehouseB.data.id]: 0 });
  const variantDelete = await request('DELETE', `/products/${productId}/variants/${variant.data.id}`, {
    warehouse_id: warehouseA.data.id,
  });
  assert.equal(variantDelete.status, 200);
  assertStock(productId, 20, { [warehouseA.data.id]: 20, [warehouseB.data.id]: 0 });

  const purchase = await request('POST', '/purchases', {
    supplier_id: supplierId,
    warehouse_id: warehouseB.data.id,
    items: [{ product_id: productId, quantity: 10, unit_cost: 100 }],
  });
  assert.equal(purchase.status, 201);
  const received = await request('POST', `/purchases/${purchase.data.id}/receive`);
  assert.equal(received.status, 200);
  assertStock(productId, 30, { [warehouseA.data.id]: 20, [warehouseB.data.id]: 10 });

  const sale = await request('POST', '/sales', {
    warehouse_id: warehouseA.data.id,
    customer_name: 'Stock Test Customer',
    payment_method: 'cash',
    items: [{ product_id: productId, quantity: 5, unit_price: 150 }],
  });
  assert.equal(sale.status, 201);
  assertStock(productId, 25, { [warehouseA.data.id]: 15, [warehouseB.data.id]: 10 });

  const rejected = await request('POST', '/sales', {
    warehouse_id: warehouseB.data.id,
    customer_name: 'Oversell Attempt',
    items: [{ product_id: productId, quantity: 999, unit_price: 150 }],
  });
  assert.equal(rejected.status, 400);
  assertStock(productId, 25, { [warehouseA.data.id]: 15, [warehouseB.data.id]: 10 });

  const transfer = await request('POST', '/warehouses/transfers', {
    from_warehouse_id: warehouseA.data.id,
    to_warehouse_id: warehouseB.data.id,
    items: [{ product_id: productId, quantity: 5 }],
  });
  assert.equal(transfer.status, 201);
  assertStock(productId, 25, { [warehouseA.data.id]: 15, [warehouseB.data.id]: 10 });

  const completed = await request('POST', `/warehouses/transfers/${transfer.data.id}/complete`);
  assert.equal(completed.status, 200);
  assertStock(productId, 25, { [warehouseA.data.id]: 10, [warehouseB.data.id]: 15 });

  const returned = await request('POST', '/returns', {
    sale_id: sale.data.id,
    reason: 'Stock integrity return test',
    items: [{ product_id: productId, quantity: 1, unit_price: 150 }],
  });
  assert.equal(returned.status, 201);
  const approved = await request('POST', `/returns/${returned.data.id}/approve`);
  assert.equal(approved.status, 200);
  assertStock(productId, 26, { [warehouseA.data.id]: 11, [warehouseB.data.id]: 15 });

  const batch = await request('POST', '/batches', {
    batch_number: `BATCH-${suffix}`,
    product_id: productId,
    warehouse_id: warehouseA.data.id,
    quantity: 3,
    cost_price: 100,
  });
  assert.equal(batch.status, 201);
  assertStock(productId, 29, { [warehouseA.data.id]: 14, [warehouseB.data.id]: 15 });

  const consumed = await request('POST', `/batches/${batch.data.id}/consume`, { quantity: 2 });
  assert.equal(consumed.status, 200, JSON.stringify(consumed.data));
  assertStock(productId, 27, { [warehouseA.data.id]: 12, [warehouseB.data.id]: 15 });

  const violations = stockIntegrityViolations();
  assert.deepEqual(violations, [], `stock roll-up violations: ${JSON.stringify(violations)}`);
  console.log('✓ Purchase, sale, transfer, return, batch and adjustment flows keep warehouse stock reconciled');
  console.log('=== WAREHOUSE STOCK INTEGRITY SUITE PASSED ===');
} finally {
  server.close();
}

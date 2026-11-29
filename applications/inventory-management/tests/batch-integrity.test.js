import assert from 'node:assert/strict';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import { BATCH_INTEGRITY_SQL, all, get, migrate, run } from '../backend/db.js';
import { normalizeStockAllocation } from '../backend/lib/stock.js';
import { batchRouter } from '../backend/modules/batch/index.js';
import { returnRouter } from '../backend/modules/returns/index.js';
import { purchasesRouter } from '../backend/routes/purchases.js';
import { salesRouter } from '../backend/routes/sales.js';
import { productsRouter } from '../backend/routes/products.js';
import { warehouseRouter } from '../backend/modules/warehouse/index.js';

console.log('--- Starting batch allocation & transaction integrity suite ---');

// Existing installations may predate Batch 3. The migration must be safe to
// run repeatedly and must add both traceability tables/indexes.
const migrationDb = new DatabaseSync(':memory:');
migrationDb.exec(BATCH_INTEGRITY_SQL);
migrationDb.exec(BATCH_INTEGRITY_SQL);
const migratedTables = migrationDb.prepare(
  "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('sale_item_batches', 'return_item_batches') ORDER BY name",
).all();
assert.deepEqual(migratedTables.map((row) => row.name), ['return_item_batches', 'sale_item_batches']);
assert.equal(
  migrationDb.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%_item_batches_%'").get().count,
  4,
);
migrationDb.close();
console.log('✓ Batch integrity migration is idempotent on existing databases');

migrate();
normalizeStockAllocation();

const supplier = get('SELECT id FROM suppliers LIMIT 1') || (() => {
  const result = run(
    `INSERT INTO suppliers (name, contact_name, email, phone, address, pincode, state, gstin, notes)
     VALUES ('Batch Test Supplier', 'Test', 'batch@example.invalid', '000', 'Test', '000000', 'Test', NULL, 'fixture')`,
  );
  return { id: result.lastId };
})();

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  req.user = { id: 999, username: 'batch-tester', role: 'Operator', app_inventory_access: 1 };
  next();
});
app.use('/api/products', productsRouter);
app.use('/api/batches', batchRouter);
app.use('/api/sales', salesRouter);
app.use('/api/purchases', purchasesRouter);
app.use('/api/returns', returnRouter);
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

function dateOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function stock(productId) {
  return Number(get('SELECT stock FROM products WHERE id = ?', productId)?.stock || 0);
}

const suffix = Date.now().toString(36).toUpperCase();

try {
  const warehouse = await request('POST', '/warehouses', { name: `Batch Test ${suffix}`, code: `BT-${suffix}` });
  assert.equal(warehouse.status, 201);
  const warehouseId = warehouse.data.id;

  const product = await request('POST', '/products', {
    sku: `BATCH-${suffix}`,
    name: 'Batch Allocation Product',
    cost_price: 100,
    sell_price: 200,
    stock: 0,
    warehouse_id: warehouseId,
  });
  assert.equal(product.status, 201);
  const productId = product.data.id;

  const earlyBatch = await request('POST', '/batches', {
    batch_number: `EARLY-${suffix}`,
    product_id: productId,
    warehouse_id: warehouseId,
    quantity: 5,
    exp_date: dateOffset(10),
    cost_price: 90,
  });
  const lateBatch = await request('POST', '/batches', {
    batch_number: `LATE-${suffix}`,
    product_id: productId,
    warehouse_id: warehouseId,
    quantity: 5,
    exp_date: dateOffset(40),
    cost_price: 110,
  });
  assert.equal(earlyBatch.status, 201);
  assert.equal(lateBatch.status, 201);
  assert.equal(stock(productId), 10);

  const sale = await request('POST', '/sales', {
    warehouse_id: warehouseId,
    customer_name: 'Batch Test Customer',
    items: [{ product_id: productId, quantity: 7, unit_price: 200 }],
  });
  assert.equal(sale.status, 201, JSON.stringify(sale.data));
  assert.equal(stock(productId), 3);
  assert.equal(Number(get('SELECT quantity FROM batches WHERE id = ?', earlyBatch.data.id).quantity), 0);
  assert.equal(Number(get('SELECT quantity FROM batches WHERE id = ?', lateBatch.data.id).quantity), 3);
  assert.equal(get('SELECT status FROM batches WHERE id = ?', earlyBatch.data.id).status, 'closed');

  const detail = await request('GET', `/sales/${sale.data.id}`);
  assert.equal(detail.status, 200);
  const allocations = detail.data.items[0].batch_allocations;
  assert.deepEqual(
    allocations.map((row) => [row.batch_id, row.quantity]),
    [[earlyBatch.data.id, 5], [lateBatch.data.id, 2]],
    'FEFO must consume the earliest-expiring batch first',
  );

  const movement = get('SELECT actor FROM movements WHERE reference = ? ORDER BY id DESC LIMIT 1', detail.data.order_number);
  assert.equal(movement.actor, 'batch-tester', 'stock movement must record the acting user');
  const audit = get('SELECT actor FROM universal_audit_logs WHERE entity_type = ? AND entity_id = ? ORDER BY id DESC LIMIT 1', 'sale', String(sale.data.id));
  assert.equal(audit.actor, 'batch-tester', 'audit log must record the acting user');

  const expiredProduct = await request('POST', '/products', {
    sku: `EXPIRED-${suffix}`,
    name: 'Expired Batch Product',
    cost_price: 50,
    sell_price: 80,
    stock: 0,
    warehouse_id: warehouseId,
  });
  const expiredBatch = await request('POST', '/batches', {
    batch_number: `EXPIRED-${suffix}`,
    product_id: expiredProduct.data.id,
    warehouse_id: warehouseId,
    quantity: 3,
    exp_date: dateOffset(-2),
    cost_price: 50,
  });
  assert.equal(expiredBatch.status, 201);
  const expiredSale = await request('POST', '/sales', {
    warehouse_id: warehouseId,
    items: [{ product_id: expiredProduct.data.id, quantity: 1, unit_price: 80 }],
  });
  assert.equal(expiredSale.status, 400);
  assert.match(expiredSale.data.error, /expired batches cannot be sold/i);
  assert.equal(stock(expiredProduct.data.id), 3);

  const beforeRollbackStock = stock(productId);
  const beforeRollbackSales = get('SELECT COUNT(*) AS count FROM sales').count;
  const rollbackSale = await request('POST', '/sales', {
    warehouse_id: warehouseId,
    items: [
      { product_id: productId, quantity: 1, unit_price: 200 },
      { product_id: expiredProduct.data.id, quantity: 1, unit_price: 80 },
    ],
  });
  assert.equal(rollbackSale.status, 400);
  assert.equal(stock(productId), beforeRollbackStock, 'failed sale must roll back earlier stock deductions');
  assert.equal(get('SELECT COUNT(*) AS count FROM sales').count, beforeRollbackSales);

  const purchase = await request('POST', '/purchases', {
    supplier_id: supplier.id,
    warehouse_id: warehouseId,
    items: [{ product_id: productId, quantity: 4, unit_cost: 95 }],
  });
  assert.equal(purchase.status, 201);
  const received = await request('POST', `/purchases/${purchase.data.id}/receive`);
  assert.equal(received.status, 200, JSON.stringify(received.data));
  assert.equal(stock(productId), 7);
  const receivedBatch = get('SELECT * FROM batches WHERE po_number = ?', received.data.po_number);
  assert(receivedBatch, 'receiving a PO must create a traceable batch');
  assert.equal(Number(receivedBatch.quantity), 4);

  const beforeDoubleReceive = stock(productId);
  const secondReceive = await request('POST', `/purchases/${purchase.data.id}/receive`);
  assert.equal(secondReceive.status, 400);
  assert.equal(stock(productId), beforeDoubleReceive, 'double receive must not add stock twice');
  assert.equal((await request('DELETE', `/purchases/${purchase.data.id}`)).status, 400);

  const returned = await request('POST', '/returns', {
    sale_id: sale.data.id,
    reason: 'Batch restore test',
    items: [{ product_id: productId, quantity: 3, unit_price: 200 }],
  });
  assert.equal(returned.status, 201, JSON.stringify(returned.data));
  assert.equal(stock(productId), 7, 'requested return must not restock before approval');

  const returnBatchRows = all(
    `SELECT rib.batch_id, rib.quantity
       FROM return_item_batches rib
       JOIN return_items ri ON ri.id = rib.return_item_id
      WHERE ri.return_id = ?`,
    returned.data.id,
  );
  assert.deepEqual(returnBatchRows.map((row) => [row.batch_id, row.quantity]), [[earlyBatch.data.id, 3]]);

  const approved = await request('POST', `/returns/${returned.data.id}/approve`);
  assert.equal(approved.status, 200, JSON.stringify(approved.data));
  assert.equal(stock(productId), 10);
  assert.equal(Number(get('SELECT quantity FROM batches WHERE id = ?', earlyBatch.data.id).quantity), 3);
  assert.equal(get('SELECT restocked FROM return_items WHERE return_id = ?', returned.data.id).restocked, 1);

  const beforeDoubleApprove = stock(productId);
  assert.equal((await request('POST', `/returns/${returned.data.id}/approve`)).status, 400);
  assert.equal(stock(productId), beforeDoubleApprove, 'double approval must not restock twice');

  console.log('✓ FEFO batch allocation, expired-stock blocking, PO batches and rollback verified');
  console.log('✓ Return-to-original-batch, double-submit guards and audit actor verified');
  console.log('=== BATCH ALLOCATION & TRANSACTION INTEGRITY SUITE PASSED ===');
} finally {
  server.close();
}

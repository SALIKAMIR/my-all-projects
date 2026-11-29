import { all, get, run } from '../db.js';
import { bad, num, nowSql } from '../utils.js';
import { resolveWarehouseId, warehouseStock } from './stock.js';

/**
 * Batch allocation is deterministic: first-expiry-first-out for valid batches,
 * then the product's unbatched warehouse quantity. Stock remains authoritative
 * in product_warehouse; this module only records which batches a movement used.
 */

function isExpired(batch) {
  return Boolean(batch.exp_date) && batch.exp_date.slice(0, 10) < nowSql().slice(0, 10);
}

function validBatches(productId, warehouseId) {
  return all(
    `SELECT id, batch_number, quantity, exp_date, cost_price, status, created_at
       FROM batches
      WHERE product_id = ?
        AND (warehouse_id = ? OR warehouse_id IS NULL)
        AND status = 'active'
        AND quantity > 0`,
    productId,
    warehouseId,
  )
    .filter((batch) => !isExpired(batch))
    .sort((left, right) => {
      const leftDate = left.exp_date || '9999-12-31';
      const rightDate = right.exp_date || '9999-12-31';
      if (leftDate !== rightDate) return leftDate.localeCompare(rightDate);
      return String(left.created_at).localeCompare(String(right.created_at)) || left.id - right.id;
    });
}

export function ensureAutoBatch(productId, warehouseId, addQuantity = 0) {
  const product = get('SELECT id, cost_price FROM products WHERE id = ?', productId);
  if (!product) bad('Product not found');
  const batchNumber = `AUTO-${productId}-${warehouseId}`;
  const quantity = Math.max(0, Math.trunc(num(addQuantity)));
  const existing = get('SELECT * FROM batches WHERE batch_number = ?', batchNumber);

  if (existing) {
    if (quantity > 0) {
      run(
        `UPDATE batches SET quantity = quantity + ?, status = 'active', updated_at = ? WHERE id = ?`,
        quantity,
        nowSql(),
        existing.id,
      );
    }
    return get('SELECT * FROM batches WHERE id = ?', existing.id);
  }

  const result = run(
    `INSERT INTO batches
       (batch_number, product_id, warehouse_id, quantity, exp_date, cost_price, status, updated_at)
     VALUES (?, ?, ?, ?, NULL, ?, 'active', ?)`,
    batchNumber,
    productId,
    warehouseId,
    quantity,
    num(product.cost_price),
    nowSql(),
  );
  return get('SELECT * FROM batches WHERE id = ?', result.lastId);
}

/** Returns [{ batch_id, quantity, unit_cost }] for a sale quantity. */
export function allocateSaleBatches(productId, warehouseId, quantity) {
  const requested = Math.max(0, Math.trunc(num(quantity)));
  if (!requested) return [];

  const batches = all(
    'SELECT id, quantity, status FROM batches WHERE product_id = ? AND (warehouse_id = ? OR warehouse_id IS NULL)',
    productId,
    warehouseId,
  );
  const covered = batches.reduce((sum, batch) => sum + Math.max(0, Number(batch.quantity) || 0), 0);
  const unbatched = Math.max(0, warehouseStock(productId, warehouseId) - covered);
  const eligible = validBatches(productId, warehouseId);
  const sellable = unbatched + eligible.reduce((sum, batch) => sum + Math.max(0, Number(batch.quantity) || 0), 0);
  if (requested > sellable) {
    bad(`Only ${sellable} sellable units are available in the selected warehouse; expired batches cannot be sold`);
  }

  const allocations = [];
  let remaining = requested;
  for (const batch of eligible) {
    if (remaining <= 0) break;
    const picked = Math.min(remaining, Math.max(0, Number(batch.quantity) || 0));
    if (!picked) continue;
    allocations.push({ batch_id: batch.id, quantity: picked, unit_cost: Number(batch.cost_price) || 0 });
    remaining -= picked;
  }

  if (remaining > 0) {
    const autoBatch = ensureAutoBatch(productId, warehouseId, remaining);
    allocations.push({
      batch_id: autoBatch.id,
      quantity: remaining,
      unit_cost: Number(autoBatch.cost_price) || 0,
    });
  }

  return allocations;
}

/** Distributes a return quantity across the batches originally sold to this customer. */
export function allocateReturnBatches(saleId, productId, quantity) {
  const requested = Math.max(0, Math.trunc(num(quantity)));
  if (!requested) return [];

  const saleAllocations = all(
    `SELECT sib.id, sib.batch_id, sib.quantity
       FROM sale_item_batches sib
       JOIN sale_items si ON si.id = sib.sale_item_id
      WHERE si.sale_id = ? AND si.product_id = ?
      ORDER BY si.id ASC, sib.id ASC`,
    saleId,
    productId,
  );

  const alreadyReturned = all(
    `SELECT rib.batch_id, SUM(rib.quantity) AS quantity
       FROM return_item_batches rib
       JOIN return_items ri ON ri.id = rib.return_item_id
       JOIN returns r ON r.id = ri.return_id
      WHERE r.sale_id = ? AND ri.product_id = ? AND r.status <> 'cancelled'
      GROUP BY rib.batch_id`,
    saleId,
    productId,
  );
  const returnedByBatch = new Map(alreadyReturned.map((row) => [row.batch_id, Number(row.quantity) || 0]));

  const allocations = [];
  let remaining = requested;
  for (const row of saleAllocations) {
    if (remaining <= 0) break;
    const used = returnedByBatch.get(row.batch_id) || 0;
    const available = Math.max(0, Number(row.quantity) - used);
    const picked = Math.min(remaining, available);
    if (!picked) continue;
    allocations.push({ batch_id: row.batch_id, quantity: picked });
    returnedByBatch.set(row.batch_id, used + picked);
    remaining -= picked;
  }

  if (remaining > 0) {
    const sale = get('SELECT warehouse_id FROM sales WHERE id = ?', saleId);
    const warehouseId = resolveWarehouseId(sale?.warehouse_id);
    const batch = ensureAutoBatch(productId, warehouseId, 0);
    allocations.push({ batch_id: batch.id, quantity: remaining });
  }

  return allocations;
}

export function consumeBatchQuantity(batchId, quantity) {
  const amount = Math.max(0, Math.trunc(num(quantity)));
  if (!amount) return;
  const batch = get('SELECT quantity FROM batches WHERE id = ?', batchId);
  if (!batch || Number(batch.quantity) < amount) bad('Batch allocation no longer has enough stock');
  run(
    `UPDATE batches
        SET quantity = quantity - ?,
            status = CASE WHEN quantity - ? <= 0 THEN 'closed' ELSE 'active' END,
            updated_at = ?
      WHERE id = ?`,
    amount,
    amount,
    nowSql(),
    batchId,
  );
}

export function restoreBatchQuantity(batchId, quantity) {
  const amount = Math.max(0, Math.trunc(num(quantity)));
  if (!amount) return;
  run(
    `UPDATE batches SET quantity = quantity + ?, status = 'active', updated_at = ? WHERE id = ?`,
    amount,
    nowSql(),
    batchId,
  );
}

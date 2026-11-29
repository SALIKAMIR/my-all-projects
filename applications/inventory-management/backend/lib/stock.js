import { all, get, run } from '../db.js';
import { bad, num, nowSql } from '../utils.js';

/**
 * Warehouse stock is authoritative. `products.stock` is the maintained roll-up
 * of every warehouse row, so every mutation must go through this module.
 */

export function ensureDefaultWarehouse() {
  const existing = get(
    'SELECT id FROM warehouses WHERE is_active = 1 ORDER BY id ASC LIMIT 1',
  );
  if (existing) return existing.id;

  const created = run(
    `INSERT INTO warehouses (name, code, address, city, state, pincode, gstin, contact_name, phone, email)
     VALUES ('Main Store', 'WH-MAIN', '', '', '', '', '', '', '', '')`,
  );
  return created.lastId;
}

export function resolveWarehouseId(value) {
  const raw = value === undefined || value === null ? '' : String(value).trim();
  if (!raw) return ensureDefaultWarehouse();
  const id = Math.trunc(num(raw));
  const warehouse = get('SELECT id FROM warehouses WHERE id = ? AND is_active = 1', id);
  if (!warehouse) bad('Select an active warehouse');
  return id;
}

export function ensureWarehouseRow(productId, warehouseId) {
  const existing = get(
    'SELECT id, stock FROM product_warehouse WHERE product_id = ? AND warehouse_id = ?',
    productId,
    warehouseId,
  );
  if (existing) return existing;

  run(
    `INSERT INTO product_warehouse (product_id, warehouse_id, stock, location_bin, updated_at)
     VALUES (?, ?, 0, '', ?)`,
    productId,
    warehouseId,
    nowSql(),
  );
  return get(
    'SELECT id, stock FROM product_warehouse WHERE product_id = ? AND warehouse_id = ?',
    productId,
    warehouseId,
  );
}

export function warehouseStock(productId, warehouseId) {
  const row = get(
    'SELECT stock FROM product_warehouse WHERE product_id = ? AND warehouse_id = ?',
    productId,
    warehouseId,
  );
  return Number(row?.stock) || 0;
}

/**
 * Applies a signed delta to one warehouse and the global roll-up in the same
 * call. The caller must already be inside a transaction for multi-write work.
 */
export function applyStockDelta(productId, warehouseId, delta) {
  const change = Math.trunc(num(delta));
  if (!change) return { previous: warehouseStock(productId, warehouseId), current: warehouseStock(productId, warehouseId) };

  const product = get('SELECT id FROM products WHERE id = ?', productId);
  if (!product) bad('Product not found');

  const row = ensureWarehouseRow(productId, warehouseId);
  const previous = Number(row.stock) || 0;
  const current = previous + change;
  if (current < 0) bad(`Only ${previous} units available in this warehouse`);

  run(
    'UPDATE product_warehouse SET stock = ?, updated_at = ? WHERE id = ?',
    current,
    nowSql(),
    row.id,
  );
  run(
    'UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?',
    change,
    nowSql(),
    productId,
  );

  return { previous, current };
}

export function setWarehouseStock(productId, warehouseId, quantity) {
  const next = Math.max(0, Math.trunc(num(quantity)));
  const previous = warehouseStock(productId, warehouseId);
  return applyStockDelta(productId, warehouseId, next - previous);
}

/**
 * Repairs legacy drift once at startup:
 * - products without warehouse rows receive their global stock in the default warehouse;
 * - if warehouse rows exceed global stock, the excess is removed from the first rows;
 * - if warehouse rows are below global stock, the shortfall lands in the default warehouse.
 *
 * This preserves the business total while making the warehouse allocation explicit.
 */
export function normalizeStockAllocation() {
  const defaultWarehouseId = ensureDefaultWarehouse();
  const products = all('SELECT id, stock FROM products ORDER BY id ASC');

  for (const product of products) {
    const rows = all(
      'SELECT id, warehouse_id, stock FROM product_warehouse WHERE product_id = ? ORDER BY warehouse_id ASC',
      product.id,
    );
    const desired = Math.max(0, Math.trunc(Number(product.stock) || 0));

    if (!rows.length) {
      if (desired > 0) {
        run(
          `INSERT INTO product_warehouse (product_id, warehouse_id, stock, location_bin, updated_at)
           VALUES (?, ?, ?, '', ?)`,
          product.id,
          defaultWarehouseId,
          desired,
          nowSql(),
        );
      }
      if (Number(product.stock) !== desired) {
        run('UPDATE products SET stock = ?, updated_at = ? WHERE id = ?', desired, nowSql(), product.id);
      }
      continue;
    }

    let total = rows.reduce((sum, row) => sum + (Number(row.stock) || 0), 0);
    let difference = desired - total;

    if (difference > 0) {
      const primary = rows.find((row) => row.warehouse_id === defaultWarehouseId) ?? rows[0];
      const next = (Number(primary.stock) || 0) + difference;
      run(
        'UPDATE product_warehouse SET stock = ?, updated_at = ? WHERE id = ?',
        next,
        nowSql(),
        primary.id,
      );
      total += difference;
      difference = 0;
    } else if (difference < 0) {
      let remaining = -difference;
      const ordered = [
        ...rows.filter((row) => row.warehouse_id === defaultWarehouseId),
        ...rows.filter((row) => row.warehouse_id !== defaultWarehouseId),
      ];
      for (const row of ordered) {
        if (remaining <= 0) break;
        const quantity = Number(row.stock) || 0;
        const reduction = Math.min(quantity, remaining);
        if (reduction <= 0) continue;
        run(
          'UPDATE product_warehouse SET stock = ?, updated_at = ? WHERE id = ?',
          quantity - reduction,
          nowSql(),
          row.id,
        );
        remaining -= reduction;
        total -= reduction;
      }
    }

    if (Number(product.stock) !== total) {
      run(
        'UPDATE products SET stock = ?, updated_at = ? WHERE id = ?',
        total,
        nowSql(),
        product.id,
      );
    }
  }
}

/** Test/diagnostic helper: returns every product whose warehouse rows do not match its roll-up. */
export function stockIntegrityViolations() {
  return all(`
    SELECT p.id, p.sku, p.name, p.stock AS rollup_stock,
           COALESCE(SUM(pw.stock), 0) AS warehouse_stock
    FROM products p
    LEFT JOIN product_warehouse pw ON pw.product_id = p.id
    GROUP BY p.id
    HAVING p.stock <> COALESCE(SUM(pw.stock), 0)
    ORDER BY p.id
  `);
}

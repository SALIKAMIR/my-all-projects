import { Router } from 'express';
import { all, get, run, tx, logActivity } from '../db.js';
import { clamp, num, str } from '../utils.js';
import { applyStockDelta, resolveWarehouseId, warehouseStock } from '../lib/stock.js';

export const movementsRouter = Router();

movementsRouter.get('/', (req, res) => {
  const q = str(req.query.q);
  const type = str(req.query.type);
  const productId = num(req.query.product_id);
  const limit = clamp(num(req.query.limit, 60), 1, 500);

  const where = ['1 = 1'];
  const params = [];
  if (q) {
    where.push('(p.name LIKE ? OR p.sku LIKE ? OR m.reference LIKE ? OR m.reason LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (type) {
    where.push('m.type = ?');
    params.push(type);
  }
  if (productId) {
    where.push('m.product_id = ?');
    params.push(productId);
  }
  const whereSql = `WHERE ${where.join(' AND ')}`;

  const items = all(
    `SELECT m.*, p.name AS product_name, p.sku, p.emoji, p.unit, c.color AS category_color
     FROM movements m
     JOIN products p ON p.id = m.product_id
     LEFT JOIN categories c ON c.id = p.category_id
     ${whereSql}
     ORDER BY m.created_at DESC, m.id DESC LIMIT ?`,
    ...params,
    limit,
  );

  const summary = get(
    `SELECT
       COALESCE(SUM(CASE WHEN quantity > 0 THEN quantity ELSE 0 END), 0) AS units_in,
       COALESCE(SUM(CASE WHEN quantity < 0 THEN -quantity ELSE 0 END), 0) AS units_out,
       COUNT(*) AS entries
     FROM movements m JOIN products p ON p.id = m.product_id ${whereSql}`,
    ...params,
  );

  res.json({ items, summary, total: summary.entries });
});

// Create manual stock adjustment with transactional safety
movementsRouter.post('/adjust', (req, res) => {
  const b = req.body || {};
  const productId = num(b.product_id);
  const qty = num(b.quantity);
  const reason = str(b.reason, 'Manual inventory ledger adjustment');
  const reference = str(b.reference, `ADJ-${Date.now().toString(36).toUpperCase()}`);
  const actor = str(b.actor, 'operations');

  if (!productId || qty === 0) {
    return res.status(400).json({ error: 'Valid product_id and non-zero quantity are required.' });
  }

  const product = get('SELECT id, stock, cost_price FROM products WHERE id = ?', productId);
  if (!product) {
    return res.status(404).json({ error: 'Product not found.' });
  }

  const warehouseId = resolveWarehouseId(b.warehouse_id);
  const available = warehouseStock(productId, warehouseId);

  // Prevent negative inventory when decreasing beyond the selected warehouse stock.
  if (qty < 0 && (available + qty) < 0) {
    return res.status(400).json({ error: `Cannot adjust stock below zero. Available in this warehouse: ${available}, deduction requested: ${Math.abs(qty)}` });
  }

  const type = qty > 0 ? 'in' : 'out';

  tx(() => {
    applyStockDelta(productId, warehouseId, qty);

    run(
      `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      productId, type, qty, reason, reference, product.cost_price, actor
    );

    logActivity({
      action: 'adjusted',
      entity: 'stock',
      entityId: productId,
      details: `Stock ${type.toUpperCase()} adjusted by ${qty} units: ${reason}`,
      tone: qty > 0 ? 'emerald' : 'amber'
    });
  });

  const updatedProduct = get('SELECT id, name, sku, stock FROM products WHERE id = ?', productId);
  res.status(201).json({ ok: true, product: updatedProduct });
});

import { Router } from 'express';
import { all, get, logActivity, run, tx } from '../db.js';
import { bad, clamp, notFound, num, nowSql, requireFields, round2, str } from '../utils.js';
import { applyStockDelta, resolveWarehouseId, setWarehouseStock, warehouseStock } from '../lib/stock.js';

export const productsRouter = Router();

const SELECT_PRODUCT = `
  SELECT p.*, c.name AS category_name, c.color AS category_color, s.name AS supplier_name
  FROM products p
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN suppliers s ON s.id = p.supplier_id
`;

const SORTS = {
  name: 'p.name',
  sku: 'p.sku',
  stock: 'p.stock',
  price: 'p.sell_price',
  value: 'p.stock * p.cost_price',
  created: 'p.created_at',
  updated: 'p.updated_at',
};

function decorate(row) {
  const stock = Number(row.stock) || 0;
  const reorder = Number(row.reorder_level) || 0;
  const state = stock <= 0 ? 'out' : stock <= reorder ? 'low' : 'healthy';
  return {
    ...row,
    stock,
    stock_state: state,
    cost_value: round2(stock * row.cost_price),
    retail_value: round2(stock * row.sell_price),
    margin_pct: row.sell_price > 0 ? round2(((row.sell_price - row.cost_price) / row.sell_price) * 100) : 0,
  };
}

const GST_RATES = [0, 0.05, 0.12, 0.18, 0.28];
const GST_LABELS = {
  0: 'Nil CT (0%)',
  5: 'CT 5%',
  12: 'CT 12%',
  18: 'CT 18%',
  28: 'CT 28%',
};

productsRouter.get('/', (req, res) => {
  const q = str(req.query.q);
  const category = str(req.query.category);
  const supplier = str(req.query.supplier);
  const state = str(req.query.state);
  const sort = SORTS[str(req.query.sort)] || SORTS.name;
  const dir = str(req.query.dir).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  const page = clamp(num(req.query.page, 1), 1, 10000);
  const limit = clamp(num(req.query.limit, 24), 1, 200);

  const where = ["p.status = 'active'"];
  const params = [];
  if (q) {
    where.push('(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ? OR p.location LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (category) {
    where.push('p.category_id = ?');
    params.push(num(category));
  }
  if (supplier) {
    where.push('p.supplier_id = ?');
    params.push(num(supplier));
  }
  if (state === 'low') where.push('p.stock > 0 AND p.stock <= p.reorder_level');
  if (state === 'out') where.push('p.stock <= 0');
  if (state === 'healthy') where.push('p.stock > p.reorder_level');

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const total = get(`SELECT COUNT(*) AS c FROM products p ${whereSql}`, ...params).c;

  const items = all(
    `${SELECT_PRODUCT} ${whereSql} ORDER BY ${sort} ${dir} LIMIT ? OFFSET ?`,
    ...params,
    limit,
    (page - 1) * limit,
  ).map(decorate);

  const summary = get(
    `SELECT COUNT(*) AS products,
            COALESCE(SUM(p.stock), 0) AS units,
            COALESCE(SUM(p.stock * p.cost_price), 0) AS cost_value,
            COALESCE(SUM(p.stock * p.sell_price), 0) AS retail_value,
            COALESCE(SUM(CASE WHEN p.stock > 0 AND p.stock <= p.reorder_level THEN 1 ELSE 0 END), 0) AS low,
            COALESCE(SUM(CASE WHEN p.stock <= 0 THEN 1 ELSE 0 END), 0) AS out
     FROM products p ${whereSql}`,
    ...params,
  );

  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)), limit, summary });
});

productsRouter.get('/:id', (req, res) => {
  const product = get(`${SELECT_PRODUCT} WHERE p.id = ?`, num(req.params.id));
  if (!product) notFound('Product not found');
  const movements = all(
    `SELECT m.*, p.name AS product_name FROM movements m JOIN products p ON p.id = m.product_id
     WHERE m.product_id = ? ORDER BY m.created_at DESC, m.id DESC LIMIT 25`,
    product.id,
  );
  const sales = get(
    `SELECT COALESCE(SUM(si.quantity), 0) AS units, COALESCE(SUM(si.quantity * si.unit_price), 0) AS revenue
     FROM sale_items si WHERE si.product_id = ?`,
    product.id,
  );
  const variants = all('SELECT * FROM product_variants WHERE product_id = ? ORDER BY id ASC', product.id);
  res.json({ ...decorate(product), movements, variants, lifetime_units: sales.units, lifetime_revenue: round2(sales.revenue) });
});

productsRouter.post('/', (req, res) => {
  const body = req.body ?? {};
  requireFields(body, ['name', 'sku']);
  const sku = str(body.sku).toUpperCase();
  if (get('SELECT id FROM products WHERE sku = ?', sku)) bad(`SKU ${sku} already exists`);

  const warehouseId = resolveWarehouseId(body.warehouse_id);
  const openingStock = Math.max(0, Math.trunc(num(body.stock)));
  const result = tx(() => {
    const created = run(
      `INSERT INTO products (sku, name, description, hsn_code, category_id, supplier_id, cost_price, sell_price, gst_rate, stock,
         reorder_level, unit, location, barcode, emoji, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'active')`,
      sku,
      str(body.name),
      str(body.description),
      str(body.hsn_code, ''),
      body.category_id ? num(body.category_id) : null,
      body.supplier_id ? num(body.supplier_id) : null,
      round2(num(body.cost_price)),
      round2(num(body.sell_price)),
      num(body.gst_rate, 5),
      Math.max(0, Math.trunc(num(body.reorder_level, 5))),
      str(body.unit, 'piece') || 'piece',
      str(body.location),
      str(body.barcode),
      str(body.emoji, '📦') || '📦',
    );

    if (openingStock > 0) {
      applyStockDelta(created.lastId, warehouseId, openingStock);
      run(
        `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor)
         VALUES (?, 'in', ?, 'Opening stock', ?, ?, 'operator')`,
        created.lastId,
        openingStock,
        sku,
        round2(num(body.cost_price)),
      );
    }

    return created;
  });

  logActivity({
    action: 'created',
    entity: 'product',
    entityId: result.lastId,
    details: `${str(body.name)} added to inventory (${sku})`,
    tone: 'violet',
  });

  res.status(201).json(decorate(get(`${SELECT_PRODUCT} WHERE p.id = ?`, result.lastId)));
});

productsRouter.put('/:id', (req, res) => {
  const id = num(req.params.id);
  const current = get('SELECT * FROM products WHERE id = ?', id);
  if (!current) notFound('Product not found');
  const body = req.body ?? {};

  const sku = str(body.sku, current.sku).toUpperCase();
  const clash = get('SELECT id FROM products WHERE sku = ? AND id <> ?', sku, id);
  if (clash) bad(`SKU ${sku} already exists`);

  const nextStock = body.stock === undefined ? current.stock : Math.max(0, Math.trunc(num(body.stock)));
  const warehouseId = resolveWarehouseId(body.warehouse_id);

  tx(() => {
    run(
      `UPDATE products SET sku = ?, name = ?, description = ?, hsn_code = ?, category_id = ?, supplier_id = ?,
         cost_price = ?, sell_price = ?, gst_rate = ?, reorder_level = ?, unit = ?, location = ?,
         barcode = ?, emoji = ?, updated_at = ? WHERE id = ?`,
      sku,
      str(body.name, current.name),
      str(body.description, current.description),
      str(body.hsn_code, current.hsn_code || ''),
      body.category_id === undefined ? current.category_id : body.category_id ? num(body.category_id) : null,
      body.supplier_id === undefined ? current.supplier_id : body.supplier_id ? num(body.supplier_id) : null,
      round2(num(body.cost_price, current.cost_price)),
      round2(num(body.sell_price, current.sell_price)),
      num(body.gst_rate, current.gst_rate ?? 5),
      Math.max(0, Math.trunc(num(body.reorder_level, current.reorder_level))),
      str(body.unit, current.unit) || 'piece',
      str(body.location, current.location),
      str(body.barcode, current.barcode),
      str(body.emoji, current.emoji) || '📦',
      nowSql(),
      id,
    );

    if (body.stock !== undefined && nextStock !== current.stock) {
      applyStockDelta(id, warehouseId, nextStock - current.stock);
      run(
        `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor)
         VALUES (?, 'set', ?, 'Manual stock edit', ?, ?, 'operator')`,
        id,
        nextStock - current.stock,
        sku,
        round2(num(body.cost_price, current.cost_price)),
      );
    }
  });

  logActivity({
    action: 'updated',
    entity: 'product',
    entityId: id,
    details: `${str(body.name, current.name)} details updated`,
    tone: 'blue',
  });

  res.json(decorate(get(`${SELECT_PRODUCT} WHERE p.id = ?`, id)));
});

productsRouter.delete('/:id', (req, res) => {
  const id = num(req.params.id);
  const product = get('SELECT * FROM products WHERE id = ?', id);
  if (!product) notFound('Product not found');
  run('DELETE FROM products WHERE id = ?', id);
  logActivity({
    action: 'deleted',
    entity: 'product',
    entityId: id,
    details: `${product.name} removed from inventory`,
    tone: 'rose',
  });
  res.json({ ok: true });
});

productsRouter.post('/:id/adjust', (req, res) => {
  const id = num(req.params.id);
  const product = get('SELECT * FROM products WHERE id = ?', id);
  if (!product) notFound('Product not found');

  const body = req.body ?? {};
  const type = str(body.type, 'in');
  const qty = Math.trunc(num(body.quantity));
  const warehouseId = resolveWarehouseId(body.warehouse_id);
  if (!['in', 'out', 'set'].includes(type)) bad('type must be in, out or set');
  if (type !== 'set' && qty <= 0) bad('quantity must be greater than zero');
  if (type === 'set' && qty < 0) bad('quantity cannot be negative');

  const available = warehouseStock(id, warehouseId);
  const delta = type === 'in' ? qty : type === 'out' ? -qty : qty - available;

  tx(() => {
    if (type === 'set') setWarehouseStock(id, warehouseId, qty);
    else applyStockDelta(id, warehouseId, delta);

    run(
      `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'operator', ?)`,
      id,
      type,
      delta,
      str(body.reason, type === 'in' ? 'Restock received' : type === 'out' ? 'Stock issued' : 'Manual adjustment'),
      str(body.reference),
      round2(num(product.cost_price)),
      nowSql(),
    );
  });

  logActivity({
    action: type === 'set' ? 'adjusted' : 'restocked',
    entity: 'stock',
    entityId: id,
    details: `${type === 'in' ? '+' : type === 'out' ? '-' : '±'}${Math.abs(delta)} ${product.unit} of ${product.name}`,
    tone: type === 'in' ? 'emerald' : type === 'out' ? 'amber' : 'violet',
  });

  res.json(decorate(get(`${SELECT_PRODUCT} WHERE p.id = ?`, id)));
});

/* ---------- Product Variants Sub-resource ---------- */
productsRouter.get('/:id/variants', (req, res) => {
  const id = num(req.params.id);
  const variants = all('SELECT * FROM product_variants WHERE product_id = ? ORDER BY id ASC', id);
  res.json({ items: variants });
});

productsRouter.post('/:id/variants', (req, res) => {
  const id = num(req.params.id);
  const product = get('SELECT * FROM products WHERE id = ?', id);
  if (!product) notFound('Product not found');

  const body = req.body ?? {};
  requireFields(body, ['sku', 'name', 'attribute_value']);
  const sku = str(body.sku).toUpperCase();
  if (get('SELECT id FROM product_variants WHERE sku = ?', sku)) bad(`Variant SKU ${sku} already exists`);

  const stock = Math.max(0, Math.trunc(num(body.stock, 0)));
  const costPrice = body.cost_price !== undefined ? round2(num(body.cost_price)) : product.cost_price;
  const sellPrice = body.sell_price !== undefined ? round2(num(body.sell_price)) : product.sell_price;
  const warehouseId = resolveWarehouseId(body.warehouse_id);

  const result = tx(() => {
    const inserted = run(
      `INSERT INTO product_variants (product_id, sku, name, attribute_name, attribute_value, barcode, cost_price, sell_price, stock)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      sku,
      str(body.name),
      str(body.attribute_name, 'Size'),
      str(body.attribute_value),
      str(body.barcode),
      costPrice,
      sellPrice,
      stock,
    );

    if (stock > 0) {
      applyStockDelta(id, warehouseId, stock);
      run(
        `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor)
         VALUES (?, 'in', ?, 'Variant stock added', ?, ?, 'operator')`,
        id,
        stock,
        sku,
        costPrice,
      );
    }
    return inserted;
  });

  logActivity({
    action: 'created',
    entity: 'variant',
    entityId: result.lastId,
    details: `Variant ${sku} (${str(body.attribute_value)}) added for ${product.name}`,
    tone: 'violet',
  });

  res.status(201).json(get('SELECT * FROM product_variants WHERE id = ?', result.lastId));
});

productsRouter.delete('/:id/variants/:variantId', (req, res) => {
  const id = num(req.params.id);
  const variantId = num(req.params.variantId);
  const variant = get('SELECT * FROM product_variants WHERE id = ? AND product_id = ?', variantId, id);
  if (!variant) notFound('Variant not found');

  const warehouseId = resolveWarehouseId(req.body?.warehouse_id);
  tx(() => {
    const stockToRemove = Math.min(Math.max(0, Number(variant.stock) || 0), warehouseStock(id, warehouseId));
    if (stockToRemove > 0) {
      applyStockDelta(id, warehouseId, -stockToRemove);
      run(
        `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor)
         VALUES (?, 'out', ?, 'Variant removed', ?, ?, 'operator')`,
        id,
        -stockToRemove,
        variant.sku,
        round2(num(variant.cost_price, 0)),
      );
    }
    run('DELETE FROM product_variants WHERE id = ?', variantId);
  });

  res.json({ ok: true });
});


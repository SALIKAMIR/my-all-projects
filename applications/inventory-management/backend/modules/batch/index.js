import { Router } from 'express';
import { all, get, run, tx } from '../../db.js';
import { logActivity } from '../../db.js';
import { bad, notFound, num, nowSql, round2, str } from '../../utils.js';
import { paginate, likeSearch, parseSort } from '../../lib/helpers.js';

export const batchRouter = Router();

const BATCH_SELECT = `
  SELECT b.*,
    p.name AS product_name, p.sku AS product_sku, p.emoji AS product_emoji, p.gst_rate AS product_gst_rate,
    s.name AS supplier_name,
    w.name AS warehouse_name, w.code AS warehouse_code
  FROM batches b
  JOIN products p ON p.id = b.product_id
  LEFT JOIN suppliers s ON s.id = b.supplier_id
  LEFT JOIN warehouses w ON w.id = b.warehouse_id
`;

const STOCK_BY_BATCH_SELECT = `
  SELECT b.id, b.batch_number, b.quantity, b.mfg_date, b.exp_date, b.cost_price, b.status,
    p.name AS product_name, p.sku, p.emoji, p.gst_rate,
    w.name AS warehouse_name, w.code AS warehouse_code
  FROM batches b
  JOIN products p ON p.id = b.product_id
  LEFT JOIN warehouses w ON w.id = b.warehouse_id
  WHERE p.id = ?
  ORDER BY b.exp_date ASC, b.created_at ASC
`;

/* ---------- list / search ---------- */

batchRouter.get('/', (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  const q = str(req.query.q);
  const productId = num(req.query.product_id);
  const warehouseId = num(req.query.warehouse_id);
  const status = str(req.query.status);

  const whereClauses = ['1=1'];
  const params = [];
  if (q) {
    const [sql] = likeSearch(q, ['b.batch_number', 'p.name', 'p.sku']);
    whereClauses.push(`(${sql})`);
    // params already included in likeSearch
  }
  if (productId) { whereClauses.push('b.product_id = ?'); params.push(productId); }
  if (warehouseId) { whereClauses.push('b.warehouse_id = ?'); params.push(warehouseId); }
  if (status) { whereClauses.push('b.status = ?'); params.push(status); }

  const whereSql = 'WHERE ' + whereClauses.join(' AND ');
  const total = get(`SELECT COUNT(*) AS c FROM batches b JOIN products p ON p.id = b.product_id ${whereSql}`, ...params).c;

  const [sortCol, sortDir] = parseSort(str(req.query.sort), {
    batch: 'b.batch_number', product: 'p.name', qty: 'b.quantity',
    mfg: 'b.mfg_date', exp: 'b.exp_date', cost: 'b.cost_price',
  }, 'exp', 'ASC');

  const items = all(
    `${BATCH_SELECT} ${whereSql} ORDER BY ${sortCol} ${sortDir} LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );

  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)), limit });
});

/* ---------- expiry alerts (must come before :id) ---------- */

batchRouter.get('/alerts', (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  const severity = str(req.query.severity); // critical, warning, info

  const whereClauses = ['acknowledged = 0'];
  const params = [];
  if (severity) { whereClauses.push('severity = ?'); params.push(severity); }

  const whereSql = 'WHERE ' + whereClauses.join(' AND ');
  const total = get(`SELECT COUNT(*) AS c FROM expiry_alerts ${whereSql}`, ...params).c;

  const [sortCol, sortDir] = parseSort(str(req.query.sort), {
    days: 'ea.days_remaining', severity: 'ea.severity', product: 'p.name',
  }, 'severity', 'DESC');

  const items = all(
    `SELECT ea.*, p.name AS product_name, p.sku, p.emoji, b.batch_number
     FROM expiry_alerts ea
     JOIN products p ON p.id = ea.product_id
     LEFT JOIN batches b ON b.id = ea.batch_id
     ${whereSql}
     ORDER BY ${sortCol} ${sortDir}
     LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );

  const critical = all(
    `SELECT COUNT(*) AS c FROM expiry_alerts ea
     JOIN products p ON p.id = ea.product_id
     LEFT JOIN batches b ON b.id = ea.batch_id
     WHERE ea.acknowledged = 0 AND ea.severity = 'critical'`,
  )[0]?.c || 0;

  const warnings = all(
    `SELECT COUNT(*) AS c FROM expiry_alerts ea
     JOIN products p ON p.id = ea.product_id
     LEFT JOIN batches b ON b.id = ea.batch_id
     WHERE ea.acknowledged = 0 AND ea.severity = 'warning'`,
  )[0]?.c || 0;

  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)), limit, summary: { critical, warnings } });
});

batchRouter.post('/alerts/:id/acknowledge', (req, res) => {
  const id = num(req.params.id);
  const alert = get('SELECT * FROM expiry_alerts WHERE id = ?', id);
  if (!alert) notFound('Alert not found');
  run(`UPDATE expiry_alerts SET acknowledged = 1, acknowledged_at = ? WHERE id = ?`, nowSql(), id);
  logActivity({ action: 'acknowledged', entity: 'expiry_alert', entityId: id, details: `Expiry alert for ${alert.product_id} acknowledged — ${alert.days_remaining} days remaining`, tone: 'blue' });
  res.json(get('SELECT * FROM expiry_alerts WHERE id = ?', id));
});

/* ---------- get single batch ---------- */

batchRouter.get('/:id', (req, res) => {
  const batch = get(`${BATCH_SELECT} WHERE b.id = ?`, num(req.params.id));
  if (!batch) notFound('Batch not found');
  const stockByBatch = all(`SELECT id, batch_number, quantity, exp_date FROM batches WHERE product_id = ? AND status = 'active' ORDER BY exp_date ASC`, batch.product_id);
  res.json({ ...batch, stock_by_batch: stockByBatch });
});

/* ---------- create batch ---------- */

batchRouter.post('/', (req, res) => {
  const body = req.body ?? {};
  requireFields(body, ['batch_number', 'product_id', 'quantity']);

  const product = get('SELECT * FROM products WHERE id = ?', num(body.product_id));
  if (!product) bad('Product not found');

  const existing = get('SELECT id FROM batches WHERE batch_number = ?', str(body.batch_number).toUpperCase());
  if (existing) bad(`Batch ${body.batch_number} already exists`);

  const warehouseId = num(body.warehouse_id);
  if (warehouseId) {
    const wh = get('SELECT id FROM warehouses WHERE id = ?', warehouseId);
    if (!wh) bad('Warehouse not found');
  }

  const qty = Math.max(0, Math.trunc(num(body.quantity)));
  const result = run(
    `INSERT INTO batches (batch_number, product_id, warehouse_id, quantity, mfg_date, exp_date, cost_price, supplier_id, po_number, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
    str(body.batch_number).toUpperCase(),
    num(body.product_id),
    warehouseId || null,
    qty,
    str(body.mfg_date) || null,
    str(body.exp_date) || null,
    round2(num(body.cost_price, product.cost_price)),
    num(body.supplier_id) || null,
    str(body.po_number) || null,
  );

  // update product warehouse stock
  if (warehouseId) {
    tx(() => {
      const existingPw = get(`SELECT id FROM product_warehouse WHERE product_id = ? AND warehouse_id = ?`, num(body.product_id), warehouseId);
      if (existingPw) {
        run(`UPDATE product_warehouse SET stock = stock + ?, updated_at = ? WHERE id = ?`, qty, nowSql(), existingPw.id);
      } else {
        run(`INSERT INTO product_warehouse (product_id, warehouse_id, stock, location_bin, updated_at) VALUES (?, ?, ?, ?, ?)`, num(body.product_id), warehouseId, qty, str(body.location_bin) || '', nowSql());
      }
    });
  }

  // generate expiry alert if exp_date is within 90 days
  const expStr = str(body.exp_date).trim();
  if (expStr) {
    const expDate = new Date(expStr);
    const now = new Date();
    const daysLeft = Math.round((expDate.getTime() - now.getTime()) / 86400000);
    if (daysLeft <= 90 && daysLeft >= 0) {
      run(
        `INSERT INTO expiry_alerts (product_id, batch_id, alert_date, quantity, days_remaining, severity)
         VALUES (?, ?, ?, ?, ?, ?)`,
        num(body.product_id),
        result.lastId,
        expStr.slice(0, 10),
        qty,
        daysLeft,
        daysLeft <= 30 ? 'critical' : daysLeft <= 60 ? 'warning' : 'info',
      );
    }
  }

  logActivity({ action: 'created', entity: 'batch', entityId: result.lastId, details: `Batch ${body.batch_number} created for ${product.name} — ${qty} units`, tone: 'violet' });

  res.status(201).json(get(`${BATCH_SELECT} WHERE b.id = ?`, result.lastId));
});

/* ---------- update batch ---------- */

batchRouter.put('/:id', (req, res) => {
  const id = num(req.params.id);
  const current = get(`${BATCH_SELECT} WHERE b.id = ?`, id);
  if (!current) notFound('Batch not found');
  const body = req.body ?? {};

  const newQty = Math.max(0, Math.trunc(num(body.quantity, current.quantity)));
  const delta = newQty - current.quantity;
  if (delta !== 0 && current.warehouse_id) {
    const pw = get(`SELECT id FROM product_warehouse WHERE product_id = ? AND warehouse_id = ?`, current.product_id, current.warehouse_id);
    if (pw) {
      run(`UPDATE product_warehouse SET stock = stock + ?, updated_at = ? WHERE id = ?`, delta, nowSql(), pw.id);
    }
  }

  run(
    `UPDATE batches SET quantity = ?, mfg_date = ?, exp_date = ?, cost_price = ?, supplier_id = ?, po_number = ?, status = ?, updated_at = ? WHERE id = ?`,
    newQty,
    str(body.mfg_date) || current.mfg_date,
    str(body.exp_date) || current.exp_date,
    round2(num(body.cost_price, current.cost_price)),
    num(body.supplier_id) ?? current.supplier_id,
    str(body.po_number) || current.po_number,
    str(body.status) || current.status,
    nowSql(),
    id,
  );

  // refresh expiry alert
  const newExpStr = str(body.exp_date).trim();
  if (newExpStr) {
    const expDate = new Date(newExpStr);
    const now = new Date();
    const daysLeft = Math.round((expDate.getTime() - now.getTime()) / 86400000);
    run(`DELETE FROM expiry_alerts WHERE batch_id = ?`, id);
    if (daysLeft >= 0 && daysLeft <= 90) {
      run(
        `INSERT INTO expiry_alerts (product_id, batch_id, alert_date, quantity, days_remaining, severity)
         VALUES (?, ?, ?, ?, ?, ?)`,
        current.product_id,
        id,
        newExpStr.slice(0, 10),
        newQty,
        daysLeft,
        daysLeft <= 30 ? 'critical' : daysLeft <= 60 ? 'warning' : 'info',
      );
    }
  }

  logActivity({ action: 'updated', entity: 'batch', entityId: id, details: `Batch ${current.batch_number} updated — ${newQty} units`, tone: 'blue' });

  res.json(get(`${BATCH_SELECT} WHERE b.id = ?`, id));
});

/* ---------- consume batch (FIFO issue) ---------- */

batchRouter.post('/:id/consume', (req, res) => {
  const id = num(req.params.id);
  const batch = get(`SELECT b.*, p.stock FROM batches b JOIN products p ON p.id = b.product_id WHERE b.id = ?`, id);
  if (!batch) notFound('Batch not found');
  if (batch.status !== 'active') bad('Batch is not active');
  if (batch.exp_date && new Date(batch.exp_date) < new Date()) bad('Batch is expired');

  const body = req.body ?? {};
  const qty = Math.max(1, Math.trunc(num(body.quantity, 1)));
  if (qty > batch.quantity) bad(`Only ${batch.quantity} units available in this batch`);

  const issued = tx(() => {
    run(`UPDATE batches SET quantity = quantity - ?, updated_at = ? WHERE id = ?`, qty, nowSql(), id);
    run(`UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ?`, qty, nowSql(), batch.product_id);
    // reduce product_warehouse stock
    if (batch.warehouse_id) {
      const pw = get(`SELECT id FROM product_warehouse WHERE product_id = ? AND warehouse_id = ?`, batch.product_id, batch.warehouse_id);
      if (pw) run(`UPDATE product_warehouse SET stock = stock - ?, updated_at = ? WHERE id = ?`, qty, nowSql(), pw.id);
    }
    // close batch if empty
    if (batch.quantity === qty) run(`UPDATE batches SET status = 'closed', updated_at = ? WHERE id = ?`, nowSql(), id);
    return qty;
  });

  logActivity({ action: 'consumed', entity: 'batch', entityId: id, details: `Issued ${qty} units from batch ${batch.batch_number} of ${batch.product_name}`, tone: 'amber' });

  res.json(get(`${BATCH_SELECT} WHERE b.id = ?`, id));
});

/* ---------- stock by batch for a product ---------- */

batchRouter.get('/product/:productId/stock', (req, res) => {
  const productId = num(req.params.productId);
  const product = get('SELECT id, name, sku FROM products WHERE id = ?', productId);
  if (!product) notFound('Product not found');
  const batches = all(`${STOCK_BY_BATCH_SELECT}`, productId);
  const total = batches.reduce((s, b) => s + Math.max(0, Number(b.quantity)), 0);
  res.json({ product, batches, total, items: batches });
});

/* ---------- helpers ---------- */

function requireFields(body, fields) {
  for (const f of fields) {
    if (str(body[f]) === '') bad(`Field "${f}" is required`);
  }
}

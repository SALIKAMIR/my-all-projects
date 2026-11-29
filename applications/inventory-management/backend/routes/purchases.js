import { Router } from 'express';
import { all, get, logActivity, run, tx } from '../db.js';
import { actorOf, bad, notFound, num, nowSql, requireFields, round2, str } from '../utils.js';
import { applyStockDelta, resolveWarehouseId } from '../lib/stock.js';

export const purchasesRouter = Router();

const PO_SELECT = `
  SELECT po.*, s.name AS supplier_name,
    w.name AS warehouse_name, w.code AS warehouse_code,
    (SELECT COUNT(*) FROM purchase_items pi WHERE pi.purchase_id = po.id) AS line_count,
    (SELECT COALESCE(SUM(pi.quantity), 0) FROM purchase_items pi WHERE pi.purchase_id = po.id) AS units
  FROM purchases po
  LEFT JOIN suppliers s ON s.id = po.supplier_id
  LEFT JOIN warehouses w ON w.id = po.warehouse_id
`;

purchasesRouter.get('/', (req, res) => {
  const status = str(req.query.status);
  const params = [];
  let where = '';
  if (status) {
    where = 'WHERE po.status = ?';
    params.push(status);
  }
  const items = all(`${PO_SELECT} ${where} ORDER BY po.created_at DESC, po.id DESC LIMIT 100`, ...params);
  const summary = get(`
    SELECT
      COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending,
      COALESCE(SUM(CASE WHEN status = 'pending' THEN total ELSE 0 END), 0) AS pending_value,
      COALESCE(SUM(CASE WHEN status = 'received' THEN total ELSE 0 END), 0) AS received_value,
      COUNT(*) AS total
    FROM purchases
  `);
  res.json({ items, summary });
});

purchasesRouter.get('/:id', (req, res) => {
  const po = get(`${PO_SELECT} WHERE po.id = ?`, num(req.params.id));
  if (!po) notFound('Purchase order not found');
  const items = all(
    `SELECT pi.*, p.name, p.sku, p.emoji, p.stock, p.unit
     FROM purchase_items pi JOIN products p ON p.id = pi.product_id
     WHERE pi.purchase_id = ? ORDER BY pi.id`,
    po.id,
  );
  res.json({ ...po, items });
});

purchasesRouter.post('/', (req, res) => {
  const body = req.body ?? {};
  requireFields(body, ['supplier_id']);
  const lines = Array.isArray(body.items) ? body.items : [];
  if (!lines.length) bad('A purchase order needs at least one line item');
  const warehouseId = resolveWarehouseId(body.warehouse_id);
  const actor = actorOf(req);

  const created = tx(() => {
    const prepared = lines.map((line) => {
      const product = get('SELECT * FROM products WHERE id = ?', num(line.product_id));
      if (!product) bad('A selected product no longer exists');
      const qty = Math.max(1, Math.trunc(num(line.quantity, 1)));
      const unitCost = round2(num(line.unit_cost, product.cost_price));
      return { product, qty, unitCost };
    });

    const supplier = get('SELECT * FROM suppliers WHERE id = ?', num(body.supplier_id));
    const nextId = (get('SELECT COALESCE(MAX(id), 0) AS m FROM purchases').m ?? 0) + 2200;
    let subtotal = 0;
    let gstTotal = 0;
    const linesOut = prepared.map((line) => {
      const taxableValue = round2(line.qty * line.unitCost);
      const gstAmount = round2((taxableValue * num(line.product.gst_rate, 5)) / 100);
      subtotal += taxableValue;
      gstTotal += gstAmount;
      return { product: line.product, qty: line.qty, unitCost: line.unitCost, taxableValue, gstAmount, gstRate: num(line.product.gst_rate, 5) };
    });
    subtotal = round2(subtotal);
    gstTotal = round2(gstTotal);
    const total = round2(subtotal + gstTotal);
    const po = run(
      `INSERT INTO purchases (po_number, supplier_id, warehouse_id, supplier_gstin, status, expected_date, notes, subtotal, gst_total, total)
       VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)`,
      `PO-${nextId}`,
      num(body.supplier_id),
      warehouseId,
      str(supplier?.gstin || ''),
      str(body.expected_date) || null,
      str(body.notes),
      subtotal,
      gstTotal,
      total,
    );
    for (const line of linesOut) {
      run(
        'INSERT INTO purchase_items (purchase_id, product_id, quantity, unit_cost, hsn_code, taxable_value, gst_amount, gst_rate) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        po.lastId,
        line.product.id,
        line.qty,
        line.unitCost,
        line.product.hsn_code || '',
        line.taxableValue,
        line.gstAmount,
        line.gstRate,
      );
    }
    return po;
  });

  const po = get(`${PO_SELECT} WHERE po.id = ?`, created.lastId);
  logActivity({
    action: 'created',
    entity: 'purchase',
    entityId: created.lastId,
    details: `Purchase order ${po.po_number} drafted for ${po.supplier_name ?? 'supplier'}`,
    tone: 'violet',
    actor,
  });
  res.status(201).json(po);
});

purchasesRouter.post('/:id/receive', (req, res) => {
  const id = num(req.params.id);
  const actor = actorOf(req);

  const received = tx(() => {
    const po = get('SELECT * FROM purchases WHERE id = ?', id);
    if (!po) notFound('Purchase order not found');
    if (po.status !== 'pending') bad(`Purchase order is ${po.status} and cannot be received`);

    const lines = all(
      `SELECT pi.*, p.name FROM purchase_items pi JOIN products p ON p.id = pi.product_id WHERE pi.purchase_id = ?`,
      id,
    );
    if (!lines.length) bad('Purchase order has no line items');
    const warehouseId = resolveWarehouseId(req.body?.warehouse_id ?? po.warehouse_id);

    for (const line of lines) {
      run(
        `INSERT INTO batches (batch_number, product_id, warehouse_id, quantity, cost_price, supplier_id, po_number, status, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
        `BATCH-${po.po_number}-${line.id}`,
        line.product_id,
        warehouseId,
        line.quantity,
        line.unit_cost,
        po.supplier_id,
        po.po_number,
        nowSql(),
      );
      applyStockDelta(line.product_id, warehouseId, line.quantity);
      run(
        `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor, created_at)
         VALUES (?, 'in', ?, 'Purchase order received', ?, ?, ?, ?)`,
        line.product_id,
        line.quantity,
        po.po_number,
        line.unit_cost,
        actor,
        nowSql(),
      );
    }
    const updated = run(
      "UPDATE purchases SET status = 'received', warehouse_id = ?, received_at = ? WHERE id = ? AND status = 'pending'",
      warehouseId,
      nowSql(),
      id,
    );
    if (!updated.changes) bad('Purchase order was already processed');
    return { po, lines };
  });

  logActivity({
    action: 'received',
    entity: 'purchase',
    entityId: id,
    details: `${received.po.po_number} received — ${received.lines.reduce((s, l) => s + l.quantity, 0)} units across ${received.lines.length} SKUs`,
    tone: 'emerald',
    actor,
  });

  res.json(get(`${PO_SELECT} WHERE po.id = ?`, id));
});

purchasesRouter.post('/:id/cancel', (req, res) => {
  const id = num(req.params.id);
  const po = get('SELECT * FROM purchases WHERE id = ?', id);
  if (!po) notFound('Purchase order not found');
  if (po.status !== 'pending') bad(`Purchase order is ${po.status} and cannot be cancelled`);
  const updated = run("UPDATE purchases SET status = 'cancelled' WHERE id = ? AND status = 'pending'", id);
  if (!updated.changes) bad('Purchase order was already processed');
  logActivity({ action: 'cancelled', entity: 'purchase', entityId: id, details: `${po.po_number} cancelled`, tone: 'rose', actor: actorOf(req) });
  res.json(get(`${PO_SELECT} WHERE po.id = ?`, id));
});

purchasesRouter.delete('/:id', (req, res) => {
  const id = num(req.params.id);
  const po = get('SELECT * FROM purchases WHERE id = ?', id);
  if (!po) notFound('Purchase order not found');
  if (po.status === 'received') bad('Received purchase orders cannot be deleted');
  run('DELETE FROM purchases WHERE id = ?', id);
  res.json({ ok: true });
});

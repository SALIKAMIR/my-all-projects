import { Router } from 'express';
import { all, get, run, tx } from '../../db.js';
import { logActivity } from '../../db.js';
import { bad, notFound, num, nowSql, round2, str } from '../../utils.js';
import { paginate, likeSearch, parseSort } from '../../lib/helpers.js';

export const warehouseRouter = Router();

/* ---------- list / CRUD ---------- */

warehouseRouter.get('/', (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  const q = str(req.query.q);
  const [sql, params] = q ? likeSearch(q, ['name', 'code', 'city']) : ['', []];
  const where = sql ? `WHERE ${sql}` : '';
  const total = get(`SELECT COUNT(*) AS c FROM warehouses ${where}`, ...params).c;
  const [sortCol, sortDir] = parseSort(str(req.query.sort), { name: 'name', code: 'code', value: 'stock_value' }, 'name');
  const items = all(
    `SELECT w.*,
      (SELECT COUNT(*) FROM product_warehouse pw WHERE pw.warehouse_id = w.id) AS product_count,
      (SELECT COALESCE(SUM(pw.stock), 0) FROM product_warehouse pw WHERE pw.warehouse_id = w.id) AS total_units,
      (SELECT COALESCE(SUM(pw.stock * p.cost_price), 0) FROM product_warehouse pw JOIN products p ON p.id = pw.product_id WHERE pw.warehouse_id = w.id) AS stock_value
     FROM warehouses w ${where}
     ORDER BY ${sortCol} ${sortDir}
     LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)), limit }  );
});

/* ---------- stock transfer between warehouses ---------- */

warehouseRouter.get('/transfers', (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  const status = str(req.query.status);
  const where = status ? 'WHERE st.status = ?' : '';
  const params = status ? [status] : [];
  const total = get(`SELECT COUNT(*) AS c FROM stock_transfers ${where}`, ...params).c;
  const items = all(
    `SELECT st.*,
      fw.name AS from_warehouse_name, fw.code AS from_warehouse_code,
      tw.name AS to_warehouse_name, tw.code AS to_warehouse_code,
      (SELECT COUNT(*) FROM stock_transfer_items sti WHERE sti.transfer_id = st.id) AS item_count,
      (SELECT COALESCE(SUM(sti.quantity), 0) FROM stock_transfer_items sti WHERE sti.transfer_id = st.id) AS total_qty
     FROM stock_transfers st
     LEFT JOIN warehouses fw ON fw.id = st.from_warehouse_id
     LEFT JOIN warehouses tw ON tw.id = st.to_warehouse_id
     ${where} ORDER BY st.created_at DESC LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  res.json({ items: items, total: total, page: page, pages: Math.max(1, Math.ceil(total / limit)), limit: limit });
});

warehouseRouter.get('/transfers/:id', (req, res) => {
  const id = num(req.params.id);
  const transfer = get(`SELECT st.*,
    fw.name AS from_warehouse_name, fw.code AS from_warehouse_code,
    tw.name AS to_warehouse_name, tw.code AS to_warehouse_code
   FROM stock_transfers st
   LEFT JOIN warehouses fw ON fw.id = st.from_warehouse_id
   LEFT JOIN warehouses tw ON tw.id = st.to_warehouse_id
   WHERE st.id = ?`, id);
  if (!transfer) notFound('Transfer not found');
  const items = all(
    `SELECT sti.*, p.name AS product_name, p.sku, p.emoji, p.cost_price,
      b.batch_number, b.exp_date, b.quantity AS batch_available
     FROM stock_transfer_items sti
     JOIN products p ON p.id = sti.product_id
     LEFT JOIN batches b ON b.id = sti.batch_id
     WHERE sti.transfer_id = ?
     ORDER BY p.name`,
    id,
  );
  const totalQty = items.reduce(function (s, i) { return s + Number(i.quantity); }, 0);
  res.json(Object.assign({}, transfer, { items: items, total_qty: totalQty }));
});

warehouseRouter.post('/transfers', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['from_warehouse_id', 'to_warehouse_id']);
  if (num(body.from_warehouse_id) === num(body.to_warehouse_id)) bad('From and to warehouses must be different');

  const lines = Array.isArray(body.items) ? body.items : [];
  if (!lines.length) bad('Add at least one transfer line');

  // validate and build
  const prepared = [];
  for (var i = 0; i < lines.length; i++) {
    const line = lines[i];
    const productId = num(line.product_id);
    const product = get('SELECT * FROM products WHERE id = ?', productId);
    if (!product) bad(`Product ${productId} not found`);
    const qty = Math.max(1, Math.trunc(num(line.quantity, 1)));
    const batchId = num(line.batch_id);
    var available = 0;
    if (batchId) {
      const batch = get('SELECT quantity FROM batches WHERE id = ? AND status = ?', batchId, 'active');
      if (!batch) bad(`Batch ${batchId} not available or closed`);
      available = batch.quantity;
    } else {
      const pw = get(`SELECT stock FROM product_warehouse WHERE product_id = ? AND warehouse_id = ?`, productId, num(body.from_warehouse_id));
      available = pw ? Number(pw.stock) : 0;
    }
    if (qty > available) bad(`Only ${available} units of ${product.name} available in source warehouse`);
    prepared.push({ product: product, qty: qty, batchId: batchId || null, unitCost: round2(num(line.unit_cost, product.cost_price)) });
  }

  // create transfer
  const nextId = (get('SELECT COALESCE(MAX(id), 0) AS m FROM stock_transfers').m || 0) + 5000;
  const transferNumber = 'TRF-' + nextId;
  const transfer = run(
    `INSERT INTO stock_transfers (transfer_number, from_warehouse_id, to_warehouse_id, notes) VALUES (?, ?, ?, ?)`,
    transferNumber,
    num(body.from_warehouse_id),
    num(body.to_warehouse_id),
    str(body.notes),
  );

  for (var j = 0; j < prepared.length; j++) {
    const line = prepared[j];
    run(
      `INSERT INTO stock_transfer_items (transfer_id, product_id, batch_id, quantity, unit_cost) VALUES (?, ?, ?, ?, ?)`,
      transfer.lastId,
      line.product.id,
      line.batchId,
      line.qty,
      line.unitCost,
    );
  }

  logActivity({ action: 'created', entity: 'stock_transfer', entityId: transfer.lastId, details: `Transfer ${transferNumber} created — ${prepared.length} lines from ${get('SELECT name FROM warehouses WHERE id = ?', num(body.from_warehouse_id)).name} to ${get('SELECT name FROM warehouses WHERE id = ?', num(body.to_warehouse_id)).name}`, tone: 'cyan' });

  res.status(201).json({
    id: transfer.lastId,
    transfer_number: transferNumber,
    from_warehouse_id: num(body.from_warehouse_id),
    to_warehouse_id: num(body.to_warehouse_id),
    status: 'pending',
    notes: str(body.notes),
    items: [],
    total_qty: 0,
  });
});

warehouseRouter.post('/transfers/:id/complete', (req, res) => {
  const id = num(req.params.id);
  const transfer = get('SELECT * FROM stock_transfers WHERE id = ?', id);
  if (!transfer) notFound('Transfer not found');
  if (transfer.status === 'completed') bad('Transfer already completed');
  if (transfer.status === 'cancelled') bad('Cancelled transfer cannot be completed');

  const items = all('SELECT * FROM stock_transfer_items WHERE transfer_id = ?', id);
  if (!items.length) bad('Transfer has no items');

  // complete the transfer
  for (var k = 0; k < items.length; k++) {
    const item = items[k];
    // deduct from source
    if (item.batch_id) {
      run(`UPDATE batches SET quantity = quantity - ?, updated_at = ? WHERE id = ?`, item.quantity, nowSql(), item.batch_id);
      const remaining = get('SELECT quantity FROM batches WHERE id = ?', item.batch_id);
      if (remaining && remaining.quantity <= 0) run(`UPDATE batches SET status = 'closed', updated_at = ? WHERE id = ?`, nowSql(), item.batch_id);
    } else {
      const pw = get(`SELECT id FROM product_warehouse WHERE product_id = ? AND warehouse_id = ?`, item.product_id, transfer.from_warehouse_id);
      if (pw) run(`UPDATE product_warehouse SET stock = stock - ?, updated_at = ? WHERE id = ?`, item.quantity, nowSql(), pw.id);
    }
    // add to destination
    if (item.batch_id) {
      const srcBatch = get('SELECT * FROM batches WHERE id = ?', item.batch_id);
      if (srcBatch) {
        const destBatch = get(`SELECT id FROM batches WHERE product_id = ? AND warehouse_id = ? AND batch_number = ?`, item.product_id, transfer.to_warehouse_id, srcBatch.batch_number);
        if (destBatch) {
          run(`UPDATE batches SET quantity = quantity + ?, updated_at = ? WHERE id = ?`, item.quantity, nowSql(), destBatch.id);
        } else {
          run(`INSERT INTO batches (batch_number, product_id, warehouse_id, quantity, mfg_date, exp_date, cost_price, supplier_id, po_number, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
            srcBatch.batch_number, item.product_id, transfer.to_warehouse_id, item.quantity, srcBatch.mfg_date, srcBatch.exp_date, item.unit_cost, srcBatch.supplier_id, srcBatch.po_number);
        }
      }
    } else {
      const pw = get(`SELECT id FROM product_warehouse WHERE product_id = ? AND warehouse_id = ?`, item.product_id, transfer.to_warehouse_id);
      if (pw) {
        run(`UPDATE product_warehouse SET stock = stock + ?, updated_at = ? WHERE id = ?`, item.quantity, nowSql(), pw.id);
      } else {
        run(`INSERT INTO product_warehouse (product_id, warehouse_id, stock, location_bin, updated_at) VALUES (?, ?, ?, ?, ?)`, item.product_id, transfer.to_warehouse_id, item.quantity, '', nowSql());
      }
    }
  }

  run(`UPDATE stock_transfers SET status = 'completed', completed_at = ? WHERE id = ?`, nowSql(), id);

  logActivity({ action: 'completed', entity: 'stock_transfer', entityId: id, details: `Transfer ${transfer.transfer_number} completed — ${items.length} lines moved`, tone: 'emerald' });

  res.json(get(`SELECT st.*,
    fw.name AS from_warehouse_name, fw.code AS from_warehouse_code,
    tw.name AS to_warehouse_name, tw.code AS to_warehouse_code
   FROM stock_transfers st
   LEFT JOIN warehouses fw ON fw.id = st.from_warehouse_id
   LEFT JOIN warehouses tw ON tw.id = st.to_warehouse_id
   WHERE st.id = ?`, id));
});

warehouseRouter.post('/transfers/:id/cancel', (req, res) => {
  const id = num(req.params.id);
  const transfer = get('SELECT * FROM stock_transfers WHERE id = ?', id);
  if (!transfer) notFound('Transfer not found');
  if (transfer.status === 'completed') bad('Completed transfer cannot be cancelled');
  run(`UPDATE stock_transfers SET status = 'cancelled' WHERE id = ?`, id);
  logActivity({ action: 'cancelled', entity: 'stock_transfer', entityId: id, details: `Transfer ${transfer.transfer_number} cancelled`, tone: 'rose' });
  res.json(get(`SELECT st.*,
    fw.name AS from_warehouse_name, fw.code AS from_warehouse_code,
    tw.name AS to_warehouse_name, tw.code AS to_warehouse_code
   FROM stock_transfers st
   LEFT JOIN warehouses fw ON fw.id = st.from_warehouse_id
   LEFT JOIN warehouses tw ON tw.id = st.to_warehouse_id
   WHERE st.id = ?`, id));
});

warehouseRouter.get('/:id', (req, res) => {
  const wh = get(`SELECT * FROM warehouses WHERE id = ?`, num(req.params.id));
  if (!wh) notFound('Warehouse not found');
  const products = all(
    `SELECT pw.id, pw.product_id, p.name, p.sku, p.emoji, p.cost_price, p.sell_price,
      pw.stock, pw.reorder_level, pw.location_bin, pw.updated_at
     FROM product_warehouse pw
     JOIN products p ON p.id = pw.product_id
     WHERE pw.warehouse_id = ?
     ORDER BY p.name`,
    wh.id,
  ).map(function (r) {
    return Object.assign({}, r, { value: round2(r.stock * r.cost_price) });
  });
  const totalUnits = products.reduce(function (s, p) { return s + p.stock; }, 0);
  const totalValue = round2(products.reduce(function (s, p) { return s + p.value; }, 0));
  res.json(Object.assign({}, wh, { products: products, total_units: totalUnits, stock_value: totalValue }));
});

warehouseRouter.post('/', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['name', 'code']);
  const existing = get('SELECT id FROM warehouses WHERE code = ?', str(body.code).toUpperCase());
  if (existing) bad(`Warehouse code ${body.code} already exists`);
  const result = run(
    `INSERT INTO warehouses (name, code, address, city, state, pincode, gstin, contact_name, phone, email)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    str(body.name),
    str(body.code).toUpperCase(),
    str(body.address),
    str(body.city),
    str(body.state),
    str(body.pincode),
    str(body.gstin),
    str(body.contact_name),
    str(body.phone),
    str(body.email),
  );
  logActivity({ action: 'created', entity: 'warehouse', entityId: result.lastId, details: `Warehouse "${body.name}" (${body.code}) created`, tone: 'violet' });
  res.status(201).json(get(`SELECT * FROM warehouses WHERE id = ?`, result.lastId));
});

warehouseRouter.put('/:id', (req, res) => {
  const id = num(req.params.id);
  const current = get('SELECT * FROM warehouses WHERE id = ?', id);
  if (!current) notFound('Warehouse not found');
  const body = req.body || {};
  run(
    `UPDATE warehouses SET name = ?, address = ?, city = ?, state = ?, pincode = ?, gstin = ?, contact_name = ?, phone = ?, email = ?, is_active = ? WHERE id = ?`,
    str(body.name, current.name),
    str(body.address, current.address),
    str(body.city, current.city),
    str(body.state, current.state),
    str(body.pincode, current.pincode),
    str(body.gstin, current.gstin),
    str(body.contact_name, current.contact_name),
    str(body.phone, current.phone),
    str(body.email, current.email),
    num(body.is_active, current.is_active),
    id,
  );
  logActivity({ action: 'updated', entity: 'warehouse', entityId: id, details: `Warehouse "${str(body.name, current.name)}" updated`, tone: 'blue' });
  res.json(get(`SELECT * FROM warehouses WHERE id = ?`, id));
});

warehouseRouter.delete('/:id', (req, res) => {
  const id = num(req.params.id);
  const wh = get('SELECT * FROM warehouses WHERE id = ?', id);
  if (!wh) notFound('Warehouse not found');
  const used = get(`SELECT COUNT(*) AS c FROM product_warehouse WHERE warehouse_id = ?`, id).c;
  if (used > 0) bad(`Cannot delete warehouse with ${used} product-stock records. Move them first.`);
  run('DELETE FROM warehouses WHERE id = ?', id);
  logActivity({ action: 'deleted', entity: 'warehouse', entityId: id, details: `Warehouse "${wh.name}" deleted`, tone: 'rose' });
  res.json({ ok: true });
});

/* ---------- product stock per warehouse ---------- */

warehouseRouter.get('/:id/products', (req, res) => {
  const id = num(req.params.id);
  const wh = get('SELECT * FROM warehouses WHERE id = ?', id);
  if (!wh) notFound('Warehouse not found');
  const products = all(
    `SELECT pw.id, pw.product_id, p.name, p.sku, p.emoji, p.cost_price, p.sell_price, p.gst_rate,
      pw.stock, pw.reorder_level, pw.location_bin, pw.updated_at,
      b.id AS batch_id, b.batch_number, b.exp_date, b.quantity AS batch_qty, b.cost_price AS batch_cost
     FROM product_warehouse pw
     JOIN products p ON p.id = pw.product_id
     LEFT JOIN batches b ON b.product_id = p.id AND b.warehouse_id = pw.warehouse_id AND b.status = 'active'
     WHERE pw.warehouse_id = ?
     ORDER BY p.name`,
    id,
  );
  const totalUnits = products.reduce(function (s, p) { return s + Math.max(0, Number(p.stock)); }, 0);
  const totalValue = round2(products.reduce(function (s, p) { return s + Math.max(0, Number(p.stock)) * (Number(p.cost_price) || 0); }, 0));
  res.json({ warehouse: wh, products: products, total_units: totalUnits, total_value: totalValue, items: products });
});


/* ---------- Warehouse Location Hierarchy (Zone / Aisle / Rack / Shelf / Bin) ---------- */

warehouseRouter.get('/:id/locations', (req, res) => {
  const whId = num(req.params.id);
  const items = all(
    `SELECT * FROM warehouse_locations WHERE warehouse_id = ? ORDER BY zone, aisle, rack, shelf, bin`,
    whId
  );
  res.json({ items });
});

warehouseRouter.post('/:id/locations', (req, res) => {
  const whId = num(req.params.id);
  const b = req.body || {};
  const zone = str(b.zone, 'Main');
  const aisle = str(b.aisle, 'A');
  const rack = str(b.rack, '01');
  const shelf = str(b.shelf, '1');
  const bin = str(b.bin, '01');
  const barcode = str(b.barcode, `${zone}-${aisle}-${rack}-${bin}`);
  const capacity = num(b.capacity, 100);

  const existing = get(
    `SELECT id FROM warehouse_locations WHERE warehouse_id = ? AND zone = ? AND aisle = ? AND rack = ? AND shelf = ? AND bin = ?`,
    whId, zone, aisle, rack, shelf, bin
  );
  if (existing) bad('Location bin already exists in this warehouse');

  const resIns = run(
    `INSERT INTO warehouse_locations (warehouse_id, zone, aisle, rack, shelf, bin, barcode, capacity, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    whId, zone, aisle, rack, shelf, bin, barcode, capacity
  );
  res.status(201).json(get('SELECT * FROM warehouse_locations WHERE id = ?', resIns.lastId));
});

/* ---------- Stock Reconciliation / Cycle Counting Workflows ---------- */

warehouseRouter.get('/reconciliation/sessions', (req, res) => {
  const whId = num(req.query.warehouse_id);
  const where = whId ? 'WHERE r.warehouse_id = ?' : '';
  const params = whId ? [whId] : [];
  const items = all(
    `SELECT r.*, w.name AS warehouse_name, w.code AS warehouse_code
     FROM stock_reconciliations r
     JOIN warehouses w ON w.id = r.warehouse_id
     ${where}
     ORDER BY r.created_at DESC`,
    ...params
  );
  res.json({ items });
});

warehouseRouter.post('/reconciliation/sessions', (req, res) => {
  const b = req.body || {};
  requireFields(b, ['warehouse_id']);
  const whId = num(b.warehouse_id);
  const code = str(b.session_code, `REC-${Date.now().toString(36).toUpperCase()}`);
  const notes = str(b.notes, 'Periodic inventory physical count');
  const auditor = str(b.conducted_by, 'Operations Auditor');

  const session = tx(() => {
    const sRes = run(
      `INSERT INTO stock_reconciliations (session_code, warehouse_id, status, notes, conducted_by, started_at)
       VALUES (?, ?, 'in_progress', ?, ?, datetime('now'))`,
      code, whId, notes, auditor
    );
    const sid = sRes.lastId;

    // Snapshot existing products in this warehouse
    const products = all(
      `SELECT p.id, COALESCE(pw.stock, p.stock) AS current_stock, p.cost_price
       FROM products p
       LEFT JOIN product_warehouse pw ON pw.product_id = p.id AND pw.warehouse_id = ?
       WHERE p.status = 'active'`,
      whId
    );

    let totalDiscrepant = 0;
    let totalVarCost = 0;
    for (const prod of products) {
      run(
        `INSERT INTO stock_reconciliation_items
          (reconciliation_id, product_id, expected_qty, counted_qty, variance_qty, unit_cost, variance_cost)
         VALUES (?, ?, ?, ?, 0, ?, 0)`,
        sid, prod.id, prod.current_stock, prod.current_stock, prod.cost_price
      );
    }

    run(
      `UPDATE stock_reconciliations SET total_items = ? WHERE id = ?`,
      products.length, sid
    );

    logActivity({
      action: 'created',
      entity: 'reconciliation',
      entityId: sid,
      details: `Started stock reconciliation session ${code}`,
      tone: 'violet'
    });

    return get('SELECT * FROM stock_reconciliations WHERE id = ?', sid);
  });

  res.status(201).json(session);
});

warehouseRouter.get('/reconciliation/sessions/:id', (req, res) => {
  const sid = num(req.params.id);
  const session = get(
    `SELECT r.*, w.name AS warehouse_name, w.code AS warehouse_code
     FROM stock_reconciliations r
     JOIN warehouses w ON w.id = r.warehouse_id
     WHERE r.id = ?`,
    sid
  );
  if (!session) notFound('Reconciliation session not found');

  const items = all(
    `SELECT ri.*, p.name AS product_name, p.sku, p.unit, p.emoji
     FROM stock_reconciliation_items ri
     JOIN products p ON p.id = ri.product_id
     WHERE ri.reconciliation_id = ?
     ORDER BY p.name ASC`,
    sid
  );

  res.json({ session, items });
});

warehouseRouter.put('/reconciliation/items/:itemId', (req, res) => {
  const itemId = num(req.params.itemId);
  const b = req.body || {};
  const countedQty = Math.max(0, num(b.counted_qty));
  const reasonCode = str(b.reason_code, 'count_update');
  const notes = str(b.notes, '');

  const item = get('SELECT * FROM stock_reconciliation_items WHERE id = ?', itemId);
  if (!item) notFound('Reconciliation line item not found');

  const varianceQty = countedQty - item.expected_qty;
  const varianceCost = round2(varianceQty * item.unit_cost);

  run(
    `UPDATE stock_reconciliation_items
     SET counted_qty = ?, variance_qty = ?, variance_cost = ?, reason_code = ?, notes = ?
     WHERE id = ?`,
    countedQty, varianceQty, varianceCost, reasonCode, notes, itemId
  );

  // Recalculate summary on session
  const summary = get(
    `SELECT COUNT(CASE WHEN variance_qty <> 0 THEN 1 END) AS disc_count,
            COALESCE(SUM(variance_cost), 0) AS var_cost
     FROM stock_reconciliation_items WHERE reconciliation_id = ?`,
    item.reconciliation_id
  );

  run(
    `UPDATE stock_reconciliations
     SET total_discrepant_items = ?, total_variance_cost = ?
     WHERE id = ?`,
    summary.disc_count, summary.var_cost, item.reconciliation_id
  );

  res.json({ ok: true, item: get('SELECT * FROM stock_reconciliation_items WHERE id = ?', itemId) });
});

warehouseRouter.post('/reconciliation/sessions/:id/commit', (req, res) => {
  const sid = num(req.params.id);
  const session = get('SELECT * FROM stock_reconciliations WHERE id = ?', sid);
  if (!session) notFound('Session not found');
  if (session.status === 'approved') bad('Session is already approved and committed');

  tx(() => {
    const items = all(
      'SELECT * FROM stock_reconciliation_items WHERE reconciliation_id = ? AND variance_qty <> 0',
      sid
    );

    for (const it of items) {
      if (it.is_adjusted) continue;
      // Record adjustment movement
      run(
        `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor)
         VALUES (?, 'adjustment', ?, ?, ?, ?, 'auditor')`,
        it.product_id,
        it.variance_qty,
        `Reconciliation: ${session.session_code} (${it.reason_code || 'variance correction'})`,
        session.session_code,
        it.unit_cost
      );

      // Adjust warehouse stock and global product stock
      run(
        `UPDATE product_warehouse SET stock = stock + ? WHERE product_id = ? AND warehouse_id = ?`,
        it.variance_qty, it.product_id, session.warehouse_id
      );
      run(
        `UPDATE products SET stock = stock + ? WHERE id = ?`,
        it.variance_qty, it.product_id
      );

      run('UPDATE stock_reconciliation_items SET is_adjusted = 1 WHERE id = ?', it.id);
    }

    run(
      `UPDATE stock_reconciliations
       SET status = 'approved', approved_by = 'Head of Operations', completed_at = datetime('now')
       WHERE id = ?`,
      sid
    );

    logActivity({
      action: 'reconciled',
      entity: 'warehouse',
      entityId: session.warehouse_id,
      details: `Committed reconciliation audit ${session.session_code} with ${items.length} adjustments`,
      tone: 'emerald'
    });
  });

  res.json({ ok: true, message: `Reconciliation ${session.session_code} successfully committed to ledger.` });
});

/* ---------- helpers ---------- */

function requireFields(body, fields) {
  for (var i = 0; i < fields.length; i++) {
    if (str(body[fields[i]]) === '') bad('Field "' + fields[i] + '" is required');
  }
}

import { Router } from 'express';
import { all, get, run } from '../../db.js';
import { logActivity } from '../../db.js';
import { bad, notFound, num, nowSql, round2, str } from '../../utils.js';
import { paginate, likeSearch, parseSort } from '../../lib/helpers.js';

export const returnRouter = Router();

const RETURN_SELECT = `
  SELECT r.*,
    c.name AS customer_name, c.gstin AS customer_gstin, c.customer_type,
    s.order_number, s.payment_method, s.subtotal, s.gst_total, s.tcs_total, s.tds_total,
    (SELECT COUNT(*) FROM return_items ri WHERE ri.return_id = r.id) AS item_count,
    (SELECT COALESCE(SUM(ri.amount), 0) FROM return_items ri WHERE ri.return_id = r.id) AS total_amount
  FROM returns r
  LEFT JOIN customers c ON c.id = r.customer_id
  LEFT JOIN sales s ON s.id = r.sale_id
`;

const ITEM_SELECT = `
  SELECT ri.*, p.name, p.sku, p.emoji, p.hsn_code, p.cost_price
  FROM return_items ri
  JOIN products p ON p.id = ri.product_id
  WHERE ri.return_id = ?
`;

/* ---------- list / CRUD ---------- */

returnRouter.get('/', (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  const q = str(req.query.q);
  const status = str(req.query.status);
  const customerId = num(req.query.customer_id);
  const saleId = num(req.query.sale_id);

  var whereClauses = ['1=1'];
  var params = [];
  if (q) {
    var lResult = likeSearch(q, ['r.return_number', 'r.customer_name', 's.order_number']);
    whereClauses.push('(' + lResult[0] + ')');
    params.push.apply(params, lResult[1]);
  }
  if (status) { whereClauses.push('r.status = ?'); params.push(status); }
  if (customerId) { whereClauses.push('r.customer_id = ?'); params.push(customerId); }
  if (saleId) { whereClauses.push('r.sale_id = ?'); params.push(saleId); }

  const whereSql = 'WHERE ' + whereClauses.join(' AND ');
  const totalSql = 'SELECT COUNT(*) AS c FROM returns r ' + whereSql;
  const total = get(totalSql, ...params).c;
  const [sortCol, sortDir] = parseSort(str(req.query.sort), { date: 'r.created_at', amount: 'total_amount', num: 'r.return_number', created: 'r.created_at' }, 'created', 'DESC');
  const items = all(
    `${RETURN_SELECT} ${whereSql} ORDER BY ${sortCol} ${sortDir} LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  const summaryRow = get("SELECT (SELECT COUNT(*) FROM returns WHERE status = 'requested') AS requested, (SELECT COUNT(*) FROM returns WHERE status = 'approved') AS approved, (SELECT COUNT(*) FROM returns WHERE status = 'processed') AS processed, (SELECT COUNT(*) FROM returns WHERE status = 'cancelled') AS cancelled, COUNT(*) AS total FROM returns");
  const summary = summaryRow ? {
    requested: Number(summaryRow.requested) || 0,
    approved: Number(summaryRow.approved) || 0,
    processed: Number(summaryRow.processed) || 0,
    cancelled: Number(summaryRow.cancelled) || 0,
    total: Number(summaryRow.total) || 0,
  } : { requested: 0, approved: 0, processed: 0, cancelled: 0, total: 0 };
  res.json({ items: items, total: total, page: page, pages: Math.max(1, Math.ceil(total / limit)), limit: limit, summary: summary });
});

/* ---------- debit notes ---------- */

returnRouter.get('/debit-notes', (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  const q = str(req.query.q);
  const status = str(req.query.status);

  var whereClauses = ['1=1'];
  var params = [];
  if (q) {
    var lResult = likeSearch(q, ['dn_number', 'reason']);
    whereClauses.push('(' + lResult[0] + ')');
    params.push.apply(params, lResult[1]);
  }
  if (status) { whereClauses.push('status = ?'); params.push(status); }
  const whereSql = 'WHERE ' + whereClauses.join(' AND ');
  const total = get(`SELECT COUNT(*) AS c FROM debit_notes ${whereSql}`, ...params).c;
  const items = all(
    `SELECT dn.*, c.name AS customer_name, c.gstin AS customer_gstin,
      r.return_number, r.reason AS return_reason
     FROM debit_notes dn
     LEFT JOIN customers c ON c.id = dn.customer_id
     LEFT JOIN returns r ON r.id = dn.return_id
     ${whereSql}
     ORDER BY dn.created_at DESC
     LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  const dnSummaryRow = get("SELECT COALESCE(SUM(CASE WHEN status = 'issued' THEN amount ELSE 0 END), 0) AS issued_total, COALESCE(SUM(CASE WHEN status = 'adjusted' THEN amount ELSE 0 END), 0) AS adjusted_total, COALESCE(SUM(CASE WHEN status = 'voided' THEN amount ELSE 0 END), 0) AS voided_total, COUNT(*) AS total FROM debit_notes");
  const summary = dnSummaryRow ? {
    issued_total: round2(Number(dnSummaryRow.issued_total) || 0),
    adjusted_total: round2(Number(dnSummaryRow.adjusted_total) || 0),
    voided_total: round2(Number(dnSummaryRow.voided_total) || 0),
    total: Number(dnSummaryRow.total) || 0,
  } : { issued_total: 0, adjusted_total: 0, voided_total: 0, total: 0 };
  res.json({ items: items, total: total, page: page, pages: Math.max(1, Math.ceil(total / limit)), limit: limit, summary: summary });
});

returnRouter.get('/:id', (req, res) => {
  const ret = get(`${RETURN_SELECT} WHERE r.id = ?`, num(req.params.id));
  if (!ret) notFound('Return not found');
  const items = all(ITEM_SELECT, ret.id);
  res.json(Object.assign({}, ret, { items: items }));
});

returnRouter.post('/', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['sale_id']);

  const sale = get('SELECT * FROM sales WHERE id = ?', num(body.sale_id));
  if (!sale) notFound('Sale not found');

  const lines = Array.isArray(body.items) ? body.items : [];
  if (!lines.length) bad('Add at least one return line');

  // validate each line
  const prepared = [];
  for (var i = 0; i < lines.length; i++) {
    const line = lines[i];
    const productId = num(line.product_id);
    const product = get('SELECT * FROM products WHERE id = ?', productId);
    if (!product) bad(`Product ${productId} not found`);
    const saleItem = get('SELECT SUM(quantity) AS qty FROM sale_items WHERE sale_id = ? AND product_id = ?', num(body.sale_id), productId);
    const soldQty = saleItem ? Number(saleItem.qty) : 0;
    const alreadyReturned = all(`SELECT SUM(quantity) AS qty FROM return_items WHERE return_id IN (SELECT id FROM returns WHERE sale_id = ? AND status NOT IN ('cancelled')) AND product_id = ?`, num(body.sale_id), productId);
    const returnedQty = alreadyReturned.reduce(function (s, r) { return s + Number(r.qty); }, 0);
    const available = soldQty - returnedQty;
    const qty = Math.max(1, Math.trunc(num(line.quantity, 1)));
    if (soldQty > 0 && qty > available) bad(`Only ${available} units of ${product.name} can be returned (sold ${soldQty}, already returned ${returnedQty})`);
    prepared.push({ product: product, qty: qty, line: line });
  }

  const nextId = (get('SELECT COALESCE(MAX(id), 0) AS m FROM returns').m || 0) + 3000;
  const returnNumber = 'RTN-' + nextId;

  var totalAmount = 0;
  const result = run(
    `INSERT INTO returns (return_number, sale_id, customer_id, customer_name, reason, status, return_date, notes)
     VALUES (?, ?, ?, ?, ?, 'requested', ?, ?)`,
    returnNumber,
    num(body.sale_id),
    num(body.customer_id) || null,
    str(body.customer_name) || sale.customer_name,
    str(body.reason),
    str(body.return_date) || nowSql().slice(0, 10),
    str(body.notes),
  );

  for (var j = 0; j < prepared.length; j++) {
    const item = prepared[j];
    const unitPrice = round2(num(item.line.unit_price, item.product.sell_price));
    const taxableValue = round2(unitPrice * item.qty);
    const gstAmount = round2((taxableValue * num(item.product.gst_rate, 5)) / 100);
    const tcsAmount = round2((taxableValue + gstAmount) * num(sale.tcs_rate || 0.1) / 100);
    const tdsAmount = round2(num(item.line.tds_amount, 0));
    const amount = round2(taxableValue + gstAmount + tcsAmount + tdsAmount);
    totalAmount += amount;

    run(
      `INSERT INTO return_items (return_id, product_id, quantity, unit_price, taxable_value, gst_amount, tcs_amount, tds_amount, amount, restocked, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      result.lastId,
      item.product.id,
      item.qty,
      unitPrice,
      taxableValue,
      gstAmount,
      tcsAmount,
      tdsAmount,
      amount,
      str(item.line.notes),
    );
  }

  logActivity({ action: 'return_requested', entity: 'return', entityId: result.lastId, details: `Return ${returnNumber} requested for ${sale.order_number} — ₹${round2(totalAmount).toLocaleString('en-IN')}`, tone: 'amber' });

  const ret = get(`${RETURN_SELECT} WHERE r.id = ?`, result.lastId);
  res.status(201).json(Object.assign({}, ret, { items: [], total_amount: round2(totalAmount) }));
});

/* ---------- approve / process return ---------- */

returnRouter.post('/:id/approve', (req, res) => {
  const id = num(req.params.id);
  const ret = get(`${RETURN_SELECT} WHERE r.id = ?`, id);
  if (!ret) notFound('Return not found');
  if (ret.status !== 'requested') bad('Return is not in requested state');

  const items = all(ITEM_SELECT, id);
  if (!items.length) bad('Return has no items');

  run(`UPDATE returns SET status = 'approved', processed_at = ? WHERE id = ?`, nowSql(), id);
  // restock products
  for (var k = 0; k < items.length; k++) {
    const item = items[k];
    run(`UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?`, item.quantity, nowSql(), item.product_id);
    const pw = get(`SELECT id FROM product_warehouse WHERE product_id = ?`, item.product_id);
    if (pw) run(`UPDATE product_warehouse SET stock = stock + ?, updated_at = ? WHERE id = ?`, item.quantity, nowSql(), pw.id);
  }

  logActivity({ action: 'return_approved', entity: 'return', entityId: id, details: `Return ${ret.return_number} approved — ${items.length} items restocked, ₹${num(ret.total_amount).toLocaleString('en-IN')}`, tone: 'emerald' });

  res.json(get(`${RETURN_SELECT} WHERE r.id = ?`, id));
});

returnRouter.post('/:id/process', (req, res) => {
  const id = num(req.params.id);
  const ret = get(`${RETURN_SELECT} WHERE r.id = ?`, id);
  if (!ret) notFound('Return not found');
  if (ret.status !== 'approved') bad('Return must be approved before processing');

  const items = all(ITEM_SELECT, id);
  const dnAmount = round2(num(ret.total_amount));
  if (dnAmount > 0) {
    const nextDnId = (get('SELECT COALESCE(MAX(id), 0) AS m FROM debit_notes').m || 0) + 7000;
    const dnNumber = 'DN-' + nextDnId;
    run(
      `INSERT INTO debit_notes (dn_number, return_id, customer_id, reason, amount, issue_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      dnNumber,
      id,
      ret.customer_id,
      str(ret.reason) || 'Debit note for sales return',
      dnAmount,
      nowSql().slice(0, 10),
      str(ret.notes),
    );
  }

  run(`UPDATE returns SET status = 'processed', processed_at = ? WHERE id = ?`, nowSql(), id);

  logActivity({ action: 'return_processed', entity: 'return', entityId: id, details: `Return ${ret.return_number} processed — debit note issued`, tone: 'cyan' });

  res.json(get(`${RETURN_SELECT} WHERE r.id = ?`, id));
});

returnRouter.post('/:id/cancel', (req, res) => {
  const id = num(req.params.id);
  const ret = get(`${RETURN_SELECT} WHERE r.id = ?`, id);
  if (!ret) notFound('Return not found');
  if (ret.status === 'processed') bad('Processed returns cannot be cancelled');

  run(`UPDATE returns SET status = 'cancelled' WHERE id = ?`, id);
  logActivity({ action: 'return_cancelled', entity: 'return', entityId: id, details: `Return ${ret.return_number} cancelled`, tone: 'rose' });
  res.json(get(`${RETURN_SELECT} WHERE r.id = ?`, id));
});

returnRouter.post('/debit-notes/:id/adjust', (req, res) => {
  const id = num(req.params.id);
  const dn = get('SELECT * FROM debit_notes WHERE id = ?', id);
  if (!dn) notFound('Debit note not found');
  if (dn.status !== 'issued') bad('Only issued debit notes can be adjusted');
  const body = req.body || {};
  requireFields(body, ['amount']);
  const newAmount = round2(num(body.amount));
  if (newAmount <= 0) bad('Amount must be greater than zero');
  run(`UPDATE debit_notes SET amount = ?, status = 'adjusted', notes = ? WHERE id = ?`, newAmount, str(body.notes, dn.notes), id);
  logActivity({ action: 'debit_note_adjusted', entity: 'debit_note', entityId: id, details: `Debit note ${dn.dn_number} adjusted to ₹${newAmount.toLocaleString('en-IN')}`, tone: 'amber' });
  res.json(get('SELECT * FROM debit_notes WHERE id = ?', id));
});

returnRouter.post('/debit-notes/:id/void', (req, res) => {
  const id = num(req.params.id);
  const dn = get('SELECT * FROM debit_notes WHERE id = ?', id);
  if (!dn) notFound('Debit note not found');
  run(`UPDATE debit_notes SET status = 'voided' WHERE id = ?`, id);
  logActivity({ action: 'debit_note_voided', entity: 'debit_note', entityId: id, details: `Debit note ${dn.dn_number} voided`, tone: 'rose' });
  res.json(get('SELECT * FROM debit_notes WHERE id = ?', id));
});

/* ---------- helpers ---------- */

function requireFields(body, fields) {
  for (var i = 0; i < fields.length; i++) {
    if (str(body[fields[i]]) === '') bad('Field "' + fields[i] + '" is required');
  }
}

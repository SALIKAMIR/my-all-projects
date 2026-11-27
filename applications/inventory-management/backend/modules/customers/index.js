import { Router } from 'express';
import { all, get, run } from '../../db.js';
import { logActivity } from '../../db.js';
import { bad, notFound, num, nowSql, round2, str } from '../../utils.js';
import { paginate, likeSearch, parseSort } from '../../lib/helpers.js';

export const customerRouter = Router();

/* ---------- list / CRUD ---------- */

customerRouter.get('/', (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  const q = str(req.query.q);
  const type = str(req.query.type);
  const params = [];
  var sql = '';
  if (q) {
    var lResult = likeSearch(q, ['name', 'gstin', 'phone', 'email']);
    sql = lResult[0];
    params.push.apply(params, lResult[1]);
  }
  var where = 'is_active = 1';
  if (sql) where += ' AND (' + sql + ')';
  if (type) { where += ' AND customer_type = ?'; params.push(type); }
  const total = get('SELECT COUNT(*) AS c FROM customers WHERE ' + where, ...params).c;
  const [sortCol, sortDir] = parseSort(str(req.query.sort), { name: 'name', outstanding: 'outstanding', created: 'created_at' }, 'name');
  const items = all(
    `SELECT c.*,
      (SELECT COUNT(*) FROM customer_invoices ci WHERE ci.customer_id = c.id) AS invoice_count,
      (SELECT COALESCE(SUM(ci.amount_due), 0) FROM customer_invoices ci WHERE ci.customer_id = c.id AND ci.status NOT IN ('paid','cancelled')) AS outstanding
     FROM customers c
     WHERE ${where}
     ORDER BY ${sortCol} ${sortDir}
     LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  res.json({ items: items, total: total, page: page, pages: Math.max(1, Math.ceil(total / limit)), limit: limit });
});

customerRouter.get('/:id', (req, res) => {
  const customer = get('SELECT * FROM customers WHERE id = ?', num(req.params.id));
  if (!customer) notFound('Customer not found');
  const invoices = all(
    `SELECT ci.* FROM customer_invoices ci WHERE ci.customer_id = ? ORDER BY ci.created_at DESC LIMIT 50`,
    customer.id,
  );
  const payments = all(
    `SELECT cp.* FROM customer_payments cp WHERE cp.customer_id = ? ORDER BY cp.recorded_at DESC LIMIT 20`,
    customer.id,
  );
  var openInvoices = invoices.filter(function (i) { return i.status !== 'paid' && i.status !== 'cancelled'; });
  res.json(Object.assign({}, customer, {
    invoice_count: invoices.length,
    outstanding: round2(openInvoices.reduce(function (s, i) { return s + Number(i.amount_due); }, 0)),
    invoices: invoices,
    payments: payments,
    open_invoices: openInvoices.length,
  }));
});

customerRouter.post('/', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['name']);
  const existing = get("SELECT id FROM customers WHERE gstin = ? AND gstin <> ''", str(body.gstin).toUpperCase());
  if (existing && str(body.gstin).trim()) bad(`Customer with GSTIN ${body.gstin} already exists`);
  const result = run(
    `INSERT INTO customers (name, email, phone, gstin, address, state, city, pincode, customer_type, credit_limit, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    str(body.name),
    str(body.email),
    str(body.phone),
    str(body.gstin).toUpperCase(),
    str(body.address),
    str(body.state),
    str(body.city),
    str(body.pincode),
    str(body.customer_type, 'individual'),
    round2(num(body.credit_limit, 0)),
    str(body.notes),
  );
  logActivity({ action: 'created', entity: 'customer', entityId: result.lastId, details: `Customer "${body.name}" added`, tone: 'violet' });
  res.status(201).json(get('SELECT * FROM customers WHERE id = ?', result.lastId));
});

customerRouter.put('/:id', (req, res) => {
  const id = num(req.params.id);
  const current = get('SELECT * FROM customers WHERE id = ?', id);
  if (!current) notFound('Customer not found');
  const body = req.body || {};
  run(
    `UPDATE customers SET name = ?, email = ?, phone = ?, gstin = ?, address = ?, state = ?, city = ?, pincode = ?, customer_type = ?, credit_limit = ?, notes = ?, is_active = ? WHERE id = ?`,
    str(body.name, current.name),
    str(body.email, current.email),
    str(body.phone, current.phone),
    str(body.gstin, current.gstin).toUpperCase(),
    str(body.address, current.address),
    str(body.state, current.state),
    str(body.city, current.city),
    str(body.pincode, current.pincode),
    str(body.customer_type, current.customer_type),
    round2(num(body.credit_limit, current.credit_limit)),
    str(body.notes, current.notes),
    num(body.is_active, current.is_active),
    id,
  );
  logActivity({ action: 'updated', entity: 'customer', entityId: id, details: `Customer "${str(body.name, current.name)}" updated`, tone: 'blue' });
  res.json(get('SELECT * FROM customers WHERE id = ?', id));
});

customerRouter.delete('/:id', (req, res) => {
  const id = num(req.params.id);
  const customer = get('SELECT * FROM customers WHERE id = ?', id);
  if (!customer) notFound('Customer not found');
  const hasInvoices = get(`SELECT COUNT(*) AS c FROM customer_invoices WHERE customer_id = ? AND status NOT IN ('paid','cancelled')`, id).c;
  if (hasInvoices > 0) bad(`Cannot delete customer with ${hasInvoices} open invoices. Close them first.`);
  run('DELETE FROM customers WHERE id = ?', id);
  logActivity({ action: 'deleted', entity: 'customer', entityId: id, details: `Customer "${customer.name}" deleted`, tone: 'rose' });
  res.json({ ok: true });
});

/* ---------- invoices ---------- */

customerRouter.get('/:id/invoices', (req, res) => {
  const customerId = num(req.params.id);
  const customer = get('SELECT * FROM customers WHERE id = ?', customerId);
  if (!customer) notFound('Customer not found');
  const { page, limit, offset } = paginate(req.query);
  const status = str(req.query.status);
  var params = [];
  var whereClauses = ['ci.customer_id = ?'];
  params.push(customerId);
  if (status) { whereClauses.push('ci.status = ?'); params.push(status); }
  const whereSql = 'WHERE ' + whereClauses.join(' AND ');
  const total = get(`SELECT COUNT(*) AS c FROM customer_invoices ci ${whereSql}`, ...params).c;
  const items = all(
    `SELECT ci.*,
      c.name AS customer_name, c.gstin AS customer_gstin,
      s.order_number, s.payment_method,
      (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = ci.sale_id) AS item_count
     FROM customer_invoices ci
     LEFT JOIN customers c ON c.id = ci.customer_id
     LEFT JOIN sales s ON s.id = ci.sale_id
     ${whereSql}
     ORDER BY ci.created_at DESC
     LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );
  const summary = get(
    `SELECT
      COALESCE(SUM(CASE WHEN status = 'unpaid' THEN amount_due ELSE 0 END), 0) AS unpaid,
      COALESCE(SUM(CASE WHEN status = 'paid' THEN amount_paid ELSE 0 END), 0) AS paid_total,
      COALESCE(SUM(CASE WHEN status = 'cancelled' THEN total ELSE 0 END), 0) AS cancelled_total,
      COUNT(*) AS total
     FROM customer_invoices ci WHERE ci.customer_id = ?`,
    customerId,
  );
  res.json({ items: items, total: total, page: page, pages: Math.max(1, Math.ceil(total / limit)), limit: limit, summary: summary, customer: customer });
});

customerRouter.get('/invoices/:invoiceId', (req, res) => {
  const invoice = get('SELECT * FROM customer_invoices WHERE id = ?', num(req.params.invoiceId));
  if (!invoice) notFound('Invoice not found');
  const customer = get('SELECT * FROM customers WHERE id = ?', invoice.customer_id);
  const items = all(
    `SELECT si.*, p.name, p.sku, p.emoji, p.hsn_code FROM sale_items si JOIN products p ON p.id = si.product_id WHERE si.sale_id = ?`, invoice.sale_id,
  );
  res.json(Object.assign({}, invoice, { customer: customer, items: items }));
});

/* ---------- payments ---------- */

customerRouter.post('/:id/pay', (req, res) => {
  const customerId = num(req.params.id);
  const customer = get('SELECT * FROM customers WHERE id = ?', customerId);
  if (!customer) notFound('Customer not found');
  const body = req.body || {};
  requireFields(body, ['amount']);
  const amount = round2(num(body.amount));
  if (amount <= 0) bad('Amount must be greater than zero');

  // find the oldest unpaid invoice
  const invoice = get(
    `SELECT * FROM customer_invoices WHERE customer_id = ? AND status = 'unpaid' ORDER BY due_date ASC, created_at ASC LIMIT 1`,
    customerId,
  );

  const nextPaymentId = (get('SELECT COALESCE(MAX(id), 0) AS m FROM customer_payments').m || 0) + 9000;
  const payment = run(
    `INSERT INTO customer_payments (payment_number, customer_id, invoice_id, amount, payment_method, reference, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    'PAY-' + nextPaymentId,
    customerId,
    invoice ? invoice.id : null,
    amount,
    str(body.payment_method, 'cash'),
    str(body.reference),
    str(body.notes),
  );

  if (invoice) {
    const paidSoFar = round2(num(body.amount));
    const newPaid = round2((invoice.amount_paid || 0) + paidSoFar);
    const newDue = round2((invoice.amount_due || 0) - paidSoFar);
    if (newDue <= 0) {
      run(`UPDATE customer_invoices SET status = 'paid', amount_paid = ?, amount_due = 0, paid_at = ? WHERE id = ?`, newPaid, nowSql(), invoice.id);
    } else {
      run(`UPDATE customer_invoices SET amount_paid = ?, amount_due = ? WHERE id = ?`, newPaid, newDue, invoice.id);
    }
  }

  // update customer outstanding
  const openInvoices = all(`SELECT amount_due FROM customer_invoices WHERE customer_id = ? AND status NOT IN ('paid','cancelled')`, customerId);
  const outstanding = round2(openInvoices.reduce(function (s, i) { return s + Number(i.amount_due); }, 0) - amount);
  run(`UPDATE customers SET outstanding = ? WHERE id = ?`, Math.max(0, outstanding), customerId);

  logActivity({ action: 'paid', entity: 'customer', entityId: customerId, details: `₹${amount.toLocaleString('en-IN')} received from ${customer.name}`, tone: 'emerald' });

  res.status(201).json(get('SELECT * FROM customer_payments WHERE id = ?', payment.lastId));
});

customerRouter.get('/:id/payments', (req, res) => {
  const customerId = num(req.params.id);
  const customer = get('SELECT * FROM customers WHERE id = ?', customerId);
  if (!customer) notFound('Customer not found');
  const { page, limit, offset } = paginate(req.query);
  const total = get(`SELECT COUNT(*) AS c FROM customer_payments WHERE customer_id = ?`, customerId).c;
  const items = all(
    `SELECT cp.*,
      c.name AS customer_name,
      ci.invoice_number, ci.status AS invoice_status, ci.total AS invoice_total
     FROM customer_payments cp
     LEFT JOIN customers c ON c.id = cp.customer_id
     LEFT JOIN customer_invoices ci ON ci.id = cp.invoice_id
     WHERE cp.customer_id = ?
     ORDER BY cp.recorded_at DESC
     LIMIT ? OFFSET ?`,
    customerId,
    limit,
    offset,
  );
  res.json({ items: items, total: total, page: page, pages: Math.max(1, Math.ceil(total / limit)), limit: limit, customer: customer });
});

/* ---------- Customer Statement & Transaction Timeline ---------- */

customerRouter.get('/:id/statement', (req, res) => {
  const customerId = num(req.params.id);
  const customer = get('SELECT * FROM customers WHERE id = ?', customerId);
  if (!customer) notFound('Customer not found');

  const invoices = all(
    `SELECT id, invoice_number AS doc_number, 'invoice' AS doc_type, total AS debit, 0 AS credit, status, created_at AS date
     FROM customer_invoices WHERE customer_id = ?`,
    customerId
  );

  const payments = all(
    `SELECT id, receipt_number AS doc_number, 'payment' AS doc_type, 0 AS debit, amount AS credit, payment_method AS status, recorded_at AS date
     FROM customer_payments WHERE customer_id = ?`,
    customerId
  );

  const timeline = [...invoices, ...payments].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  let runningBalance = 0;
  const ledgerEntries = timeline.slice().reverse().map(entry => {
    runningBalance += (entry.debit - entry.credit);
    return {
      ...entry,
      balance: round2(runningBalance)
    };
  }).reverse();

  const totalInvoiced = invoices.reduce((acc, i) => acc + (Number(i.debit) || 0), 0);
  const totalPaid = payments.reduce((acc, p) => acc + (Number(p.credit) || 0), 0);

  res.json({
    customer,
    summary: {
      total_invoiced: round2(totalInvoiced),
      total_paid: round2(totalPaid),
      current_outstanding: round2(Math.max(0, totalInvoiced - totalPaid)),
      credit_limit: customer.credit_limit || 0
    },
    entries: ledgerEntries
  });
});

/* ---------- helpers ---------- */

function requireFields(body, fields) {
  for (var i = 0; i < fields.length; i++) {
    if (str(body[fields[i]]) === '') bad('Field "' + fields[i] + '" is required');
  }
}

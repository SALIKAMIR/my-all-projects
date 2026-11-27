import { Router } from 'express';
import { all, get, run, logActivity } from '../../db.js';
import { bad, notFound, num, nowSql, round2, str } from '../../utils.js';
import { paginate } from '../../lib/helpers.js';

export const gstRouter = Router();

const PERIOD_KEY = function (month, year) { return year + '-' + String(month).padStart(2, '0'); };

/* ---------- GST summary by period ---------- */

gstRouter.get('/summary', (req, res) => {
  const period = str(req.query.period) || PERIOD_KEY(new Date().getMonth() + 1, new Date().getFullYear());
  const periodStart = period + '-01';
  const parts = period.split('-').map(Number);
  const year = parts[0];
  const month = parts[1];
  const nextMonth = new Date(year, month, 0).toISOString().slice(0, 7);
  const periodEnd = nextMonth + '-01';

  const sales = all(
    `SELECT
      COUNT(*) AS invoice_count,
      COALESCE(SUM(subtotal), 0) AS total_outward_supply,
      COALESCE(SUM(gst_total), 0) AS total_gst,
      COALESCE(SUM(cess), 0) AS total_cess,
      COALESCE(SUM(tcs_total), 0) AS total_tcs,
      COALESCE(SUM(tds_total), 0) AS total_tds,
      COALESCE(SUM(total), 0) AS total_value
     FROM sales
     WHERE customer_type = 'business'
       AND created_at >= ? AND created_at < ?
     `,
    periodStart,
    periodEnd,
  );

  const igst = all(
    `SELECT COALESCE(SUM(gst_total), 0) AS igst
     FROM sales
     WHERE customer_type = 'business'
       AND shipping_state <> ''
       AND created_at >= ? AND created_at < ?`,
    periodStart,
    periodEnd,
  );

  const gstTotal = Number(sales[0]?.total_gst || 0);
  const igstAmount = Number(igst[0]?.igst || 0);
  const cgstSgst = round2((gstTotal - igstAmount) / 2);

  const summary = get(
    `SELECT
      COALESCE(SUM(CASE WHEN status = 'unpaid' THEN amount_due ELSE 0 END), 0) AS total_outstanding,
      COALESCE(SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END), 0) AS paid_invoice_count,
      COALESCE(COUNT(*), 0) AS total_invoices
     FROM customer_invoices
     WHERE created_at >= ? AND created_at < ?`,
    periodStart,
    periodEnd,
  );

  res.json({
    period: period,
    filing_type: 'GSTR-1 (Outward)',
    from_date: periodStart,
    to_date: periodEnd,
    metrics: {
      total_outward_supply: round2(Number(sales[0]?.total_outward_supply || 0)),
      total_cgst: cgstSgst,
      total_sgst: cgstSgst,
      total_igst: igstAmount,
      total_gst: round2(gstTotal),
      total_cess: round2(Number(sales[0]?.total_cess || 0)),
      total_tcs: round2(Number(sales[0]?.total_tcs || 0)),
      total_tds: round2(Number(sales[0]?.total_tds || 0)),
      total_value: round2(Number(sales[0]?.total_value || 0)),
      invoice_count: Number(sales[0]?.invoice_count || 0),
    },
    accounts: {
      total_outstanding: round2(Number(summary?.total_outstanding || 0)),
      paid_invoice_count: Number(summary?.paid_invoice_count || 0),
      total_invoices: Number(summary?.total_invoices || 0),
    },
    eway_bills: {
      active: Number(get('SELECT COUNT(*) AS c FROM eway_bills WHERE status = ?', 'active').c),
      expired: Number(get('SELECT COUNT(*) AS c FROM eway_bills WHERE expires_at IS NOT NULL AND expires_at < datetime(\'now\') AND status = ?', 'active').c),
    },
  });
});

/* ---------- GSTR-1 style report ---------- */

gstRouter.get('/gstr1', (req, res) => {
  const period = str(req.query.period) || PERIOD_KEY(new Date().getMonth() + 1, new Date().getFullYear());
  const parts = period.split('-').map(Number);
  const year = parts[0];
  const month = parts[1];
  const nextMonth = new Date(year, month, 0).toISOString().slice(0, 7);
  const periodStart = period + '-01';
  const periodEnd = nextMonth + '-01';

  const sales = all(
    `SELECT s.*, c.name AS customer_name, c.gstin AS customer_gstin, c.customer_type, c.address, c.state AS shipping_state_name,
      (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS item_count,
      (SELECT COALESCE(SUM(si.quantity * si.unit_price), 0) FROM sale_items si WHERE si.sale_id = s.id) AS taxable_total
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     WHERE s.created_at >= ? AND s.created_at < ?
     ORDER BY s.created_at ASC`,
    periodStart,
    periodEnd,
  );

  const rows = sales.map(function (s) {
    const interState = s.shipping_state && s.customer_type === 'business' && s.shipping_state !== (s.state || '');
    const taxable = Number(s.taxable_total || 0);
    const gst = Number(s.gst_total || 0);
    const cess = Number(s.cess || 0);
    return {
      invoice_number: s.order_number,
      invoice_date: s.created_at.slice(0, 10),
      customer_name: s.customer_name,
      customer_gstin: s.customer_gstin || '',
      'place_of_supply': s.shipping_state || s.state || '',
      reverse_charge: 'No',
      taxable_value: round2(taxable),
      igst_rate: interState ? 9 : 0,
      igst_amount: interState ? round2(gst / 2) : 0,
      cgst_rate: !interState ? 9 : 0,
      cgst_amount: !interState ? round2(gst / 2) : 0,
      sgst_rate: !interState ? 9 : 0,
      sgst_amount: !interState ? round2(gst / 2) : 0,
      cess_rate: 0,
      cess_amount: cess,
      total_value: round2(taxable + gst + cess + Number(s.tcs_total || 0) + Number(s.tds_total || 0)),
      TCS: round2(Number(s.tcs_total || 0)),
      TDS: round2(Number(s.tds_total || 0)),
    };
  });

  const totals = {
    total_outward_supply: round2(rows.reduce(function (s, r) { return s + Number(r.taxable_value); }, 0)),
    total_igst: round2(rows.reduce(function (s, r) { return s + Number(r.igst_amount); }, 0)),
    total_cgst: round2(rows.reduce(function (s, r) { return s + Number(r.cgst_amount); }, 0)),
    total_sgst: round2(rows.reduce(function (s, r) { return s + Number(r.sgst_amount); }, 0)),
    total_cess: round2(rows.reduce(function (s, r) { return s + Number(r.cess_amount); }, 0)),
    total_gst: round2(rows.reduce(function (s, r) { return s + Number(r.igst_amount) + Number(r.cgst_amount) + Number(r.sgst_amount); }, 0)),
    total_tcs: round2(rows.reduce(function (s, r) { return s + Number(r.TCS); }, 0)),
    total_tds: round2(rows.reduce(function (s, r) { return s + Number(r.TDS); }, 0)),
    invoice_count: rows.length,
    total_value: round2(rows.reduce(function (s, r) { return s + Number(r.total_value); }, 0)),
  };

  res.json({ period: period, from_date: periodStart, to_date: periodEnd, rows: rows, totals: totals });
});

/* ---------- TCS liability report ---------- */

gstRouter.get('/tcs-liability', (req, res) => {
  const period = str(req.query.period) || PERIOD_KEY(new Date().getMonth() + 1, new Date().getFullYear());
  const parts = period.split('-').map(Number);
  const year = parts[0];
  const month = parts[1];
  const nextMonth = new Date(year, month, 0).toISOString().slice(0, 7);
  const periodStart = period + '-01';
  const periodEnd = nextMonth + '-01';

  const rows = all(
    `SELECT s.id, s.order_number, s.customer_name, s.customer_gstin, s.shipping_state,
      s.subtotal, s.discount, s.gst_total, s.cess, s.tcs_total, s.tds_total, s.total,
      s.created_at,
      (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS item_count
     FROM sales s
     WHERE s.customer_type = 'business'
       AND s.tcs_total > 0
       AND s.created_at >= ? AND s.created_at < ?
     ORDER BY s.created_at ASC`,
    periodStart,
    periodEnd,
  );

  const tcsCollected = round2(rows.reduce(function (s, r) { return s + Number(r.tcs_total); }, 0));
  const tdsDeducted = round2(rows.reduce(function (s, r) { return s + Number(r.tds_total); }, 0));

  const tcsPaidResult = get(
    `SELECT COALESCE(SUM(cp.amount), 0) FROM customer_payments cp
     JOIN customer_invoices ci ON ci.id = cp.invoice_id
     JOIN sales s ON s.id = ci.sale_id
     WHERE s.tcs_total > 0 AND s.created_at >= ? AND s.created_at < ?`,
    periodStart,
    periodEnd,
  );
  const tcsPaid = round2(tcsPaidResult?.amount || 0);

  res.json({
    period: period,
    from_date: periodStart,
    to_date: periodEnd,
    tcs_rate: 0.1,
    details: rows.map(function (r) {
      return {
        invoice_number: r.order_number,
        customer_name: r.customer_name,
        customer_gstin: r.customer_gstin,
        invoice_date: r.created_at.slice(0, 10),
        taxable_value: round2(Number(r.subtotal) - Number(r.discount) + Number(r.gst_total) + Number(r.cess)),
        tcs_rate: 0.1,
        tcs_collected: round2(Number(r.tcs_total)),
        tds_deducted: round2(Number(r.tds_total)),
        total_value: round2(Number(r.total)),
      };
    }),
    totals: {
      total_taxable: round2(rows.reduce(function (s, r) { return s + Number(r.subtotal) - Number(r.discount) + Number(r.gst_total) + Number(r.cess); }, 0)),
      tcs_collected: tcsCollected,
      tcs_paid: round2(tcsPaid),
      'tcs_payable': round2(tcsCollected - tcsPaid),
      tds_deducted: tdsDeducted,
      invoice_count: rows.length,
      total_value: round2(rows.reduce(function (s, r) { return s + Number(r.total); }, 0)),
    },
  });
});

/* ---------- E-way bills ---------- */

gstRouter.get('/eway-bills', (req, res) => {
  const { page, limit, offset } = paginate(req.query);
  const status = str(req.query.status) || 'active';
  const supplierId = num(req.query.supplier_id);
  const customerId = num(req.query.customer_id);

  var where = [];
  var params = [];
  if (status) { where.push('status = ?'); params.push(status); }
  if (supplierId) { where.push('supplier_id = ?'); params.push(supplierId); }
  if (customerId) { where.push('customer_id = ?'); params.push(customerId); }

  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = get(`SELECT COUNT(*) AS c FROM eway_bills ${whereSql}`, ...params).c;

  const items = all(
    `SELECT e.*,
      s.name AS supplier_name, s.gstin AS supplier_gstin, s.address AS supplier_address,
      c.name AS customer_name, c.gstin AS customer_gstin, c.address AS customer_address
     FROM eway_bills e
     LEFT JOIN suppliers s ON s.id = e.supplier_id
     LEFT JOIN customers c ON c.id = e.customer_id
     ${whereSql}
     ORDER BY e.created_at DESC
     LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  );

  // check expiry
  const now = nowSql();
  items.forEach(function (e) {
    if (e.expires_at && e.expires_at < now) e.is_expired = true;
  });

  res.json({ items: items, total: total, page: page, pages: Math.max(1, Math.ceil(total / limit)), limit: limit });
});

gstRouter.post('/eway-bills', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['document_number', 'document_type', 'total_value']);

  const ewayNumber = (body.eway_number || 'EWAY-' + Date.now()).toUpperCase();
  const existing = get('SELECT id FROM eway_bills WHERE eway_number = ?', ewayNumber);
  if (existing) bad(`E-way bill ${ewayNumber} already exists`);

  const result = run(
    `INSERT INTO eway_bills (eway_number, supplier_id, customer_id, document_number, document_type, supplier_name, customer_name, supplier_gstin, customer_gstin, from_place, to_place, vehicle_number, transport_type, distance, reason, total_value, status, generated_at, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ewayNumber,
    num(body.supplier_id) || null,
    num(body.customer_id) || null,
    str(body.document_number),
    str(body.document_type, 'invoice'),
    str(body.supplier_name),
    str(body.customer_name),
    str(body.supplier_gstin),
    str(body.customer_gstin),
    str(body.from_place),
    str(body.to_place),
    str(body.vehicle_number),
    str(body.transport_type, 'road'),
    str(body.distance),
    str(body.reason),
    round2(num(body.total_value)),
    'active',
    nowSql(),
    str(body.notes),
  );

  // auto-set expiry (1 day)
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  run(`UPDATE eway_bills SET expires_at = ? WHERE id = ?`, expiresAt.toISOString().slice(0, 19).replace('T', ' '), result.lastId);

  logActivity({ action: 'eway_created', entity: 'eway_bill', entityId: result.lastId, details: `E-way bill ${ewayNumber} created — ${str(body.document_number)} for ₹${round2(num(body.total_value)).toLocaleString('en-IN')}`, tone: 'violet' });

  res.status(201).json(get('SELECT * FROM eway_bills WHERE id = ?', result.lastId));
});

gstRouter.get('/eway-bills/:id', (req, res) => {
  const bill = get('SELECT * FROM eway_bills WHERE id = ?', num(req.params.id));
  if (!bill) notFound('E-way bill not found');
  res.json(bill);
});

gstRouter.post('/eway-bills/:id/extend', (req, res) => {
  const id = num(req.params.id);
  const bill = get('SELECT * FROM eway_bills WHERE id = ?', id);
  if (!bill) notFound('E-way bill not found');
  const newExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);
  run(`UPDATE eway_bills SET expires_at = ?, notes = ? WHERE id = ?`, newExpiry.toISOString().slice(0, 19).replace('T', ' '), 'Extended — ' + str(req.body.notes), id);
  logActivity({ action: 'eway_extended', entity: 'eway_bill', entityId: id, details: `E-way bill ${bill.eway_number} extended`, tone: 'blue' });
  res.json(get('SELECT * FROM eway_bills WHERE id = ?', id));
});

/* ---------- GST compliance period list ---------- */

gstRouter.get('/periods', (req, res) => {
  var periods = [];
  const now = new Date();
  for (var i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = PERIOD_KEY(d.getMonth() + 1, d.getFullYear());
    const start = key + '-01';
    const y = parseInt(key.split('-')[0]);
    const m = parseInt(key.split('-')[1]);
    const end = new Date(y, m, 0).toISOString().slice(0, 7) + '-01';
    const sales = get(`SELECT COUNT(*) AS c, COALESCE(SUM(total), 0) AS total FROM sales WHERE customer_type = 'business' AND created_at >= ? AND created_at < ?`, start, end);
    const tcsResult = get(`SELECT COALESCE(SUM(tcs_total), 0) FROM sales WHERE customer_type = 'business' AND created_at >= ? AND created_at < ?`, start, end);
    periods.push({
      period_key: key,
      label: d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
      invoice_count: Number(sales?.c || 0),
      total_value: round2(Number(sales?.total || 0)),
      tcs_total: round2(Number(tcsResult?.tcs_total || 0)),
      status: Number(sales?.c || 0) > 0 ? 'has_data' : 'no_data',
    });
  }
  res.json({ periods: periods });
});

/* ---------- helpers ---------- */

function requireFields(body, fields) {
  for (var i = 0; i < fields.length; i++) {
    if (str(body[fields[i]]) === '') bad('Field "' + fields[i] + '" is required');
  }
}

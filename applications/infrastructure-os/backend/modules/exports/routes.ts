import { Router } from 'express';
import { db } from '../../db/client.js';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, notFound } from '../../lib/errors.js';
import { addSheet, money, pdfDocumentHeader, pdfFooter, pdfTable, sendWorkbook, streamPdf } from '../../lib/export.js';

const router = Router();
router.use(requireAuth);

function projectFilter(req: import('express').Request): string {
  return typeof req.query.projectId === 'string' && req.query.projectId ? req.query.projectId : '';
}

// ------------------------------------------------------------------ BOQ

async function loadBoq(id: string, companyId: string) {
  const header = await db.query<Record<string, unknown>>(
    `SELECT b.*, p.name AS project_name, p.code AS project_code, c.name AS company_name, c.currency AS company_currency
       FROM boqs b JOIN projects p ON p.id = b.project_id JOIN companies c ON c.id = b.company_id
      WHERE b.id = $1 AND b.company_id = $2 AND b.deleted_at IS NULL`,
    [id, companyId],
  );
  const boq = header.rows[0];
  if (!boq) return null;
  const items = await db.query<Record<string, unknown>>(
    'SELECT * FROM boq_items WHERE boq_id = $1 ORDER BY sort_order, created_at',
    [id],
  );
  return { boq, items: items.rows };
}

router.get(
  '/boq/:id.xlsx',
  requirePermission('boq.view'),
  asyncHandler(async (req, res) => {
    const data = await loadBoq(req.params.id, req.companyId!);
    if (!data) throw notFound('BOQ not found');
    const currency = String(data.boq.currency ?? 'INR');
    await sendWorkbook(res, `boq-${String(data.boq.id).slice(0, 8)}-rev-${data.boq.revision}.xlsx`, (workbook) => {
      addSheet(
        workbook,
        'BOQ',
        [
          { header: 'Item', key: 'item_no', width: 12 },
          { header: 'Description', key: 'description', width: 52 },
          { header: 'Category', key: 'category', width: 18 },
          { header: 'Unit', key: 'unit', width: 8 },
          { header: 'Quantity', key: 'quantity', width: 12, numFmt: '#,##0.0000' },
          { header: 'Rate', key: 'rate', width: 14, numFmt: '#,##0.00' },
          { header: 'Amount', key: 'amount', width: 16, numFmt: '#,##0.00' },
          { header: 'Tax %', key: 'tax_percent', width: 8, numFmt: '0.00' },
          { header: 'Total', key: 'total', width: 16, numFmt: '#,##0.00' },
          { header: 'Formula', key: 'formula', width: 12 },
        ],
        data.items.map((item) => ({
          item_no: item.item_no ?? '',
          description: item.description,
          category: item.category ?? '',
          unit: item.unit,
          quantity: Number(item.quantity),
          rate: Number(item.rate),
          amount: Number(item.amount),
          tax_percent: Number(item.tax_percent),
          total: Number(item.total),
          formula: item.formula ?? '',
        })),
        `${data.boq.title} — revision ${data.boq.revision} — ${data.boq.project_code} ${data.boq.project_name}`,
      );
      const totals = data.items.reduce(
        (acc: { amount: number; total: number }, item) => ({ amount: acc.amount + Number(item.amount), total: acc.total + Number(item.total) }),
        { amount: 0, total: 0 },
      );
      const sheet = workbook.getWorksheet('BOQ')!;
      sheet.addRow([]);
      sheet.addRow(['', 'Subtotal', '', '', '', '', '', '', totals.amount, '']);
      sheet.addRow(['', 'Total incl. tax', '', '', '', '', '', '', totals.total, '']);
      sheet.addRow(['', 'Currency', '', '', '', '', '', '', currency, '']);
    });
  }),
);

router.get(
  '/boq/:id.pdf',
  requirePermission('boq.view'),
  asyncHandler(async (req, res) => {
    const data = await loadBoq(req.params.id, req.companyId!);
    if (!data) throw notFound('BOQ not found');
    const currency = String(data.boq.currency ?? 'INR');
    const totals = data.items.reduce(
      (acc: { amount: number; total: number }, item) => ({ amount: acc.amount + Number(item.amount), total: acc.total + Number(item.total) }),
      { amount: 0, total: 0 },
    );
    streamPdf(res, `boq-${String(data.boq.id).slice(0, 8)}-rev-${data.boq.revision}.pdf`, (doc) => {
      pdfDocumentHeader(
        doc,
        String(data.boq.company_name),
        `Bill of Quantities — ${data.boq.title}`,
        String(data.boq.title),
        [
          ['Project', `${data.boq.project_code} — ${data.boq.project_name}`],
          ['Revision', `${data.boq.revision} · ${data.boq.status}`],
          ['Currency', currency],
          ['Generated', new Date().toISOString().slice(0, 10)],
        ],
      );
      pdfTable(
        doc,
        [
          { label: 'No.', width: 10 },
          { label: 'Description', width: 46 },
          { label: 'Unit', width: 8 },
          { label: 'Qty', width: 12, align: 'right' },
          { label: 'Rate', width: 14, align: 'right' },
          { label: 'Amount', width: 16, align: 'right' },
        ],
        data.items
          .filter((item) => !item.is_group)
          .map((item) => [
            String(item.item_no ?? ''),
            String(item.description),
            String(item.unit),
            Number(item.quantity).toFixed(2),
            Number(item.rate).toFixed(2),
            Number(item.amount).toFixed(2),
          ]),
      );
      doc.moveDown(0.6);
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#1C1E22');
      doc.text(`Subtotal: ${money(totals.amount, currency)}`, { align: 'right' });
      doc.text(`Total incl. tax: ${money(totals.total, currency)}`, { align: 'right' });
      pdfFooter(doc, 'Generated from saved BOQ records. Commercial certification remains subject to contract review.');
    });
  }),
);

// --------------------------------------------------------------- invoice

router.get(
  '/invoice/:id.pdf',
  requirePermission('finance.view'),
  asyncHandler(async (req, res) => {
    const invoice = await db.query<Record<string, unknown>>(
      `SELECT i.*, p.name AS project_name, p.code AS project_code, c.name AS company_name, c.currency AS company_currency
         FROM invoices i JOIN projects p ON p.id = i.project_id JOIN companies c ON c.id = i.company_id
        WHERE i.id = $1 AND i.company_id = $2`,
      [req.params.id, req.companyId],
    );
    const row = invoice.rows[0];
    if (!row) throw notFound('Invoice not found');
    const [lines, payments] = await Promise.all([
      db.query<Record<string, unknown>>('SELECT * FROM invoice_lines WHERE invoice_id = $1 ORDER BY sort_order', [req.params.id]),
      db.query<Record<string, unknown>>('SELECT * FROM payments WHERE invoice_id = $1 AND reversed_at IS NULL', [req.params.id]),
    ]);
    streamPdf(res, `invoice-${row.number}.pdf`, (doc) => {
      pdfDocumentHeader(
        doc,
        String(row.company_name),
        `Invoice ${row.number}`,
        `${row.direction === 'receivable' ? 'Client invoice' : 'Supplier invoice'} · ${row.counterparty}`,
        [
          ['Project', `${row.project_code} — ${row.project_name}`],
          ['Issue date', String(row.issue_date)],
          ['Due date', row.due_date ? String(row.due_date) : 'Not set'],
          ['Status', String(row.status).replace(/_/g, ' ')],
        ],
      );
      pdfTable(
        doc,
        [
          { label: 'Description', width: 52 },
          { label: 'Qty', width: 10, align: 'right' },
          { label: 'Unit', width: 9 },
          { label: 'Rate', width: 15, align: 'right' },
          { label: 'Amount', width: 18, align: 'right' },
        ],
        lines.rows.map((line) => [
          String(line.description),
          Number(line.quantity).toFixed(2),
          String(line.unit),
          Number(line.rate).toFixed(2),
          Number(line.amount).toFixed(2),
        ]),
      );
      doc.moveDown(0.6).font('Helvetica-Bold').fontSize(9).fillColor('#1C1E22');
      doc.text(`Invoice amount: ${money(row.amount, String(row.currency ?? row.company_currency))}`, { align: 'right' });
      doc.text(`Tax: ${money(row.tax_amount, String(row.currency ?? row.company_currency))}`, { align: 'right' });
      doc.text(`Paid: ${money(row.amount_paid, String(row.currency ?? row.company_currency))}`, { align: 'right' });
      doc.text(
        `Outstanding: ${money(Number(row.amount) + Number(row.tax_amount) - Number(row.amount_paid), String(row.currency ?? row.company_currency))}`,
        { align: 'right' },
      );
      if (payments.rows.length) {
        doc.moveDown(1).font('Helvetica-Bold').fontSize(9).text('Payments recorded');
        payments.rows.forEach((payment) => {
          doc
            .font('Helvetica')
            .fontSize(8)
            .text(
              `${payment.paid_at} · ${money(payment.amount, String(row.currency ?? row.company_currency))} · ${payment.method}${
                payment.reference ? ` · ${payment.reference}` : ''
              }`,
            );
        });
      }
      pdfFooter(doc, 'Payment status reflects records saved in ESSENZIAT at generation time.');
    });
  }),
);

// ------------------------------------------------------------------ DPR

router.get(
  '/dpr/:id.pdf',
  requirePermission('site.view'),
  asyncHandler(async (req, res) => {
    const report = await db.query<Record<string, unknown>>(
      `SELECT d.*, p.name AS project_name, p.code AS project_code, c.name AS company_name,
              u.full_name AS engineer_name, s.name AS site_name
         FROM daily_progress_reports d
         JOIN projects p ON p.id = d.project_id
         JOIN companies c ON c.id = d.company_id
         LEFT JOIN users u ON u.id = d.engineer_user_id
         LEFT JOIN sites s ON s.id = d.site_id
        WHERE d.id = $1 AND d.company_id = $2`,
      [req.params.id, req.companyId],
    );
    const row = report.rows[0];
    if (!row) throw notFound('Daily report not found');
    const [labour, materials, equipment] = await Promise.all([
      db.query<Record<string, unknown>>('SELECT * FROM dpr_labour_entries WHERE dpr_id = $1', [req.params.id]),
      db.query<Record<string, unknown>>('SELECT * FROM dpr_material_entries WHERE dpr_id = $1', [req.params.id]),
      db.query<Record<string, unknown>>('SELECT * FROM dpr_equipment_entries WHERE dpr_id = $1', [req.params.id]),
    ]);
    streamPdf(res, `dpr-${row.report_date}.pdf`, (doc) => {
      pdfDocumentHeader(doc, String(row.company_name), 'Daily Progress Report', `${row.project_code} — ${row.project_name}`, [
        ['Report date', String(row.report_date)],
        ['Site', row.site_name ? String(row.site_name) : 'Not specified'],
        ['Engineer', row.engineer_name ? String(row.engineer_name) : '—'],
        ['Status', String(row.status)],
        ['Weather', `${row.weather ?? '—'}${row.temperature_c ? ` · ${row.temperature_c}°C` : ''}`],
        ['Workforce', `${row.workforce_count ?? 0}${row.progress_percent ? ` · ${row.progress_percent}% progress` : ''}`],
      ]);
      const section = (label: string, text: unknown) => {
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#52525B').text(label.toUpperCase());
        doc.font('Helvetica').fontSize(9).fillColor('#1C1E22').text(String(text || 'Not recorded'), { width: doc.page.width - 84 });
        doc.moveDown(0.5);
      };
      section('Work completed', row.work_completed);
      section('Work in progress', row.work_in_progress);
      section('Delays', row.delays);
      section('Issues', row.issues);
      doc.moveDown(0.2).font('Helvetica-Bold').fontSize(9).text('Labour');
      pdfTable(
        doc,
        [
          { label: 'Category', width: 50 },
          { label: 'Workers', width: 20, align: 'right' },
          { label: 'Hours', width: 20, align: 'right' },
        ],
        labour.rows.map((entry) => [String(entry.worker_category), String(entry.count), String(entry.hours)]),
      );
      doc.moveDown(0.6).font('Helvetica-Bold').fontSize(9).text('Materials');
      pdfTable(
        doc,
        [
          { label: 'Description', width: 55 },
          { label: 'Quantity', width: 15, align: 'right' },
          { label: 'Unit', width: 12 },
        ],
        materials.rows.map((entry) => [String(entry.description ?? '—'), Number(entry.quantity).toFixed(2), String(entry.unit)]),
      );
      doc.moveDown(0.6).font('Helvetica-Bold').fontSize(9).text('Plant & equipment');
      pdfTable(
        doc,
        [
          { label: 'Description', width: 50 },
          { label: 'Hours', width: 15, align: 'right' },
          { label: 'Fuel (L)', width: 15, align: 'right' },
        ],
        equipment.rows.map((entry) => [
          String(entry.description ?? '—'),
          Number(entry.hours).toFixed(2),
          Number(entry.fuel_litres ?? 0).toFixed(2),
        ]),
      );
      pdfFooter(doc, 'Site records are self-reported and become project progress only after supervisor verification.');
    });
  }),
);

// ---------------------------------------------------------- purchase order

router.get(
  '/purchase-order/:id.pdf',
  requirePermission('procurement.view'),
  asyncHandler(async (req, res) => {
    const order = await db.query<Record<string, unknown>>(
      `SELECT o.*, s.name AS supplier_name, s.email AS supplier_email, s.address AS supplier_address,
              p.name AS project_name, p.code AS project_code, c.name AS company_name
         FROM purchase_orders o JOIN suppliers s ON s.id = o.supplier_id
         JOIN projects p ON p.id = o.project_id JOIN companies c ON c.id = o.company_id
        WHERE o.id = $1 AND o.company_id = $2`,
      [req.params.id, req.companyId],
    );
    const row = order.rows[0];
    if (!row) throw notFound('Purchase order not found');
    const lines = await db.query<Record<string, unknown>>(
      'SELECT * FROM purchase_order_lines WHERE purchase_order_id = $1 ORDER BY sort_order',
      [req.params.id],
    );
    streamPdf(res, `purchase-order-${row.number}.pdf`, (doc) => {
      pdfDocumentHeader(doc, String(row.company_name), `Purchase Order ${row.number}`, String(row.supplier_name), [
        ['Project', `${row.project_code} — ${row.project_name}`],
        ['Order date', String(row.order_date)],
        ['Expected', row.expected_date ? String(row.expected_date) : 'Not set'],
        ['Status', String(row.status).replace(/_/g, ' ')],
      ]);
      pdfTable(
        doc,
        [
          { label: 'Description', width: 52 },
          { label: 'Qty', width: 10, align: 'right' },
          { label: 'Unit', width: 9 },
          { label: 'Rate', width: 15, align: 'right' },
          { label: 'Amount', width: 18, align: 'right' },
        ],
        lines.rows.map((line) => [
          String(line.description),
          Number(line.quantity).toFixed(2),
          String(line.unit),
          Number(line.rate).toFixed(2),
          Number(line.amount).toFixed(2),
        ]),
      );
      doc.moveDown(0.6).font('Helvetica-Bold').fontSize(9);
      doc.text(`Subtotal: ${money(row.subtotal, String(row.currency))}`, { align: 'right' });
      doc.text(`Tax: ${money(row.tax_amount, String(row.currency))}`, { align: 'right' });
      doc.text(`Total: ${money(row.total, String(row.currency))}`, { align: 'right' });
      pdfFooter(doc, 'This order is valid only when issued through the approved procurement workflow.');
    });
  }),
);

// ------------------------------------------------------------ spreadsheets

router.get(
  '/inventory.xlsx',
  requirePermission('inventory.view'),
  asyncHandler(async (req, res) => {
    const { rows } = await db.query<Record<string, unknown>>(
      `SELECT b.*, i.name AS item_name, i.code AS sku, i.unit, i.category, i.reorder_level, w.name AS warehouse_name
         FROM stock_balances b JOIN material_items i ON i.id = b.item_id JOIN warehouses w ON w.id = b.warehouse_id
        WHERE b.company_id = $1 ORDER BY i.name`,
      [req.companyId],
    );
    await sendWorkbook(res, 'inventory.xlsx', (workbook) => {
      addSheet(
        workbook,
        'Stock',
        [
          { header: 'SKU', key: 'sku', width: 16 },
          { header: 'Material', key: 'item_name', width: 38 },
          { header: 'Category', key: 'category', width: 18 },
          { header: 'Warehouse', key: 'warehouse_name', width: 24 },
          { header: 'Unit', key: 'unit', width: 8 },
          { header: 'Quantity', key: 'quantity', width: 12, numFmt: '#,##0.00' },
          { header: 'Reorder level', key: 'reorder_level', width: 14, numFmt: '#,##0.00' },
          { header: 'Below reorder', key: 'below_reorder', width: 14 },
        ],
        rows.map((row) => ({
          ...row,
          quantity: Number(row.quantity),
          reorder_level: Number(row.reorder_level ?? 0),
          below_reorder: Number(row.quantity) <= Number(row.reorder_level ?? 0) ? 'YES' : 'NO',
        })),
        'Stock balances',
      );
    });
  }),
);

router.get(
  '/procurement.xlsx',
  requirePermission('procurement.view'),
  asyncHandler(async (req, res) => {
    const projectId = projectFilter(req);
    const orders = await db.query<Record<string, unknown>>(
      `SELECT o.*, s.name AS supplier_name, p.code AS project_code FROM purchase_orders o
         JOIN suppliers s ON s.id = o.supplier_id JOIN projects p ON p.id = o.project_id
        WHERE o.company_id = $1 ${projectId ? 'AND o.project_id = $2' : ''}
        ORDER BY o.order_date DESC`,
      projectId ? [req.companyId, projectId] : [req.companyId],
    );
    const requisitions = await db.query<Record<string, unknown>>(
      `SELECT r.*, p.code AS project_code FROM purchase_requisitions r
         JOIN projects p ON p.id = r.project_id
        WHERE r.company_id = $1 ${projectId ? 'AND r.project_id = $2' : ''}
        ORDER BY r.created_at DESC`,
      projectId ? [req.companyId, projectId] : [req.companyId],
    );
    await sendWorkbook(res, 'procurement.xlsx', (workbook) => {
      addSheet(
        workbook,
        'Purchase orders',
        [
          { header: 'PO number', key: 'number', width: 16 },
          { header: 'Project', key: 'project_code', width: 12 },
          { header: 'Supplier', key: 'supplier_name', width: 32 },
          { header: 'Order date', key: 'order_date', width: 14 },
          { header: 'Expected', key: 'expected_date', width: 14 },
          { header: 'Status', key: 'status', width: 18 },
          { header: 'Subtotal', key: 'subtotal', width: 16, numFmt: '#,##0.00' },
          { header: 'Tax', key: 'tax_amount', width: 14, numFmt: '#,##0.00' },
          { header: 'Total', key: 'total', width: 16, numFmt: '#,##0.00' },
        ],
        orders.rows.map((row) => ({ ...row, subtotal: Number(row.subtotal), tax_amount: Number(row.tax_amount), total: Number(row.total) })),
        'Purchase orders',
      );
      addSheet(
        workbook,
        'Requisitions',
        [
          { header: 'Requisition', key: 'number', width: 16 },
          { header: 'Project', key: 'project_code', width: 12 },
          { header: 'Required', key: 'required_date', width: 14 },
          { header: 'Status', key: 'status', width: 16 },
          { header: 'Created', key: 'created_at', width: 22 },
          { header: 'Justification', key: 'justification', width: 50 },
        ],
        requisitions.rows,
        'Material requisitions',
      );
    });
  }),
);

router.get(
  '/tasks.xlsx',
  requirePermission('schedule.view'),
  asyncHandler(async (req, res) => {
    const projectId = projectFilter(req);
    const { rows } = await db.query<Record<string, unknown>>(
      `SELECT t.*, p.code AS project_code, u.full_name AS assignee_name
         FROM project_tasks t JOIN projects p ON p.id = t.project_id
         LEFT JOIN users u ON u.id = t.assignee_user_id
        WHERE t.company_id = $1 AND t.deleted_at IS NULL ${projectId ? 'AND t.project_id = $2' : ''}
        ORDER BY p.code, t.start_date`,
      projectId ? [req.companyId, projectId] : [req.companyId],
    );
    await sendWorkbook(res, 'project-tasks.xlsx', (workbook) => {
      addSheet(
        workbook,
        'Tasks',
        [
          { header: 'Project', key: 'project_code', width: 12 },
          { header: 'WBS', key: 'wbs_code', width: 12 },
          { header: 'Task', key: 'name', width: 42 },
          { header: 'Start', key: 'start_date', width: 14 },
          { header: 'Finish', key: 'end_date', width: 14 },
          { header: 'Duration', key: 'duration_days', width: 10 },
          { header: 'Progress %', key: 'progress', width: 12, numFmt: '0.00' },
          { header: 'Status', key: 'status', width: 14 },
          { header: 'Priority', key: 'priority', width: 10 },
          { header: 'Owner', key: 'assignee_name', width: 24 },
        ],
        rows.map((row) => ({ ...row, progress: Number(row.progress) })),
        'Project tasks',
      );
    });
  }),
);

router.get(
  '/finance.xlsx',
  requirePermission('finance.view'),
  asyncHandler(async (req, res) => {
    const projectId = projectFilter(req);
    const invoices = await db.query<Record<string, unknown>>(
      `SELECT i.*, p.code AS project_code FROM invoices i JOIN projects p ON p.id = i.project_id
        WHERE i.company_id = $1 AND i.deleted_at IS NULL ${projectId ? 'AND i.project_id = $2' : ''}
        ORDER BY i.issue_date DESC`,
      projectId ? [req.companyId, projectId] : [req.companyId],
    );
    const payments = await db.query<Record<string, unknown>>(
      `SELECT pay.*, i.number AS invoice_number, i.direction, p.code AS project_code
         FROM payments pay JOIN invoices i ON i.id = pay.invoice_id JOIN projects p ON p.id = i.project_id
        WHERE pay.company_id = $1 ${projectId ? 'AND i.project_id = $2' : ''}
        ORDER BY pay.paid_at DESC`,
      projectId ? [req.companyId, projectId] : [req.companyId],
    );
    await sendWorkbook(res, 'finance.xlsx', (workbook) => {
      addSheet(
        workbook,
        'Invoices',
        [
          { header: 'Invoice', key: 'number', width: 16 },
          { header: 'Direction', key: 'direction', width: 12 },
          { header: 'Project', key: 'project_code', width: 12 },
          { header: 'Counterparty', key: 'counterparty', width: 32 },
          { header: 'Issued', key: 'issue_date', width: 14 },
          { header: 'Due', key: 'due_date', width: 14 },
          { header: 'Amount', key: 'amount', width: 16, numFmt: '#,##0.00' },
          { header: 'Tax', key: 'tax_amount', width: 14, numFmt: '#,##0.00' },
          { header: 'Paid', key: 'amount_paid', width: 16, numFmt: '#,##0.00' },
          { header: 'Status', key: 'status', width: 16 },
        ],
        invoices.rows.map((row) => ({
          ...row,
          amount: Number(row.amount),
          tax_amount: Number(row.tax_amount),
          amount_paid: Number(row.amount_paid),
        })),
        'Invoices',
      );
      addSheet(
        workbook,
        'Payments',
        [
          { header: 'Invoice', key: 'invoice_number', width: 16 },
          { header: 'Direction', key: 'direction', width: 12 },
          { header: 'Project', key: 'project_code', width: 12 },
          { header: 'Paid on', key: 'paid_at', width: 14 },
          { header: 'Amount', key: 'amount', width: 16, numFmt: '#,##0.00' },
          { header: 'Method', key: 'method', width: 16 },
          { header: 'Reference', key: 'reference', width: 20 },
          { header: 'Reversed', key: 'reversed_at', width: 18 },
        ],
        payments.rows.map((row) => ({ ...row, amount: Number(row.amount) })),
        'Payments',
      );
    });
  }),
);

export default router;

import { Router } from 'express';
import { db } from '../../db/client.js';
import { assertProjectAccess, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';

const router = Router();
router.use(requireAuth);

interface ReportDefinition {
  key: string;
  name: string;
  category: string;
  description: string;
  permission: string;
  columns: { key: string; label: string; align?: 'left' | 'right' }[];
  sql: string;
}

const REPORTS: ReportDefinition[] = [
  {
    key: 'project-progress',
    name: 'Project Progress',
    category: 'Projects',
    description: 'Progress, task counts and overdue work per project.',
    permission: 'reports.view',
    columns: [
      { key: 'code', label: 'Code' },
      { key: 'name', label: 'Project' },
      { key: 'status', label: 'Status' },
      { key: 'progress', label: 'Progress %', align: 'right' },
      { key: 'tasks', label: 'Tasks', align: 'right' },
      { key: 'overdue_tasks', label: 'Overdue', align: 'right' },
      { key: 'planned_end_date', label: 'Planned end' },
    ],
    sql: `SELECT p.code, p.name, p.status,
                 ROUND(COALESCE((SELECT AVG(t.progress) FROM project_tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL), 0), 1) AS progress,
                 (SELECT COUNT(*) FROM project_tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL) AS tasks,
                 (SELECT COUNT(*) FROM project_tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL
                    AND t.end_date < CURRENT_DATE AND t.status <> 'completed') AS overdue_tasks,
                 p.planned_end_date
            FROM projects p
           WHERE p.company_id = $1 AND p.deleted_at IS NULL AND ($2::uuid IS NULL OR p.id = $2)
           ORDER BY p.created_at DESC`,
  },
  {
    key: 'budget-variance',
    name: 'Budget Variance',
    category: 'Finance',
    description: 'Budget versus approved expenditure by cost code.',
    permission: 'finance.view',
    columns: [
      { key: 'code', label: 'Cost code' },
      { key: 'name', label: 'Description' },
      { key: 'budget', label: 'Budget', align: 'right' },
      { key: 'actual', label: 'Actual', align: 'right' },
      { key: 'variance', label: 'Variance', align: 'right' },
    ],
    sql: `SELECT c.code, c.name,
                 COALESCE((SELECT SUM(b.amount) FROM budgets b WHERE b.cost_code_id = c.id), 0) AS budget,
                 COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.cost_code_id = c.id AND e.status IN ('approved','paid')), 0) AS actual,
                 COALESCE((SELECT SUM(b.amount) FROM budgets b WHERE b.cost_code_id = c.id), 0)
                   - COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.cost_code_id = c.id AND e.status IN ('approved','paid')), 0) AS variance
            FROM cost_codes c
           WHERE c.company_id = $1 AND ($2::uuid IS NULL OR c.project_id = $2 OR c.project_id IS NULL)
           ORDER BY c.code`,
  },
  {
    key: 'procurement-register',
    name: 'Procurement Register',
    category: 'Procurement',
    description: 'Purchase orders with supplier, value and receipt status.',
    permission: 'procurement.view',
    columns: [
      { key: 'number', label: 'PO' },
      { key: 'supplier', label: 'Supplier' },
      { key: 'order_date', label: 'Ordered' },
      { key: 'total', label: 'Total', align: 'right' },
      { key: 'status', label: 'Status' },
    ],
    sql: `SELECT po.number, s.name AS supplier, po.order_date, po.total, po.status
            FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id
           WHERE po.company_id = $1 AND ($2::uuid IS NULL OR po.project_id = $2)
           ORDER BY po.order_date DESC`,
  },
  {
    key: 'inventory-valuation',
    name: 'Inventory Valuation',
    category: 'Inventory',
    description: 'Stock on hand and valuation per item and warehouse.',
    permission: 'inventory.view',
    columns: [
      { key: 'item', label: 'Material' },
      { key: 'warehouse', label: 'Warehouse' },
      { key: 'quantity', label: 'Quantity', align: 'right' },
      { key: 'avg_cost', label: 'Avg cost', align: 'right' },
      { key: 'value', label: 'Value', align: 'right' },
    ],
    sql: `SELECT mi.name AS item, w.name AS warehouse, sb.quantity, sb.avg_cost,
                 ROUND(sb.quantity * sb.avg_cost, 2) AS value
            FROM stock_balances sb
            JOIN material_items mi ON mi.id = sb.item_id
            JOIN warehouses w ON w.id = sb.warehouse_id
           WHERE sb.company_id = $1
           ORDER BY mi.name`,
  },
  {
    key: 'labour-summary',
    name: 'Labour Summary',
    category: 'Site Operations',
    description: 'Attendance hours and cost by worker.',
    permission: 'labour.view',
    columns: [
      { key: 'worker', label: 'Worker' },
      { key: 'skill', label: 'Skill' },
      { key: 'contractor', label: 'Contractor' },
      { key: 'days', label: 'Days', align: 'right' },
      { key: 'hours', label: 'Hours', align: 'right' },
      { key: 'cost', label: 'Cost', align: 'right' },
    ],
    sql: `SELECT w.full_name AS worker, w.skill, COALESCE(c.name, 'Direct') AS contractor,
                 COUNT(a.id) AS days,
                 COALESCE(SUM(a.hours + a.overtime_hours), 0) AS hours,
                 ROUND(COALESCE(SUM(a.hours + a.overtime_hours), 0) * w.daily_rate / 8, 2) AS cost
            FROM labour_workers w
            LEFT JOIN contractors c ON c.id = w.contractor_id
            LEFT JOIN attendance a ON a.worker_id = w.id AND ($2::uuid IS NULL OR a.project_id = $2)
           WHERE w.company_id = $1
           GROUP BY w.id, c.name ORDER BY w.full_name`,
  },
  {
    key: 'contractor-performance',
    name: 'Contractor Performance',
    category: 'Site Operations',
    description: 'Work order progress and value per contractor.',
    permission: 'labour.view',
    columns: [
      { key: 'contractor', label: 'Contractor' },
      { key: 'trade', label: 'Trade' },
      { key: 'orders', label: 'Orders', align: 'right' },
      { key: 'value', label: 'Value', align: 'right' },
      { key: 'avg_progress', label: 'Avg progress %', align: 'right' },
    ],
    sql: `SELECT c.name AS contractor, c.trade, COUNT(w.id) AS orders,
                 COALESCE(SUM(w.value), 0) AS value,
                 ROUND(COALESCE(AVG(w.progress), 0), 1) AS avg_progress
            FROM contractors c
            LEFT JOIN work_orders w ON w.contractor_id = c.id AND ($2::uuid IS NULL OR w.project_id = $2)
           WHERE c.company_id = $1
           GROUP BY c.id ORDER BY c.name`,
  },
  {
    key: 'site-progress',
    name: 'Site Progress Reports',
    category: 'Site Operations',
    description: 'Daily progress reports with workforce and delays.',
    permission: 'site.view',
    columns: [
      { key: 'report_date', label: 'Date' },
      { key: 'site', label: 'Site' },
      { key: 'workforce_count', label: 'Workforce', align: 'right' },
      { key: 'status', label: 'Status' },
      { key: 'delays', label: 'Delays' },
    ],
    sql: `SELECT d.report_date, COALESCE(s.name, '—') AS site, d.workforce_count, d.status, COALESCE(d.delays, '—') AS delays
            FROM daily_progress_reports d LEFT JOIN sites s ON s.id = d.site_id
           WHERE d.company_id = $1 AND ($2::uuid IS NULL OR d.project_id = $2)
           ORDER BY d.report_date DESC LIMIT 500`,
  },
  {
    key: 'quality-register',
    name: 'Quality Register',
    category: 'Quality',
    description: 'Inspections and non-conformances.',
    permission: 'quality.view',
    columns: [
      { key: 'type', label: 'Type' },
      { key: 'number', label: 'Number' },
      { key: 'title', label: 'Title' },
      { key: 'status', label: 'Status' },
      { key: 'date', label: 'Date' },
    ],
    sql: `SELECT 'Inspection' AS type, i.number, i.title, i.status, i.scheduled_date AS date
            FROM inspections i WHERE i.company_id = $1 AND ($2::uuid IS NULL OR i.project_id = $2)
          UNION ALL
          SELECT 'NCR' AS type, n.number, n.title, n.status, n.raised_at::date AS date
            FROM non_conformance_reports n WHERE n.company_id = $1 AND ($2::uuid IS NULL OR n.project_id = $2)
          ORDER BY date DESC LIMIT 500`,
  },
  {
    key: 'financial-register',
    name: 'Financial Register',
    category: 'Finance',
    description: 'Invoices with payment status and outstanding balance.',
    permission: 'finance.view',
    columns: [
      { key: 'number', label: 'Invoice' },
      { key: 'direction', label: 'Direction' },
      { key: 'counterparty', label: 'Counterparty' },
      { key: 'amount', label: 'Amount', align: 'right' },
      { key: 'amount_paid', label: 'Paid', align: 'right' },
      { key: 'outstanding', label: 'Outstanding', align: 'right' },
      { key: 'status', label: 'Status' },
    ],
    sql: `SELECT number, direction, counterparty, amount, amount_paid,
                 ROUND(amount - amount_paid, 2) AS outstanding, status
            FROM invoices
           WHERE company_id = $1 AND deleted_at IS NULL AND ($2::uuid IS NULL OR project_id = $2)
           ORDER BY issue_date DESC`,
  },
];

router.get(
  '/',
  requirePermission('reports.view'),
  asyncHandler(async (req, res) => {
    res.json({
      reports: REPORTS.filter((report) => report.permission === 'reports.view' || req.permissions?.has(report.permission)).map(
        ({ sql: _sql, ...rest }) => rest,
      ),
    });
  }),
);

router.get(
  '/:key',
  requirePermission('reports.view'),
  asyncHandler(async (req, res) => {
    const report = REPORTS.find((item) => item.key === req.params.key);
    if (!report) throw badRequest('Unknown report');
    if (req.permissions && !req.permissions.has(report.permission) && !req.user?.isSuperAdmin) {
      throw badRequest(`You do not have access to the ${report.name} report`);
    }
    const projectId = typeof req.query.projectId === 'string' && req.query.projectId ? req.query.projectId : null;
    if (projectId) await assertProjectAccess(req, projectId);
    const { rows } = await db.query(report.sql, [req.companyId, projectId]);

    if (req.query.format === 'csv') {
      const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
      const csv = [report.columns.map((column) => escape(column.label)).join(',')];
      rows.forEach((row) => {
        csv.push(report.columns.map((column) => escape(row[column.key])).join(','));
      });
      await recordAudit({
        companyId: req.companyId,
        userId: req.user!.id,
        action: 'export',
        entityType: 'report',
        entityId: report.key,
        summary: `Exported ${report.name} CSV`,
        ip: req.ip,
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${report.key}.csv"`);
      res.send(csv.join('\n'));
      return;
    }

    res.json({
      report: { key: report.key, name: report.name, category: report.category, description: report.description, columns: report.columns },
      rows,
      rowCount: rows.length,
      generatedAt: new Date().toISOString(),
    });
  }),
);

export default router;

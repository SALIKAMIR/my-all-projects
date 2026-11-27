import { Router } from 'express';
import { db } from '../../db/client.js';
import { accessibleProjectIds, assertProjectAccess, isClientUser, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest } from '../../lib/errors.js';
import { listProjectRows } from '../projects/service.js';
import { groupPaymentsByMonth } from '../finance/service.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/dashboard',
  requirePermission('reports.view'),
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' && req.query.projectId ? req.query.projectId : null;
    if (projectId) await assertProjectAccess(req, projectId);
    const scopedIds = projectId ? [projectId] : await accessibleProjectIds(req);
    const projects = await listProjectRows(req.companyId!, scopedIds);

    const active = projects.filter((p) => ['active', 'delayed', 'on_hold'].includes(String(p.status)));
    const completed = projects.filter((p) => p.status === 'completed');
    const delayed = projects.filter((p) => p.status === 'delayed' || p.health === 'critical');
    const totalBudget = projects.reduce((sum, p) => sum + Number(p.approved_budget), 0);
    const actual = projects.reduce((sum, p) => sum + Number(p.actual_expenditure), 0);
    const receivables = projects.reduce((sum, p) => sum + Number(p.receivables_outstanding), 0);
    const payables = projects.reduce((sum, p) => sum + Number(p.committed_payable), 0);

    const projectFilter = projectId ? ' AND project_id = $2' : '';
    const params: unknown[] = [req.companyId];
    if (projectId) params.push(projectId);
    const from = typeof req.query.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from) ? req.query.from : null;
    const to = typeof req.query.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to) ? req.query.to : null;

    const [milestones, criticalRisks, pendingApprovals, shortages, cashflowRows, equipment, labour, inspections] =
      await Promise.all([
        db.query(
          `SELECT m.id, m.name, m.due_date, m.status, p.code AS project_code, p.id AS project_id
             FROM project_milestones m JOIN projects p ON p.id = m.project_id
            WHERE m.company_id = $1 ${projectFilter.replace('project_id', 'm.project_id')}
              AND m.status <> 'completed' AND m.due_date >= CURRENT_DATE
            ORDER BY m.due_date LIMIT 8`,
          params,
        ),
        db.query(
          `SELECT r.id, r.title, r.severity, r.status, p.code AS project_code, p.id AS project_id
             FROM project_risks r JOIN projects p ON p.id = r.project_id
            WHERE r.company_id = $1 ${projectFilter.replace('project_id', 'r.project_id')}
              AND r.status <> 'closed' AND r.severity IN ('high','critical')
            ORDER BY r.created_at DESC LIMIT 8`,
          params,
        ),
        db.query(
          `SELECT a.id, a.title, a.entity_type, a.status, a.created_at, p.code AS project_code
             FROM approvals a LEFT JOIN projects p ON p.id = a.project_id
            WHERE a.company_id = $1 ${projectFilter.replace('project_id', 'a.project_id')} AND a.status = 'pending'
            ORDER BY a.created_at DESC LIMIT 8`,
          params,
        ),
        db.query(
          `SELECT mi.id, mi.name, mi.unit, mi.reorder_level, COALESCE(SUM(sb.quantity), 0) AS on_hand
             FROM material_items mi
             LEFT JOIN stock_balances sb ON sb.item_id = mi.id AND sb.company_id = mi.company_id
            WHERE mi.company_id = $1 AND mi.is_active = true AND mi.reorder_level > 0
            GROUP BY mi.id HAVING COALESCE(SUM(sb.quantity), 0) < mi.reorder_level
            ORDER BY mi.name LIMIT 10`,
          [req.companyId],
        ),
        db.query(
          `SELECT p.paid_at, p.amount, i.direction FROM payments p
             JOIN invoices i ON i.id = p.invoice_id
            WHERE p.company_id = $1 AND p.reversed_at IS NULL
              AND ($2::uuid IS NULL OR i.project_id = $2)
              AND ($3::date IS NULL OR p.paid_at >= $3::date)
              AND ($4::date IS NULL OR p.paid_at <= $4::date)
            ORDER BY p.paid_at`,
          [req.companyId, projectId || null, from, to],
        ),
        db.query(
          `SELECT COALESCE(SUM(l.hours), 0) AS hours, COUNT(DISTINCT l.equipment_id) AS machines
             FROM equipment_usage_logs l
            WHERE l.company_id = $1 AND l.usage_date >= CURRENT_DATE - interval '30 days'${projectFilter}`,
          params,
        ),
        db.query(
          `SELECT COALESCE(SUM(a.hours + a.overtime_hours), 0) AS hours, COUNT(DISTINCT a.worker_id) AS workers
             FROM attendance a
            WHERE a.company_id = $1 AND a.work_date >= CURRENT_DATE - interval '30 days'${projectFilter}`,
          params,
        ),
        db.query(
          `SELECT status, COUNT(*)::int AS count FROM inspections
            WHERE company_id = $1${projectFilter} GROUP BY status`,
          params,
        ),
      ]);

    const statusCounts: Record<string, number> = {};
    projects.forEach((project) => {
      const status = String(project.status);
      statusCounts[status] = (statusCounts[status] ?? 0) + 1;
    });
    const healthCounts: Record<string, number> = {};
    projects.forEach((project) => {
      const health = String(project.health);
      healthCounts[health] = (healthCounts[health] ?? 0) + 1;
    });

    const financeVisible = !isClientUser(req);

    res.json({
      scope: { projectId, projectCount: projects.length },
      financeVisible,
      kpis: {
        activeProjects: active.length,
        completedProjects: completed.length,
        delayedProjects: delayed.length,
        totalBudget: financeVisible ? totalBudget : 0,
        actualExpenditure: financeVisible ? actual : 0,
        remainingBudget: financeVisible ? totalBudget - actual : 0,
        outstandingReceivables: financeVisible ? receivables : 0,
        outstandingPayables: financeVisible ? payables : 0,
        pendingApprovals: pendingApprovals.rows.length,
        criticalRisks: criticalRisks.rows.length,
        overdueTasks: projects.reduce((sum, project) => sum + Number(project.overdue_tasks ?? 0), 0),
        openNcrs: projects.reduce((sum, project) => sum + Number(project.open_ncrs ?? 0), 0),
        upcomingMilestones: milestones.rows.length,
        labourHours30d: Number(labour.rows[0]?.hours ?? 0),
        workers30d: Number(labour.rows[0]?.workers ?? 0),
        equipmentHours30d: Number(equipment.rows[0]?.hours ?? 0),
        machines30d: Number(equipment.rows[0]?.machines ?? 0),
        progressAverage: projects.length
          ? projects.reduce((sum, project) => sum + Number(project.avg_progress), 0) / projects.length
          : 0,
      },
      statusBreakdown: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
      healthBreakdown: Object.entries(healthCounts).map(([health, count]) => ({ health, count })),
      budgetByProject: projects.map((project) => ({
        id: project.id,
        code: project.code,
        name: project.name,
        budget: Number(project.approved_budget),
        actual: Number(project.actual_expenditure),
        progress: Number(project.avg_progress),
      })),
      cashflow: groupPaymentsByMonth(
        cashflowRows.rows.map((row) => ({
          paid_at: String(row.paid_at),
          amount: row.amount as string,
          direction: String(row.direction),
        })),
      ),
      upcomingMilestones: milestones.rows,
      criticalRisks: criticalRisks.rows,
      pendingApprovals: pendingApprovals.rows,
      materialShortages: shortages.rows,
      inspectionsByStatus: inspections.rows,
    });
  }),
);

router.get(
  '/projects/:id/trend',
  requirePermission('reports.view'),
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const days = Math.min(180, Math.max(7, Number(req.query.days ?? 60)));
    const progress = await db.query(
      `SELECT d.report_date, d.workforce_count,
              (SELECT COALESCE(AVG(t.progress), 0) FROM project_tasks t
                WHERE t.project_id = d.project_id AND t.deleted_at IS NULL) AS avg_progress
         FROM daily_progress_reports d
        WHERE d.project_id = $1 AND d.report_date >= CURRENT_DATE - ($2 || ' days')::interval
        ORDER BY d.report_date`,
      [req.params.id, String(days)],
    );
    const spend = await db.query(
      `SELECT to_char(expense_date, 'YYYY-MM') AS month, SUM(amount) AS amount
         FROM expenses WHERE project_id = $1 AND status IN ('approved','paid')
          AND expense_date >= CURRENT_DATE - ($2 || ' days')::interval
        GROUP BY month ORDER BY month`,
      [req.params.id, String(days)],
    );
    res.json({ progress: progress.rows, spend: spend.rows });
  }),
);

router.get(
  '/equipment-utilisation',
  requirePermission('equipment.view'),
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : null;
    if (!projectId) throw badRequest('projectId is required');
    await assertProjectAccess(req, projectId);
    const { rows } = await db.query(
      `SELECT e.id, e.code, e.name, e.status, e.hourly_rate,
              COALESCE(SUM(l.hours), 0) AS hours_30d,
              COALESCE(SUM(l.cost), 0) AS cost_30d,
              COALESCE(SUM(l.fuel_litres), 0) AS fuel_30d
         FROM equipment e
         LEFT JOIN equipment_usage_logs l ON l.equipment_id = e.id AND l.project_id = $1
          AND l.usage_date >= CURRENT_DATE - interval '30 days'
        WHERE e.company_id = $2
        GROUP BY e.id ORDER BY hours_30d DESC`,
      [projectId, req.companyId],
    );
    res.json({ equipment: rows, period: 'last 30 days' });
  }),
);

export default router;

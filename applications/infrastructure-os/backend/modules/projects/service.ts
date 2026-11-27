import { db } from '../../db/client.js';

export interface ProjectMetrics {
  actual_expenditure: number;
  committed_payable: number;
  receivables_outstanding: number;
  task_count: number;
  completed_tasks: number;
  avg_progress: number;
  overdue_tasks: number;
  overdue_milestones: number;
  open_ncrs: number;
  critical_risks: number;
  pending_approvals: number;
}

export function computeHealth(row: {
  status: string;
  approved_budget: string | number;
  actual_expenditure: string | number;
  overdue_tasks: string | number;
  overdue_milestones: string | number;
  avg_progress: string | number;
  planned_end_date: string | null;
}): 'on_track' | 'at_risk' | 'critical' | 'not_assessed' {
  if (row.status === 'completed') return 'on_track';
  if (row.status === 'planning') return 'not_assessed';
  const budget = Number(row.approved_budget) || 0;
  const actual = Number(row.actual_expenditure) || 0;
  const overdueTasks = Number(row.overdue_tasks) || 0;
  const overdueMilestones = Number(row.overdue_milestones) || 0;
  const overBudget = budget > 0 && actual > budget * 1.02;
  const pastEnd = row.planned_end_date ? new Date(row.planned_end_date) < new Date() : false;

  if (overBudget || overdueMilestones > 1 || (pastEnd && Number(row.avg_progress) < 95)) return 'critical';
  if (overdueTasks > 2 || overdueMilestones === 1 || (budget > 0 && actual > budget * 0.95)) return 'at_risk';
  return 'on_track';
}

export const projectMetricsSelect = `
  COALESCE((SELECT SUM(e.amount) FROM expenses e
             WHERE e.project_id = p.id AND e.status IN ('approved', 'paid')), 0) AS actual_expenditure,
  COALESCE((SELECT SUM(i.amount) FROM invoices i
             WHERE i.project_id = p.id AND i.direction = 'payable'
               AND i.status IN ('approved', 'partially_paid', 'paid')), 0) AS committed_payable,
  COALESCE((SELECT SUM(i.amount - i.amount_paid) FROM invoices i
             WHERE i.project_id = p.id AND i.direction = 'receivable'
               AND i.status IN ('approved', 'partially_paid', 'overdue')), 0) AS receivables_outstanding,
  (SELECT COUNT(*) FROM project_tasks t
    WHERE t.project_id = p.id AND t.deleted_at IS NULL) AS task_count,
  (SELECT COUNT(*) FROM project_tasks t
    WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.status = 'completed') AS completed_tasks,
  COALESCE((SELECT AVG(t.progress) FROM project_tasks t
    WHERE t.project_id = p.id AND t.deleted_at IS NULL), 0) AS avg_progress,
  (SELECT COUNT(*) FROM project_tasks t
    WHERE t.project_id = p.id AND t.deleted_at IS NULL
      AND t.end_date < CURRENT_DATE AND t.status <> 'completed') AS overdue_tasks,
  (SELECT COUNT(*) FROM project_milestones m
    WHERE m.project_id = p.id AND m.due_date < CURRENT_DATE AND m.status <> 'completed') AS overdue_milestones,
  (SELECT COUNT(*) FROM non_conformance_reports n
    WHERE n.project_id = p.id AND n.status <> 'closed') AS open_ncrs,
  (SELECT COUNT(*) FROM project_risks r
    WHERE r.project_id = p.id AND r.status <> 'closed' AND r.severity = 'critical') AS critical_risks,
  (SELECT COUNT(*) FROM approvals a
    WHERE a.project_id = p.id AND a.status = 'pending') AS pending_approvals
`;

export type ProjectRow = Record<string, unknown> & { health: 'on_track' | 'at_risk' | 'critical' | 'not_assessed' };

export async function listProjectRows(companyId: string, projectIds: string[] | null): Promise<ProjectRow[]> {
  const params: unknown[] = [companyId];
  let scope = '';
  if (projectIds) {
    if (!projectIds.length) return [];
    params.push(projectIds);
    scope = ` AND p.id = ANY($${params.length}::uuid[])`;
  }
  const { rows } = await db.query<Record<string, unknown>>(
    `SELECT p.*, ${projectMetricsSelect}
       FROM projects p
      WHERE p.company_id = $1 AND p.deleted_at IS NULL${scope}
      ORDER BY p.created_at DESC`,
    params,
  );
  return rows.map((row) => ({
    ...row,
    health: computeHealth({
      status: String(row.status),
      approved_budget: row.approved_budget as string,
      actual_expenditure: row.actual_expenditure as string,
      overdue_tasks: row.overdue_tasks as string,
      overdue_milestones: row.overdue_milestones as string,
      avg_progress: row.avg_progress as string,
      planned_end_date: (row.planned_end_date as string) ?? null,
    }),
  })) as ProjectRow[];
}

export async function getProjectRow(companyId: string, projectId: string): Promise<ProjectRow | null> {
  const { rows } = await db.query<Record<string, unknown>>(
    `SELECT p.*, ${projectMetricsSelect}
       FROM projects p
      WHERE p.id = $1 AND p.company_id = $2 AND p.deleted_at IS NULL`,
    [projectId, companyId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    ...row,
    health: computeHealth({
      status: String(row.status),
      approved_budget: row.approved_budget as string,
      actual_expenditure: row.actual_expenditure as string,
      overdue_tasks: row.overdue_tasks as string,
      overdue_milestones: row.overdue_milestones as string,
      avg_progress: row.avg_progress as string,
      planned_end_date: (row.planned_end_date as string) ?? null,
    }),
  } as ProjectRow;
}

export const PROJECT_STATUS_TRANSITIONS: Record<string, string[]> = {
  planning: ['active', 'cancelled'],
  active: ['on_hold', 'delayed', 'completed', 'cancelled'],
  on_hold: ['active', 'cancelled'],
  delayed: ['active', 'on_hold', 'completed', 'cancelled'],
  completed: ['archived'],
  cancelled: ['archived'],
  archived: [],
};

export function assertStatusTransition(from: string, to: string): void {
  if (from === to) return;
  const allowed = PROJECT_STATUS_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new Error(`A project cannot move from "${from}" to "${to}".`);
  }
}

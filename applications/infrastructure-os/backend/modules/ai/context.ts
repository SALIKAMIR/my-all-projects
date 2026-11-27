import { db } from '../../db/client.js';
import { assertProjectAccess, isClientUser } from '../../middleware/auth.js';
import type { AuthedRequest } from '../../types.js';

export interface AssistantContext {
  text: string;
  projectId: string | null;
  citations: { label: string; link: string }[];
}

/**
 * Builds an authorization-scoped context block for the assistant. Only records
 * the requesting user can already access are included.
 */
export async function buildAssistantContext(req: AuthedRequest, projectId?: string | null): Promise<AssistantContext> {
  const lines: string[] = [];
  const citations: { label: string; link: string }[] = [];
  const client = isClientUser(req);

  if (projectId) {
    await assertProjectAccess(req, projectId);
    const project = await db.query<Record<string, unknown>>(
      `SELECT p.code, p.name, p.status, p.priority, p.approved_budget, p.contract_value, p.currency,
              p.start_date, p.planned_end_date,
              (SELECT COALESCE(AVG(t.progress), 0) FROM project_tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL) AS progress,
              (SELECT COUNT(*) FROM project_tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL
                 AND t.end_date < CURRENT_DATE AND t.status <> 'completed') AS overdue_tasks,
              (SELECT COUNT(*) FROM project_milestones m WHERE m.project_id = p.id
                 AND m.due_date < CURRENT_DATE AND m.status <> 'completed') AS overdue_milestones,
              (SELECT COALESCE(SUM(e.amount), 0) FROM expenses e WHERE e.project_id = p.id AND e.status IN ('approved','paid')) AS actual_expenditure
         FROM projects p WHERE p.id = $1 AND p.company_id = $2`,
      [projectId, req.companyId],
    );
    const row = project.rows[0];
    if (!row) return { text: 'No accessible project context.', projectId: null, citations };

    lines.push(`PROJECT: ${row.code} — ${row.name}`);
    lines.push(`Status: ${row.status}; priority: ${row.priority}; progress: ${Number(row.progress).toFixed(1)}%`);
    lines.push(`Budget: ${row.currency} ${row.approved_budget}; contract: ${row.currency} ${row.contract_value}; approved expenditure: ${row.currency} ${row.actual_expenditure}`);
    lines.push(`Planned dates: ${row.start_date ?? 'n/a'} → ${row.planned_end_date ?? 'n/a'}`);
    lines.push(`Overdue tasks: ${row.overdue_tasks}; overdue milestones: ${row.overdue_milestones}`);
    citations.push({ label: `${row.code} project overview`, link: `/projects/${projectId}` });

    const tasks = await db.query<Record<string, unknown>>(
      `SELECT name, status, progress, start_date, end_date FROM project_tasks
        WHERE project_id = $1 AND deleted_at IS NULL
        ORDER BY (end_date < CURRENT_DATE) DESC, end_date LIMIT 15`,
      [projectId],
    );
    if (tasks.rows.length) {
      lines.push('TASKS (nearest/overdue first):');
      tasks.rows.forEach((task) => {
        lines.push(`- ${task.name} | ${task.status} | ${task.progress}% | ${task.start_date}→${task.end_date}`);
      });
    }

    const milestones = await db.query<Record<string, unknown>>(
      'SELECT name, due_date, status FROM project_milestones WHERE project_id = $1 ORDER BY due_date LIMIT 10',
      [projectId],
    );
    if (milestones.rows.length) {
      lines.push('MILESTONES:');
      milestones.rows.forEach((m) => lines.push(`- ${m.name} | due ${m.due_date} | ${m.status}`));
    }

    if (!client) {
      const invoices = await db.query<Record<string, unknown>>(
        `SELECT number, direction, counterparty, amount, amount_paid, status, due_date FROM invoices
          WHERE project_id = $1 AND deleted_at IS NULL ORDER BY issue_date DESC LIMIT 10`,
        [projectId],
      );
      if (invoices.rows.length) {
        lines.push('INVOICES:');
        invoices.rows.forEach((i) =>
          lines.push(`- ${i.number} (${i.direction}) ${i.counterparty}: ${i.amount} paid ${i.amount_paid} | ${i.status} | due ${i.due_date ?? 'n/a'}`),
        );
      }
    }

    const rfis = await db.query<Record<string, unknown>>(
      'SELECT number, subject, status, due_date FROM rfis WHERE project_id = $1 ORDER BY created_at DESC LIMIT 8',
      [projectId],
    );
    if (rfis.rows.length) {
      lines.push('RFIs:');
      rfis.rows.forEach((r) => lines.push(`- ${r.number} ${r.subject} | ${r.status} | due ${r.due_date ?? 'n/a'}`));
      citations.push({ label: 'RFI register', link: `/projects/${projectId}?tab=rfis` });
    }

    const dprs = await db.query<Record<string, unknown>>(
      `SELECT report_date, workforce_count, work_completed, delays FROM daily_progress_reports
        WHERE project_id = $1 ORDER BY report_date DESC LIMIT 5`,
      [projectId],
    );
    if (dprs.rows.length) {
      lines.push('RECENT DAILY PROGRESS:');
      dprs.rows.forEach((d) =>
        lines.push(`- ${d.report_date}: workforce ${d.workforce_count}; completed: ${String(d.work_completed ?? '').slice(0, 220)}; delays: ${String(d.delays ?? 'none').slice(0, 160)}`),
      );
    }
  } else {
    const projects = await db.query<Record<string, unknown>>(
      `SELECT code, name, status, approved_budget, currency FROM projects
        WHERE company_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 12`,
      [req.companyId],
    );
    lines.push(`COMPANY WORKSPACE: ${req.company?.name ?? 'Unknown'}`);
    lines.push(`Projects (${projects.rows.length}):`);
    projects.rows.forEach((p) => lines.push(`- ${p.code} ${p.name} | ${p.status} | budget ${p.currency} ${p.approved_budget}`));
    citations.push({ label: 'Project portfolio', link: '/projects' });
  }

  return { text: lines.join('\n'), projectId: projectId ?? null, citations };
}

export const ASSISTANT_SYSTEM_PROMPT = `You are the assistant inside ESSENZIAT Construction & Infrastructure OS, an enterprise construction management platform.
Rules:
- Use ONLY the workspace context supplied in the user message. If data is missing, say what is missing instead of inventing numbers.
- Never claim you approved, paid, purchased or certified anything. You cannot execute actions; you can only advise.
- Structural, safety and compliance questions: give engineering-level analysis but explicitly state that a qualified professional must validate any approval, design or certification decision.
- Be concise and practical. Prefer short paragraphs and bullet lists. Reference records by their numbers/codes.
- When useful, suggest where in the application the user can act (for example "Projects → Schedule").`;

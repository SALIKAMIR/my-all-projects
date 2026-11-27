import { db } from '../../db/client.js';
import { uuid } from '../../lib/crypto.js';
import { createNotification } from '../../lib/notify.js';
import { env } from '../../config/env.js';

/**
 * Database-backed automation scheduler.
 *
 * No Redis or external queue is required: a single in-process timer evaluates
 * enabled rules once a minute and records a deduplicated execution per rule and
 * day, so a restart cannot repeat the same notification. This is appropriate
 * for a local-first deployment; a horizontally scaled deployment would move the
 * loop behind a database advisory lock.
 */

interface RuleRow {
  id: string;
  company_id: string;
  name: string;
  trigger_type: string;
  trigger_config: Record<string, unknown>;
  action_type: string;
  action_config: Record<string, unknown>;
  created_by: string | null;
  last_run_at: string | null;
  cooldown_minutes: number;
}

export interface SchedulerResult {
  evaluated: number;
  executed: number;
  skipped: number;
  failed: number;
  details: { rule: string; status: string; detail?: string }[];
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function triggerIsDue(rule: RuleRow): Promise<{ due: boolean; reason: string }> {
  switch (rule.trigger_type) {
    case 'schedule.daily':
      return { due: true, reason: 'Daily schedule trigger' };
    case 'milestone.overdue': {
      const { rows } = await db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM project_milestones
          WHERE company_id = $1 AND status NOT IN ('completed','waived') AND due_date < CURRENT_DATE`,
        [rule.company_id],
      );
      return { due: Number(rows[0]?.count ?? 0) > 0, reason: `${rows[0]?.count ?? 0} overdue milestone(s)` };
    }
    case 'task.overdue': {
      const { rows } = await db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM project_tasks
          WHERE company_id = $1 AND deleted_at IS NULL AND status NOT IN ('completed','cancelled') AND end_date < CURRENT_DATE`,
        [rule.company_id],
      );
      return { due: Number(rows[0]?.count ?? 0) > 0, reason: `${rows[0]?.count ?? 0} overdue task(s)` };
    }
    case 'invoice.overdue': {
      await db.query(
        `UPDATE invoices SET status = 'overdue', updated_at = now()
          WHERE company_id = $1 AND status IN ('approved','partially_paid')
            AND due_date IS NOT NULL AND due_date < CURRENT_DATE AND deleted_at IS NULL`,
        [rule.company_id],
      );
      const { rows } = await db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM invoices
          WHERE company_id = $1 AND status = 'overdue' AND deleted_at IS NULL`,
        [rule.company_id],
      );
      return { due: Number(rows[0]?.count ?? 0) > 0, reason: `${rows[0]?.count ?? 0} overdue invoice(s)` };
    }
    case 'inspection.failed': {
      const { rows } = await db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM inspections
          WHERE company_id = $1 AND status = 'failed' AND updated_at > now() - interval '1 day'`,
        [rule.company_id],
      );
      return { due: Number(rows[0]?.count ?? 0) > 0, reason: `${rows[0]?.count ?? 0} recently failed inspection(s)` };
    }
    case 'approval.pending': {
      const { rows } = await db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM approvals WHERE company_id = $1 AND status = 'pending'`,
        [rule.company_id],
      );
      return { due: Number(rows[0]?.count ?? 0) > 0, reason: `${rows[0]?.count ?? 0} pending approval(s)` };
    }
    case 'inventory.low': {
      const { rows } = await db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM stock_balances b JOIN material_items i ON i.id = b.item_id
          WHERE b.company_id = $1 AND i.is_active AND b.quantity <= i.reorder_level`,
        [rule.company_id],
      );
      return { due: Number(rows[0]?.count ?? 0) > 0, reason: `${rows[0]?.count ?? 0} item(s) below reorder level` };
    }
    case 'corrective_action.overdue': {
      const { rows } = await db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM corrective_actions
          WHERE company_id = $1 AND status NOT IN ('closed','verified') AND due_date IS NOT NULL AND due_date < CURRENT_DATE`,
        [rule.company_id],
      );
      return { due: Number(rows[0]?.count ?? 0) > 0, reason: `${rows[0]?.count ?? 0} overdue corrective action(s)` };
    }
    case 'dpr.submitted': {
      const { rows } = await db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM daily_progress_reports
          WHERE company_id = $1 AND status = 'submitted' AND created_at > now() - interval '1 day'`,
        [rule.company_id],
      );
      return { due: Number(rows[0]?.count ?? 0) > 0, reason: `${rows[0]?.count ?? 0} report(s) awaiting verification` };
    }
    default:
      return { due: false, reason: `Unsupported trigger ${rule.trigger_type}` };
  }
}

async function executeAction(rule: RuleRow): Promise<Record<string, unknown>> {
  const config = rule.action_config ?? {};
  if (rule.action_type === 'notify.user') {
    const userId = String(config.userId ?? '');
    if (!userId) throw new Error('Action configuration needs a userId');
    await createNotification({
      companyId: rule.company_id,
      userId,
      title: String(config.title ?? `Automation: ${rule.name}`),
      body: String(config.body ?? 'Triggered by the workflow scheduler.'),
      kind: 'info',
      link: typeof config.link === 'string' ? config.link : undefined,
    });
    return { notified: userId };
  }
  if (rule.action_type === 'notify.role') {
    const roleKey = String(config.roleKey ?? '');
    if (!roleKey) throw new Error('Action configuration needs a roleKey');
    const { rows } = await db.query<{ user_id: string }>(
      `SELECT cm.user_id FROM company_memberships cm JOIN roles r ON r.id = cm.role_id
        WHERE cm.company_id = $1 AND r.key = $2 AND cm.status = 'active'`,
      [rule.company_id, roleKey],
    );
    for (const member of rows) {
      await createNotification({
        companyId: rule.company_id,
        userId: member.user_id,
        title: String(config.title ?? `Automation: ${rule.name}`),
        body: String(config.body ?? 'Triggered by the workflow scheduler.'),
        kind: 'info',
      });
    }
    return { notified: rows.length, roleKey };
  }
  if (rule.action_type === 'create.task') {
    const projectId = String(config.projectId ?? '');
    if (!projectId) throw new Error('Action configuration needs a projectId');
    const project = await db.query('SELECT 1 FROM projects WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL', [
      projectId,
      rule.company_id,
    ]);
    if (!project.rows.length) throw new Error('Project not found in this company');
    const startDate = String(config.startDate ?? today());
    const endDate = String(config.endDate ?? startDate);
    if (endDate < startDate) throw new Error('Task end date must be on or after the start date');
    const taskId = uuid();
    await db.query(
      `INSERT INTO project_tasks (id, company_id, project_id, name, description, start_date, end_date, duration_days, status, priority, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'planned','medium',
               COALESCE((SELECT MAX(sort_order) + 1 FROM project_tasks WHERE project_id = $3), 1))`,
      [
        taskId,
        rule.company_id,
        projectId,
        String(config.name ?? `Automated task: ${rule.name}`),
        'Created by workflow automation.',
        startDate,
        endDate,
        Math.max(1, Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000) + 1),
      ],
    );
    return { taskId, projectId };
  }
  throw new Error(`Unsupported action type ${rule.action_type}`);
}

export async function runDueRules(ruleId?: string): Promise<SchedulerResult> {
  const { rows: rules } = await db.query<RuleRow>(
    `SELECT * FROM automation_rules WHERE enabled = true AND trigger_type <> 'manual'
     ${ruleId ? 'AND id = $1' : ''} ORDER BY created_at`,
    ruleId ? [ruleId] : [],
  );
  const result: SchedulerResult = { evaluated: rules.length, executed: 0, skipped: 0, failed: 0, details: [] };

  for (const rule of rules) {
    try {
      const due = await triggerIsDue(rule);
      if (!due.due) {
        result.skipped += 1;
        result.details.push({ rule: rule.name, status: 'not_due', detail: due.reason });
        continue;
      }

      const dedupeKey = `${rule.id}:${today()}`;
      const executionId = uuid();
      const claim = await db.query<{ id: string }>(
        `INSERT INTO automation_executions (id, company_id, rule_id, status, dedupe_key)
         VALUES ($1,$2,$3,'skipped',$4)
         ON CONFLICT (rule_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
         RETURNING id`,
        [executionId, rule.company_id, rule.id, dedupeKey],
      );
      if (!claim.rows[0]) {
        result.skipped += 1;
        result.details.push({ rule: rule.name, status: 'already_ran', detail: due.reason });
        continue;
      }

      const actionResult = await executeAction(rule);
      await db.query(
        `UPDATE automation_executions SET status = 'succeeded', finished_at = now(), result = $1 WHERE id = $2`,
        [JSON.stringify({ ...actionResult, trigger: due.reason }), executionId],
      );
      await db.query('UPDATE automation_rules SET last_run_at = now(), updated_at = now() WHERE id = $1', [rule.id]);
      result.executed += 1;
      result.details.push({ rule: rule.name, status: 'executed', detail: due.reason });
    } catch (error) {
      result.failed += 1;
      const message = (error as Error).message;
      result.details.push({ rule: rule.name, status: 'failed', detail: message });
      try {
        await db.query(
          `INSERT INTO automation_executions (id, company_id, rule_id, status, finished_at, error, dedupe_key)
           VALUES ($1,$2,$3,'failed', now(), $4, $5)
           ON CONFLICT DO NOTHING`,
          [uuid(), rule.company_id, rule.id, message, `${rule.id}:${today()}:error`],
        );
      } catch {
        // Execution logging must never stop the scheduler loop.
      }
    }
  }
  return result;
}

let timer: NodeJS.Timeout | null = null;

export function startAutomationScheduler(): void {
  if (!env.automationEnabled || timer) return;
  const tick = async () => {
    try {
      const result = await runDueRules();
      if (result.executed) console.log(`[automation] executed ${result.executed} rule(s), skipped ${result.skipped}`);
    } catch (error) {
      console.error('[automation] scheduler tick failed:', (error as Error).message);
    }
  };
  timer = setInterval(() => void tick(), 60_000);
  timer.unref();
  void tick();
  console.log('[automation] database scheduler running every 60s');
}

export function stopAutomationScheduler(): void {
  if (timer) clearInterval(timer);
  timer = null;
}

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/client.js';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { createNotification } from '../../lib/notify.js';
import { uuid } from '../../lib/crypto.js';
import { env } from '../../config/env.js';
import { runDueRules } from './scheduler.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  requirePermission('automation.view'),
  asyncHandler(async (req, res) => {
    const rules = await db.query<Record<string, unknown>>(
      `SELECT r.*, (SELECT COUNT(*) FROM automation_executions e WHERE e.rule_id = r.id)::int AS run_count
         FROM automation_rules r WHERE r.company_id = $1 ORDER BY r.created_at DESC`,
      [req.companyId],
    );
    const executions = await db.query(
      `SELECT e.*, r.name AS rule_name FROM automation_executions e
         JOIN automation_rules r ON r.id = e.rule_id
        WHERE e.company_id = $1 ORDER BY e.started_at DESC LIMIT 50`,
      [req.companyId],
    );
    res.json({
      rules: rules.rows.map((rule) => ({
        ...rule,
        is_active: rule.enabled,
        schedule: rule.trigger_type === 'schedule.daily' ? 'Daily, 06:00' : 'Event driven',
      })),
      executions: executions.rows,
      supported: {
        triggers: [
          'schedule.daily',
          'milestone.overdue',
          'task.overdue',
          'invoice.overdue',
          'inspection.failed',
          'approval.pending',
          'inventory.low',
          'corrective_action.overdue',
          'dpr.submitted',
          'manual',
        ],
        actions: ['notify.user', 'notify.role', 'create.task'],
        scheduler: {
          enabled: env.automationEnabled,
          intervalSeconds: 60,
          deduplication: 'One execution per rule per calendar day.',
          engine: 'Database-backed in-process scheduler (no Redis required).',
        },
      },
    });
  }),
);

router.post(
  '/rules/:id/run',
  requirePermission('automation.create'),
  asyncHandler(async (req, res) => {
    const { rows } = await db.query<{
      id: string;
      name: string;
      action_type: string;
      action_config: Record<string, unknown>;
      enabled: boolean;
    }>('SELECT id, name, action_type, action_config, enabled FROM automation_rules WHERE id = $1 AND company_id = $2', [
      req.params.id,
      req.companyId,
    ]);
    const rule = rows[0];
    if (!rule) throw notFound('Automation rule not found');
    if (!rule.enabled) throw badRequest('Enable the rule before running it');

    const executionId = uuid();
    try {
      let result: Record<string, unknown> = {};
      const config = (rule.action_config ?? {}) as Record<string, unknown>;

      if (rule.action_type === 'notify.user') {
        const userId = String(config.userId ?? '');
        if (!userId) throw badRequest('Action configuration needs a userId');
        const member = await db.query('SELECT 1 FROM company_memberships WHERE company_id = $1 AND user_id = $2', [
          req.companyId,
          userId,
        ]);
        if (!member.rows.length) throw badRequest('Target user is not a member of this company');
        await createNotification({
          companyId: req.companyId!,
          userId,
          title: String(config.title ?? `Automation: ${rule.name}`),
          body: String(config.body ?? 'Triggered from workflow automation.'),
          kind: 'info',
          link: typeof config.link === 'string' ? config.link : undefined,
        });
        result = { notified: userId };
      } else if (rule.action_type === 'notify.role') {
        const roleKey = String(config.roleKey ?? '');
        if (!roleKey) throw badRequest('Action configuration needs a roleKey');
        const members = await db.query<{ user_id: string }>(
          `SELECT cm.user_id FROM company_memberships cm JOIN roles r ON r.id = cm.role_id
            WHERE cm.company_id = $1 AND r.key = $2 AND cm.status = 'active'`,
          [req.companyId, roleKey],
        );
        for (const member of members.rows) {
          await createNotification({
            companyId: req.companyId!,
            userId: member.user_id,
            title: String(config.title ?? `Automation: ${rule.name}`),
            body: String(config.body ?? 'Triggered from workflow automation.'),
            kind: 'info',
          });
        }
        result = { notified: members.rows.length, roleKey };
      } else if (rule.action_type === 'create.task') {
        const projectId = String(config.projectId ?? '');
        if (!projectId) throw badRequest('Action configuration needs a projectId');
        const project = await db.query('SELECT 1 FROM projects WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL', [
          projectId,
          req.companyId,
        ]);
        if (!project.rows.length) throw badRequest('Project not found in this company');
        const startDate = String(config.startDate ?? new Date().toISOString().slice(0, 10));
        const endDate = String(config.endDate ?? startDate);
        if (endDate < startDate) throw badRequest('Task end date must be on or after the start date');
        const taskId = uuid();
        await db.query(
          `INSERT INTO project_tasks (id, company_id, project_id, name, description, start_date, end_date, duration_days, status, priority, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'planned','medium',
                   COALESCE((SELECT MAX(sort_order) + 1 FROM project_tasks WHERE project_id = $3), 1))`,
          [
            taskId,
            req.companyId,
            projectId,
            String(config.name ?? `Automated task: ${rule.name}`),
            'Created by workflow automation.',
            startDate,
            endDate,
            Math.max(1, Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000) + 1),
          ],
        );
        result = { taskId, projectId };
      } else {
        throw badRequest(`Unsupported action type ${rule.action_type}`);
      }

      await db.query(
        `INSERT INTO automation_executions (id, company_id, rule_id, status, finished_at, result)
         VALUES ($1,$2,$3,'succeeded', now(), $4)`,
        [executionId, req.companyId, rule.id, JSON.stringify(result)],
      );
      await recordAudit({
        companyId: req.companyId,
        userId: req.user!.id,
        action: 'automation.run',
        entityType: 'automation_rule',
        entityId: rule.id,
        summary: `Ran automation "${rule.name}"`,
        metadata: result,
        ip: req.ip,
      });
      res.json({ status: 'succeeded', result });
    } catch (error) {
      await db.query(
        `INSERT INTO automation_executions (id, company_id, rule_id, status, finished_at, error)
         VALUES ($1,$2,$3,'failed', now(), $4)`,
        [executionId, req.companyId, rule.id, (error as Error).message],
      );
      throw error;
    }
  }),
);

router.post(
  '/run-due',
  requirePermission('automation.create'),
  asyncHandler(async (req, res) => {
    const result = await runDueRules();
    await recordAudit({
      companyId: req.companyId,
      userId: req.user!.id,
      action: 'automation.run_due',
      entityType: 'automation_rule',
      entityId: req.companyId!,
      summary: `Evaluated automation rules: ${result.executed} executed, ${result.skipped} skipped`,
      metadata: { evaluated: result.evaluated, executed: result.executed, failed: result.failed },
      ip: req.ip,
    });
    res.json(result);
  }),
);

export default router;

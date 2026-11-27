import { Router } from 'express';
import { z } from 'zod';
import { db, withTransaction } from '../../db/client.js';
import {
  accessibleProjectIds,
  assertProjectAccess,
  hasPermission,
  isClientUser,
  requireAuth,
  requirePermission,
} from '../../middleware/auth.js';
import { asyncHandler, badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { uuid } from '../../lib/crypto.js';
import { assertStatusTransition, getProjectRow, listProjectRows } from './service.js';
import {
  addDays,
  criticalPathIds,
  durationFromDates,
  findCycle,
  isValidRange,
  recalculateSchedule,
  type DependencyInput,
} from '../schedule/service.js';

const router = Router();
router.use(requireAuth);

const projectBodySchema = z.object({
  name: z.string().trim().min(2, 'Project name is required').max(160),
  code: z.string().trim().min(2, 'Project code is required').max(40),
  description: z.string().trim().max(4000).optional().nullable(),
  clientName: z.string().trim().max(160).optional().nullable(),
  projectType: z
    .enum(['building', 'infrastructure', 'industrial', 'fitout', 'mixed'])
    .default('building'),
  siteAddress: z.string().trim().max(400).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  country: z.string().trim().max(80).optional().nullable(),
  stateCode: z.string().trim().max(8).optional().nullable(),
  district: z.string().trim().max(80).optional().nullable(),
  pinCode: z.string().trim().regex(/^\d{6}$/, 'PIN code must be six digits').optional().nullable(),
  siteGstin: z.string().trim().max(20).optional().nullable(),
  placeOfSupply: z.string().trim().max(80).optional().nullable(),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  plannedEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  contractValue: z.coerce.number().min(0).default(0),
  approvedBudget: z.coerce.number().min(0).default(0),
  currency: z.string().trim().length(3).default('INR'),
  status: z
    .enum(['planning', 'active', 'on_hold', 'delayed', 'completed', 'cancelled', 'archived'])
    .default('planning'),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  managerUserId: z.string().uuid().optional().nullable(),
});

const COLUMN_MAP: Record<string, string> = {
  name: 'name',
  code: 'code',
  description: 'description',
  clientName: 'client_name',
  projectType: 'project_type',
  siteAddress: 'site_address',
  city: 'city',
  country: 'country',
  stateCode: 'state_code',
  district: 'district',
  pinCode: 'pin_code',
  siteGstin: 'site_gstin',
  placeOfSupply: 'place_of_supply',
  latitude: 'latitude',
  longitude: 'longitude',
  startDate: 'start_date',
  plannedEndDate: 'planned_end_date',
  contractValue: 'contract_value',
  approvedBudget: 'approved_budget',
  currency: 'currency',
  status: 'status',
  priority: 'priority',
  managerUserId: 'manager_user_id',
};

router.get(
  '/',
  asyncHandler(async (req, res) => {
    if (!hasPermission(req, 'projects.view') && !hasPermission(req, 'client.view')) {
      throw forbidden();
    }
    const restricted = isClientUser(req) || hasPermission(req, 'client.view');
    const projectIds = restricted ? await accessibleProjectIds(req) : await accessibleProjectIds(req);
    const rows = await listProjectRows(req.companyId!, projectIds);
    res.json({ projects: rows });
  }),
);

router.post(
  '/',
  requirePermission('projects.create'),
  asyncHandler(async (req, res) => {
    const body = projectBodySchema.parse(req.body);
    if (body.startDate && body.plannedEndDate && body.plannedEndDate < body.startDate) {
      throw badRequest('Planned completion must be after the start date');
    }
    if (isClientUser(req)) throw forbidden();

    const existing = await db.query('SELECT 1 FROM projects WHERE company_id = $1 AND code = $2', [
      req.companyId,
      body.code,
    ]);
    if (existing.rows.length) throw conflict('A project with that code already exists');

    const id = uuid();
    const { rows } = await db.query(
      `INSERT INTO projects (id, company_id, code, name, description, client_name, project_type,
                             site_address, city, country, state_code, district, pin_code, site_gstin,
                             place_of_supply, latitude, longitude, start_date, planned_end_date,
                             contract_value, approved_budget, currency, status, priority, manager_user_id,
                             created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)
       RETURNING *`,
      [
        id,
        req.companyId,
        body.code,
        body.name,
        body.description ?? null,
        body.clientName ?? null,
        body.projectType,
        body.siteAddress ?? null,
        body.city ?? null,
        body.country ?? null,
        body.stateCode ?? null,
        body.district ?? null,
        body.pinCode ?? null,
        body.siteGstin ?? null,
        body.placeOfSupply ?? null,
        body.latitude ?? null,
        body.longitude ?? null,
        body.startDate ?? null,
        body.plannedEndDate ?? null,
        body.contractValue,
        body.approvedBudget,
        body.currency,
        body.status,
        body.priority,
        body.managerUserId ?? req.user!.id,
        req.user!.id,
      ],
    );

    await db.query(
      `INSERT INTO project_memberships (id, project_id, user_id, company_id, project_role)
       VALUES ($1, $2, $3, $4, 'project_manager') ON CONFLICT DO NOTHING`,
      [uuid(), id, req.user!.id, req.companyId],
    );

    await recordAudit({
      companyId: req.companyId,
      projectId: id,
      userId: req.user!.id,
      action: 'create',
      entityType: 'project',
      entityId: id,
      summary: `Created project ${body.code} ${body.name}`,
      ip: req.ip,
    });

    res.status(201).json({ project: rows[0] });
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const project = await getProjectRow(req.companyId!, req.params.id);
    if (!project) throw notFound('Project not found');

    const [phases, milestones, tasks, dependencies, risks, issues, members, drawings, approvals, activity] =
      await Promise.all([
        db.query('SELECT * FROM project_phases WHERE project_id = $1 ORDER BY sequence', [req.params.id]),
        db.query('SELECT * FROM project_milestones WHERE project_id = $1 ORDER BY due_date', [req.params.id]),
        db.query(
          `SELECT t.*, u.full_name AS assignee_name FROM project_tasks t
            LEFT JOIN users u ON u.id = t.assignee_user_id
            WHERE t.project_id = $1 AND t.deleted_at IS NULL ORDER BY t.sort_order, t.start_date`,
          [req.params.id],
        ),
        db.query('SELECT * FROM task_dependencies WHERE project_id = $1', [req.params.id]),
        db.query(
          `SELECT r.*, u.full_name AS owner_name FROM project_risks r
            LEFT JOIN users u ON u.id = r.owner_user_id
            WHERE r.project_id = $1 ORDER BY r.created_at DESC`,
          [req.params.id],
        ),
        db.query('SELECT * FROM project_issues WHERE project_id = $1 ORDER BY created_at DESC', [req.params.id]),
        db.query(
          `SELECT pm.*, u.full_name, u.email, r.name AS role_name FROM project_memberships pm
             JOIN users u ON u.id = pm.user_id
             LEFT JOIN roles r ON r.id = pm.role_id
            WHERE pm.project_id = $1`,
          [req.params.id],
        ),
        db.query(
          'SELECT id, number, title, discipline, status, revision, updated_at FROM drawings WHERE project_id = $1 AND deleted_at IS NULL ORDER BY number',
          [req.params.id],
        ),
        db.query('SELECT * FROM approvals WHERE project_id = $1 ORDER BY created_at DESC', [req.params.id]),
        db.query(
          `SELECT a.*, u.full_name AS user_name FROM audit_logs a
             LEFT JOIN users u ON u.id = a.user_id
            WHERE a.project_id = $1 ORDER BY a.created_at DESC LIMIT 60`,
          [req.params.id],
        ),
      ]);

    res.json({
      project,
      phases: phases.rows,
      milestones: milestones.rows,
      tasks: tasks.rows,
      dependencies: dependencies.rows,
      risks: risks.rows,
      issues: issues.rows,
      members: members.rows,
      drawings: drawings.rows,
      approvals: approvals.rows,
      activity: activity.rows,
      canSeeFinancials: !isClientUser(req) || hasPermission(req, 'finance.view'),
    });
  }),
);

router.patch(
  '/:id',
  requirePermission('projects.edit'),
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const body = projectBodySchema.partial().parse(req.body);
    const current = await db.query<{ status: string; code: string }>(
      'SELECT status, code FROM projects WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const row = current.rows[0];
    if (!row) throw notFound('Project not found');

    if (body.status && body.status !== row.status) {
      try {
        assertStatusTransition(row.status, body.status);
      } catch (error) {
        throw badRequest((error as Error).message);
      }
    }
    if (body.code && body.code !== row.code) {
      const exists = await db.query('SELECT 1 FROM projects WHERE company_id = $1 AND code = $2 AND id <> $3', [
        req.companyId,
        body.code,
        req.params.id,
      ]);
      if (exists.rows.length) throw conflict('A project with that code already exists');
    }
    if (body.startDate && body.plannedEndDate && body.plannedEndDate < body.startDate) {
      throw badRequest('Planned completion must be after the start date');
    }

    const sets: string[] = [];
    const params: unknown[] = [];
    Object.entries(body).forEach(([key, value]) => {
      if (value === undefined) return;
      const column = COLUMN_MAP[key];
      if (!column) return;
      params.push(value === '' ? null : value);
      sets.push(`"${column}" = $${params.length}`);
    });
    if (!sets.length) throw badRequest('Nothing to update');
    params.push(req.params.id, req.companyId);
    await db.query(
      `UPDATE projects SET ${sets.join(', ')}, updated_at = now()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    await recordAudit({
      companyId: req.companyId,
      projectId: req.params.id,
      userId: req.user!.id,
      action: 'update',
      entityType: 'project',
      entityId: req.params.id,
      summary: `Updated project ${row.code}`,
      metadata: { changes: body },
      ip: req.ip,
    });
    const project = await getProjectRow(req.companyId!, req.params.id);
    res.json({ project });
  }),
);

router.delete(
  '/:id',
  requirePermission('projects.delete'),
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const { rows } = await db.query<{ code: string }>(
      `UPDATE projects SET deleted_at = now(), status = 'archived', archived_at = now()
        WHERE id = $1 AND company_id = $2 RETURNING code`,
      [req.params.id, req.companyId],
    );
    if (!rows[0]) throw notFound('Project not found');
    await recordAudit({
      companyId: req.companyId,
      projectId: req.params.id,
      userId: req.user!.id,
      action: 'archive',
      entityType: 'project',
      entityId: req.params.id,
      summary: `Archived project ${rows[0].code}`,
      ip: req.ip,
    });
    res.json({ archived: true });
  }),
);

router.post(
  '/:id/duplicate',
  requirePermission('projects.create'),
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const body = z.object({ code: z.string().trim().min(2).max(40), name: z.string().trim().min(2).max(160) }).parse(req.body);
    const exists = await db.query('SELECT 1 FROM projects WHERE company_id = $1 AND code = $2', [
      req.companyId,
      body.code,
    ]);
    if (exists.rows.length) throw conflict('A project with that code already exists');

    const newId = await withTransaction(async (tx) => {
      const source = await tx.query<Record<string, unknown>>(
        'SELECT * FROM projects WHERE id = $1 AND company_id = $2',
        [req.params.id, req.companyId],
      );
      const project = source.rows[0];
      if (!project) throw notFound('Project not found');
      const id = uuid();
      await tx.query(
        `INSERT INTO projects (id, company_id, code, name, description, client_name, project_type, site_address,
                               city, country, state_code, district, pin_code, site_gstin, place_of_supply,
                               start_date, planned_end_date, contract_value, approved_budget, currency,
                               status, priority, manager_user_id, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,'planning',$21,$22,$23)`,
        [
          id,
          req.companyId,
          body.code,
          body.name,
          project.description,
          project.client_name,
          project.project_type,
          project.site_address,
          project.city,
          project.country,
          project.state_code,
          project.district,
          project.pin_code,
          project.site_gstin,
          project.place_of_supply,
          project.start_date,
          project.planned_end_date,
          project.contract_value,
          project.approved_budget,
          project.currency,
          project.priority,
          req.user!.id,
          req.user!.id,
        ],
      );
      const phases = await tx.query<Record<string, unknown>>(
        'SELECT * FROM project_phases WHERE project_id = $1 ORDER BY sequence',
        [req.params.id],
      );
      for (const phase of phases.rows) {
        await tx.query(
          `INSERT INTO project_phases (id, company_id, project_id, name, sequence, progress, status)
           VALUES ($1,$2,$3,$4,$5,0,'planned')`,
          [uuid(), req.companyId, id, phase.name, phase.sequence],
        );
      }
      await tx.query(
        `INSERT INTO project_memberships (id, project_id, user_id, company_id, project_role)
         VALUES ($1,$2,$3,$4,'project_manager')`,
        [uuid(), id, req.user!.id, req.companyId],
      );
      return id;
    });

    await recordAudit({
      companyId: req.companyId,
      projectId: newId,
      userId: req.user!.id,
      action: 'create',
      entityType: 'project',
      entityId: newId,
      summary: `Duplicated project into ${body.code}`,
      ip: req.ip,
    });
    const project = await getProjectRow(req.companyId!, newId);
    res.status(201).json({ project });
  }),
);

/* ----------------------------- Schedule ----------------------------- */

router.get(
  '/:id/schedule',
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const tasks = await db.query(
      `SELECT t.*, u.full_name AS assignee_name, c.name AS contractor_name
         FROM project_tasks t
         LEFT JOIN users u ON u.id = t.assignee_user_id
         LEFT JOIN contractors c ON c.id = t.contractor_id
        WHERE t.project_id = $1 AND t.deleted_at IS NULL
        ORDER BY t.sort_order, t.start_date`,
      [req.params.id],
    );
    const deps = await db.query('SELECT * FROM task_dependencies WHERE project_id = $1', [req.params.id]);
    const baselines = await db.query(
      'SELECT id, name, created_at FROM project_baselines WHERE project_id = $1 ORDER BY created_at DESC LIMIT 10',
      [req.params.id],
    );
    const dependencyInputs: DependencyInput[] = deps.rows.map((row) => ({
      predecessorId: String(row.predecessor_id),
      successorId: String(row.successor_id),
      type: row.type as DependencyInput['type'],
      lagDays: Number(row.lag_days),
    }));
    const dates = tasks.rows.map((row) => ({
      id: String(row.id),
      startDate: String(row.start_date),
      endDate: String(row.end_date),
    }));
    const projectEnd = dates.reduce<string | null>(
      (max, task) => (!max || task.endDate > max ? task.endDate : max),
      null,
    );
    res.json({
      tasks: tasks.rows,
      dependencies: deps.rows,
      baselines: baselines.rows,
      criticalPath: criticalPathIds(dates, dependencyInputs, projectEnd),
      cycleFree: !findCycle(dates.map((d) => d.id), dependencyInputs),
    });
  }),
);

const taskSchema = z.object({
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(4000).optional().nullable(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  progress: z.coerce.number().min(0).max(100).default(0),
  status: z.enum(['planned', 'in_progress', 'blocked', 'completed', 'cancelled']).default('planned'),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  phaseId: z.string().uuid().optional().nullable(),
  parentTaskId: z.string().uuid().optional().nullable(),
  assigneeUserId: z.string().uuid().optional().nullable(),
  contractorId: z.string().uuid().optional().nullable(),
  resourceId: z.string().uuid().optional().nullable(),
  wbsCode: z.string().trim().max(40).optional().nullable(),
  isMilestone: z.boolean().default(false),
});

function assertTaskDates(startDate: string, endDate: string) {
  if (!isValidRange(startDate, endDate)) {
    throw badRequest('The end date must be on or after the start date');
  }
}

async function loadSchedule(projectId: string, companyId: string) {
  const tasks = await db.query<Record<string, unknown>>(
    `SELECT id, start_date, end_date FROM project_tasks
      WHERE project_id = $1 AND company_id = $2 AND deleted_at IS NULL`,
    [projectId, companyId],
  );
  const deps = await db.query<Record<string, unknown>>(
    'SELECT predecessor_id, successor_id, type, lag_days FROM task_dependencies WHERE project_id = $1',
    [projectId],
  );
  return {
    dates: tasks.rows.map((row) => ({
      id: String(row.id),
      startDate: String(row.start_date),
      endDate: String(row.end_date),
    })),
    deps: deps.rows.map((row) => ({
      predecessorId: String(row.predecessor_id),
      successorId: String(row.successor_id),
      type: row.type as DependencyInput['type'],
      lagDays: Number(row.lag_days),
    })),
  };
}

router.post(
  '/:id/tasks',
  requirePermission('schedule.create'),
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const body = taskSchema.parse(req.body);
    assertTaskDates(body.startDate, body.endDate);
    const id = uuid();
    const order = await db.query<{ next: string }>(
      'SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM project_tasks WHERE project_id = $1',
      [req.params.id],
    );
    await db.query(
      `INSERT INTO project_tasks (id, company_id, project_id, phase_id, parent_task_id, wbs_code, name, description,
                                  start_date, end_date, duration_days, progress, status, priority, assignee_user_id,
                                  contractor_id, resource_id, is_milestone, sort_order, baseline_start, baseline_end)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$9,$10)`,
      [
        id,
        req.companyId,
        req.params.id,
        body.phaseId ?? null,
        body.parentTaskId ?? null,
        body.wbsCode ?? null,
        body.name,
        body.description ?? null,
        body.startDate,
        body.endDate,
        durationFromDates(body.startDate, body.endDate),
        body.progress,
        body.status,
        body.priority,
        body.assigneeUserId ?? null,
        body.contractorId ?? null,
        body.resourceId ?? null,
        body.isMilestone,
        Number(order.rows[0]?.next ?? 1),
      ],
    );
    await recordAudit({
      companyId: req.companyId,
      projectId: req.params.id,
      userId: req.user!.id,
      action: 'create',
      entityType: 'task',
      entityId: id,
      summary: `Created task ${body.name}`,
      ip: req.ip,
    });
    const created = await db.query('SELECT * FROM project_tasks WHERE id = $1', [id]);
    res.status(201).json({ task: created.rows[0] });
  }),
);

router.patch(
  '/:id/tasks/:taskId',
  requirePermission('schedule.edit'),
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const body = taskSchema.partial().parse(req.body);
    const existing = await db.query<Record<string, unknown>>(
      'SELECT * FROM project_tasks WHERE id = $1 AND project_id = $2 AND deleted_at IS NULL',
      [req.params.taskId, req.params.id],
    );
    const task = existing.rows[0];
    if (!task) throw notFound('Task not found');

    const startDate = body.startDate ?? String(task.start_date);
    const endDate = body.endDate ?? String(task.end_date);
    assertTaskDates(startDate, endDate);

    const columnMap: Record<string, string> = {
      name: 'name',
      description: 'description',
      startDate: 'start_date',
      endDate: 'end_date',
      progress: 'progress',
      status: 'status',
      priority: 'priority',
      phaseId: 'phase_id',
      parentTaskId: 'parent_task_id',
      assigneeUserId: 'assignee_user_id',
      contractorId: 'contractor_id',
      resourceId: 'resource_id',
      wbsCode: 'wbs_code',
      isMilestone: 'is_milestone',
    };
    const sets: string[] = ['duration_days = $1'];
    const params: unknown[] = [durationFromDates(startDate, endDate)];
    Object.entries(body).forEach(([key, value]) => {
      if (value === undefined) return;
      const column = columnMap[key];
      if (!column) return;
      params.push(value === '' ? null : value);
      sets.push(`"${column}" = $${params.length}`);
    });
    params.push(req.params.taskId, req.params.id);
    await db.query(
      `UPDATE project_tasks SET ${sets.join(', ')}, updated_at = now()
        WHERE id = $${params.length - 1} AND project_id = $${params.length}`,
      params,
    );

    // Recalculate downstream dates when the schedule itself moved.
    let recalculated: Record<string, { startDate: string; endDate: string }> | null = null;
    if (body.startDate || body.endDate) {
      const schedule = await loadSchedule(req.params.id, req.companyId!);
      try {
        recalculated = recalculateSchedule(schedule.dates, schedule.deps).tasks;
      } catch (error) {
        throw conflict((error as Error).message);
      }
      for (const [taskId, dates] of Object.entries(recalculated)) {
        await db.query(
          `UPDATE project_tasks SET start_date = $1, end_date = $2,
                  duration_days = $3, updated_at = now()
            WHERE id = $4 AND project_id = $5`,
          [dates.startDate, dates.endDate, durationFromDates(dates.startDate, dates.endDate), taskId, req.params.id],
        );
      }
    }

    await recordAudit({
      companyId: req.companyId,
      projectId: req.params.id,
      userId: req.user!.id,
      action: 'update',
      entityType: 'task',
      entityId: req.params.taskId,
      summary: `Updated task ${String(task.name)}`,
      metadata: { changes: body },
      ip: req.ip,
    });

    const updated = await db.query('SELECT * FROM project_tasks WHERE id = $1', [req.params.taskId]);
    res.json({ task: updated.rows[0], recalculated });
  }),
);

router.delete(
  '/:id/tasks/:taskId',
  requirePermission('schedule.delete'),
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const { rows } = await db.query<{ name: string }>(
      `UPDATE project_tasks SET deleted_at = now() WHERE id = $1 AND project_id = $2 RETURNING name`,
      [req.params.taskId, req.params.id],
    );
    if (!rows[0]) throw notFound('Task not found');
    await recordAudit({
      companyId: req.companyId,
      projectId: req.params.id,
      userId: req.user!.id,
      action: 'delete',
      entityType: 'task',
      entityId: req.params.taskId,
      summary: `Deleted task ${rows[0].name}`,
      ip: req.ip,
    });
    res.json({ deleted: true });
  }),
);

router.post(
  '/:id/dependencies',
  requirePermission('schedule.edit'),
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const body = z
      .object({
        predecessorId: z.string().uuid(),
        successorId: z.string().uuid(),
        type: z.enum(['FS', 'SS', 'FF', 'SF']).default('FS'),
        lagDays: z.coerce.number().int().min(-365).max(365).default(0),
      })
      .parse(req.body);
    if (body.predecessorId === body.successorId) {
      throw badRequest('A task cannot depend on itself');
    }
    const tasks = await db.query<{ id: string }>(
      'SELECT id FROM project_tasks WHERE project_id = $1 AND deleted_at IS NULL',
      [req.params.id],
    );
    const ids = new Set(tasks.rows.map((row) => row.id));
    if (!ids.has(body.predecessorId) || !ids.has(body.successorId)) {
      throw badRequest('Both tasks must belong to this project');
    }
    const existingDeps = await db.query('SELECT * FROM task_dependencies WHERE project_id = $1', [req.params.id]);
    const candidate: DependencyInput[] = [
      ...existingDeps.rows.map((row) => ({
        predecessorId: String(row.predecessor_id),
        successorId: String(row.successor_id),
        type: row.type as DependencyInput['type'],
        lagDays: Number(row.lag_days),
      })),
      body,
    ];
    const cycle = findCycle([...ids], candidate);
    if (cycle) throw badRequest(`This dependency would create a cycle: ${cycle.join(' → ')}`);

    const id = uuid();
    await db.query(
      `INSERT INTO task_dependencies (id, company_id, project_id, predecessor_id, successor_id, type, lag_days)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id, req.companyId, req.params.id, body.predecessorId, body.successorId, body.type, body.lagDays],
    );
    await recordAudit({
      companyId: req.companyId,
      projectId: req.params.id,
      userId: req.user!.id,
      action: 'create',
      entityType: 'task_dependency',
      entityId: id,
      summary: `Linked tasks (${body.type})`,
      ip: req.ip,
    });
    res.status(201).json({ id });
  }),
);

router.delete(
  '/:id/dependencies/:dependencyId',
  requirePermission('schedule.edit'),
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    await db.query('DELETE FROM task_dependencies WHERE id = $1 AND project_id = $2', [
      req.params.dependencyId,
      req.params.id,
    ]);
    res.json({ deleted: true });
  }),
);

router.post(
  '/:id/baselines',
  requirePermission('schedule.create'),
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const body = z.object({ name: z.string().trim().min(2).max(120) }).parse(req.body);
    const tasks = await db.query(
      `SELECT id, name, start_date, end_date, progress, status FROM project_tasks
        WHERE project_id = $1 AND deleted_at IS NULL`,
      [req.params.id],
    );
    const id = uuid();
    await db.query(
      `INSERT INTO project_baselines (id, company_id, project_id, name, snapshot, created_by)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, req.companyId, req.params.id, body.name, JSON.stringify({ tasks: tasks.rows }), req.user!.id],
    );
    await db.query(
      `UPDATE project_tasks SET baseline_start = start_date, baseline_end = end_date
        WHERE project_id = $1 AND deleted_at IS NULL AND baseline_start IS NULL`,
      [req.params.id],
    );
    await recordAudit({
      companyId: req.companyId,
      projectId: req.params.id,
      userId: req.user!.id,
      action: 'create',
      entityType: 'baseline',
      entityId: id,
      summary: `Captured baseline ${body.name}`,
      ip: req.ip,
    });
    res.status(201).json({ id });
  }),
);

router.get(
  '/:id/baselines/:baselineId',
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const { rows } = await db.query(
      'SELECT * FROM project_baselines WHERE id = $1 AND project_id = $2',
      [req.params.baselineId, req.params.id],
    );
    if (!rows[0]) throw notFound('Baseline not found');
    res.json({ baseline: rows[0] });
  }),
);

router.post(
  '/:id/members',
  requirePermission('projects.assign'),
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const body = z
      .object({
        userId: z.string().uuid(),
        projectRole: z.string().trim().max(60).default('member'),
        roleId: z.string().uuid().optional().nullable(),
      })
      .parse(req.body);
    const member = await db.query('SELECT 1 FROM company_memberships WHERE company_id = $1 AND user_id = $2', [
      req.companyId,
      body.userId,
    ]);
    if (!member.rows.length) throw badRequest('That user is not a member of this company');
    await db.query(
      `INSERT INTO project_memberships (id, project_id, user_id, company_id, project_role, role_id)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (project_id, user_id) DO UPDATE SET project_role = EXCLUDED.project_role`,
      [uuid(), req.params.id, body.userId, req.companyId, body.projectRole, body.roleId ?? null],
    );
    await recordAudit({
      companyId: req.companyId,
      projectId: req.params.id,
      userId: req.user!.id,
      action: 'assign',
      entityType: 'project_member',
      entityId: body.userId,
      summary: 'Assigned project member',
      ip: req.ip,
    });
    res.status(201).json({ ok: true });
  }),
);

router.delete(
  '/:id/members/:membershipId',
  requirePermission('projects.assign'),
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    await db.query('DELETE FROM project_memberships WHERE id = $1 AND project_id = $2', [
      req.params.membershipId,
      req.params.id,
    ]);
    res.json({ removed: true });
  }),
);

router.get(
  '/:id/export',
  requirePermission('projects.export'),
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const project = await getProjectRow(req.companyId!, req.params.id);
    if (!project) throw notFound();
    const tasks = await db.query(
      'SELECT * FROM project_tasks WHERE project_id = $1 AND deleted_at IS NULL ORDER BY sort_order',
      [req.params.id],
    );
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="project-${project.code}.json"`);
    res.send(JSON.stringify({ exportedAt: new Date().toISOString(), project, tasks: tasks.rows }, null, 2));
  }),
);

router.get(
  '/:id/progress-suggestions',
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.id);
    const { rows } = await db.query(
      `SELECT id, name, end_date, status, progress FROM project_tasks
        WHERE project_id = $1 AND deleted_at IS NULL
          AND (end_date < CURRENT_DATE OR status = 'blocked')
        ORDER BY end_date LIMIT 20`,
      [req.params.id],
    );
    res.json({ tasks: rows, nextDate: addDays(new Date().toISOString().slice(0, 10), 1) });
  }),
);

export default router;

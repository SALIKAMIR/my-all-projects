import { Router } from 'express';
import { z } from 'zod';
import { db, withTransaction } from '../../db/client.js';
import { assertProjectAccess, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, conflict, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { uuid } from '../../lib/crypto.js';

const router = Router();
router.use(requireAuth);

const dprSchema = z.object({
  projectId: z.string().uuid(),
  siteId: z.string().uuid().optional().nullable(),
  reportDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weather: z.string().trim().max(80).optional().nullable(),
  temperatureC: z.coerce.number().min(-50).max(60).optional().nullable(),
  workforceCount: z.coerce.number().int().min(0).default(0),
  workCompleted: z.string().max(5000).optional().nullable(),
  workInProgress: z.string().max(5000).optional().nullable(),
  delays: z.string().max(2000).optional().nullable(),
  issues: z.string().max(2000).optional().nullable(),
  engineerUserId: z.string().uuid().optional().nullable(),
  clientUuid: z.string().trim().max(120).optional().nullable(),
  taskId: z.string().uuid().optional().nullable(),
  progressPercent: z.coerce.number().min(0).max(100).optional().nullable(),
  labourEntries: z
    .array(z.object({ workerCategory: z.string().min(1).max(80), count: z.coerce.number().int().min(0), hours: z.coerce.number().min(0).max(24).default(8) }))
    .max(40)
    .default([]),
  materialEntries: z
    .array(z.object({ itemId: z.string().uuid().optional().nullable(), description: z.string().max(200).optional().nullable(), quantity: z.coerce.number().min(0), unit: z.string().max(20).default('no') }))
    .max(60)
    .default([]),
  equipmentEntries: z
    .array(z.object({ equipmentId: z.string().uuid().optional().nullable(), description: z.string().max(200).optional().nullable(), hours: z.coerce.number().min(0).max(24), fuelLitres: z.coerce.number().min(0).default(0) }))
    .max(40)
    .default([]),
});

async function createDpr(input: z.infer<typeof dprSchema>, companyId: string, userId: string) {
  return withTransaction(async (tx) => {
    if (input.clientUuid) {
      const existing = await tx.query<{ id: string }>(
        'SELECT id FROM daily_progress_reports WHERE company_id = $1 AND client_uuid = $2',
        [companyId, input.clientUuid],
      );
      if (existing.rows[0]) {
        return { id: existing.rows[0].id, duplicate: true };
      }
    }
    const id = uuid();
    await tx.query(
      `INSERT INTO daily_progress_reports (id, company_id, project_id, site_id, report_date, weather, temperature_c,
                                           workforce_count, work_completed, work_in_progress, delays, issues,
                                           engineer_user_id, client_uuid, created_by, task_id, progress_percent)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        id,
        companyId,
        input.projectId,
        input.siteId ?? null,
        input.reportDate,
        input.weather ?? null,
        input.temperatureC ?? null,
        input.workforceCount,
        input.workCompleted ?? null,
        input.workInProgress ?? null,
        input.delays ?? null,
        input.issues ?? null,
        input.engineerUserId ?? userId,
        input.clientUuid ?? null,
        userId,
        input.taskId ?? null,
        input.progressPercent ?? null,
      ],
    );
    for (const entry of input.labourEntries) {
      await tx.query(
        'INSERT INTO dpr_labour_entries (id, company_id, dpr_id, worker_category, count, hours) VALUES ($1,$2,$3,$4,$5,$6)',
        [uuid(), companyId, id, entry.workerCategory, entry.count, entry.hours],
      );
    }
    for (const entry of input.materialEntries) {
      await tx.query(
        `INSERT INTO dpr_material_entries (id, company_id, dpr_id, item_id, description, quantity, unit)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [uuid(), companyId, id, entry.itemId ?? null, entry.description ?? null, entry.quantity, entry.unit],
      );
    }
    for (const entry of input.equipmentEntries) {
      await tx.query(
        `INSERT INTO dpr_equipment_entries (id, company_id, dpr_id, equipment_id, description, hours, fuel_litres)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [uuid(), companyId, id, entry.equipmentId ?? null, entry.description ?? null, entry.hours, entry.fuelLitres],
      );
    }
    return { id, duplicate: false };
  });
}

router.get(
  '/overview',
  requirePermission('site.view'),
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    if (!projectId) throw badRequest('projectId is required');
    await assertProjectAccess(req, projectId);

    const [reports, sites, labour, equipment, safety, inspections] = await Promise.all([
      db.query(
        `SELECT d.*, s.name AS site_name, u.full_name AS engineer_name,
                (SELECT SUM(count) FROM dpr_labour_entries l WHERE l.dpr_id = d.id) AS labour_total
           FROM daily_progress_reports d
           LEFT JOIN sites s ON s.id = d.site_id
           LEFT JOIN users u ON u.id = d.engineer_user_id
          WHERE d.project_id = $1 AND d.company_id = $2
          ORDER BY d.report_date DESC LIMIT 60`,
        [projectId, req.companyId],
      ),
      db.query('SELECT * FROM sites WHERE project_id = $1 AND company_id = $2 ORDER BY name', [projectId, req.companyId]),
      db.query(
        `SELECT a.work_date, a.status, COUNT(*)::int AS workers, SUM(a.hours)::numeric AS hours,
                SUM(a.overtime_hours)::numeric AS overtime
           FROM attendance a WHERE a.project_id = $1 AND a.company_id = $2
          GROUP BY a.work_date, a.status ORDER BY a.work_date DESC LIMIT 30`,
        [projectId, req.companyId],
      ),
      db.query(
        `SELECT l.usage_date, SUM(l.hours)::numeric AS hours, SUM(l.fuel_litres)::numeric AS fuel, SUM(l.cost)::numeric AS cost
           FROM equipment_usage_logs l WHERE l.project_id = $1 AND l.company_id = $2
          GROUP BY l.usage_date ORDER BY l.usage_date DESC LIMIT 30`,
        [projectId, req.companyId],
      ),
      db.query(
        `SELECT type, COUNT(*)::int AS count FROM safety_records
          WHERE project_id = $1 AND company_id = $2 AND status = 'open' GROUP BY type`,
        [projectId, req.companyId],
      ),
      db.query(
        `SELECT status, COUNT(*)::int AS count FROM inspections
          WHERE project_id = $1 AND company_id = $2 GROUP BY status`,
        [projectId, req.companyId],
      ),
    ]);

    res.json({
      reports: reports.rows,
      sites: sites.rows,
      labour: labour.rows,
      equipment: equipment.rows,
      safety: safety.rows,
      inspections: inspections.rows,
    });
  }),
);

router.get(
  '/dpr',
  requirePermission('site.view'),
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    if (!projectId) throw badRequest('projectId is required');
    await assertProjectAccess(req, projectId);
    const { rows } = await db.query(
      `SELECT d.*, s.name AS site_name, u.full_name AS engineer_name
         FROM daily_progress_reports d
         LEFT JOIN sites s ON s.id = d.site_id
         LEFT JOIN users u ON u.id = d.engineer_user_id
        WHERE d.project_id = $1 AND d.company_id = $2
        ORDER BY d.report_date DESC`,
      [projectId, req.companyId],
    );
    res.json({ reports: rows });
  }),
);

router.get(
  '/dpr/:id',
  requirePermission('site.view'),
  asyncHandler(async (req, res) => {
    const dpr = await db.query<{ project_id: string }>(
      'SELECT project_id FROM daily_progress_reports WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!dpr.rows[0]) throw notFound('Report not found');
    await assertProjectAccess(req, String(dpr.rows[0].project_id));
    const [report, labour, materials, equipment] = await Promise.all([
      db.query(
        `SELECT d.*, s.name AS site_name, u.full_name AS engineer_name, v.full_name AS verifier_name
           FROM daily_progress_reports d
           LEFT JOIN sites s ON s.id = d.site_id
           LEFT JOIN users u ON u.id = d.engineer_user_id
           LEFT JOIN users v ON v.id = d.supervisor_verified_by
          WHERE d.id = $1`,
        [req.params.id],
      ),
      db.query('SELECT * FROM dpr_labour_entries WHERE dpr_id = $1', [req.params.id]),
      db.query('SELECT * FROM dpr_material_entries WHERE dpr_id = $1', [req.params.id]),
      db.query('SELECT * FROM dpr_equipment_entries WHERE dpr_id = $1', [req.params.id]),
    ]);
    res.json({
      report: report.rows[0],
      labour: labour.rows,
      materials: materials.rows,
      equipment: equipment.rows,
    });
  }),
);

router.post(
  '/dpr',
  requirePermission('site.create'),
  asyncHandler(async (req, res) => {
    const body = dprSchema.parse(req.body);
    await assertProjectAccess(req, body.projectId);
    const result = await createDpr(body, req.companyId!, req.user!.id);
    if (!result.duplicate) {
      await recordAudit({
        companyId: req.companyId,
        projectId: body.projectId,
        userId: req.user!.id,
        action: 'create',
        entityType: 'daily_progress_report',
        entityId: result.id,
        summary: `Submitted daily progress report for ${body.reportDate}`,
        ip: req.ip,
      });
    }
    res.status(result.duplicate ? 200 : 201).json(result);
  }),
);

router.post(
  '/dpr/sync',
  requirePermission('site.create'),
  asyncHandler(async (req, res) => {
    const body = z.object({ reports: z.array(dprSchema).min(1).max(50) }).parse(req.body);
    const results: { clientUuid: string | null; id: string; duplicate: boolean; error?: string }[] = [];
    for (const report of body.reports) {
      try {
        await assertProjectAccess(req, report.projectId);
        const created = await createDpr(report, req.companyId!, req.user!.id);
        results.push({ clientUuid: report.clientUuid ?? null, id: created.id, duplicate: created.duplicate });
      } catch (error) {
        results.push({
          clientUuid: report.clientUuid ?? null,
          id: '',
          duplicate: false,
          error: (error as Error).message,
        });
      }
    }
    res.json({ results, synced: results.filter((r) => !r.error).length });
  }),
);

router.post(
  '/dpr/:id/verify',
  requirePermission('site.approve'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({ decision: z.enum(['verified', 'rejected']), note: z.string().max(1000).optional().nullable() })
      .parse(req.body);
    const dpr = await db.query<{
      project_id: string;
      report_date: string;
      status: string;
      task_id: string | null;
      progress_percent: string | null;
    }>(
      'SELECT project_id, report_date, status, task_id, progress_percent FROM daily_progress_reports WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const row = dpr.rows[0];
    if (!row) throw notFound('Report not found');
    await assertProjectAccess(req, String(row.project_id));
    if (row.status === 'verified') throw conflict('This report is already verified');
    await db.query(
      `UPDATE daily_progress_reports
          SET status = $1, supervisor_verified_by = $2, verified_at = now(), updated_at = now()
        WHERE id = $3`,
      [body.decision, req.user!.id, req.params.id],
    );

    // A verified report advances the linked task with the measured progress.
    // The greatest of reported and existing progress wins, so re-verification
    // can never move a task backwards.
    let taskUpdated: { taskId: string; progress: number } | null = null;
    if (body.decision === 'verified' && row.task_id && row.progress_percent !== null) {
      const progress = Number(row.progress_percent);
      const task = await db.query<{ id: string }>(
        `UPDATE project_tasks
            SET progress = GREATEST(progress, $1),
                status = CASE WHEN $1 >= 100 THEN 'completed'
                              WHEN status = 'planned' THEN 'in_progress'
                              ELSE status END,
                updated_at = now()
          WHERE id = $2 AND project_id = $3 AND deleted_at IS NULL
          RETURNING id`,
        [progress, row.task_id, row.project_id],
      );
      if (task.rows[0]) taskUpdated = { taskId: task.rows[0].id, progress };
    }

    await recordAudit({
      companyId: req.companyId,
      projectId: String(row.project_id),
      userId: req.user!.id,
      action: body.decision,
      entityType: 'daily_progress_report',
      entityId: req.params.id,
      summary: `Daily report ${row.report_date} ${body.decision}`,
      metadata: { note: body.note ?? null, taskUpdated },
      ip: req.ip,
    });
    res.json({ status: body.decision });
  }),
);

router.get(
  '/labour-summary',
  requirePermission('labour.view'),
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    if (!projectId) throw badRequest('projectId is required');
    await assertProjectAccess(req, projectId);
    const [byDay, bySkill, byContractor] = await Promise.all([
      db.query(
        `SELECT a.work_date, COUNT(*)::int AS workers, SUM(a.hours)::numeric AS hours
           FROM attendance a WHERE a.project_id = $1 AND a.company_id = $2
          GROUP BY a.work_date ORDER BY a.work_date DESC LIMIT 60`,
        [projectId, req.companyId],
      ),
      db.query(
        `SELECT w.skill, COUNT(DISTINCT w.id)::int AS workers, COALESCE(SUM(a.hours), 0)::numeric AS hours
           FROM labour_workers w
           LEFT JOIN attendance a ON a.worker_id = w.id AND a.project_id = $1
          WHERE w.company_id = $2 GROUP BY w.skill ORDER BY workers DESC`,
        [projectId, req.companyId],
      ),
      db.query(
        `SELECT c.name, COUNT(DISTINCT w.id)::int AS workers, COALESCE(SUM(a.hours), 0)::numeric AS hours
           FROM labour_workers w
           JOIN contractors c ON c.id = w.contractor_id
           LEFT JOIN attendance a ON a.worker_id = w.id AND a.project_id = $1
          WHERE w.company_id = $2 GROUP BY c.name ORDER BY workers DESC`,
        [projectId, req.companyId],
      ),
    ]);
    res.json({ byDay: byDay.rows, bySkill: bySkill.rows, byContractor: byContractor.rows });
  }),
);

export default router;

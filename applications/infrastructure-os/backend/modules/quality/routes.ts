import { Router } from 'express';
import { z } from 'zod';
import { db, withTransaction } from '../../db/client.js';
import { assertProjectAccess, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, conflict, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { createNotification } from '../../lib/notify.js';
import { uuid } from '../../lib/crypto.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/overview',
  requirePermission('quality.view'),
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    if (!projectId) throw badRequest('projectId is required');
    await assertProjectAccess(req, projectId);

    const [inspections, ncrs, actions, templates, safety, incidents] = await Promise.all([
      db.query(
        `SELECT i.*, u.full_name AS inspector_name,
                (SELECT COUNT(*) FROM inspection_results r WHERE r.inspection_id = i.id) AS checklist_count,
                (SELECT COUNT(*) FROM inspection_results r WHERE r.inspection_id = i.id AND r.result = 'fail') AS failures
           FROM inspections i LEFT JOIN users u ON u.id = i.inspector_user_id
          WHERE i.project_id = $1 AND i.company_id = $2 ORDER BY i.created_at DESC`,
        [projectId, req.companyId],
      ),
      db.query(
        `SELECT n.*, (SELECT COUNT(*) FROM corrective_actions a WHERE a.ncr_id = n.id AND a.status <> 'verified') AS open_actions
           FROM non_conformance_reports n
          WHERE n.project_id = $1 AND n.company_id = $2 ORDER BY n.raised_at DESC`,
        [projectId, req.companyId],
      ),
      db.query(
        `SELECT a.*, u.full_name AS assignee_name FROM corrective_actions a
           LEFT JOIN users u ON u.id = a.assignee_user_id
          WHERE a.project_id = $1 AND a.company_id = $2 ORDER BY a.due_date`,
        [projectId, req.companyId],
      ),
      db.query(
        'SELECT id, name, discipline, checklist, requires_professional_validation FROM inspection_templates WHERE company_id = $1 ORDER BY name',
        [req.companyId],
      ),
      db.query(
        `SELECT * FROM safety_records WHERE project_id = $1 AND company_id = $2 ORDER BY record_date DESC LIMIT 100`,
        [projectId, req.companyId],
      ),
      db.query(
        `SELECT * FROM incident_reports WHERE project_id = $1 AND company_id = $2 ORDER BY incident_date DESC LIMIT 100`,
        [projectId, req.companyId],
      ),
    ]);

    res.json({
      inspections: inspections.rows,
      ncrs: ncrs.rows,
      correctiveActions: actions.rows,
      templates: templates.rows,
      safety: safety.rows,
      incidents: incidents.rows,
      summary: {
        openInspections: inspections.rows.filter((row) => !['completed', 'cancelled'].includes(String(row.status))).length,
        failedInspections: inspections.rows.filter((row) => row.result === 'fail').length,
        openNcrs: ncrs.rows.filter((row) => row.status !== 'closed').length,
        openSafety: safety.rows.filter((row) => row.status === 'open').length,
        lostTimeIncidents: incidents.rows.filter((row) => Number(row.lost_time_days) > 0).length,
      },
    });
  }),
);

router.post(
  '/inspections',
  requirePermission('quality.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        projectId: z.string().uuid(),
        templateId: z.string().uuid().optional().nullable(),
        title: z.string().trim().min(3).max(200),
        number: z.string().trim().max(40).optional(),
        location: z.string().trim().max(200).optional().nullable(),
        scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
        inspectorUserId: z.string().uuid().optional().nullable(),
        notes: z.string().max(2000).optional().nullable(),
      })
      .parse(req.body);
    await assertProjectAccess(req, body.projectId);

    const id = await withTransaction(async (tx) => {
      const count = await tx.query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM inspections WHERE company_id = $1',
        [req.companyId],
      );
      const number = body.number || `INS-${String(Number(count.rows[0]?.count ?? 0) + 1).padStart(4, '0')}`;
      let checklist: { item?: string; category?: string }[] = [];
      if (body.templateId) {
        const template = await tx.query<{ checklist: unknown }>(
          'SELECT checklist FROM inspection_templates WHERE id = $1 AND company_id = $2',
          [body.templateId, req.companyId],
        );
        const raw = template.rows[0]?.checklist;
        if (Array.isArray(raw)) checklist = raw as { item?: string; category?: string }[];
      }
      const newId = uuid();
      await tx.query(
        `INSERT INTO inspections (id, company_id, project_id, template_id, number, title, location, scheduled_date,
                                  inspector_user_id, notes, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          newId,
          req.companyId,
          body.projectId,
          body.templateId ?? null,
          number,
          body.title,
          body.location ?? null,
          body.scheduledDate ?? null,
          body.inspectorUserId ?? null,
          body.notes ?? null,
          req.user!.id,
        ],
      );
      for (const [index, item] of checklist.entries()) {
        const label = typeof item === 'string' ? item : item.item ?? `Checklist item ${index + 1}`;
        await tx.query(
          `INSERT INTO inspection_results (id, company_id, inspection_id, checklist_item, category, result, sort_order)
           VALUES ($1,$2,$3,$4,$5,'pending',$6)`,
          [uuid(), req.companyId, newId, label, (item as { category?: string }).category ?? null, index],
        );
      }
      return newId;
    });

    await recordAudit({
      companyId: req.companyId,
      projectId: body.projectId,
      userId: req.user!.id,
      action: 'create',
      entityType: 'inspection',
      entityId: id,
      summary: `Raised inspection ${body.title}`,
      ip: req.ip,
    });
    res.status(201).json({ inspectionId: id });
  }),
);

router.get(
  '/inspections/:id',
  requirePermission('quality.view'),
  asyncHandler(async (req, res) => {
    const inspection = await db.query<{ project_id: string }>(
      'SELECT project_id FROM inspections WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!inspection.rows[0]) throw notFound('Inspection not found');
    await assertProjectAccess(req, String(inspection.rows[0].project_id));
    const [rows, results] = await Promise.all([
      db.query(
        `SELECT i.*, u.full_name AS inspector_name FROM inspections i
           LEFT JOIN users u ON u.id = i.inspector_user_id WHERE i.id = $1`,
        [req.params.id],
      ),
      db.query(
        'SELECT * FROM inspection_results WHERE inspection_id = $1 ORDER BY sort_order',
        [req.params.id],
      ),
    ]);
    res.json({ inspection: rows.rows[0], results: results.rows });
  }),
);

router.patch(
  '/inspections/:id/results',
  requirePermission('quality.edit'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        results: z
          .array(
            z.object({
              id: z.string().uuid().optional(),
              checklistItem: z.string().trim().min(1).max(400).optional(),
              result: z.enum(['pending', 'pass', 'fail', 'na', 'conditional']),
              comment: z.string().max(2000).optional().nullable(),
            }),
          )
          .min(1),
      })
      .parse(req.body);

    const inspection = await db.query<{ project_id: string; status: string }>(
      'SELECT project_id, status FROM inspections WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const row = inspection.rows[0];
    if (!row) throw notFound('Inspection not found');
    await assertProjectAccess(req, String(row.project_id));
    if (row.status === 'completed') throw conflict('Completed inspections are locked');

    await withTransaction(async (tx) => {
      for (const result of body.results) {
        if (result.id) {
          await tx.query(
            'UPDATE inspection_results SET result = $1, comment = $2 WHERE id = $3 AND inspection_id = $4',
            [result.result, result.comment ?? null, result.id, req.params.id],
          );
        } else if (result.checklistItem) {
          await tx.query(
            `INSERT INTO inspection_results (id, company_id, inspection_id, checklist_item, result, comment, sort_order)
             VALUES ($1,$2,$3,$4,$5,$6,
               COALESCE((SELECT MAX(sort_order) + 1 FROM inspection_results WHERE inspection_id = $3), 0))`,
            [uuid(), req.companyId, req.params.id, result.checklistItem, result.result, result.comment ?? null],
          );
        }
      }
      await tx.query("UPDATE inspections SET status = 'in_progress', updated_at = now() WHERE id = $1", [req.params.id]);
    });

    res.json({ ok: true });
  }),
);

router.post(
  '/inspections/:id/complete',
  requirePermission('quality.edit'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        result: z.enum(['pass', 'fail', 'conditional']),
        notes: z.string().max(4000).optional().nullable(),
      })
      .parse(req.body);
    const inspection = await db.query<{ project_id: string; status: string; title: string; inspector_user_id: string | null }>(
      'SELECT project_id, status, title, inspector_user_id FROM inspections WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const row = inspection.rows[0];
    if (!row) throw notFound('Inspection not found');
    await assertProjectAccess(req, String(row.project_id));
    if (row.status === 'completed') throw conflict('This inspection is already completed');
    if (body.result === 'pass') {
      const failures = await db.query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM inspection_results WHERE inspection_id = $1 AND result IN ('fail','pending')",
        [req.params.id],
      );
      if (Number(failures.rows[0]?.count ?? 0) > 0) {
        throw badRequest('A pass result requires every checklist item to be pass or not applicable');
      }
    }
    await db.query(
      `UPDATE inspections SET status = 'completed', result = $1, notes = COALESCE($2, notes),
              completed_at = now(), updated_at = now() WHERE id = $3`,
      [body.result, body.notes ?? null, req.params.id],
    );
    if (body.result === 'fail' && row.inspector_user_id) {
      await createNotification({
        companyId: req.companyId!,
        userId: row.inspector_user_id,
        title: 'Inspection failed',
        body: `${row.title} failed inspection. Raise an NCR if corrective work is required.`,
        kind: 'critical',
        link: `/quality?projectId=${row.project_id}`,
      });
    }
    await recordAudit({
      companyId: req.companyId,
      projectId: String(row.project_id),
      userId: req.user!.id,
      action: 'complete',
      entityType: 'inspection',
      entityId: req.params.id,
      summary: `Inspection completed: ${body.result}`,
      ip: req.ip,
    });
    res.json({ status: 'completed', result: body.result });
  }),
);

export default router;

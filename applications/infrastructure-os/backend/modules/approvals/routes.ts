import { Router } from 'express';
import { z } from 'zod';
import { db, withTransaction } from '../../db/client.js';
import { assertProjectAccess, hasPermission, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { createNotification } from '../../lib/notify.js';
import { uuid } from '../../lib/crypto.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  requirePermission('approvals.view'),
  asyncHandler(async (req, res) => {
    const params: unknown[] = [req.companyId];
    const where = ['company_id = $1'];
    if (typeof req.query.projectId === 'string' && req.query.projectId) {
      await assertProjectAccess(req, req.query.projectId);
      params.push(req.query.projectId);
      where.push(`project_id = $${params.length}`);
    }
    if (typeof req.query.status === 'string' && req.query.status) {
      params.push(req.query.status);
      where.push(`status = $${params.length}`);
    }
    const { rows } = await db.query(
      `SELECT a.*, u.full_name AS requested_by_name
         FROM approvals a LEFT JOIN users u ON u.id = a.requested_by
        WHERE ${where.join(' AND ')} ORDER BY a.created_at DESC LIMIT 200`,
      params,
    );
    const steps = await db.query(
      `SELECT s.*, u.full_name AS approver_name FROM approval_steps s
         LEFT JOIN users u ON u.id = s.approver_user_id
        WHERE s.company_id = $1 ORDER BY s.sequence`,
      [req.companyId],
    );
    res.json({ approvals: rows, steps: steps.rows });
  }),
);

router.get(
  '/:id',
  requirePermission('approvals.view'),
  asyncHandler(async (req, res) => {
    const approval = await db.query<{ project_id: string | null }>(
      'SELECT project_id FROM approvals WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!approval.rows[0]) throw notFound('Approval not found');
    if (approval.rows[0].project_id) await assertProjectAccess(req, String(approval.rows[0].project_id));
    const [rows, steps] = await Promise.all([
      db.query('SELECT * FROM approvals WHERE id = $1', [req.params.id]),
      db.query(
        `SELECT s.*, u.full_name AS approver_name FROM approval_steps s
           LEFT JOIN users u ON u.id = s.approver_user_id
          WHERE s.approval_id = $1 ORDER BY s.sequence`,
        [req.params.id],
      ),
    ]);
    res.json({ approval: rows.rows[0], steps: steps.rows });
  }),
);

router.post(
  '/',
  requirePermission('approvals.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        projectId: z.string().uuid().optional().nullable(),
        entityType: z.string().trim().min(2).max(60),
        entityId: z.string().uuid(),
        title: z.string().trim().min(3).max(200),
        notes: z.string().max(2000).optional().nullable(),
        approverUserIds: z.array(z.string().uuid()).min(1, 'Choose at least one approver'),
      })
      .parse(req.body);
    if (body.projectId) await assertProjectAccess(req, body.projectId);

    const approvalId = await withTransaction(async (tx) => {
      const id = uuid();
      await tx.query(
        `INSERT INTO approvals (id, company_id, project_id, entity_type, entity_id, title, requested_by, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [id, req.companyId, body.projectId ?? null, body.entityType, body.entityId, body.title, req.user!.id, body.notes ?? null],
      );
      for (const [index, approverId] of body.approverUserIds.entries()) {
        await tx.query(
          `INSERT INTO approval_steps (id, company_id, approval_id, sequence, approver_user_id)
           VALUES ($1,$2,$3,$4,$5)`,
          [uuid(), req.companyId, id, index + 1, approverId],
        );
        await createNotification(
          {
            companyId: req.companyId!,
            userId: approverId,
            title: 'Approval requested',
            body: body.title,
            kind: 'approval',
            link: `/approvals?approval=${id}`,
          },
          tx,
        );
      }
      return id;
    });

    await recordAudit({
      companyId: req.companyId,
      projectId: body.projectId ?? null,
      userId: req.user!.id,
      action: 'create',
      entityType: 'approval',
      entityId: approvalId,
      summary: `Requested approval: ${body.title}`,
      ip: req.ip,
    });
    res.status(201).json({ approvalId });
  }),
);

router.post(
  '/:id/decision',
  requirePermission('approvals.approve'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({ decision: z.enum(['approved', 'rejected']), comment: z.string().max(2000).optional().nullable() })
      .parse(req.body);

    const outcome = await withTransaction(async (tx) => {
      const approval = await tx.query<{ project_id: string | null; status: string; title: string; requested_by: string | null }>(
        'SELECT project_id, status, title, requested_by FROM approvals WHERE id = $1 AND company_id = $2',
        [req.params.id, req.companyId],
      );
      const row = approval.rows[0];
      if (!row) throw notFound('Approval not found');
      if (row.status !== 'pending') throw conflict('This approval has already been decided');

      const steps = await tx.query<{ id: string; approver_user_id: string | null; status: string }>(
        'SELECT id, approver_user_id, status FROM approval_steps WHERE approval_id = $1 ORDER BY sequence',
        [req.params.id],
      );
      const current = steps.rows.find((step) => step.status === 'pending');
      if (!current) throw conflict('There are no pending steps');
      if (current.approver_user_id && current.approver_user_id !== req.user!.id && !hasPermission(req, 'roles.manage')) {
        throw forbidden('This approval step belongs to another approver');
      }

      await tx.query(
        'UPDATE approval_steps SET status = $1, decision_at = now(), comment = $2 WHERE id = $3',
        [body.decision, body.comment ?? null, current.id],
      );

      const remaining = steps.rows.filter((step) => step.id !== current.id && step.status === 'pending');
      const finalStatus = body.decision === 'rejected' ? 'rejected' : remaining.length ? 'pending' : 'approved';
      if (finalStatus !== 'pending') {
        await tx.query('UPDATE approvals SET status = $1, completed_at = now() WHERE id = $2', [finalStatus, req.params.id]);
      }
      if (row.requested_by) {
        await createNotification(
          {
            companyId: req.companyId!,
            userId: row.requested_by,
            title: `Approval ${finalStatus === 'pending' ? 'step decided' : finalStatus}`,
            body: row.title,
            kind: finalStatus === 'rejected' ? 'warning' : 'success',
            link: `/approvals?approval=${req.params.id}`,
          },
          tx,
        );
      }
      return { status: finalStatus, projectId: row.project_id };
    });

    await recordAudit({
      companyId: req.companyId,
      projectId: outcome.projectId,
      userId: req.user!.id,
      action: body.decision,
      entityType: 'approval',
      entityId: req.params.id,
      summary: `Approval ${body.decision}`,
      metadata: { comment: body.comment ?? null },
      ip: req.ip,
    });
    res.json({ status: outcome.status });
  }),
);

router.post(
  '/:id/cancel',
  requirePermission('approvals.create'),
  asyncHandler(async (req, res) => {
    const { rows } = await db.query<{ status: string; requested_by: string | null; project_id: string | null }>(
      'SELECT status, requested_by, project_id FROM approvals WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const row = rows[0];
    if (!row) throw notFound('Approval not found');
    if (row.status !== 'pending') throw conflict('Only pending approvals can be cancelled');
    if (row.requested_by !== req.user!.id && !hasPermission(req, 'roles.manage')) throw forbidden();
    await db.query("UPDATE approvals SET status = 'cancelled', completed_at = now() WHERE id = $1", [req.params.id]);
    res.json({ cancelled: true });
  }),
);

export default router;

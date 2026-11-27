import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/client.js';
import { assertProjectAccess, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { uuid } from '../../lib/crypto.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/threads',
  requirePermission('documents.view'),
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    if (!projectId) throw badRequest('projectId is required');
    await assertProjectAccess(req, projectId);
    const { rows } = await db.query(
      `SELECT t.*, u.full_name AS created_by_name,
              (SELECT COUNT(*) FROM messages m WHERE m.thread_id = t.id) AS message_count,
              (SELECT MAX(m.created_at) FROM messages m WHERE m.thread_id = t.id) AS last_message_at,
              (SELECT m.body FROM messages m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1) AS last_message
         FROM project_threads t
         LEFT JOIN users u ON u.id = t.created_by
        WHERE t.company_id = $1 AND t.project_id = $2
        ORDER BY COALESCE((SELECT MAX(m.created_at) FROM messages m WHERE m.thread_id = t.id), t.created_at) DESC`,
      [req.companyId, projectId],
    );
    res.json({ threads: rows });
  }),
);

router.post(
  '/threads',
  requirePermission('documents.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        projectId: z.string().uuid(),
        title: z.string().trim().min(2).max(160),
        firstMessage: z.string().trim().max(4000).optional().nullable(),
      })
      .parse(req.body);
    await assertProjectAccess(req, body.projectId);
    const id = uuid();
    await db.query(
      `INSERT INTO project_threads (id, company_id, project_id, title, created_by) VALUES ($1,$2,$3,$4,$5)`,
      [id, req.companyId, body.projectId, body.title, req.user!.id],
    );
    if (body.firstMessage) {
      await db.query(
        `INSERT INTO messages (id, company_id, thread_id, sender_id, body) VALUES ($1,$2,$3,$4,$5)`,
        [uuid(), req.companyId, id, req.user!.id, body.firstMessage],
      );
    }
    await recordAudit({
      companyId: req.companyId,
      projectId: body.projectId,
      userId: req.user!.id,
      action: 'create',
      entityType: 'project_thread',
      entityId: id,
      summary: `Started discussion ${body.title}`,
      ip: req.ip,
    });
    res.status(201).json({ threadId: id });
  }),
);

router.get(
  '/threads/:id/messages',
  requirePermission('documents.view'),
  asyncHandler(async (req, res) => {
    const thread = await db.query<{ project_id: string; title: string }>(
      'SELECT project_id, title FROM project_threads WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!thread.rows[0]) throw notFound('Thread not found');
    await assertProjectAccess(req, String(thread.rows[0].project_id));
    const { rows } = await db.query(
      `SELECT m.*, u.full_name AS sender_name, u.avatar_url
         FROM messages m LEFT JOIN users u ON u.id = m.sender_id
        WHERE m.thread_id = $1 ORDER BY m.created_at`,
      [req.params.id],
    );
    res.json({ thread: thread.rows[0], messages: rows });
  }),
);

router.post(
  '/threads/:id/messages',
  requirePermission('documents.create'),
  asyncHandler(async (req, res) => {
    const body = z.object({ body: z.string().trim().min(1).max(4000) }).parse(req.body);
    const thread = await db.query<{ project_id: string; title: string }>(
      'SELECT project_id, title FROM project_threads WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!thread.rows[0]) throw notFound('Thread not found');
    await assertProjectAccess(req, String(thread.rows[0].project_id));
    const id = uuid();
    await db.query(
      `INSERT INTO messages (id, company_id, thread_id, sender_id, body) VALUES ($1,$2,$3,$4,$5)`,
      [id, req.companyId, req.params.id, req.user!.id, body.body],
    );
    const created = await db.query(
      `SELECT m.*, u.full_name AS sender_name FROM messages m LEFT JOIN users u ON u.id = m.sender_id WHERE m.id = $1`,
      [id],
    );
    res.status(201).json({ message: created.rows[0] });
  }),
);

export default router;

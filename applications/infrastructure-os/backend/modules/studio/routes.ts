import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/client.js';
import { assertProjectAccess, requireAuth } from '../../middleware/auth.js';
import { asyncHandler, badRequest, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { uuid } from '../../lib/crypto.js';

/**
 * Modeler persistence API.
 *
 * Stores an opaque-but-typed document (3D objects + 2D sketch) per project.
 * Ownership is always scoped by company_id and, when a project is attached, by
 * assertProjectAccess — the client never supplies its own company id.
 */
const router = Router();
router.use(requireAuth);

const MAX_DOCUMENT_BYTES = 3_500_000;

const documentSchema = z
  .object({
    version: z.number().optional(),
    name: z.string().max(200).optional(),
    projectId: z.string().uuid().nullable().optional(),
    activeId: z.string().max(120).nullable().optional(),
    objects: z.array(z.unknown()).max(600).optional(),
    sketch: z.unknown().optional(),
  })
  .passthrough();

const saveSchema = z.object({
  projectId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(120),
  document: documentSchema,
});

interface ModelRow {
  id: string;
  name: string;
  project_id: string | null;
  project_name: string | null;
  updated_at: string;
}

const summary = (row: ModelRow) => ({
  id: row.id,
  name: row.name,
  projectId: row.project_id,
  projectName: row.project_name,
  updatedAt: row.updated_at,
});

function assertDocumentSize(document: unknown): void {
  const size = JSON.stringify(document).length;
  if (size > MAX_DOCUMENT_BYTES) {
    throw badRequest('This model is too large to store (limit ≈ 3.5 MB).');
  }
}

router.get(
  '/models',
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    if (projectId) await assertProjectAccess(req, projectId);

    const { rows } = await db.query<ModelRow>(
      `SELECT m.id, m.name, m.project_id, p.name AS project_name, m.updated_at
         FROM model_documents m
         LEFT JOIN projects p ON p.id = m.project_id
        WHERE m.company_id = $1 AND m.deleted_at IS NULL
          ${projectId ? 'AND m.project_id = $2' : ''}
        ORDER BY m.updated_at DESC
        LIMIT 50`,
      projectId ? [req.companyId, projectId] : [req.companyId],
    );

    res.json({ models: rows.map(summary) });
  }),
);

router.get(
  '/models/:id',
  asyncHandler(async (req, res) => {
    const { rows } = await db.query<ModelRow & { document: unknown }>(
      `SELECT id, name, project_id, NULL::text AS project_name, updated_at, document
         FROM model_documents
        WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL`,
      [req.params.id, req.companyId],
    );
    const row = rows[0];
    if (!row) throw notFound('Model not found');
    if (row.project_id) await assertProjectAccess(req, row.project_id);

    res.json({
      model: {
        ...summary(row),
        document: row.document,
      },
    });
  }),
);

router.post(
  '/models',
  asyncHandler(async (req, res) => {
    const body = saveSchema.parse(req.body);
    const projectId = body.projectId ?? null;
    if (projectId) await assertProjectAccess(req, projectId);
    assertDocumentSize(body.document);

    const id = uuid();
    const { rows } = await db.query<ModelRow>(
      `INSERT INTO model_documents (id, company_id, project_id, name, document, created_by)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6)
       RETURNING id, name, project_id, updated_at`,
      [id, req.companyId, projectId, body.name, JSON.stringify(body.document), req.user?.id ?? null],
    );

    await recordAudit(
      {
        companyId: req.companyId,
        projectId,
        userId: req.user?.id ?? null,
        action: 'model.create',
        entityType: 'model_document',
        entityId: id,
        summary: `Created model “${body.name}”`,
        ip: req.ip ?? null,
      },
    );

    res.status(201).json({ model: summary({ ...rows[0], project_name: null }) });
  }),
);

router.put(
  '/models/:id',
  asyncHandler(async (req, res) => {
    const body = saveSchema.parse(req.body);
    const projectId = body.projectId ?? null;
    if (projectId) await assertProjectAccess(req, projectId);
    assertDocumentSize(body.document);

    const existing = await db.query<{ id: string; project_id: string | null }>(
      'SELECT id, project_id FROM model_documents WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL',
      [req.params.id, req.companyId],
    );
    const row = existing.rows[0];
    if (!row) throw notFound('Model not found');
    if (row.project_id) await assertProjectAccess(req, row.project_id);

    const { rows } = await db.query<ModelRow>(
      `UPDATE model_documents
          SET name = $3, project_id = $4, document = $5::jsonb, updated_at = now()
        WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL
        RETURNING id, name, project_id, updated_at`,
      [req.params.id, req.companyId, body.name, projectId, JSON.stringify(body.document)],
    );

    await recordAudit(
      {
        companyId: req.companyId,
        projectId,
        userId: req.user?.id ?? null,
        action: 'model.update',
        entityType: 'model_document',
        entityId: req.params.id,
        summary: `Saved model “${body.name}”`,
        ip: req.ip ?? null,
      },
    );

    res.json({ model: summary({ ...rows[0], project_name: null }) });
  }),
);

router.delete(
  '/models/:id',
  asyncHandler(async (req, res) => {
    const { rows } = await db.query<{ id: string; project_id: string | null; name: string }>(
      `UPDATE model_documents
          SET deleted_at = now()
        WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL
        RETURNING id, project_id, name`,
      [req.params.id, req.companyId],
    );
    const row = rows[0];
    if (!row) throw notFound('Model not found');
    if (row.project_id) await assertProjectAccess(req, row.project_id);

    await recordAudit(
      {
        companyId: req.companyId,
        projectId: row.project_id,
        userId: req.user?.id ?? null,
        action: 'model.delete',
        entityType: 'model_document',
        entityId: row.id,
        summary: `Deleted model “${row.name}”`,
        ip: req.ip ?? null,
      },
    );

    res.json({ deleted: true });
  }),
);

export default router;

import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import { z } from 'zod';
import { db } from '../../db/client.js';
import { env } from '../../config/env.js';
import { assertProjectAccess, hasPermission, isClientUser, requireAuth, requirePermission } from '../../middleware/auth.js';
import { asyncHandler, badRequest, forbidden, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { checksum, uuid } from '../../lib/crypto.js';
import { getStorage } from '../../lib/storage.js';

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.uploadMaxBytes },
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    if (!projectId) throw badRequest('projectId is required');
    await assertProjectAccess(req, projectId);
    const client = isClientUser(req);
    const { rows } = await db.query(
      `SELECT d.*, u.full_name AS owner_name,
              v.id AS current_version_id, v.file_name, v.mime, v.size, v.storage_key
         FROM documents d
         LEFT JOIN users u ON u.id = d.owner_id
         LEFT JOIN document_versions v ON v.document_id = d.id AND v.version = d.current_version
        WHERE d.project_id = $1 AND d.company_id = $2 AND d.deleted_at IS NULL
          ${client ? "AND d.visibility = 'client' AND d.status = 'approved'" : ''}
        ORDER BY d.updated_at DESC`,
      [projectId, req.companyId],
    );
    res.json({ documents: rows });
  }),
);

router.post(
  '/',
  requirePermission('documents.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        projectId: z.string().uuid(),
        title: z.string().trim().min(2).max(200),
        category: z.string().trim().max(80).default('general'),
        description: z.string().trim().max(2000).optional().nullable(),
        tags: z.array(z.string().max(40)).max(20).default([]),
        visibility: z.enum(['internal', 'client', 'public']).default('internal'),
      })
      .parse(req.body);
    await assertProjectAccess(req, body.projectId);
    const id = uuid();
    const { rows } = await db.query(
      `INSERT INTO documents (id, company_id, project_id, title, category, description, tags, visibility, owner_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        id,
        req.companyId,
        body.projectId,
        body.title,
        body.category,
        body.description ?? null,
        JSON.stringify(body.tags),
        body.visibility,
        req.user!.id,
      ],
    );
    await recordAudit({
      companyId: req.companyId,
      projectId: body.projectId,
      userId: req.user!.id,
      action: 'create',
      entityType: 'document',
      entityId: id,
      summary: `Created document ${body.title}`,
      ip: req.ip,
    });
    res.status(201).json({ document: rows[0] });
  }),
);

router.post(
  '/:id/versions',
  requirePermission('documents.create'),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const document = await db.query<{ project_id: string; current_version: number; title: string }>(
      'SELECT project_id, current_version, title FROM documents WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const doc = document.rows[0];
    if (!doc) throw notFound('Document not found');
    await assertProjectAccess(req, String(doc.project_id));
    if (!req.file) throw badRequest('Attach a file to upload');

    const stored = await getStorage().save({
      buffer: req.file.buffer,
      fileName: req.file.originalname,
      mime: req.file.mimetype || 'application/octet-stream',
    });
    const version = doc.current_version + 1;
    const id = uuid();
    await db.query(
      `INSERT INTO document_versions (id, company_id, document_id, version, file_name, mime, size, storage_key, checksum, notes, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        id,
        req.companyId,
        req.params.id,
        version,
        stored.name,
        stored.mime,
        stored.size,
        stored.key,
        checksum(req.file.buffer),
        (req.body?.notes as string) ?? null,
        req.user!.id,
      ],
    );
    await db.query(
      "UPDATE documents SET current_version = $1, status = 'in_review', updated_at = now() WHERE id = $2",
      [version, req.params.id],
    );
    await recordAudit({
      companyId: req.companyId,
      projectId: String(doc.project_id),
      userId: req.user!.id,
      action: 'upload',
      entityType: 'document',
      entityId: req.params.id,
      summary: `Uploaded v${version} of ${doc.title}`,
      metadata: { fileName: stored.name, size: stored.size },
      ip: req.ip,
    });
    res.status(201).json({ versionId: id, version });
  }),
);

router.get(
  '/:id/versions',
  asyncHandler(async (req, res) => {
    const document = await db.query<{ project_id: string; visibility: string; status: string }>(
      'SELECT project_id, visibility, status FROM documents WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!document.rows[0]) throw notFound('Document not found');
    await assertProjectAccess(req, String(document.rows[0].project_id));
    if (isClientUser(req) && (document.rows[0].visibility !== 'client' || document.rows[0].status !== 'approved')) {
      throw forbidden('This document is not shared with clients');
    }
    const { rows } = await db.query(
      `SELECT v.id, v.version, v.file_name, v.mime, v.size, v.notes, v.created_at, u.full_name AS uploaded_by_name
         FROM document_versions v LEFT JOIN users u ON u.id = v.uploaded_by
        WHERE v.document_id = $1 ORDER BY v.version DESC`,
      [req.params.id],
    );
    res.json({ versions: rows });
  }),
);

router.get(
  '/:id/versions/:versionId/file',
  asyncHandler(async (req, res) => {
    const document = await db.query<{ project_id: string; visibility: string; status: string }>(
      'SELECT project_id, visibility, status FROM documents WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!document.rows[0]) throw notFound('Document not found');
    await assertProjectAccess(req, String(document.rows[0].project_id));
    const version = await db.query<{ storage_key: string; file_name: string; mime: string }>(
      'SELECT storage_key, file_name, mime FROM document_versions WHERE id = $1 AND document_id = $2',
      [req.params.versionId, req.params.id],
    );
    if (!version.rows[0]) throw notFound('Version not found');
    const filePath = getStorage().resolvePath(version.rows[0].storage_key);
    if (!fs.existsSync(filePath)) throw notFound('Stored file is missing on disk');
    const download = req.query.download === '1';
    res.setHeader('Content-Type', version.rows[0].mime || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${download ? 'attachment' : 'inline'}; filename="${encodeURIComponent(version.rows[0].file_name)}"`,
    );
    res.setHeader('Cache-Control', 'private, max-age=60');
    fs.createReadStream(filePath).pipe(res);
  }),
);

router.get(
  '/:id/annotations',
  asyncHandler(async (req, res) => {
    const document = await db.query<{ project_id: string }>(
      'SELECT project_id FROM documents WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!document.rows[0]) throw notFound('Document not found');
    await assertProjectAccess(req, String(document.rows[0].project_id));
    const versionId = typeof req.query.versionId === 'string' ? req.query.versionId : '';
    const params: unknown[] = [req.params.id];
    let clause = '';
    if (versionId) {
      params.push(versionId);
      clause = ' AND version_id = $2';
    }
    const { rows } = await db.query(
      `SELECT a.*, u.full_name AS author_name FROM document_annotations a
         LEFT JOIN users u ON u.id = a.author_id
        WHERE a.document_id = $1${clause} ORDER BY a.page, a.created_at`,
      params,
    );
    res.json({ annotations: rows });
  }),
);

router.post(
  '/:id/annotations',
  requirePermission('documents.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        versionId: z.string().uuid(),
        page: z.coerce.number().int().min(1).default(1),
        type: z.enum(['highlight', 'note', 'measurement', 'stamp']).default('highlight'),
        geometry: z.record(z.unknown()).default({}),
        text: z.string().max(2000).optional().nullable(),
        color: z.string().max(20).default('#f59e0b'),
      })
      .parse(req.body);
    const document = await db.query<{ project_id: string }>(
      'SELECT project_id FROM documents WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!document.rows[0]) throw notFound('Document not found');
    await assertProjectAccess(req, String(document.rows[0].project_id));
    const id = uuid();
    await db.query(
      `INSERT INTO document_annotations (id, company_id, document_id, version_id, page, type, geometry, text, color, author_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        id,
        req.companyId,
        req.params.id,
        body.versionId,
        body.page,
        body.type,
        JSON.stringify(body.geometry),
        body.text ?? null,
        body.color,
        req.user!.id,
      ],
    );
    res.status(201).json({ id });
  }),
);

router.delete(
  '/:id/annotations/:annotationId',
  requirePermission('documents.create'),
  asyncHandler(async (req, res) => {
    const document = await db.query<{ project_id: string }>(
      'SELECT project_id FROM documents WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!document.rows[0]) throw notFound('Document not found');
    await assertProjectAccess(req, String(document.rows[0].project_id));
    await db.query('DELETE FROM document_annotations WHERE id = $1 AND document_id = $2', [
      req.params.annotationId,
      req.params.id,
    ]);
    res.json({ deleted: true });
  }),
);

router.patch(
  '/:id',
  requirePermission('documents.edit'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        title: z.string().trim().min(2).max(200).optional(),
        category: z.string().trim().max(80).optional(),
        description: z.string().trim().max(2000).optional().nullable(),
        status: z.enum(['draft', 'in_review', 'approved', 'superseded', 'archived']).optional(),
        visibility: z.enum(['internal', 'client', 'public']).optional(),
        tags: z.array(z.string().max(40)).max(20).optional(),
      })
      .parse(req.body);
    const document = await db.query<{ project_id: string; status: string; title: string }>(
      'SELECT project_id, status, title FROM documents WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!document.rows[0]) throw notFound('Document not found');
    await assertProjectAccess(req, String(document.rows[0].project_id));
    if (body.status === 'approved' && !hasPermission(req, 'documents.approve')) {
      throw forbidden('You cannot approve documents');
    }
    const map: Record<string, string> = {
      title: 'title',
      category: 'category',
      description: 'description',
      status: 'status',
      visibility: 'visibility',
      tags: 'tags',
    };
    const sets: string[] = [];
    const params: unknown[] = [];
    Object.entries(body).forEach(([key, value]) => {
      if (value === undefined) return;
      params.push(key === 'tags' ? JSON.stringify(value) : value);
      sets.push(`"${map[key]}" = $${params.length}`);
    });
    if (!sets.length) throw badRequest('Nothing to update');
    params.push(req.params.id);
    await db.query(`UPDATE documents SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length}`, params);
    await recordAudit({
      companyId: req.companyId,
      projectId: String(document.rows[0].project_id),
      userId: req.user!.id,
      action: body.status ? 'approval' : 'update',
      entityType: 'document',
      entityId: req.params.id,
      summary: `${body.status ? 'Changed status of' : 'Updated'} document ${document.rows[0].title}`,
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

router.delete(
  '/:id',
  requirePermission('documents.delete'),
  asyncHandler(async (req, res) => {
    const document = await db.query<{ project_id: string; title: string }>(
      'SELECT project_id, title FROM documents WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!document.rows[0]) throw notFound('Document not found');
    await assertProjectAccess(req, String(document.rows[0].project_id));
    await db.query('UPDATE documents SET deleted_at = now() WHERE id = $1', [req.params.id]);
    await recordAudit({
      companyId: req.companyId,
      projectId: String(document.rows[0].project_id),
      userId: req.user!.id,
      action: 'delete',
      entityType: 'document',
      entityId: req.params.id,
      summary: `Archived document ${document.rows[0].title}`,
      ip: req.ip,
    });
    res.json({ deleted: true });
  }),
);

export default router;

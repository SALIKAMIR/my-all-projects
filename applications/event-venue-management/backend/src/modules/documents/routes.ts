import { Router } from 'express';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '../../database/prisma.js';
import { auth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { ApiError, asyncHandler, parsePagination } from '../../utils/http.js';
import { writeAudit } from '../../utils/audit.js';
import { env } from '../../config/env.js';

export const documentsRouter = Router();
documentsRouter.use(requireAuth, requirePermission('documents.read'));

const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
]);

fs.mkdirSync(env.uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, env.uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 10);
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(new ApiError(400, 'This file type is not allowed. Upload PDF, image, text, Word, Excel or ZIP files.', 'UNSUPPORTED_FILE'));
      return;
    }
    cb(null, true);
  },
});

const ENTITIES = ['EVENT', 'VENUE', 'CLIENT', 'VENDOR', 'BOOKING', 'INVOICE', 'ORGANIZATION'] as const;

async function assertEntityBelongs(orgId: string, entityType: string, entityId?: string | null) {
  if (!entityId || entityType === 'ORGANIZATION') return;
  const checks: Record<string, () => Promise<unknown>> = {
    EVENT: () => prisma.event.findFirst({ where: { id: entityId, orgId } }),
    VENUE: () => prisma.venue.findFirst({ where: { id: entityId, orgId } }),
    CLIENT: () => prisma.client.findFirst({ where: { id: entityId, orgId } }),
    VENDOR: () => prisma.vendor.findFirst({ where: { id: entityId, orgId } }),
    BOOKING: () => prisma.booking.findFirst({ where: { id: entityId, orgId } }),
    INVOICE: () => prisma.invoice.findFirst({ where: { id: entityId, orgId } }),
  };
  const check = checks[entityType];
  if (!check) throw ApiError.badRequest('Unknown document entity.');
  const record = await check();
  if (!record) throw ApiError.badRequest('The linked record does not belong to this organization.');
}

documentsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const { skip, take, page, pageSize } = parsePagination(req.query);
    const q = String(req.query.q ?? '').trim();
    const where = {
      orgId: ctx.orgId,
      ...(q ? { name: { contains: q, mode: 'insensitive' as const } } : {}),
      ...(req.query.category ? { category: String(req.query.category) as never } : {}),
      ...(req.query.entityType ? { entityType: String(req.query.entityType) as never } : {}),
      ...(req.query.entityId ? { entityId: String(req.query.entityId) } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.document.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { uploadedBy: { select: { id: true, name: true } } },
      }),
      prisma.document.count({ where }),
    ]);
    res.json({ items, total, page, pageSize });
  }),
);

documentsRouter.post(
  '/',
  requirePermission('documents.write'),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    if (!req.file) throw ApiError.badRequest('Choose a file to upload.');

    try {
      const body = z
        .object({
          entityType: z.enum(ENTITIES).default('ORGANIZATION'),
          entityId: z.string().cuid().optional(),
          category: z
            .enum(['CONTRACT', 'INVOICE', 'RECEIPT', 'PROPOSAL', 'FLOOR_PLAN', 'PERMIT', 'IMAGE', 'OTHER'])
            .default('OTHER'),
          name: z.string().trim().max(160).optional(),
        })
        .parse(req.body);

      if (body.entityType !== 'ORGANIZATION' && !body.entityId) {
        throw ApiError.badRequest('Select the record this document belongs to.');
      }
      await assertEntityBelongs(ctx.orgId, body.entityType, body.entityId);

      const document = await prisma.document.create({
        data: {
          orgId: ctx.orgId,
          entityType: body.entityType,
          entityId: body.entityId ?? null,
          eventId: body.entityType === 'EVENT' ? body.entityId : null,
          venueId: body.entityType === 'VENUE' ? body.entityId : null,
          clientId: body.entityType === 'CLIENT' ? body.entityId : null,
          vendorId: body.entityType === 'VENDOR' ? body.entityId : null,
          bookingId: body.entityType === 'BOOKING' ? body.entityId : null,
          name: body.name?.trim() || req.file.originalname,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size,
          storageKey: req.file.filename,
          category: body.category,
          uploadedById: ctx.userId,
        },
      });

      await writeAudit({
        orgId: ctx.orgId,
        userId: ctx.userId,
        action: 'document.uploaded',
        entityType: 'document',
        entityId: document.id,
        summary: `Uploaded ${document.name}`,
        ip: req.ip,
      });
      res.status(201).json({ document });
    } catch (error) {
      await fsp.unlink(req.file.path).catch(() => undefined);
      throw error;
    }
  }),
);

documentsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const document = await prisma.document.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!document) throw ApiError.notFound('Document not found');

    const filePath = path.join(env.uploadsDir, path.basename(document.storageKey));
    if (!fs.existsSync(filePath)) throw ApiError.notFound('The stored file is missing.');

    res.setHeader('Content-Type', document.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${document.originalName.replace(/["\\]/g, '')}"`);
    res.sendFile(filePath);
  }),
);

documentsRouter.delete(
  '/:id',
  requirePermission('documents.write'),
  asyncHandler(async (req, res) => {
    const ctx = auth(req);
    const document = await prisma.document.findFirst({ where: { id: req.params.id, orgId: ctx.orgId } });
    if (!document) throw ApiError.notFound('Document not found');
    if (document.uploadedById !== ctx.userId && !['OWNER', 'ADMIN'].includes(ctx.role)) {
      throw ApiError.forbidden('Only the uploader or an administrator can delete this document.');
    }
    await prisma.document.delete({ where: { id: document.id } });
    await fsp.unlink(path.join(env.uploadsDir, path.basename(document.storageKey))).catch(() => undefined);
    await writeAudit({
      orgId: ctx.orgId,
      userId: ctx.userId,
      action: 'document.deleted',
      entityType: 'document',
      entityId: document.id,
      summary: `Deleted ${document.name}`,
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

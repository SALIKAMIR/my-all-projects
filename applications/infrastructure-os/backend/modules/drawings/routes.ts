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
import { asyncHandler, badRequest, forbidden, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { uuid } from '../../lib/crypto.js';
import { drawingToSvg, type DrawingGeometry } from './svg.js';

const router = Router();
router.use(requireAuth);

const objectSchema = z
  .object({
    id: z.string().min(1),
    type: z.enum([
      'wall',
      'line',
      'rectangle',
      'polygon',
      'door',
      'window',
      'room',
      'column',
      'dimension',
      'text',
      'measurement',
      'linear-dimension',
      'aligned-dimension',
      'angular-dimension',
      'radial-dimension',
      'diameter-dimension',
      'hatch',
      'beam',
      'slab',
      'stair',
      'note',
      'spline',
      'circle',
      'arc',
      'ellipse',
      'polyline',
    ]),
    layerId: z.string().optional(),
    x: z.number().optional(),
    y: z.number().optional(),
    width: z.number().optional(),
    height: z.number().optional(),
    rotation: z.number().optional(),
    points: z.array(z.object({ x: z.number(), y: z.number() })).optional(),
    label: z.string().max(400).optional(),
    color: z.string().max(30).optional(),
    strokeWidth: z.number().min(0).max(5000).optional(),
    opacity: z.number().min(0).max(1).optional(),
    lineCap: z.string().max(20).optional(),
    lineJoin: z.string().max(20).optional(),
    lineType: z.string().max(20).optional(),
    discipline: z.string().max(40).optional(),
    category: z.string().max(40).optional(),
    sortOrder: z.number().optional(),
    createdAt: z.string().max(60).optional(),
    engineering: z.record(z.unknown()).optional(),
    props: z.record(z.unknown()).optional(),
  })
  .passthrough();

const layerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  color: z.string().max(30).optional(),
  visible: z.boolean().optional(),
  locked: z.boolean().optional(),
  lineWeight: z.number().min(0).max(5).optional(),
  lineType: z.string().max(20).optional(),
  transparency: z.number().min(0).max(1).optional(),
  discipline: z.string().max(40).optional(),
  sortOrder: z.number().optional(),
  isDefault: z.boolean().optional(),
});

const geometrySchema = z.object({
  objects: z.array(objectSchema).max(5000).default([]),
  layers: z.array(layerSchema).max(60).default([]),
  units: z.enum(['mm', 'cm', 'm', 'ft', 'in', 'ftin']).default('mm'),
  meta: z.record(z.unknown()).optional(),
});

const DEFAULT_LAYERS = [
  { id: 'layer-walls', name: 'Walls', color: '#e5e7eb', visible: true, locked: false },
  { id: 'layer-openings', name: 'Doors & Windows', color: '#f59e0b', visible: true, locked: false },
  { id: 'layer-rooms', name: 'Rooms', color: '#93c5fd', visible: true, locked: false },
  { id: 'layer-annotations', name: 'Annotations', color: '#34d399', visible: true, locked: false },
];

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    if (!projectId) throw badRequest('projectId is required');
    await assertProjectAccess(req, projectId);
    const { rows } = await db.query(
      `SELECT d.*, b.name AS building_name, f.name AS floor_name,
              (SELECT COUNT(*) FROM drawing_versions v WHERE v.drawing_id = d.id) AS version_count
         FROM drawings d
         LEFT JOIN buildings b ON b.id = d.building_id
         LEFT JOIN building_floors f ON f.id = d.floor_id
        WHERE d.project_id = $1 AND d.company_id = $2 AND d.deleted_at IS NULL
        ORDER BY d.number`,
      [projectId, req.companyId],
    );
    const filtered = isClientUser(req) ? rows.filter((row) => row.status === 'approved') : rows;
    res.json({ drawings: filtered });
  }),
);

router.post(
  '/',
  requirePermission('drawings.create'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        projectId: z.string().uuid(),
        number: z.string().trim().min(1).max(40),
        title: z.string().trim().min(2).max(200),
        discipline: z.enum(['architectural', 'structural', 'mep', 'civil', 'landscape', 'interior']).default('architectural'),
        category: z.string().trim().max(80).default('general-arrangement'),
        scale: z.string().trim().max(20).default('1:100'),
        units: z.enum(['mm', 'cm', 'm', 'ft', 'in', 'ftin']).default('mm'),
        buildingId: z.string().uuid().optional().nullable(),
        floorId: z.string().uuid().optional().nullable(),
        template: z.enum(['blank', 'grid', 'residential', 'commercial']).default('blank'),
      })
      .parse(req.body);
    await assertProjectAccess(req, body.projectId);

    const exists = await db.query('SELECT 1 FROM drawings WHERE project_id = $1 AND number = $2', [
      body.projectId,
      body.number,
    ]);
    if (exists.rows.length) throw badRequest('That drawing number already exists in this project');

    const layers = DEFAULT_LAYERS.map((layer) => ({ ...layer }));
    const objects =
      body.template === 'grid'
        ? []
        : body.template === 'residential'
          ? [
              { id: uuid(), type: 'wall', layerId: 'layer-walls', points: [{ x: 0, y: 0 }, { x: 12000, y: 0 }], strokeWidth: 200, color: '#e5e7eb' },
              { id: uuid(), type: 'wall', layerId: 'layer-walls', points: [{ x: 12000, y: 0 }, { x: 12000, y: 9000 }], strokeWidth: 200, color: '#e5e7eb' },
              { id: uuid(), type: 'wall', layerId: 'layer-walls', points: [{ x: 12000, y: 9000 }, { x: 0, y: 9000 }], strokeWidth: 200, color: '#e5e7eb' },
              { id: uuid(), type: 'wall', layerId: 'layer-walls', points: [{ x: 0, y: 9000 }, { x: 0, y: 0 }], strokeWidth: 200, color: '#e5e7eb' },
              { id: uuid(), type: 'room', layerId: 'layer-rooms', x: 300, y: 300, width: 5400, height: 4500, label: 'Living', color: '#93c5fd', strokeWidth: 40 },
              { id: uuid(), type: 'room', layerId: 'layer-rooms', x: 6300, y: 300, width: 5400, height: 2700, label: 'Kitchen', color: '#93c5fd', strokeWidth: 40 },
            ]
          : [];

    const id = uuid();
    const nativeData = { objects, layers, units: body.units, meta: { template: body.template } };
    await withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO drawings (id, company_id, project_id, building_id, floor_id, number, title, discipline,
                              category, scale, units, native_data, created_by, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13)`,
        [
          id,
          req.companyId,
          body.projectId,
          body.buildingId ?? null,
          body.floorId ?? null,
          body.number,
          body.title,
          body.discipline,
          body.category,
          body.scale,
          body.units,
          JSON.stringify(nativeData),
          req.user!.id,
        ],
      );
      for (const [index, layer] of layers.entries()) {
        await tx.query(
          `INSERT INTO drawing_layers (id, company_id, drawing_id, name, color, visible, locked, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [uuid(), req.companyId, id, layer.name, layer.color, layer.visible, layer.locked, index],
        );
      }
    });

    await recordAudit({
      companyId: req.companyId,
      projectId: body.projectId,
      userId: req.user!.id,
      action: 'create',
      entityType: 'drawing',
      entityId: id,
      summary: `Created drawing ${body.number}`,
      ip: req.ip,
    });
    const created = await db.query('SELECT * FROM drawings WHERE id = $1', [id]);
    res.status(201).json({ drawing: created.rows[0] });
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const { rows } = await db.query('SELECT * FROM drawings WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL', [
      req.params.id,
      req.companyId,
    ]);
    const drawing = rows[0];
    if (!drawing) throw notFound('Drawing not found');
    await assertProjectAccess(req, String(drawing.project_id));
    if (isClientUser(req) && drawing.status !== 'approved') throw forbidden('This drawing is not issued to clients yet');

    const [versions, comments, annotations] = await Promise.all([
      db.query(
        `SELECT v.id, v.revision, v.description, v.approval_status, v.created_at, u.full_name AS created_by_name
           FROM drawing_versions v LEFT JOIN users u ON u.id = v.created_by
          WHERE v.drawing_id = $1 ORDER BY v.created_at DESC`,
        [req.params.id],
      ),
      db.query(
        `SELECT c.*, u.full_name AS author_name FROM drawing_comments c
           LEFT JOIN users u ON u.id = c.author_id
          WHERE c.drawing_id = $1 ORDER BY c.created_at DESC`,
        [req.params.id],
      ),
      db.query('SELECT * FROM drawing_annotations WHERE drawing_id = $1', [req.params.id]),
    ]);

    res.json({
      drawing,
      versions: versions.rows,
      comments: comments.rows,
      annotations: annotations.rows,
      canEdit: hasPermission(req, 'drawings.edit') && !isClientUser(req),
      canApprove: hasPermission(req, 'drawings.approve'),
    });
  }),
);

router.patch(
  '/:id',
  requirePermission('drawings.edit'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        title: z.string().trim().min(2).max(200).optional(),
        discipline: z.enum(['architectural', 'structural', 'mep', 'civil', 'landscape', 'interior']).optional(),
        category: z.string().trim().max(80).optional(),
        scale: z.string().trim().max(20).optional(),
        units: z.enum(['mm', 'cm', 'm', 'ft', 'in', 'ftin']).optional(),
        status: z.enum(['draft', 'in_review', 'approved', 'rejected', 'superseded', 'archived']).optional(),
        buildingId: z.string().uuid().nullable().optional(),
        floorId: z.string().uuid().nullable().optional(),
      })
      .parse(req.body);

    const existing = await db.query<{ project_id: string; status: string; number: string }>(
      'SELECT project_id, status, number FROM drawings WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const drawing = existing.rows[0];
    if (!drawing) throw notFound('Drawing not found');
    await assertProjectAccess(req, String(drawing.project_id));
    if (body.status && body.status !== drawing.status && ['approved', 'rejected'].includes(body.status)) {
      if (!hasPermission(req, 'drawings.approve')) throw forbidden('You cannot approve drawings');
    }

    const map: Record<string, string> = {
      title: 'title',
      discipline: 'discipline',
      category: 'category',
      scale: 'scale',
      units: 'units',
      status: 'status',
      buildingId: 'building_id',
      floorId: 'floor_id',
    };
    const sets: string[] = [];
    const params: unknown[] = [];
    Object.entries(body).forEach(([key, value]) => {
      if (value === undefined) return;
      params.push(value === '' ? null : value);
      sets.push(`"${map[key]}" = $${params.length}`);
    });
    if (!sets.length) throw badRequest('Nothing to update');
    params.push(req.params.id, req.companyId);
    await db.query(
      `UPDATE drawings SET ${sets.join(', ')}, updated_at = now()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    await recordAudit({
      companyId: req.companyId,
      projectId: String(drawing.project_id),
      userId: req.user!.id,
      action: body.status ? 'approval' : 'update',
      entityType: 'drawing',
      entityId: req.params.id,
      summary: body.status ? `Drawing ${drawing.number} marked ${body.status}` : 'Updated drawing metadata',
      metadata: { changes: body },
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

router.put(
  '/:id/geometry',
  requirePermission('drawings.edit'),
  asyncHandler(async (req, res) => {
    const geometry = geometrySchema.parse(req.body) as DrawingGeometry;
    const existing = await db.query<{ project_id: string; number: string; status: string }>(
      'SELECT project_id, number, status FROM drawings WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const drawing = existing.rows[0];
    if (!drawing) throw notFound('Drawing not found');
    await assertProjectAccess(req, String(drawing.project_id));
    if (drawing.status === 'approved' && !hasPermission(req, 'drawings.approve')) {
      throw forbidden('This drawing is approved. Create a revision before editing.');
    }

    await withTransaction(async (tx) => {
      await tx.query(
        'UPDATE drawings SET native_data = $1, units = $2, updated_by = $3, updated_at = now() WHERE id = $4',
        [JSON.stringify(geometry), geometry.units ?? 'mm', req.user!.id, req.params.id],
      );
      await tx.query('DELETE FROM drawing_layers WHERE drawing_id = $1', [req.params.id]);
      for (const [index, layer] of (geometry.layers ?? []).entries()) {
        await tx.query(
          `INSERT INTO drawing_layers (id, company_id, drawing_id, name, color, visible, locked, line_weight,
                                       line_type, transparency, discipline, is_default, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [
            uuid(),
            req.companyId,
            req.params.id,
            layer.name,
            layer.color ?? '#9aa3ae',
            layer.visible !== false,
            Boolean(layer.locked),
            typeof layer.lineWeight === 'number' ? layer.lineWeight : 0.25,
            layer.lineType ?? 'solid',
            typeof layer.transparency === 'number' ? layer.transparency : 0,
            layer.discipline ?? 'architectural',
            Boolean(layer.isDefault),
            typeof layer.sortOrder === 'number' ? layer.sortOrder : index,
          ],
        );
      }
    });

    res.json({ savedAt: new Date().toISOString(), objectCount: geometry.objects?.length ?? 0 });
  }),
);

router.post(
  '/:id/versions',
  requirePermission('drawings.edit'),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        revision: z.string().trim().min(1).max(10),
        description: z.string().trim().max(1000).optional().nullable(),
      })
      .parse(req.body);
    const existing = await db.query<{ project_id: string; native_data: unknown; number: string }>(
      'SELECT project_id, native_data, number FROM drawings WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    const drawing = existing.rows[0];
    if (!drawing) throw notFound('Drawing not found');
    await assertProjectAccess(req, String(drawing.project_id));

    const duplicated = await db.query('SELECT 1 FROM drawing_versions WHERE drawing_id = $1 AND revision = $2', [
      req.params.id,
      body.revision,
    ]);
    if (duplicated.rows.length) throw badRequest('That revision already exists');

    const id = uuid();
    await db.query(
      `INSERT INTO drawing_versions (id, company_id, drawing_id, revision, description, data, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id, req.companyId, req.params.id, body.revision, body.description ?? null, JSON.stringify(drawing.native_data), req.user!.id],
    );
    await db.query(
      "UPDATE drawings SET revision = $1, status = 'in_review', updated_at = now() WHERE id = $2",
      [body.revision, req.params.id],
    );
    await recordAudit({
      companyId: req.companyId,
      projectId: String(drawing.project_id),
      userId: req.user!.id,
      action: 'create',
      entityType: 'drawing_version',
      entityId: id,
      summary: `Issued revision ${body.revision} of ${drawing.number}`,
      ip: req.ip,
    });
    res.status(201).json({ versionId: id });
  }),
);

router.get(
  '/:id/versions/:versionId',
  asyncHandler(async (req, res) => {
    const drawing = await db.query<{ project_id: string }>(
      'SELECT project_id FROM drawings WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!drawing.rows[0]) throw notFound('Drawing not found');
    await assertProjectAccess(req, String(drawing.rows[0].project_id));
    const { rows } = await db.query(
      'SELECT * FROM drawing_versions WHERE id = $1 AND drawing_id = $2',
      [req.params.versionId, req.params.id],
    );
    if (!rows[0]) throw notFound('Version not found');
    res.json({ version: rows[0] });
  }),
);

router.get(
  '/:id/export.svg',
  requirePermission('drawings.export'),
  asyncHandler(async (req, res) => {
    const { rows } = await db.query('SELECT * FROM drawings WHERE id = $1 AND company_id = $2', [
      req.params.id,
      req.companyId,
    ]);
    const drawing = rows[0];
    if (!drawing) throw notFound('Drawing not found');
    await assertProjectAccess(req, String(drawing.project_id));
    const geometry = (drawing.native_data ?? {}) as DrawingGeometry;
    const svg = drawingToSvg(geometry, {
      title: String(drawing.title),
      number: String(drawing.number),
      scale: String(drawing.scale),
      units: String(drawing.units),
    });
    await recordAudit({
      companyId: req.companyId,
      projectId: String(drawing.project_id),
      userId: req.user!.id,
      action: 'export',
      entityType: 'drawing',
      entityId: req.params.id,
      summary: `Exported ${drawing.number}.svg`,
      ip: req.ip,
    });
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Content-Disposition', `attachment; filename="${String(drawing.number).replace(/[^\w.-]/g, '_')}.svg"`);
    res.send(svg);
  }),
);

router.get(
  '/:id/compare',
  requirePermission('drawings.view'),
  asyncHandler(async (req, res) => {
    const drawing = await db.query<{ project_id: string; native_data: unknown }>(
      'SELECT project_id, native_data FROM drawings WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!drawing.rows[0]) throw notFound('Drawing not found');
    await assertProjectAccess(req, String(drawing.rows[0].project_id));
    const versionId = typeof req.query.versionId === 'string' ? req.query.versionId : '';
    if (!versionId) throw badRequest('versionId is required');
    const version = await db.query<{ data: unknown; revision: string }>(
      'SELECT data, revision FROM drawing_versions WHERE id = $1 AND drawing_id = $2',
      [versionId, req.params.id],
    );
    if (!version.rows[0]) throw notFound('Version not found');
    res.json({
      current: drawing.rows[0].native_data,
      comparison: version.rows[0].data,
      comparisonRevision: version.rows[0].revision,
    });
  }),
);

router.post(
  '/:id/comments',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        body: z.string().trim().min(1).max(2000),
        x: z.number().optional().nullable(),
        y: z.number().optional().nullable(),
      })
      .parse(req.body);
    const drawing = await db.query<{ project_id: string }>(
      'SELECT project_id FROM drawings WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!drawing.rows[0]) throw notFound('Drawing not found');
    await assertProjectAccess(req, String(drawing.rows[0].project_id));
    const id = uuid();
    await db.query(
      `INSERT INTO drawing_comments (id, company_id, drawing_id, body, x, y, author_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id, req.companyId, req.params.id, body.body, body.x ?? null, body.y ?? null, req.user!.id],
    );
    res.status(201).json({ id });
  }),
);

router.post(
  '/:id/comments/:commentId/resolve',
  asyncHandler(async (req, res) => {
    const drawing = await db.query<{ project_id: string }>(
      'SELECT project_id FROM drawings WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!drawing.rows[0]) throw notFound('Drawing not found');
    await assertProjectAccess(req, String(drawing.rows[0].project_id));
    await db.query('UPDATE drawing_comments SET resolved_at = now() WHERE id = $1 AND drawing_id = $2', [
      req.params.commentId,
      req.params.id,
    ]);
    res.json({ ok: true });
  }),
);

router.delete(
  '/:id',
  requirePermission('drawings.delete'),
  asyncHandler(async (req, res) => {
    const drawing = await db.query<{ project_id: string; number: string }>(
      'SELECT project_id, number FROM drawings WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!drawing.rows[0]) throw notFound('Drawing not found');
    await assertProjectAccess(req, String(drawing.rows[0].project_id));
    await db.query('UPDATE drawings SET deleted_at = now() WHERE id = $1', [req.params.id]);
    await recordAudit({
      companyId: req.companyId,
      projectId: String(drawing.rows[0].project_id),
      userId: req.user!.id,
      action: 'delete',
      entityType: 'drawing',
      entityId: req.params.id,
      summary: `Archived drawing ${drawing.rows[0].number}`,
      ip: req.ip,
    });
    res.json({ deleted: true });
  }),
);

router.get(
  '/:id/model-data',
  requirePermission('drawings.view'),
  asyncHandler(async (req, res) => {
    const drawing = await db.query<{ project_id: string; building_id: string | null; floor_id: string | null }>(
      `SELECT project_id, building_id, floor_id FROM drawings WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL`,
      [req.params.id, req.companyId],
    );
    if (!drawing.rows[0]) throw notFound('Drawing not found');
    await assertProjectAccess(req, String(drawing.rows[0].project_id));
    const projectId = String(drawing.rows[0].project_id);
    const buildingId = drawing.rows[0].building_id;
    const floorId = drawing.rows[0].floor_id;

    const [building, floors, rooms, materials] = await Promise.all([
      buildingId
        ? db.query(
            `SELECT id, name, description, floors_count FROM buildings WHERE id = $1 AND company_id = $2`,
            [buildingId, req.companyId],
          )
        : Promise.resolve({ rows: [] }),
      db.query(
        `SELECT f.id, f.name, f.level, f.elevation_m, f.height_m, f.building_id, f.project_id
           FROM building_floors f
          WHERE f.project_id = $1 AND f.company_id = $2
            AND ($3::uuid IS NULL OR f.building_id = $3::uuid)
          ORDER BY f.level, f.elevation_m`,
        [projectId, req.companyId, buildingId ?? null],
      ),
      floorId
        ? db.query(
            `SELECT id, name, number, room_type, area_sqm FROM buildings_rooms WHERE floor_id = $1 AND company_id = $2 ORDER BY name`,
            [floorId, req.companyId],
          )
        : Promise.resolve({ rows: [] }),
      db.query(
        `SELECT id, code, name, category, color, roughness, metalness, opacity FROM materials WHERE company_id = $1 ORDER BY category, name`,
        [req.companyId],
      ),
    ]);

    res.json({
      projectId,
      drawingId: req.params.id,
      building: building.rows[0] ?? null,
      floors: floors.rows,
      rooms: rooms.rows,
      materials: materials.rows,
      buildingId,
      floorId,
    });
  }),
);

export default router;

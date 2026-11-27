import { Router } from 'express';
import { z } from 'zod';
import { db, withTransaction } from '../../db/client.js';
import { assertProjectAccess, hasPermission, requireAuth } from '../../middleware/auth.js';
import { asyncHandler, badRequest, forbidden, notFound } from '../../lib/errors.js';
import { recordAudit } from '../../lib/audit.js';
import { uuid } from '../../lib/crypto.js';
import { BIM_TYPES, hashGeometry, nativeObjects, syncDrawingToModel } from './model-sync.js';

/**
 * Engineering core API.
 *
 * Additive endpoints only: existing drawing endpoints keep their contracts. The
 * workflow here is an explicit, one-way drawing → model synchronization so a
 * drawing edit never silently rewrites model history.
 */
const router = Router();
router.use(requireAuth);

interface DrawingRow {
  id: string;
  project_id: string;
  building_id: string | null;
  floor_id: string | null;
  revision: string;
  number: string;
  title: string;
  native_data: unknown;
  updated_at: string;
  model_synced_at: string | null;
  model_synced_revision: string | null;
  model_sync_hash: string | null;
}

async function loadDrawing(companyId: string, drawingId: string): Promise<DrawingRow> {
  const { rows } = await db.query<DrawingRow>(
    `SELECT id, project_id, building_id, floor_id, revision, number, title, native_data, updated_at,
            model_synced_at, model_synced_revision, model_sync_hash
       FROM drawings WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL`,
    [drawingId, companyId],
  );
  if (!rows[0]) throw notFound('Drawing not found');
  return rows[0];
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    if (!projectId) throw badRequest('projectId is required');
    await assertProjectAccess(req, projectId);

    const [elements, components, clashes, revisions, quantities] = await Promise.all([
      db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM model_elements WHERE project_id = $1 AND company_id = $2 AND in_source = true`,
        [projectId, req.companyId],
      ),
      db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM engineering_components WHERE company_id = $1`,
        [req.companyId],
      ),
      db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM clashes WHERE project_id = $1 AND company_id = $2 AND status IN ('open','reviewing')`,
        [projectId, req.companyId],
      ),
      db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM model_revisions WHERE project_id = $1 AND company_id = $2`,
        [projectId, req.companyId],
      ),
      db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM quantities WHERE project_id = $1 AND company_id = $2`,
        [projectId, req.companyId],
      ),
    ]);

    res.json({
      projectId,
      counts: {
        elements: Number(elements.rows[0]?.count ?? 0),
        components: Number(components.rows[0]?.count ?? 0),
        openClashes: Number(clashes.rows[0]?.count ?? 0),
        revisions: Number(revisions.rows[0]?.count ?? 0),
        quantities: Number(quantities.rows[0]?.count ?? 0),
      },
    });
  }),
);

// ---------------------------------------------------------------------------
// Project context (independent of any drawing)
// ---------------------------------------------------------------------------

/**
 * Everything the studio needs to open a project directly: buildings, floors,
 * drawings and model-element counts. This is what lets 3D Models and the
 * Component Library start from a project instead of a pre-existing drawing.
 */
router.get(
  '/project/:projectId',
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.projectId);

    const [project, buildings, floors, drawings, elements] = await Promise.all([
      db.query(
        `SELECT id, code, name, description, project_type, status, city, country, state_code, district,
                site_address, currency
           FROM projects WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL`,
        [req.params.projectId, req.companyId],
      ),
      db.query(
        `SELECT id, project_id, name, description, floors_count FROM buildings
          WHERE project_id = $1 AND company_id = $2 ORDER BY name`,
        [req.params.projectId, req.companyId],
      ),
      db.query(
        `SELECT f.id, f.project_id, f.building_id, f.name, f.level, f.elevation_m, f.height_m
           FROM building_floors f
          WHERE f.project_id = $1 AND f.company_id = $2
          ORDER BY f.level, f.elevation_m`,
        [req.params.projectId, req.companyId],
      ),
      db.query(
        `SELECT id, project_id, building_id, floor_id, number, title, discipline, status, revision,
                units, scale, native_data, updated_at
           FROM drawings
          WHERE project_id = $1 AND company_id = $2 AND deleted_at IS NULL
          ORDER BY number`,
        [req.params.projectId, req.companyId],
      ),
      db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM model_elements
          WHERE project_id = $1 AND company_id = $2 AND in_source = true`,
        [req.params.projectId, req.companyId],
      ),
    ]);

    if (!project.rows[0]) throw notFound('Project not found');
    res.json({
      project: project.rows[0],
      buildings: buildings.rows,
      floors: floors.rows,
      drawings: drawings.rows,
      counts: { drawings: drawings.rows.length, elements: Number(elements.rows[0]?.count ?? 0) },
    });
  }),
);

// ---------------------------------------------------------------------------
// Floor duplication (floor + its drawings + its room schedule)
// ---------------------------------------------------------------------------

/**
 * Duplicate a floor so the copy is immediately designable.
 *
 * Creates a new storey above the building's top level, copies every drawing on
 * the source floor into new drawing records (fresh unique numbers, revision A,
 * draft status, identical geometry and layers) and copies the floor's room
 * schedule. The source floor, drawings and rooms are never modified.
 */
router.post(
  '/floors/:floorId/duplicate',
  asyncHandler(async (req, res) => {
    const body = z
      .object({ name: z.string().trim().min(1).max(80).optional() })
      .parse((req.body ?? {}) as Record<string, unknown>);

    const { rows: floorRows } = await db.query<{
      id: string;
      project_id: string;
      building_id: string;
      name: string;
      level: number;
      elevation_m: string;
      height_m: string;
    }>(
      `SELECT id, project_id, building_id, name, level, elevation_m, height_m
         FROM building_floors WHERE id = $1 AND company_id = $2`,
      [req.params.floorId, req.companyId],
    );
    const source = floorRows[0];
    if (!source) throw notFound('Floor not found');
    await assertProjectAccess(req, source.project_id);
    if (!hasPermission(req, 'drawings.create')) {
      throw forbidden('Duplicating a floor needs the "drawings.create" capability');
    }

    const top = await db.query<{ max_level: number | null }>(
      `SELECT MAX(level) AS max_level FROM building_floors WHERE building_id = $1 AND company_id = $2`,
      [source.building_id, req.companyId],
    );
    const newLevel = Number(top.rows[0]?.max_level ?? source.level) + 1;
    const newElevation = Number((Number(source.elevation_m) + Number(source.height_m)).toFixed(3));

    const sourceDrawings = await db.query<{
      id: string;
      number: string;
      title: string;
      discipline: string;
      category: string;
      scale: string;
      units: string;
      native_data: unknown;
      meta: unknown;
    }>(
      `SELECT id, number, title, discipline, category, scale, units, native_data, meta
         FROM drawings
        WHERE floor_id = $1 AND company_id = $2 AND deleted_at IS NULL
        ORDER BY number`,
      [source.id, req.companyId],
    );
    const sourceRooms = await db.query<{
      name: string;
      number: string | null;
      room_type: string | null;
      area_sqm: string;
    }>(
      `SELECT name, number, room_type, area_sqm FROM buildings_rooms
        WHERE floor_id = $1 AND company_id = $2 ORDER BY name`,
      [source.id, req.companyId],
    );
    const sourceLayers = await db.query<{
      drawing_id: string;
      name: string;
      color: string;
      visible: boolean;
      locked: boolean;
      line_weight: string;
      sort_order: number;
    }>(
      `SELECT drawing_id, name, color, visible, locked, line_weight, sort_order
         FROM drawing_layers
        WHERE drawing_id = ANY($1::uuid[]) AND company_id = $2
        ORDER BY sort_order`,
      [sourceDrawings.rows.map((row) => row.id), req.companyId],
    );

    const newFloorId = uuid();
    const createdDrawings: { id: string; number: string; title: string }[] = [];
    const createdRooms: { id: string; name: string; number: string | null }[] = [];

    await withTransaction(async (tx) => {
      let name = body.name ?? `${source.name} copy`;
      for (let attempt = 2; attempt <= 20; attempt += 1) {
        const clash = await tx.query(
          'SELECT 1 FROM building_floors WHERE building_id = $1 AND company_id = $2 AND name = $3',
          [source.building_id, req.companyId, name],
        );
        if (!clash.rows.length) break;
        name = `${source.name} copy ${attempt}`;
      }

      await tx.query(
        `INSERT INTO building_floors (id, company_id, building_id, project_id, name, level, elevation_m, height_m)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [newFloorId, req.companyId, source.building_id, source.project_id, name, newLevel, newElevation, source.height_m],
      );

      for (const drawing of sourceDrawings.rows) {
        const drawingId = uuid();
        let number = '';
        for (let attempt = 1; attempt <= 50; attempt += 1) {
          const candidate = `${String(drawing.number).slice(0, 35)}-C${attempt}`;
          const taken = await tx.query('SELECT 1 FROM drawings WHERE project_id = $1 AND number = $2', [
            source.project_id,
            candidate,
          ]);
          if (!taken.rows.length) {
            number = candidate;
            break;
          }
        }
        if (!number) throw badRequest(`Could not allocate a new drawing number for ${drawing.number}`);

        await tx.query(
          `INSERT INTO drawings (id, company_id, project_id, building_id, floor_id, number, title, discipline,
                                category, scale, units, status, revision, native_data, meta, created_by, updated_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'draft','A',$12,$13,$14,$14)`,
          [
            drawingId,
            req.companyId,
            source.project_id,
            source.building_id,
            newFloorId,
            number,
            drawing.title,
            drawing.discipline,
            drawing.category,
            drawing.scale,
            drawing.units,
            JSON.stringify(drawing.native_data ?? {}),
            JSON.stringify(drawing.meta ?? {}),
            req.user?.id ?? null,
          ],
        );

        for (const layer of sourceLayers.rows.filter((entry) => entry.drawing_id === drawing.id)) {
          await tx.query(
            `INSERT INTO drawing_layers (id, company_id, drawing_id, name, color, visible, locked, line_weight, sort_order)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [uuid(), req.companyId, drawingId, layer.name, layer.color, layer.visible, layer.locked, layer.line_weight, layer.sort_order],
          );
        }

        createdDrawings.push({ id: drawingId, number, title: drawing.title });
      }

      for (const room of sourceRooms.rows) {
        const roomId = uuid();
        await tx.query(
          `INSERT INTO buildings_rooms (id, company_id, floor_id, project_id, name, number, room_type, area_sqm)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [roomId, req.companyId, newFloorId, source.project_id, room.name, room.number, room.room_type, room.area_sqm],
        );
        createdRooms.push({ id: roomId, name: room.name, number: room.number });
      }
    });

    await recordAudit({
      companyId: req.companyId!,
      projectId: source.project_id,
      userId: req.user?.id,
      action: 'create',
      entityType: 'floor',
      entityId: newFloorId,
      summary: `Duplicated floor ${source.name} with ${createdDrawings.length} drawing(s) and ${createdRooms.length} room(s)`,
      metadata: {
        sourceFloorId: source.id,
        drawings: createdDrawings.map((entry) => ({ id: entry.id, number: entry.number })),
        rooms: createdRooms.length,
      },
      ip: req.ip,
    });

    const { rows: floorRowsNew } = await db.query(
      `SELECT id, project_id, building_id, name, level, elevation_m, height_m FROM building_floors WHERE id = $1`,
      [newFloorId],
    );

    res.status(201).json({
      floor: floorRowsNew[0],
      drawings: createdDrawings,
      rooms: createdRooms,
      counts: { drawings: createdDrawings.length, rooms: createdRooms.length },
    });
  }),
);

// ---------------------------------------------------------------------------
// Drawing → model link context and synchronization
// ---------------------------------------------------------------------------

router.get(
  '/drawing/:drawingId',
  asyncHandler(async (req, res) => {
    const drawing = await loadDrawing(req.companyId!, req.params.drawingId);
    await assertProjectAccess(req, drawing.project_id);

    const [building, floors, elements, links, revisions] = await Promise.all([
      drawing.building_id
        ? db.query(
            `SELECT id, project_id, name, description, floors_count FROM buildings WHERE id = $1 AND company_id = $2`,
            [drawing.building_id, req.companyId],
          )
        : Promise.resolve({ rows: [] }),
      db.query(
        `SELECT id, name, level, elevation_m, height_m, building_id FROM building_floors
          WHERE project_id = $1 AND company_id = $2
            AND ($3::uuid IS NULL OR building_id = $3::uuid)
          ORDER BY level, elevation_m`,
        [drawing.project_id, req.companyId, drawing.building_id ?? null],
      ),
      db.query(
        `SELECT e.id, e.source_element_id, e.type, e.name, e.description, e.status, e.floor_id, e.building_id,
                e.material_id, e.classification_id, e.in_source, e.updated_at,
                p.width_mm, p.depth_mm, p.height_mm, p.thickness_mm, p.sill_height_mm, p.position_mm,
                p.length_mm, p.volume_mm3, p.area_mm2, p.perimeter_mm, p.count, p.properties
           FROM model_elements e
           LEFT JOIN model_element_properties p ON p.element_id = e.id
          WHERE e.drawing_id = $1 AND e.company_id = $2
          ORDER BY e.type, e.name`,
        [drawing.id, req.companyId],
      ),
      db.query(
        `SELECT l.id, l.model_id, l.role, l.synced_revision, l.last_synced_at, l.notes
           FROM drawing_model_links l WHERE l.drawing_id = $1`,
        [drawing.id],
      ),
      db.query(
        `SELECT id, code, description, created_at FROM model_revisions
          WHERE drawing_id = $1 AND company_id = $2 ORDER BY created_at DESC`,
        [drawing.id, req.companyId],
      ),
    ]);

    const objects = nativeObjects(drawing.native_data);
    const currentHash = hashGeometry(objects);
    const sourceIds = new Set(objects.map((object) => String(object.id ?? '')));
    const synced = Boolean(drawing.model_synced_at) && drawing.model_sync_hash === currentHash;

    res.json({
      drawing: {
        id: drawing.id,
        number: drawing.number,
        title: drawing.title,
        projectId: drawing.project_id,
        buildingId: drawing.building_id,
        floorId: drawing.floor_id,
        revision: drawing.revision,
        updatedAt: drawing.updated_at,
        modelSyncedAt: drawing.model_synced_at,
        modelSyncedRevision: drawing.model_synced_revision,
        objectCount: objects.length,
        elementCount: objects.filter((object) => BIM_TYPES.has(String(object.type))).length,
      },
      building: building.rows[0] ?? null,
      floors: floors.rows,
      elements: elements.rows.map((row) => ({
        ...row,
        inSource: (row as { source_element_id?: string }).source_element_id
          ? sourceIds.has(String((row as { source_element_id?: string }).source_element_id))
          : false,
      })),
      links: links.rows,
      revisions: revisions.rows,
      sync: { synced, currentHash, storedHash: drawing.model_sync_hash, syncedAt: drawing.model_synced_at },
    });
  }),
);

/**
 * Explicit one-way synchronization: drawing geometry is the source of truth for
 * element identity and dimensions. Existing element metadata (material,
 * classification, custom properties) is preserved.
 */
router.post(
  '/sync',
  asyncHandler(async (req, res) => {
    const body = z.object({ drawingId: z.string().uuid(), note: z.string().max(500).optional() }).parse(req.body);
    const drawing = await loadDrawing(req.companyId!, body.drawingId);
    await assertProjectAccess(req, drawing.project_id);
    if (!hasPermission(req, 'drawings.edit')) throw forbidden('This workflow needs the "drawings.edit" capability');

    const result = await syncDrawingToModel(req.companyId!, drawing, req.user?.id ?? null, body.note ?? null);

    await recordAudit({
      companyId: req.companyId,
      projectId: drawing.project_id,
      userId: req.user?.id,
      action: "update",
      entityType: "model_sync",
      entityId: drawing.id,
      summary: `Synchronized drawing ${drawing.number} to the engineering model`,
      metadata: { created: result.created, updated: result.updated, stale: result.stale },
      ip: req.ip,
    });

    res.json({ ...result, syncedAt: new Date().toISOString() });
  }),
);

// ---------------------------------------------------------------------------
// Elements
// ---------------------------------------------------------------------------

router.get(
  '/elements',
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    const drawingId = typeof req.query.drawingId === 'string' ? req.query.drawingId : '';
    const params: unknown[] = [req.companyId];
    let where = 'e.company_id = $1';
    if (drawingId) {
      params.push(drawingId);
      where += ` AND e.drawing_id = $${params.length}`;
    } else if (projectId) {
      params.push(projectId);
      where += ` AND e.project_id = $${params.length}`;
    } else {
      throw badRequest('projectId or drawingId is required');
    }
    if (projectId) await assertProjectAccess(req, projectId);

    const { rows } = await db.query(
      `SELECT e.*, p.length_mm, p.width_mm, p.depth_mm, p.height_mm, p.thickness_mm, p.sill_height_mm,
              p.position_mm, p.volume_mm3, p.area_mm2, p.perimeter_mm, p.count, p.properties,
              f.name AS floor_name, f.elevation_m, b.name AS building_name, d.number AS drawing_number
         FROM model_elements e
         LEFT JOIN model_element_properties p ON p.element_id = e.id
         LEFT JOIN building_floors f ON f.id = e.floor_id
         LEFT JOIN buildings b ON b.id = e.building_id
         LEFT JOIN drawings d ON d.id = e.drawing_id
        WHERE ${where}
        ORDER BY b.name, f.level, e.type, e.name`,
      params,
    );
    res.json({ elements: rows });
  }),
);

router.patch(
  '/elements/:id',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        name: z.string().trim().min(1).max(200).optional(),
        description: z.string().max(2000).nullable().optional(),
        status: z.enum(['draft', 'in_review', 'approved', 'rejected', 'superseded']).optional(),
        materialId: z.string().max(80).nullable().optional(),
        classificationId: z.string().uuid().nullable().optional(),
        floorId: z.string().uuid().nullable().optional(),
        buildingId: z.string().uuid().nullable().optional(),
        customProperties: z.record(z.unknown()).optional(),
        constructionStatus: z.string().max(40).optional(),
        manufacturerInfo: z.string().max(400).nullable().optional(),
      })
      .parse(req.body);

    const existing = await db.query<{ id: string; project_id: string }>(
      'SELECT id, project_id FROM model_elements WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!existing.rows[0]) throw notFound('Model element not found');
    await assertProjectAccess(req, existing.rows[0].project_id);

    const sets: string[] = [];
    const params: unknown[] = [];
    const map: Record<string, string> = {
      name: 'name',
      description: 'description',
      status: 'status',
      materialId: 'material_id',
      classificationId: 'classification_id',
      floorId: 'floor_id',
      buildingId: 'building_id',
    };
    for (const [key, column] of Object.entries(map)) {
      const value = (body as Record<string, unknown>)[key];
      if (value === undefined) continue;
      params.push(value);
      sets.push(`"${column}" = $${params.length}`);
    }
    if (sets.length) {
      params.push(req.params.id, req.companyId);
      await db.query(
        `UPDATE model_elements SET ${sets.join(', ')}, updated_at = now()
          WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
        params,
      );
    }

    if (body.customProperties || body.constructionStatus || body.manufacturerInfo !== undefined) {
      const property = await db.query<{ id: string; properties: Record<string, unknown> }>(
        'SELECT id, properties FROM model_element_properties WHERE element_id = $1 ORDER BY id LIMIT 1',
        [req.params.id],
      );
      const merged = {
        ...(property.rows[0]?.properties ?? {}),
        ...(body.customProperties ?? {}),
        ...(body.constructionStatus ? { constructionStatus: body.constructionStatus } : {}),
        ...(body.manufacturerInfo !== undefined ? { manufacturerInfo: body.manufacturerInfo } : {}),
      };
      if (property.rows[0]) {
        await db.query('UPDATE model_element_properties SET properties = $1 WHERE id = $2', [
          JSON.stringify(merged),
          property.rows[0].id,
        ]);
      } else {
        await db.query(
          `INSERT INTO model_element_properties (id, company_id, element_id, properties) VALUES ($1,$2,$3,$4)`,
          [uuid(), req.companyId, req.params.id, JSON.stringify(merged)],
        );
      }
    }

    const updated = await db.query(
      `SELECT e.*, p.* FROM model_elements e LEFT JOIN model_element_properties p ON p.element_id = e.id WHERE e.id = $1`,
      [req.params.id],
    );
    res.json({ element: updated.rows[0] });
  }),
);

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

router.get(
  '/materials',
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT id, code, name, category, color, opacity, roughness, metalness, description
         FROM materials WHERE company_id = $1 ORDER BY category, name`,
      [req.companyId],
    );
    res.json({ materials: rows });
  }),
);

router.post(
  '/materials',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        name: z.string().trim().min(2).max(80),
        category: z.string().trim().max(40).default('generic'),
        color: z.string().max(30).default('#7FB2F0'),
        opacity: z.number().min(0).max(1).default(1),
        roughness: z.number().min(0).max(1).default(0.6),
        metalness: z.number().min(0).max(1).default(0.1),
        description: z.string().max(400).optional(),
        code: z.string().trim().max(40).optional(),
      })
      .parse(req.body);
    const code = (body.code ?? body.name.toUpperCase().replace(/[^A-Z0-9]+/g, '-')).slice(0, 40);
    const exists = await db.query('SELECT 1 FROM materials WHERE company_id = $1 AND code = $2', [req.companyId, code]);
    if (exists.rows.length) throw badRequest('A material with that code already exists');
    const id = uuid();
    await db.query(
      `INSERT INTO materials (id, company_id, code, name, category, color, opacity, roughness, metalness, description)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [id, req.companyId, code, body.name, body.category, body.color, body.opacity, body.roughness, body.metalness, body.description ?? null],
    );
    res.status(201).json({ material: { id, ...body, code } });
  }),
);

// ---------------------------------------------------------------------------
// Model revisions
// ---------------------------------------------------------------------------

router.get(
  '/model-revisions',
  asyncHandler(async (req, res) => {
    const drawingId = typeof req.query.drawingId === 'string' ? req.query.drawingId : '';
    if (!drawingId) throw badRequest('drawingId is required');
    const drawing = await loadDrawing(req.companyId!, drawingId);
    await assertProjectAccess(req, drawing.project_id);
    const { rows } = await db.query(
      `SELECT r.id, r.code, r.description, r.created_at, r.drawing_id,
              jsonb_array_length(r.elements) AS element_count, u.full_name AS created_by_name
         FROM model_revisions r LEFT JOIN users u ON u.id = r.created_by
        WHERE r.drawing_id = $1 AND r.company_id = $2
        ORDER BY r.created_at DESC`,
      [drawingId, req.companyId],
    );
    res.json({ revisions: rows, drawing: { id: drawing.id, number: drawing.number, revision: drawing.revision } });
  }),
);

router.post(
  '/model-revisions',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        drawingId: z.string().uuid(),
        code: z.string().trim().min(1).max(20).optional(),
        description: z.string().trim().max(1000).optional(),
      })
      .parse(req.body);
    const drawing = await loadDrawing(req.companyId!, body.drawingId);
    await assertProjectAccess(req, drawing.project_id);
    if (!hasPermission(req, 'drawings.edit')) throw forbidden('This workflow needs the "drawings.edit" capability');

    const last = await db.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM model_revisions WHERE drawing_id = $1 AND company_id = $2',
      [drawing.id, req.companyId],
    );
    const code = body.code ?? `M${Number(last.rows[0]?.count ?? 0) + 1}`;
    const duplicate = await db.query('SELECT 1 FROM model_revisions WHERE drawing_id = $1 AND code = $2', [drawing.id, code]);
    if (duplicate.rows.length) throw badRequest('That model revision code already exists for this drawing');

    const elements = await db.query(
      `SELECT e.id, e.source_element_id, e.type, e.name, e.description, e.status, e.floor_id, e.building_id,
              e.material_id, e.classification_id, e.in_source
         FROM model_elements e WHERE e.drawing_id = $1 AND e.company_id = $2 ORDER BY e.created_at`,
      [drawing.id, req.companyId],
    );
    const properties = await db.query(
      `SELECT p.element_id, p.length_mm, p.width_mm, p.depth_mm, p.height_mm, p.thickness_mm, p.sill_height_mm,
              p.position_mm, p.volume_mm3, p.area_mm2, p.perimeter_mm, p.count, p.properties
         FROM model_element_properties p
         JOIN model_elements e ON e.id = p.element_id
        WHERE e.drawing_id = $1 AND e.company_id = $2`,
      [drawing.id, req.companyId],
    );

    const id = uuid();
    await db.query(
      `INSERT INTO model_revisions (id, company_id, project_id, drawing_id, code, description, elements, element_properties, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id,
        req.companyId,
        drawing.project_id,
        drawing.id,
        code,
        body.description ?? null,
        JSON.stringify(elements.rows),
        JSON.stringify(properties.rows),
        req.user?.id ?? null,
      ],
    );

    await recordAudit({
      companyId: req.companyId,
      projectId: drawing.project_id,
      userId: req.user?.id,
      action: 'create',
      entityType: 'model_revision',
      entityId: id,
      summary: `Created model revision ${code} for ${drawing.number}`,
      ip: req.ip,
    });

    res.status(201).json({ revision: { id, code, elementCount: elements.rows.length } });
  }),
);

router.get(
  '/model-revisions/detail/:id',
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT * FROM model_revisions WHERE id = $1 AND company_id = $2`,
      [req.params.id, req.companyId],
    );
    if (!rows[0]) throw notFound('Model revision not found');
    await assertProjectAccess(req, String((rows[0] as { project_id: string }).project_id));
    res.json({ revision: rows[0] });
  }),
);

router.get(
  '/model-revisions/compare',
  asyncHandler(async (req, res) => {
    const a = typeof req.query.a === 'string' ? req.query.a : '';
    const b = typeof req.query.b === 'string' ? req.query.b : '';
    const drawingId = typeof req.query.drawingId === 'string' ? req.query.drawingId : '';
    if (!a || !b || !drawingId) throw badRequest('drawingId, a and b are required');
    const drawing = await loadDrawing(req.companyId!, drawingId);
    await assertProjectAccess(req, drawing.project_id);

    const rows = await db.query<{ id: string; code: string; elements: unknown; created_at: string }>(
      `SELECT id, code, elements, created_at FROM model_revisions
        WHERE id = ANY($1::uuid[]) AND drawing_id = $2 AND company_id = $3`,
      [[a, b], drawingId, req.companyId],
    );
    const first = rows.rows.find((row) => row.id === a);
    const second = rows.rows.find((row) => row.id === b);
    if (!first || !second) throw notFound('Both model revisions must exist for this drawing');

    type Snapshot = { source_element_id?: string; type?: string; name?: string; material_id?: string | null };
    const toMap = (elements: unknown): Map<string, Snapshot> => {
      const list = Array.isArray(elements) ? (elements as Snapshot[]) : [];
      const map = new Map<string, Snapshot>();
      for (const element of list) {
        const key = String(element.source_element_id ?? element.name ?? Math.random());
        map.set(key, element);
      }
      return map;
    };
    const mapA = toMap(first.elements);
    const mapB = toMap(second.elements);
    const added = [...mapB.keys()].filter((key) => !mapA.has(key));
    const removed = [...mapA.keys()].filter((key) => !mapB.has(key));
    const modified = [...mapB.keys()].filter((key) => {
      const before = mapA.get(key);
      const after = mapB.get(key);
      if (!before || !after) return false;
      return before.type !== after.type || before.name !== after.name || before.material_id !== after.material_id;
    });

    res.json({
      from: { id: first.id, code: first.code, createdAt: first.created_at },
      to: { id: second.id, code: second.code, createdAt: second.created_at },
      added: added.map((key) => ({ key, ...mapB.get(key) })),
      removed: removed.map((key) => ({ key, ...mapA.get(key) })),
      modified: modified.map((key) => ({ key, before: mapA.get(key), after: mapB.get(key) })),
      unchanged: [...mapB.keys()].filter((key) => !added.includes(key) && !modified.includes(key)).length,
    });
  }),
);

// ---------------------------------------------------------------------------
// Clash records
// ---------------------------------------------------------------------------

router.get(
  '/clashes',
  asyncHandler(async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    const drawingId = typeof req.query.drawingId === 'string' ? req.query.drawingId : '';
    if (!projectId && !drawingId) throw badRequest('projectId or drawingId is required');
    if (projectId) await assertProjectAccess(req, projectId);
    const params: unknown[] = [req.companyId];
    let where = 'company_id = $1';
    if (drawingId) {
      params.push(drawingId);
      where += ` AND drawing_id = $${params.length}`;
    } else {
      params.push(projectId);
      where += ` AND project_id = $${params.length}`;
    }
    const { rows } = await db.query(`SELECT * FROM clashes WHERE ${where} ORDER BY detected_at DESC`, params);
    res.json({ clashes: rows });
  }),
);

router.post(
  '/clashes/run',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        drawingId: z.string().uuid(),
        clashes: z
          .array(
            z.object({
              key: z.string().min(1).max(200),
              type: z.enum(['hard', 'clearance', 'opening', 'connection']),
              kind: z.string().max(60),
              title: z.string().max(300),
              severity: z.enum(['low', 'medium', 'high']),
              elementIds: z.array(z.string()).min(1).max(4),
              location: z.object({ x: z.number(), y: z.number(), z: z.number().optional() }),
              note: z.string().max(1000).optional(),
              floorId: z.string().uuid().nullable().optional(),
            }),
          )
          .max(500),
      })
      .parse(req.body);

    const drawing = await loadDrawing(req.companyId!, body.drawingId);
    await assertProjectAccess(req, drawing.project_id);

    const existing = await db.query<{ id: string; clash_key: string; status: string }>(
      `SELECT id, clash_key, status FROM clashes WHERE project_id = $1 AND company_id = $2 AND clash_key IS NOT NULL`,
      [drawing.project_id, req.companyId],
    );
    const byKey = new Map(existing.rows.map((row) => [row.clash_key, row]));
    let created = 0;
    let updated = 0;

    for (const clash of body.clashes) {
      const match = byKey.get(clash.key);
      if (match) {
        await db.query(
          `UPDATE clashes SET type = $1, severity = $2, element_ids = $3, location_mm = $4, kind = $5, title = $6,
                  drawing_id = $7, floor_id = $8, detected_at = now()
            WHERE id = $9 AND company_id = $10 AND status NOT IN ('resolved','suppressed')`,
          [
            clash.type,
            clash.severity,
            JSON.stringify(clash.elementIds),
            JSON.stringify(clash.location),
            clash.kind,
            clash.title,
            drawing.id,
            clash.floorId ?? drawing.floor_id,
            match.id,
            req.companyId,
          ],
        );
        updated += 1;
      } else {
        await db.query(
          `INSERT INTO clashes (id, company_id, project_id, building_id, floor_id, drawing_id, type, severity, status,
                                element_ids, location_mm, kind, title, clash_key)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'open',$9,$10,$11,$12,$13)`,
          [
            uuid(),
            req.companyId,
            drawing.project_id,
            drawing.building_id,
            clash.floorId ?? drawing.floor_id,
            drawing.id,
            clash.type,
            clash.severity,
            JSON.stringify(clash.elementIds),
            JSON.stringify(clash.location),
            clash.kind,
            clash.title,
            clash.key,
          ],
        );
        created += 1;
      }
    }

    res.json({ created, updated, total: body.clashes.length });
  }),
);

router.patch(
  '/clashes/:id',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        status: z.enum(['open', 'reviewing', 'resolved', 'suppressed']).optional(),
        resolutionNote: z.string().max(2000).nullable().optional(),
        severity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
      })
      .parse(req.body);
    const existing = await db.query<{ project_id: string }>(
      'SELECT project_id FROM clashes WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!existing.rows[0]) throw notFound('Clash not found');
    await assertProjectAccess(req, existing.rows[0].project_id);
    await db.query(
      `UPDATE clashes SET status = COALESCE($1, status), resolution_note = COALESCE($2, resolution_note),
              severity = COALESCE($3, severity),
              resolved_at = CASE WHEN $1 IN ('resolved','suppressed') THEN now() ELSE resolved_at END
        WHERE id = $4 AND company_id = $5`,
      [body.status ?? null, body.resolutionNote ?? null, body.severity ?? null, req.params.id, req.companyId],
    );
    res.json({ ok: true });
  }),
);

// ---------------------------------------------------------------------------
// Quantities
// ---------------------------------------------------------------------------

router.get(
  '/quantities',
  asyncHandler(async (req, res) => {
    const drawingId = typeof req.query.drawingId === 'string' ? req.query.drawingId : '';
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : '';
    if (!drawingId && !projectId) throw badRequest('drawingId or projectId is required');
    if (projectId) await assertProjectAccess(req, projectId);
    const params: unknown[] = [req.companyId];
    let where = 'company_id = $1';
    if (drawingId) {
      params.push(drawingId);
      where += ` AND drawing_id = $${params.length}`;
    } else {
      params.push(projectId);
      where += ` AND project_id = $${params.length}`;
    }
    const { rows } = await db.query(
      `SELECT id, drawing_id, floor_id, model_element_id, element_key, kind, label, value, unit, display_unit,
              precision, status, calculation_ts, batch_id
         FROM quantities WHERE ${where} ORDER BY calculation_ts DESC, label`,
      params,
    );
    res.json({ quantities: rows });
  }),
);

router.post(
  '/quantities/snapshot',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        drawingId: z.string().uuid(),
        quantities: z
          .array(
            z.object({
              elementKey: z.string().min(1).max(120),
              kind: z.enum([
                'wall_length', 'wall_surface_area', 'wall_volume', 'room_area', 'room_perimeter',
                'slab_area', 'slab_volume', 'column_count', 'column_volume', 'beam_length', 'beam_volume',
                'door_count', 'window_count', 'count',
              ]),
              label: z.string().max(120),
              value: z.number(),
              unit: z.enum(['mm', 'mm2', 'mm3', 'count']),
              displayUnit: z.enum(['m', 'm2', 'm3', 'nr']),
              status: z.enum(['calculated', 'estimated', 'unavailable']).default('calculated'),
              floorId: z.string().uuid().nullable().optional(),
              note: z.string().max(500).optional(),
            }),
          )
          .max(5000),
      })
      .parse(req.body);

    const drawing = await loadDrawing(req.companyId!, body.drawingId);
    await assertProjectAccess(req, drawing.project_id);

    // Reviewed quantities are history and are never overwritten.
    await db.query(
      `DELETE FROM quantities WHERE drawing_id = $1 AND company_id = $2 AND status <> 'reviewed'`,
      [drawing.id, req.companyId],
    );
    const batchId = uuid();
    for (const quantity of body.quantities) {
      await db.query(
        `INSERT INTO quantities (id, company_id, project_id, building_id, floor_id, drawing_id, source_geometry_id,
                                 element_key, kind, label, value, unit, display_unit, status, batch_id, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          uuid(),
          req.companyId,
          drawing.project_id,
          drawing.building_id,
          quantity.floorId ?? drawing.floor_id,
          drawing.id,
          uuidOrNull(quantity.elementKey),
          quantity.elementKey,
          quantity.kind,
          quantity.label,
          quantity.value,
          quantity.unit,
          quantity.displayUnit,
          quantity.status,
          batchId,
          req.user?.id ?? null,
        ],
      );
    }
    res.json({ batchId, inserted: body.quantities.length });
  }),
);

router.patch(
  '/quantities/:id/review',
  asyncHandler(async (req, res) => {
    const body = z.object({ status: z.enum(['calculated', 'estimated', 'reviewed']), note: z.string().max(500).optional() }).parse(req.body);
    const existing = await db.query<{ project_id: string }>(
      'SELECT project_id FROM quantities WHERE id = $1 AND company_id = $2',
      [req.params.id, req.companyId],
    );
    if (!existing.rows[0]) throw notFound('Quantity not found');
    await assertProjectAccess(req, existing.rows[0].project_id);
    await db.query('UPDATE quantities SET status = $1 WHERE id = $2 AND company_id = $3', [
      body.status,
      req.params.id,
      req.companyId,
    ]);
    res.json({ ok: true });
  }),
);

function uuidOrNull(value: string): string | null {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidPattern.test(value) ? value : null;
}

// ---------------------------------------------------------------------------
// Component library
// ---------------------------------------------------------------------------

router.get(
  '/components',
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT id, category, name, code, description, geometry, properties, thumbnail, created_at
         FROM engineering_components WHERE company_id = $1 ORDER BY category, name`,
      [req.companyId],
    );
    res.json({ components: rows });
  }),
);

router.post(
  '/components',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        name: z.string().trim().min(2).max(120),
        category: z.enum(['opening', 'structure', 'furniture', 'fixture', 'annotation']),
        kind: z.string().trim().max(60),
        description: z.string().max(600).optional(),
        widthMm: z.number().positive().max(200000),
        depthMm: z.number().positive().max(200000),
        heightMm: z.number().positive().max(200000),
        materialId: z.string().max(80),
        discipline: z.string().max(40).optional(),
        props: z.record(z.unknown()).optional(),
        code: z.string().trim().max(40).optional(),
      })
      .parse(req.body);
    const baseCode = (body.code ?? body.name.toUpperCase().replace(/[^A-Z0-9]+/g, '-')).slice(0, 36);
    let code = baseCode;
    let attempt = 1;
    while ((await db.query('SELECT 1 FROM engineering_components WHERE company_id = $1 AND code = $2', [req.companyId, code])).rows.length) {
      attempt += 1;
      code = `${baseCode}-${attempt}`;
      if (attempt > 20) throw badRequest('Could not allocate a unique component code');
    }
    const id = uuid();
    await db.query(
      `INSERT INTO engineering_components (id, company_id, category, name, code, description, geometry, properties, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id,
        req.companyId,
        body.category,
        body.name,
        code,
        body.description ?? null,
        JSON.stringify({ kind: body.kind, widthMm: body.widthMm, depthMm: body.depthMm, heightMm: body.heightMm }),
        JSON.stringify({ materialId: body.materialId, discipline: body.discipline ?? 'architectural', ...(body.props ?? {}) }),
        req.user?.id ?? null,
      ],
    );
    res.status(201).json({ component: { id, code } });
  }),
);

router.delete(
  '/components/:id',
  asyncHandler(async (req, res) => {
    const existing = await db.query('SELECT 1 FROM engineering_components WHERE id = $1 AND company_id = $2', [
      req.params.id,
      req.companyId,
    ]);
    if (!existing.rows.length) throw notFound('Component not found');
    await db.query('DELETE FROM engineering_components WHERE id = $1 AND company_id = $2', [req.params.id, req.companyId]);
    res.json({ deleted: true });
  }),
);

export default router;

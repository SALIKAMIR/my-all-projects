/**
 * Drawing → model synchronization service.
 *
 * Extracted from the HTTP route so the same rules are used by the API and by
 * the showcase data loader. There is exactly one implementation of:
 *   - which drawing objects become model elements
 *   - how element dimensions are derived from geometry
 *   - how existing element metadata (material, classification) survives a sync
 *
 * The workflow is deliberately one-way: the drawing is the source of truth for
 * identity and dimensions, the model keeps its own metadata.
 */
import { db, withTransaction } from '../../db/client.js';
import { uuid } from '../../lib/crypto.js';

export const BIM_TYPES = new Set(['wall', 'door', 'window', 'column', 'beam', 'slab', 'stair', 'room', 'rectangle']);

export interface DrawingForSync {
  id: string;
  project_id: string;
  building_id: string | null;
  floor_id: string | null;
  revision: string;
  native_data: unknown;
}

export interface SyncResult {
  created: number;
  updated: number;
  stale: number;
  total: number;
  hash: string;
}

export function nativeObjects(nativeData: unknown): Record<string, unknown>[] {
  const value = (nativeData ?? {}) as Record<string, unknown>;
  const objects = Array.isArray(value.objects) ? value.objects : [];
  return objects.filter((object): object is Record<string, unknown> => Boolean(object) && typeof object === 'object');
}

export function hashGeometry(objects: Record<string, unknown>[]): string {
  const text = JSON.stringify(objects);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${(hash >>> 0).toString(16)}:${text.length}`;
}

function elementName(object: Record<string, unknown>): string {
  if (typeof object.label === 'string' && object.label.trim()) return object.label.trim();
  const type = String(object.type ?? 'element');
  return type.replace(/-/g, ' ').replace(/^\w/, (character) => character.toUpperCase());
}

function numberFrom(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

async function upsertProperties(
  tx: { query: typeof db.query },
  input: {
    companyId: string;
    elementId: string;
    length: number | null;
    width: number | null;
    depth: number | null;
    height: number | null;
    thickness: number | null;
    sillHeight: number | null;
    position: number | null;
    properties: Record<string, unknown>;
  },
): Promise<void> {
  const existing = await tx.query<{ id: string }>(
    'SELECT id FROM model_element_properties WHERE element_id = $1 ORDER BY id LIMIT 1',
    [input.elementId],
  );
  if (existing.rows[0]) {
    await tx.query(
      `UPDATE model_element_properties
          SET length_mm = $1, width_mm = $2, depth_mm = $3, height_mm = $4, thickness_mm = $5,
              sill_height_mm = $6, position_mm = $7, properties = $8
        WHERE id = $9`,
      [
        input.length,
        input.width,
        input.depth,
        input.height,
        input.thickness,
        input.sillHeight,
        input.position,
        JSON.stringify(input.properties),
        existing.rows[0].id,
      ],
    );
    return;
  }
  await tx.query(
    `INSERT INTO model_element_properties (id, company_id, element_id, length_mm, width_mm, depth_mm, height_mm,
                                           thickness_mm, sill_height_mm, position_mm, properties)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      uuid(),
      input.companyId,
      input.elementId,
      input.length,
      input.width,
      input.depth,
      input.height,
      input.thickness,
      input.sillHeight,
      input.position,
      JSON.stringify(input.properties),
    ],
  );
}

export async function syncDrawingToModel(
  companyId: string,
  drawing: DrawingForSync,
  userId: string | null,
  note?: string | null,
): Promise<SyncResult> {
  const objects = nativeObjects(drawing.native_data).filter((object) => BIM_TYPES.has(String(object.type)));

  return withTransaction(async (tx) => {
    const existing = await tx.query<{ id: string; source_element_id: string | null }>(
      'SELECT id, source_element_id FROM model_elements WHERE drawing_id = $1 AND company_id = $2',
      [drawing.id, companyId],
    );
    const bySource = new Map(
      existing.rows
        .filter((row) => row.source_element_id)
        .map((row) => [String(row.source_element_id), row.id]),
    );

    let created = 0;
    let updated = 0;
    const present = new Set<string>();

    for (const object of objects) {
      const sourceId = String(object.id ?? '');
      if (!sourceId) continue;
      present.add(sourceId);
      const props = (object.props ?? {}) as Record<string, unknown>;
      const points = Array.isArray(object.points) ? (object.points as { x: number; y: number }[]) : [];
      const length =
        points.length >= 2
          ? Math.hypot(points[points.length - 1].x - points[0].x, points[points.length - 1].y - points[0].y)
          : null;
      const width = numberFrom(object.width) ?? numberFrom(props.widthMm);
      const depth = numberFrom(object.height) ?? numberFrom(props.thicknessMm);
      const height = numberFrom(props.heightMm);
      const type = String(object.type);
      const elementId = bySource.get(sourceId);
      const values = {
        companyId,
        length,
        width,
        depth,
        height,
        thickness: numberFrom(props.thicknessMm),
        sillHeight: numberFrom(props.sillHeightMm),
        position: numberFrom(props.positionMm),
        properties: { sourceProps: props, category: object.category ?? type },
      };

      if (elementId) {
        await tx.query(
          `UPDATE model_elements SET type = $1, name = $2, in_source = true, updated_at = now(),
                  building_id = COALESCE(building_id, $3), floor_id = COALESCE(floor_id, $4)
            WHERE id = $5 AND company_id = $6`,
          [type, elementName(object), drawing.building_id, drawing.floor_id, elementId, companyId],
        );
        await upsertProperties(tx, { ...values, elementId });
        updated += 1;
      } else {
        const newId = uuid();
        await tx.query(
          `INSERT INTO model_elements (id, company_id, project_id, building_id, floor_id, drawing_id, type, name,
                                       source_element_id, in_source, status, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,'draft',$10)`,
          [
            newId,
            companyId,
            drawing.project_id,
            drawing.building_id,
            drawing.floor_id,
            drawing.id,
            type,
            elementName(object),
            sourceId,
            userId,
          ],
        );
        await upsertProperties(tx, { ...values, elementId: newId });
        await tx.query(
          `INSERT INTO drawing_model_links (id, company_id, drawing_id, model_id, role, synced_revision, last_synced_at, notes)
           VALUES ($1,$2,$3,$4,'source',$5, now(), $6)
           ON CONFLICT (drawing_id, model_id) DO UPDATE SET synced_revision = EXCLUDED.synced_revision,
                                                            last_synced_at = now()`,
          [uuid(), companyId, drawing.id, newId, drawing.revision, note ?? null],
        );
        created += 1;
      }
    }

    // Elements that disappeared from the drawing are retained for history but flagged.
    const stale = [...bySource.keys()].filter((sourceId) => !present.has(sourceId));
    if (stale.length) {
      await tx.query(
        `UPDATE model_elements SET in_source = false, updated_at = now()
          WHERE drawing_id = $1 AND company_id = $2 AND source_element_id = ANY($3::text[])`,
        [drawing.id, companyId, stale],
      );
    }

    const hash = hashGeometry(nativeObjects(drawing.native_data));
    await tx.query(
      `UPDATE drawings SET model_synced_at = now(), model_synced_revision = $1, model_sync_hash = $2 WHERE id = $3`,
      [drawing.revision, hash, drawing.id],
    );

    return { created, updated, stale: stale.length, total: present.size, hash };
  });
}

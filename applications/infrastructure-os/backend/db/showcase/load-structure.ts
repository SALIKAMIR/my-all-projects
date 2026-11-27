import { db } from '../client.js';
import { uuid } from '../../lib/crypto.js';
import { syncDrawingToModel } from '../../modules/engineering/model-sync.js';
import { buildElevation, buildFloorPlan, derivePlanQuantities, planLayers, type PlanObject } from './plan.js';
import type { BuildingSpec, ShowcaseProject } from './types.js';

export const iso = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
export const isoAt = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString();

export async function exists(sql: string, params: unknown[]): Promise<boolean> {
  return (await db.query(sql, params)).rows.length > 0;
}

/** Rotate the room-name mix so each floor reads differently. */
function rotatedNames(building: BuildingSpec, variation: number): string[] {
  const source = building.roomNames ?? [
    'Living / Dining',
    'Bedroom 01',
    'Bedroom 02',
    'Kitchen',
    'Bathroom',
  ];
  const shift = variation % source.length;
  return [...source.slice(shift), ...source.slice(0, shift)];
}

function drawingNumber(prefix: string, buildingIndex: number, level: number): string {
  return `${prefix}-${buildingIndex + 1}${String(100 + level + 1).slice(-2)}`;
}

interface DrawingSeed {
  number: string;
  title: string;
  discipline: string;
  category: string;
  scale: string;
  objects: PlanObject[];
  buildingId: string | null;
  floorId: string | null;
  revision: string;
  status: string;
}

export interface StructureSummary {
  projectId: string;
  created: boolean;
  buildings: number;
  floors: number;
  drawings: number;
  elements: number;
  quantities: number;
}

export async function loadProjectStructure(
  companyId: string,
  spec: ShowcaseProject,
  userIds: { admin: string | null; pm: string | null; architect: string | null; qs: string | null; site: string | null },
): Promise<StructureSummary> {
  const { rows: projectRows } = await db.query<{ id: string }>(
    'SELECT id FROM projects WHERE company_id = $1 AND code = $2',
    [companyId, spec.code],
  );
  let projectId = projectRows[0]?.id ?? '';
  let created = false;

  if (!projectId) {
    projectId = uuid();
    created = true;
    await db.query(
      `INSERT INTO projects (id, company_id, code, name, description, client_name, project_type, site_address, city,
                             country, start_date, planned_end_date, contract_value, approved_budget, currency, status,
                             priority, manager_user_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'United Arab Emirates',$10,$11,$12,$13,'INR',$14,$15,$16,$17)`,
      [
        projectId,
        companyId,
        spec.code,
        spec.name,
        spec.description,
        spec.client,
        spec.projectType,
        spec.address,
        spec.city,
        iso(spec.start),
        iso(spec.end),
        spec.contractValue,
        spec.approvedBudget,
        spec.status,
        spec.priority,
        userIds.pm,
        userIds.admin,
      ],
    );
  }

  // Project team (idempotent: the unique index keeps one row per member).
  for (const [memberId, projectRole] of [
    [userIds.pm, 'project_manager'],
    [userIds.admin, 'member'],
    [userIds.architect, 'member'],
    [userIds.qs, 'member'],
    [userIds.site, 'member'],
  ] as [string | null, string][]) {
    if (!memberId) continue;
    await db.query(
      `INSERT INTO project_memberships (id, project_id, user_id, company_id, project_role)
       VALUES ($1,$2,$3,$4,$5) ON CONFLICT (project_id, user_id) DO NOTHING`,
      [uuid(), projectId, memberId, companyId, projectRole],
    );
  }

  // ------------------------------------------------------------- planning
  const phaseIds: string[] = [];
  for (const [index, phase] of spec.phases.entries()) {
    const found = await db.query<{ id: string }>(
      'SELECT id FROM project_phases WHERE project_id = $1 AND name = $2',
      [projectId, phase.name],
    );
    let phaseId = found.rows[0]?.id;
    if (!phaseId) {
      phaseId = uuid();
      await db.query(
        `INSERT INTO project_phases (id, company_id, project_id, name, sequence, start_date, end_date, progress, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [phaseId, companyId, projectId, phase.name, index + 1, iso(phase.start), iso(phase.end), phase.progress, phase.status],
      );
    }
    phaseIds.push(phaseId);
  }

  const taskIds: string[] = [];
  for (const [index, task] of spec.tasks.entries()) {
    const found = await db.query<{ id: string }>(
      'SELECT id FROM project_tasks WHERE project_id = $1 AND name = $2 AND deleted_at IS NULL',
      [projectId, task.name],
    );
    if (found.rows[0]) {
      taskIds.push(found.rows[0].id);
      continue;
    }
    const id = uuid();
    taskIds.push(id);
    await db.query(
      `INSERT INTO project_tasks (id, company_id, project_id, phase_id, wbs_code, name, start_date, end_date,
                                  duration_days, progress, status, priority, assignee_user_id, sort_order,
                                  baseline_start, baseline_end)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [
        id,
        companyId,
        projectId,
        phaseIds[task.phase] ?? null,
        `1.${index + 1}`,
        task.name,
        iso(task.start),
        iso(task.start + task.days - 1),
        task.days,
        task.progress,
        task.status,
        task.priority ?? 'medium',
        task.assignee === 'site' ? userIds.site : task.assignee === 'qs' ? userIds.qs : userIds.pm,
        index + 1,
        iso(task.start),
        iso(task.start + task.days - 1),
      ],
    );
  }
  for (let index = 0; index < taskIds.length - 1; index += 1) {
    const predecessor = taskIds[index];
    const successor = taskIds[index + 1];
    const existsDep = await exists(
      'SELECT 1 FROM task_dependencies WHERE predecessor_id = $1 AND successor_id = $2',
      [predecessor, successor],
    );
    if (!existsDep) {
      await db.query(
        `INSERT INTO task_dependencies (id, company_id, project_id, predecessor_id, successor_id, type, lag_days)
         VALUES ($1,$2,$3,$4,$5,'FS',0) ON CONFLICT DO NOTHING`,
        [uuid(), companyId, projectId, predecessor, successor],
      );
    }
  }

  for (const milestone of spec.milestones) {
    if (await exists('SELECT 1 FROM project_milestones WHERE project_id = $1 AND name = $2', [projectId, milestone.name])) continue;
    await db.query(
      `INSERT INTO project_milestones (id, company_id, project_id, name, due_date, completed_at, amount, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        uuid(),
        companyId,
        projectId,
        milestone.name,
        iso(milestone.due),
        milestone.status === 'completed' ? iso(milestone.due) : null,
        milestone.amount,
        milestone.status,
      ],
    );
  }

  for (const risk of spec.risks) {
    if (await exists('SELECT 1 FROM project_risks WHERE project_id = $1 AND title = $2', [projectId, risk.title])) continue;
    await db.query(
      `INSERT INTO project_risks (id, company_id, project_id, title, description, probability, impact, severity,
                                  status, owner_user_id, mitigation, due_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [uuid(), companyId, projectId, risk.title, risk.description, risk.probability, risk.impact, risk.severity,
        risk.status, userIds.pm, 'Reviewed in the weekly delivery meeting.', iso(30)],
    );
  }

  for (const issue of spec.issues) {
    if (await exists('SELECT 1 FROM project_issues WHERE project_id = $1 AND title = $2', [projectId, issue.title])) continue;
    await db.query(
      `INSERT INTO project_issues (id, company_id, project_id, title, description, severity, status,
                                   assignee_user_id, due_date, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [uuid(), companyId, projectId, issue.title, issue.description, issue.severity, issue.status, userIds.pm, iso(issue.due), userIds.site],
    );
  }

  // ------------------------------------------------------- buildings/floors
  let buildings = 0;
  let floors = 0;
  const drawings: DrawingSeed[] = [];

  for (const [buildingIndex, building] of spec.buildings.entries()) {
    const found = await db.query<{ id: string }>(
      'SELECT id FROM buildings WHERE project_id = $1 AND name = $2',
      [projectId, building.name],
    );
    let buildingId = found.rows[0]?.id;
    if (!buildingId) {
      buildingId = uuid();
      buildings += 1;
      await db.query(
        'INSERT INTO buildings (id, company_id, project_id, name, description, floors_count) VALUES ($1,$2,$3,$4,$5,$6)',
        [buildingId, companyId, projectId, building.name, building.description, building.floors.length],
      );
    } else {
      await db.query('UPDATE buildings SET floors_count = GREATEST(floors_count, $1) WHERE id = $2', [
        building.floors.length,
        buildingId,
      ]);
    }

    for (const floor of building.floors) {
      const floorFound = await db.query<{ id: string }>(
        'SELECT id FROM building_floors WHERE building_id = $1 AND level = $2',
        [buildingId, floor.level],
      );
      let floorId = floorFound.rows[0]?.id;
      if (!floorId) {
        floorId = uuid();
        floors += 1;
        await db.query(
          `INSERT INTO building_floors (id, company_id, building_id, project_id, name, level, elevation_m, height_m)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [floorId, companyId, buildingId, projectId, floor.name, floor.level, floor.elevationM, floor.heightM],
        );
        if (!floor.noRooms) {
          const cellWidth = building.widthMm / building.baysX;
          const cellDepth = building.depthMm / building.baysY;
          const names = rotatedNames(building, floor.variation ?? floor.level);
          for (let index = 0; index < building.baysX * building.baysY; index += 1) {
            const name = names[index % names.length];
            await db.query(
              `INSERT INTO buildings_rooms (id, company_id, floor_id, project_id, name, number, room_type, area_sqm)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
              [
                uuid(),
                companyId,
                floorId,
                projectId,
                name,
                `${floor.level}${String(index + 1).padStart(2, '0')}`,
                floor.name.toLowerCase().includes('ward')
                  ? 'inpatient'
                  : floor.name.toLowerCase().includes('theatre')
                    ? 'procedure'
                    : spec.projectType === 'industrial'
                      ? 'storage'
                      : 'office',
                Number(((cellWidth * cellDepth) / 1_000_000).toFixed(2)),
              ],
            );
          }
        }
      }

      const gaNumber = drawingNumber('A', buildingIndex, floor.level);
      const floorPlan = buildFloorPlan({
        kind: building.kind,
        widthMm: building.widthMm,
        depthMm: building.depthMm,
        baysX: building.baysX,
        baysY: building.baysY,
        withColumns: building.withColumns,
        withBeams: building.withBeams,
        roomNames: rotatedNames(building, floor.variation ?? floor.level),
        title: `${building.name} — ${floor.name} General Arrangement`,
      });
      drawings.push({
        number: gaNumber,
        title: `${floor.name} General Arrangement`,
        discipline: 'architectural',
        category: 'general-arrangement',
        scale: '1:100',
        objects: floorPlan,
        buildingId,
        floorId,
        revision: 'A',
        status: 'approved',
      });

      if (floor.structural) {
        drawings.push({
          number: drawingNumber('S', buildingIndex, floor.level),
          title: `${floor.name} Structural Layout`,
          discipline: 'structural',
          category: 'structural-layout',
          scale: '1:100',
          objects: buildFloorPlan({
            kind: building.kind,
            widthMm: building.widthMm,
            depthMm: building.depthMm,
            baysX: building.baysX,
            baysY: building.baysY,
            withColumns: true,
            withBeams: true,
            roomNames: ['Structural bay'],
            title: `${building.name} — ${floor.name} Structural Layout`,
          }),
          buildingId,
          floorId,
          revision: 'A',
          status: 'in_review',
        });
      }

      if (floor.mep) {
        drawings.push({
          number: drawingNumber('M', buildingIndex, floor.level),
          title: `${floor.name} Services Layout`,
          discipline: 'mep',
          category: 'services-layout',
          scale: '1:100',
          objects: buildFloorPlan({
            kind: building.kind,
            widthMm: building.widthMm,
            depthMm: building.depthMm,
            baysX: Math.max(2, building.baysX),
            baysY: Math.max(1, building.baysY),
            roomNames: ['Services zone', 'Plant zone', 'Riser zone'],
            title: `${building.name} — ${floor.name} Services Layout`,
            notes: ['Not for construction — coordinated services layout'],
          }),
          buildingId,
          floorId,
          revision: 'A',
          status: 'in_review',
        });
      }
    }

    // Sections and elevations for the building (no floor, so they stay 2D sheets).
    for (const sheet of spec.extraSheets ?? []) {
      if (drawings.some((drawing) => drawing.number === sheet.number)) continue;
      if (await exists('SELECT 1 FROM drawings WHERE project_id = $1 AND number = $2', [projectId, sheet.number])) continue;
      const objects = sheet.category === 'section' || sheet.category === 'elevation'
        ? buildElevation({
            title: `${building.name} — ${sheet.title}`,
            widthMm: building.widthMm,
            floors: building.floors.map((floor) => ({
              name: floor.name,
              elevationM: floor.elevationM,
              heightM: floor.heightM,
            })),
          })
        : buildFloorPlan({
            kind: building.kind,
            widthMm: building.widthMm,
            depthMm: building.depthMm,
            baysX: building.baysX,
            baysY: building.baysY,
            title: `${building.name} — ${sheet.title}`,
          });
      drawings.push({
        number: sheet.number,
        title: sheet.title,
        discipline: sheet.discipline,
        category: sheet.category,
        scale: sheet.scale,
        objects,
        buildingId,
        floorId: null,
        revision: 'A',
        status: 'approved',
      });
    }
  }

  // -------------------------------------------------------------- drawings
  let createdDrawings = 0;
  let elements = 0;
  let quantities = 0;
  const layers = planLayers();

  for (const sheet of drawings) {
    let drawingId: string | null = null;
    const existing = await db.query<{ id: string; native_data: unknown }>(
      'SELECT id, native_data FROM drawings WHERE project_id = $1 AND number = $2 AND deleted_at IS NULL',
      [projectId, sheet.number],
    );
    let sourceObjects: PlanObject[] = sheet.objects;
    if (existing.rows[0]) {
      drawingId = existing.rows[0].id;
      const stored = existing.rows[0].native_data as { objects?: PlanObject[] } | null;
      if (Array.isArray(stored?.objects)) sourceObjects = stored.objects;
    } else {
      drawingId = uuid();
      createdDrawings += 1;
      await db.query(
        `INSERT INTO drawings (id, company_id, project_id, building_id, floor_id, number, title, discipline, category,
                              scale, units, status, revision, native_data, created_by, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'mm',$11,$12,$13,$14,$14)`,
        [
          drawingId,
          companyId,
          projectId,
          sheet.buildingId,
          sheet.floorId,
          sheet.number,
          sheet.title,
          sheet.discipline,
          sheet.category,
          sheet.scale,
          sheet.status,
          sheet.revision,
          JSON.stringify({ objects: sheet.objects, layers, units: 'mm' }),
          userIds.architect ?? userIds.admin,
        ],
      );
      for (const [index, layer] of layers.entries()) {
        await db.query(
          `INSERT INTO drawing_layers (id, company_id, drawing_id, name, color, visible, locked, sort_order, discipline)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [uuid(), companyId, drawingId, layer.name, layer.color, layer.visible, layer.locked, index, layer.discipline],
        );
      }
      await db.query(
        `INSERT INTO drawing_versions (id, company_id, drawing_id, revision, description, data, approval_status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          uuid(),
          companyId,
          drawingId,
          sheet.revision,
          'Issued for construction',
          JSON.stringify({ objects: sheet.objects, layers, units: 'mm' }),
          sheet.status === 'approved' ? 'approved' : 'pending',
          userIds.architect ?? userIds.admin,
        ],
      );
    }

    // One-way drawing → model synchronization, only for floor-linked sheets.
    if (sheet.floorId) {
      const synced = await syncDrawingToModel(
        companyId,
        {
          id: drawingId,
          project_id: projectId,
          building_id: sheet.buildingId,
          floor_id: sheet.floorId,
          revision: sheet.revision,
          native_data: { objects: sourceObjects, layers, units: 'mm' },
        },
        userIds.architect ?? userIds.admin,
        'Showcase data load',
      );
      elements += synced.created + synced.updated;

      // Classify new elements with the built-in material library so the model
      // reads as a real building and material filters are meaningful.
      await db.query(
        `UPDATE model_elements SET material_id = CASE type
             WHEN 'wall' THEN 'mat-masonry'
             WHEN 'column' THEN 'mat-reinforced-concrete'
             WHEN 'beam' THEN 'mat-structural-steel'
             WHEN 'slab' THEN 'mat-concrete'
             WHEN 'stair' THEN 'mat-concrete'
             WHEN 'door' THEN 'mat-timber'
             WHEN 'window' THEN 'mat-glass'
             WHEN 'room' THEN 'mat-concrete'
             ELSE 'mat-generic' END
          WHERE drawing_id = $1 AND company_id = $2 AND material_id IS NULL`,
        [drawingId, companyId],
      );

      const quantityRows = await db.query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM quantities WHERE drawing_id = $1 AND company_id = $2',
        [drawingId, companyId],
      );
      if (Number(quantityRows.rows[0]?.count ?? 0) === 0) {
        const batchId = uuid();
        for (const quantity of derivePlanQuantities(sourceObjects)) {
          await db.query(
            `INSERT INTO quantities (id, company_id, project_id, building_id, floor_id, drawing_id, element_key, kind,
                                     label, value, unit, display_unit, status, batch_id, created_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'calculated',$13,$14)`,
            [
              uuid(),
              companyId,
              projectId,
              sheet.buildingId,
              sheet.floorId,
              drawingId,
              quantity.elementKey,
              quantity.kind,
              quantity.label,
              quantity.value,
              quantity.unit,
              quantity.displayUnit,
              batchId,
              userIds.qs ?? userIds.admin,
            ],
          );
          quantities += 1;
        }
      }
    }
  }

  // Project-level sheets (site plan, alignment) do not belong to a floor.
  for (const sheet of spec.projectDrawings ?? []) {
    if (await exists('SELECT 1 FROM drawings WHERE project_id = $1 AND number = $2', [projectId, sheet.number])) continue;
    const buildingId = spec.buildings.length
      ? (await db.query<{ id: string }>('SELECT id FROM buildings WHERE project_id = $1 ORDER BY name LIMIT 1', [projectId])).rows[0]?.id ?? null
      : null;
    const objects = buildFloorPlan({
      kind: spec.buildings[0]?.kind ?? 'infrastructure',
      widthMm: spec.buildings[0]?.widthMm ?? 120_000,
      depthMm: spec.buildings[0]?.depthMm ?? 40_000,
      baysX: spec.buildings[0]?.baysX ?? 4,
      baysY: spec.buildings[0]?.baysY ?? 2,
      alignment: true,
      title: sheet.title,
      notes: ['Indicative layout — coordinates in millimetres'],
    });
    const drawingId = uuid();
    createdDrawings += 1;
    await db.query(
      `INSERT INTO drawings (id, company_id, project_id, building_id, floor_id, number, title, discipline, category,
                            scale, units, status, revision, native_data, created_by, updated_by)
       VALUES ($1,$2,$3,$4,NULL,$5,$6,$7,$8,$9,'mm','approved','A',$10,$11,$11)`,
      [
        drawingId,
        companyId,
        projectId,
        buildingId,
        sheet.number,
        sheet.title,
        sheet.discipline,
        sheet.category,
        sheet.scale,
        JSON.stringify({ objects, layers, units: 'mm' }),
        userIds.architect ?? userIds.admin,
      ],
    );
    for (const [index, layer] of layers.entries()) {
      await db.query(
        `INSERT INTO drawing_layers (id, company_id, drawing_id, name, color, visible, locked, sort_order, discipline)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [uuid(), companyId, drawingId, layer.name, layer.color, layer.visible, layer.locked, index, layer.discipline],
      );
    }
  }

  // Seed an initial model revision snapshot so revision history and comparison
  // are exercised by real data rather than only by manual use.
  const revisionDrawing = await db.query<{ id: string; revision: string }>(
    `SELECT id, revision FROM drawings
      WHERE project_id = $1 AND floor_id IS NOT NULL AND deleted_at IS NULL
      ORDER BY created_at LIMIT 1`,
    [projectId],
  );
  if (revisionDrawing.rows[0]) {
    const drawingId = revisionDrawing.rows[0].id;
    const already = await exists(
      'SELECT 1 FROM model_revisions WHERE drawing_id = $1 AND code = $2',
      [drawingId, 'M1'],
    );
    if (!already) {
      const elements = await db.query(
        `SELECT e.id, e.source_element_id, e.type, e.name, e.description, e.status, e.floor_id, e.building_id,
                e.material_id, e.classification_id, e.in_source
           FROM model_elements e WHERE e.drawing_id = $1 AND e.company_id = $2 ORDER BY e.created_at`,
        [drawingId, companyId],
      );
      const properties = await db.query(
        `SELECT p.element_id, p.length_mm, p.width_mm, p.depth_mm, p.height_mm, p.thickness_mm, p.sill_height_mm,
                p.position_mm, p.volume_mm3, p.area_mm2, p.perimeter_mm, p.count, p.properties
           FROM model_element_properties p JOIN model_elements e ON e.id = p.element_id
          WHERE e.drawing_id = $1 AND e.company_id = $2`,
        [drawingId, companyId],
      );
      await db.query(
        `INSERT INTO model_revisions (id, company_id, project_id, drawing_id, code, description, elements,
                                      element_properties, created_by)
         VALUES ($1,$2,$3,$4,'M1','Baseline model snapshot from issued drawing geometry',$5,$6,$7)`,
        [
          uuid(),
          companyId,
          projectId,
          drawingId,
          JSON.stringify(elements.rows),
          JSON.stringify(properties.rows),
          userIds.architect ?? userIds.admin,
        ],
      );
    }
  }

  return { projectId, created, buildings, floors, drawings: createdDrawings, elements, quantities };
}

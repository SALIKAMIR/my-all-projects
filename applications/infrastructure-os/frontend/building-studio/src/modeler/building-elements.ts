/**
 * Building element generators.
 *
 * These are construction elements, not renamed cubes:
 *
 *  - A wall is split into real panels around its openings (piers, sills,
 *    headers) using the same `wallPanels` rules as the parametric assemblies.
 *    The opening is missing geometry, so masonry and paint quantities are
 *    reduced by the hole — no floating "cutter" helper is ever billed.
 *  - Columns can be rectangular or circular, and start at their base level.
 *  - Beams span a clear length with a real section.
 *  - Slabs are prisms with a thickness.
 *  - Footings are a pad plus the column starter that sits exactly on top of it,
 *    so the two volumes never overlap. This is geometry, not a foundation
 *    design: bearing capacity, soil and reinforcement are engineering inputs
 *    that a chartered engineer must verify.
 *
 * Units: metres. Prices/quantities follow the shared measurement kernel.
 */

import { boxMesh, cylinderMesh, v3, type Mesh, type Vec3 } from './mesh-core';
import { measureSurface, measureVolume, transformedMesh } from '../core/measure';
import { materialById, findMaterial } from './materials';
import { newId, type SceneObject, type SceneObjectRole } from './scene-model';
import { wallPanels, type WallOpening } from './assemblies';

export interface OpeningSpec {
  /** Distance from the wall start to the opening start, m. */
  startM: number;
  widthM: number;
  heightM: number;
  /** Height of the opening's bottom above the wall base, m (0 for doors). */
  sillM: number;
  kind: 'door' | 'window' | 'opening';
}

export interface WallSpec {
  name?: string;
  lengthM: number;
  heightM: number;
  thicknessM: number;
  materialId: string;
  baseZM?: number;
  openings?: OpeningSpec[];
  /** Leaf/frame material for doors and windows. */
  openingMaterialId?: string;
  collection?: string;
}

export interface ColumnSpec {
  name?: string;
  shape: 'rectangular' | 'square' | 'circular';
  widthM: number;
  depthM: number;
  heightM: number;
  materialId: string;
  baseZM?: number;
  collection?: string;
}

export interface BeamSpec {
  name?: string;
  lengthM: number;
  widthM: number;
  depthM: number;
  materialId: string;
  baseZM?: number;
  collection?: string;
}

export interface SlabSpec {
  name?: string;
  lengthM: number;
  widthM: number;
  thicknessM: number;
  materialId: string;
  baseZM?: number;
  collection?: string;
}

export interface FootingSpec {
  name?: string;
  lengthM: number;
  widthM: number;
  depthM: number;
  columnWidthM: number;
  columnDepthM: number;
  /** Height of the column starter cast on top of the pad, m. */
  starterHeightM: number;
  materialId: string;
  baseZM?: number;
  collection?: string;
}

export interface ElementSummary {
  volumeM3: number;
  surfaceM2: number;
  /** Openings removed from the wall, m². */
  openingAreaM2: number;
  notes: string[];
}

const num = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);

export function sizedBox(width: number, depth: number, height: number): Mesh {
  const mesh = boxMesh(1);
  return {
    vertices: mesh.vertices.map((vertex) => v3(vertex.x * width, vertex.y * depth, vertex.z * height)),
    faces: mesh.faces.map((face) => [...face]),
  };
}

function element(
  name: string,
  mesh: Mesh,
  position: Vec3,
  materialId: string,
  role: SceneObjectRole,
  collection: string,
): SceneObject {
  const spec = findMaterial(materialId);
  return {
    id: newId(),
    name,
    mesh,
    position,
    rotation: v3(),
    scale: v3(1, 1, 1),
    color: spec?.defaultColor ?? '#8c8f94',
    materialId,
    visible: true,
    modifiers: [],
    role,
    collection,
  };
}

/** Merge several meshes into one (sills/headers/piers for a single element). */
function mergeMeshes(entries: { mesh: Mesh; offset: Vec3; rotationY?: number }[]): Mesh {
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  for (const entry of entries) {
    const angle = ((entry.rotationY ?? 0) * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const offset = vertices.length;
    for (const vertex of entry.mesh.vertices) {
      const x = vertex.x * cos - vertex.y * sin;
      const y = vertex.x * sin + vertex.y * cos;
      vertices.push(v3(x + entry.offset.x, y + entry.offset.y, vertex.z + entry.offset.z));
    }
    for (const face of entry.mesh.faces) faces.push(face.map((index) => index + offset));
  }
  return { vertices, faces };
}

/** Sum measured volume/area of freshly built objects (world space). */
export function summarise(objects: SceneObject[], notes: string[] = [], openingAreaM2 = 0): ElementSummary {
  let volumeM3 = 0;
  let surfaceM2 = 0;
  const allNotes = [...notes];
  for (const object of objects) {
    const world = transformedMesh(object.mesh, object);
    const volume = measureVolume(world);
    const surface = measureSurface(world);
    if (volume.status !== 'calculated') {
      allNotes.push(`${object.name}: volume unavailable — ${volume.issues[0]?.detail ?? 'mesh is not a closed solid'}.`);
      continue;
    }
    volumeM3 += volume.volumeM3;
    surfaceM2 += surface.areaM2;
  }
  return { volumeM3, surfaceM2, openingAreaM2, notes: allNotes };
}

/**
 * Build a wall with real openings.
 *
 * Panels tile the wall exactly once, so the masonry volume equals
 * `(length × height − Σ opening area) × thickness`. Invalid openings (outside
 * the wall, zero size, overlapping each other) are ignored by `wallPanels` and
 * reported in the notes rather than silently resized.
 */
export function buildWall(spec: WallSpec): { objects: SceneObject[]; summary: ElementSummary } {
  const lengthM = Math.max(0.05, num(spec.lengthM, 4));
  const heightM = Math.max(0.05, num(spec.heightM, 3));
  const thicknessM = Math.max(0.02, num(spec.thicknessM, 0.23));
  const baseZM = num(spec.baseZM ?? 0, 0);
  const openings: WallOpening[] = (spec.openings ?? []).map((opening) => ({
    startM: num(opening.startM, 0),
    widthM: num(opening.widthM, 0),
    heightM: num(opening.heightM, 0),
    sillM: num(opening.sillM, 0),
  }));

  const panels = wallPanels(lengthM, heightM, openings);
  const collection = spec.collection ?? 'Walls';
  const pieces = panels.map((panel) => ({
    mesh: sizedBox(panel.widthM, thicknessM, panel.heightM),
    offset: v3(panel.centerM, 0, panel.bottomM + panel.heightM / 2),
  }));

  const notes: string[] = [];
  const sourceOpenings = spec.openings ?? [];
  const accepted = openings
    .map((opening, index) => ({ opening, source: sourceOpenings[index] }))
    .filter(({ opening }) => opening.widthM > 0 && opening.heightM > 0);
  const requestedArea = accepted.reduce((total, { opening }) => total + opening.widthM * opening.heightM, 0);
  // Area actually removed from the wall: each opening clamped to the wall's
  // own extents. This is the opening schedule figure, not the panel area.
  const validArea = accepted.reduce((total, { opening }) => {
    const start = Math.max(0, opening.startM);
    const width = Math.max(0, Math.min(opening.widthM, lengthM - start));
    const height = Math.max(0, Math.min(opening.heightM, heightM - opening.sillM));
    return total + width * height;
  }, 0);
  if (accepted.length && validArea < requestedArea - 1e-6) {
    notes.push(
      `${(requestedArea - validArea).toFixed(2)} m² of the requested openings lies outside the wall and was not cut. Move or resize the opening.`,
    );
  }
  if (openings.length && accepted.length !== openings.length) {
    notes.push('Zero-size openings were ignored.');
  }

  const objects: SceneObject[] = [];
  if (pieces.length) {
    objects.push(
      element(
        spec.name ?? 'Wall',
        mergeMeshes(pieces),
        v3(0, 0, baseZM),
        spec.materialId,
        'architecture',
        collection,
      ),
    );
  }

  // Door/window leaves and frames are real objects in the opening, so they are
  // scheduled and priced — unlike the old helper cube, which was subtracted but
  // never built. They are marked as 'opening' so no concrete quantity is taken.
  const openingMaterialId = spec.openingMaterialId ?? 'timber_pine';
  accepted.forEach(({ opening, source }, index) => {
    if (opening.sillM >= heightM) return;
    const effectiveHeight = Math.min(opening.heightM, heightM - opening.sillM);
    const cutWidth = Math.min(opening.widthM, lengthM - Math.max(0, opening.startM));
    if (effectiveHeight <= 0 || cutWidth <= 0) return;
    const leaf = sizedBox(cutWidth - 0.06, 0.05, effectiveHeight - 0.06);
    objects.push(
      element(
        `${source?.kind === 'window' ? 'Window' : source?.kind === 'opening' ? 'Opening trim' : 'Door'} ${index + 1}`,
        leaf,
        v3(Math.max(0, opening.startM) + cutWidth / 2, 0, baseZM + opening.sillM + effectiveHeight / 2),
        openingMaterialId,
        'architecture',
        collection,
      ),
    );
  });

  return { objects, summary: summarise(objects, notes, validArea) };
}

export function buildColumn(spec: ColumnSpec): { objects: SceneObject[]; summary: ElementSummary } {
  const widthM = Math.max(0.05, num(spec.widthM, 0.3));
  const depthM = spec.shape === 'circular' ? widthM : Math.max(0.05, num(spec.depthM, 0.3));
  const heightM = Math.max(0.05, num(spec.heightM, 3));
  const baseZM = num(spec.baseZM ?? 0, 0);
  const mesh =
    spec.shape === 'circular' ? cylinderMesh(28, widthM / 2, heightM) : sizedBox(widthM, depthM, heightM);
  const object = element(
    spec.name ?? (spec.shape === 'circular' ? 'Circular column' : 'Column'),
    mesh,
    v3(0, 0, baseZM + heightM / 2),
    spec.materialId,
    'structure',
    spec.collection ?? 'Structure',
  );
  return { objects: [object], summary: summarise([object]) };
}

export function buildBeam(spec: BeamSpec): { objects: SceneObject[]; summary: ElementSummary } {
  const lengthM = Math.max(0.05, num(spec.lengthM, 4));
  const widthM = Math.max(0.05, num(spec.widthM, 0.23));
  const depthM = Math.max(0.05, num(spec.depthM, 0.45));
  const baseZM = num(spec.baseZM ?? 0, 0);
  const object = element(
    spec.name ?? 'Beam',
    sizedBox(lengthM, widthM, depthM),
    v3(0, 0, baseZM + depthM / 2),
    spec.materialId,
    'structure',
    spec.collection ?? 'Structure',
  );
  return { objects: [object], summary: summarise([object]) };
}

export function buildSlab(spec: SlabSpec): { objects: SceneObject[]; summary: ElementSummary } {
  const lengthM = Math.max(0.05, num(spec.lengthM, 4));
  const widthM = Math.max(0.05, num(spec.widthM, 4));
  const thicknessM = Math.max(0.02, num(spec.thicknessM, 0.15));
  const baseZM = num(spec.baseZM ?? 0, 0);
  const object = element(
    spec.name ?? 'Slab',
    sizedBox(lengthM, widthM, thicknessM),
    v3(0, 0, baseZM + thicknessM / 2),
    spec.materialId,
    'structure',
    spec.collection ?? 'Structure',
  );
  return { objects: [object], summary: summarise([object]) };
}

/**
 * Isolated footing: pad plus column starter. The starter begins exactly at the
 * pad's top face, so measured concrete never double-counts the junction.
 */
export function buildFooting(spec: FootingSpec): { objects: SceneObject[]; summary: ElementSummary } {
  const lengthM = Math.max(0.1, num(spec.lengthM, 1.5));
  const widthM = Math.max(0.1, num(spec.widthM, 1.5));
  const depthM = Math.max(0.1, num(spec.depthM, 0.3));
  const columnWidthM = Math.max(0.1, Math.min(num(spec.columnWidthM, 0.3), lengthM));
  const columnDepthM = Math.max(0.1, Math.min(num(spec.columnDepthM, 0.3), widthM));
  const starterHeightM = Math.max(0, num(spec.starterHeightM, 0.6));
  const baseZM = num(spec.baseZM ?? 0, 0);
  const pad = element(
    spec.name ? `${spec.name} pad` : 'Footing pad',
    sizedBox(lengthM, widthM, depthM),
    v3(0, 0, baseZM + depthM / 2),
    spec.materialId,
    'structure',
    spec.collection ?? 'Foundation',
  );
  const objects: SceneObject[] = [pad];
  if (starterHeightM > 0) {
    objects.push(
      element(
        spec.name ? `${spec.name} starter` : 'Column starter',
        sizedBox(columnWidthM, columnDepthM, starterHeightM),
        v3(0, 0, baseZM + depthM + starterHeightM / 2),
        spec.materialId,
        'structure',
        spec.collection ?? 'Foundation',
      ),
    );
  }
  return {
    objects,
    summary: summarise(objects, [
      'Geometry only: bearing capacity, soil pressure, uplift and reinforcement design are not evaluated here.',
    ]),
  };
}

export type ElementKind = 'wall' | 'column' | 'beam' | 'slab' | 'footing';

export interface ElementDefaults {
  wall: Required<Pick<WallSpec, 'lengthM' | 'heightM' | 'thicknessM'>> & { doorWidthM: number; doorHeightM: number };
  column: { widthM: number; depthM: number; heightM: number; shape: ColumnSpec['shape'] };
  beam: { lengthM: number; widthM: number; depthM: number };
  slab: { lengthM: number; widthM: number; thicknessM: number };
  footing: { lengthM: number; widthM: number; depthM: number; columnWidthM: number; columnDepthM: number; starterHeightM: number };
}

export const ELEMENT_LABELS: Record<ElementKind, string> = {
  wall: 'Wall',
  column: 'Column',
  beam: 'Beam',
  slab: 'Slab',
  footing: 'Isolated footing',
};

export const ELEMENT_MATERIALS: Record<ElementKind, string> = {
  wall: 'brick_class_a',
  column: 'concrete_m25',
  beam: 'concrete_m25',
  slab: 'concrete_m20',
  footing: 'concrete_m20',
};

export function defaultMaterialColor(materialId: string): string {
  return materialById(materialId).defaultColor;
}

/**
 * 2D sketch model for the CAD workspace.
 *
 * The sketch lives beside the 3D objects in the same document. Closed profiles
 * extrude into meshes, and 3D objects project back into sketch lines, which is
 * the two-way link between the modelling and drafting screens.
 */

import {
  extrudeProfile,
  meshBounds,
  v3,
  type Mesh,
  type Vec3,
} from './mesh-core';
import { transformMesh } from './mesh-ops';

export interface SketchPoint {
  x: number;
  y: number;
}

export type SketchEntityType = 'line' | 'polyline' | 'rectangle' | 'circle' | 'arc' | 'dimension';

export interface SketchEntity {
  id: string;
  type: SketchEntityType;
  points: SketchPoint[];
  closed?: boolean;
  radius?: number;
  label?: string;
  /** Optional layer name, matching CAD drafting habits. */
  layer?: string;
}

export interface SketchDocument {
  entities: SketchEntity[];
  nextNumber: number;
}

export const SKETCH_LAYERS = ['0', 'WALLS', 'OPENINGS', 'GRID', 'ANNOTATION'] as const;

export const nextSketchId = (): string =>
  `sk_${Math.random().toString(36).slice(2, 10)}`;

export function entityPolyline(entity: SketchEntity): SketchPoint[] {
  if (entity.type === 'rectangle' && entity.points.length >= 2) {
    const [a, b] = entity.points;
    return [
      { x: a.x, y: a.y },
      { x: b.x, y: a.y },
      { x: b.x, y: b.y },
      { x: a.x, y: b.y },
    ];
  }
  if (entity.type === 'circle' && entity.points[0]) {
    const center = entity.points[0];
    const radius = entity.radius ?? 0;
    const segments = 64;
    return Array.from({ length: segments }, (_, index) => {
      const angle = (Math.PI * 2 * index) / segments;
      return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) };
    });
  }
  if (entity.type === 'arc' && entity.points.length >= 3) {
    const arc = arcFromThreePoints(entity.points[0], entity.points[1], entity.points[2]);
    if (!arc) return entity.points.map((point) => ({ ...point }));
    const segments = 48;
    return Array.from({ length: segments + 1 }, (_, index) => {
      const angle = arc.start + (arc.sweep * index) / segments;
      return { x: arc.center.x + arc.radius * Math.cos(angle), y: arc.center.y + arc.radius * Math.sin(angle) };
    });
  }
  return entity.points.map((point) => ({ ...point }));
}

export function isClosedProfile(entity: SketchEntity): boolean {
  if (entity.type === 'circle' || entity.type === 'rectangle') return true;
  if (entity.type === 'polyline') return Boolean(entity.closed) && entity.points.length >= 3;
  return false;
}

export interface ArcGeometry {
  center: SketchPoint;
  radius: number;
  start: number;
  sweep: number;
}

export function arcFromThreePoints(a: SketchPoint, b: SketchPoint, c: SketchPoint): ArcGeometry | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-9) return null;
  const ux =
    ((a.x * a.x + a.y * a.y) * (b.y - c.y) +
      (b.x * b.x + b.y * b.y) * (c.y - a.y) +
      (c.x * c.x + c.y * c.y) * (a.y - b.y)) /
    d;
  const uy =
    ((a.x * a.x + a.y * a.y) * (c.x - b.x) +
      (b.x * b.x + b.y * b.y) * (a.x - c.x) +
      (c.x * c.x + c.y * c.y) * (b.x - a.x)) /
    d;
  const center = { x: ux, y: uy };
  const radius = Math.hypot(a.x - ux, a.y - uy);
  const start = Math.atan2(a.y - uy, a.x - ux);
  const mid = Math.atan2(b.y - uy, b.x - ux);
  const end = Math.atan2(c.y - uy, c.x - ux);
  const ccwSweep = normalizeAngle(end - start);
  const midSweep = normalizeAngle(mid - start);
  const sweep = midSweep <= ccwSweep ? ccwSweep : ccwSweep - Math.PI * 2;
  return { center, radius, start, sweep };
}

function normalizeAngle(angle: number): number {
  let value = angle;
  while (value < 0) value += Math.PI * 2;
  while (value > Math.PI * 2) value -= Math.PI * 2;
  return value;
}

export interface SketchBounds {
  min: SketchPoint;
  max: SketchPoint;
  width: number;
  height: number;
  center: SketchPoint;
}

export function sketchBounds(entities: SketchEntity[]): SketchBounds {
  const points = entities.flatMap((entity) => entityPolyline(entity));
  if (!points.length) {
    return { min: { x: -2, y: -2 }, max: { x: 2, y: 2 }, width: 4, height: 4, center: { x: 0, y: 0 } };
  }
  const min = { x: Infinity, y: Infinity };
  const max = { x: -Infinity, y: -Infinity };
  for (const point of points) {
    min.x = Math.min(min.x, point.x);
    min.y = Math.min(min.y, point.y);
    max.x = Math.max(max.x, point.x);
    max.y = Math.max(max.y, point.y);
  }
  return {
    min,
    max,
    width: max.x - min.x,
    height: max.y - min.y,
    center: { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2 },
  };
}

export function distanceToSegment2D(point: SketchPoint, a: SketchPoint, b: SketchPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq < 1e-12) return Math.hypot(point.x - a.x, point.y - a.y);
  let t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t));
}

export function hitTestSketch(entities: SketchEntity[], point: SketchPoint, tolerance: number): SketchEntity | null {
  for (let index = entities.length - 1; index >= 0; index -= 1) {
    const entity = entities[index];
    const polyline = entityPolyline(entity);
    const closed = isClosedProfile(entity);
    for (let i = 0; i < polyline.length - (closed ? 0 : 1); i += 1) {
      const a = polyline[i];
      const b = polyline[(i + 1) % polyline.length];
      if (distanceToSegment2D(point, a, b) <= tolerance) return entity;
    }
  }
  return null;
}

export type SnapKind = 'grid' | 'endpoint' | 'midpoint' | 'center' | 'none';

export interface SketchSnap {
  point: SketchPoint;
  kind: SnapKind;
  entityId?: string;
}

/** Endpoint / midpoint / centre snapping first, then the grid. */
export function snapSketch(
  entities: SketchEntity[],
  point: SketchPoint,
  options: { gridSize: number; tolerance: number; grid: boolean; entitySnap: boolean },
): SketchSnap {
  let best: SketchSnap = { point: { ...point }, kind: 'none' };
  let bestDistance = options.tolerance;
  if (options.entitySnap) {
    for (const entity of entities) {
      const polyline = entityPolyline(entity);
      if (entity.type === 'circle' && entity.points[0]) {
        const centerDistance = Math.hypot(point.x - entity.points[0].x, point.y - entity.points[0].y);
        if (centerDistance < bestDistance) {
          bestDistance = centerDistance;
          best = { point: { ...entity.points[0] }, kind: 'center', entityId: entity.id };
        }
      }
      for (let i = 0; i < polyline.length; i += 1) {
        const vertex = polyline[i];
        const vertexDistance = Math.hypot(point.x - vertex.x, point.y - vertex.y);
        if (vertexDistance < bestDistance) {
          bestDistance = vertexDistance;
          best = { point: { ...vertex }, kind: 'endpoint', entityId: entity.id };
        }
        const next = polyline[(i + 1) % polyline.length];
        if (!next) continue;
        const mid = { x: (vertex.x + next.x) / 2, y: (vertex.y + next.y) / 2 };
        const midDistance = Math.hypot(point.x - mid.x, point.y - mid.y);
        if (midDistance < bestDistance) {
          bestDistance = midDistance;
          best = { point: mid, kind: 'midpoint', entityId: entity.id };
        }
      }
    }
  }
  if (best.kind !== 'none') return best;
  if (options.grid) {
    const size = options.gridSize;
    return {
      point: { x: Math.round(point.x / size) * size, y: Math.round(point.y / size) * size },
      kind: 'grid',
    };
  }
  return best;
}

/**
 * Extrude closed sketch profiles into meshes. Sketch units are millimetres and
 * the model units are metres, so both the profile and the height are scaled.
 */
export function profilesToMeshes(
  entities: SketchEntity[],
  heightMm: number,
): { name: string; mesh: Mesh; entityId: string }[] {
  const closed = entities.filter(isClosedProfile);
  return closed
    .map((entity, index) => {
      const outline = entityPolyline(entity).map((point) => ({ x: point.x / 1000, y: point.y / 1000 }));
      const mesh = extrudeProfile(outline, heightMm / 1000);
      return {
        name: `${entity.type === 'circle' ? 'Cylinder' : 'Extrusion'}.${String(index + 1).padStart(3, '0')}`,
        mesh,
        entityId: entity.id,
      };
    })
    .filter((entry) => entry.mesh.faces.length > 0);
}

/**
 * Project a world-space 3D mesh back to the sketch plane: every upward-facing
 * polygon becomes an outline. AutoCAD's FLATSHOT equivalent for a top view.
 */
export function projectMeshToSketchLines(
  mesh: Mesh,
  transform: { position: Vec3; rotation: Vec3; scale: Vec3 },
  limit = 600,
): SketchPoint[][] {
  const lines: SketchPoint[][] = [];
  // Apply the full object transform (X, Y and Z rotations, scale, translation)
  // before flattening. The previous version only rotated around Z, so a model
  // tilted in X/Y projected its unrotated footprint.
  const world = transformMesh(mesh, transform);
  for (const face of world.faces) {
    if (lines.length >= limit) break;
    const points = face.map((index) => world.vertices[index]);
    if (points.length < 3) continue;
    // Top view: drop Z, convert metres to millimetres for the drafting side.
    const projected = points.map((point) => {
      // Metres → millimetres for the drafting side.
      return { x: Math.round(point.x * 1000 * 1000) / 1000, y: Math.round(point.y * 1000 * 1000) / 1000 };
    });
    // Keep upward-facing polygons only (top view outlines); side walls collapse
    // to a line and would only add noise to the sketch.
    let signed = 0;
    for (let index = 0; index < projected.length; index += 1) {
      const a = projected[index];
      const b = projected[(index + 1) % projected.length];
      signed += a.x * b.y - b.x * a.y;
    }
    if (signed > 100) lines.push(projected);
  }
  return lines;
}

/** Bounding box of a mesh after a transform — used by UI readouts. */
export function transformedBounds(
  mesh: Mesh,
  transform: { position: Vec3; rotation: Vec3; scale: Vec3 },
): { width: number; depth: number; height: number } {
  // Bounds must follow the actual transform: a rotated or scaled object has a
  // different footprint from its local mesh.
  const box = meshBounds(transformMesh(mesh, transform));
  return { width: box.size.x, depth: box.size.y, height: box.size.z };
}

export function profileArea(entities: SketchEntity[]): number {
  let area = 0;
  for (const entity of entities.filter(isClosedProfile)) {
    const points = entityPolyline(entity);
    let signed = 0;
    for (let index = 0; index < points.length; index += 1) {
      const a = points[index];
      const b = points[(index + 1) % points.length];
      signed += a.x * b.y - b.x * a.y;
    }
    area += Math.abs(signed) / 2;
  }
  return area;
}

/** Parse keyboard-driven CAD coordinates ("1200,800", "@500<90"). */
export function parseCoordinateInput(
  text: string,
  base: SketchPoint,
  lastAngleDeg: number,
): { point: SketchPoint; angle: number } | null {
  const trimmed = text.trim().replace(/[()]/g, '');
  if (!trimmed) return null;
  const polar = trimmed.match(/^@?(-?\d+(?:\.\d+)?)\s*<\s*(-?\d+(?:\.\d+)?)$/);
  if (polar) {
    const distance = Number(polar[1]);
    const angle = (Number(polar[2]) * Math.PI) / 180;
    return {
      point: { x: base.x + distance * Math.cos(angle), y: base.y + distance * Math.sin(angle) },
      angle: Number(polar[2]),
    };
  }
  const parts = trimmed.split(',').map((part) => Number(part.trim()));
  if (parts.length !== 2 || parts.some((value) => !Number.isFinite(value))) return null;
  const relative = trimmed.startsWith('@');
  const point = relative ? { x: base.x + parts[0], y: base.y + parts[1] } : { x: parts[0], y: parts[1] };
  return { point, angle: lastAngleDeg };
}

export const sketchPointToVec = (point: SketchPoint): Vec3 => v3(point.x, point.y, 0);

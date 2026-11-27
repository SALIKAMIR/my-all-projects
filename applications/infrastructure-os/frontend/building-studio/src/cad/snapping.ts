/**
 * Geometric snapping engine.
 *
 * Candidates are derived from real drawing geometry and ranked in screen space,
 * so the cursor picks a meaningful point (end point, mid point, centre,
 * intersection, perpendicular foot, nearest point on a segment) rather than
 * every point landing on the nearest grid cell.
 */

import type { GeometryLayer, GeometryObject, Point } from './geometry-core';
import { circleRadius, distanceToSegment } from './geometry-core';
import { distance, nearestOnSegment } from './units';

export type SnapType =
  | 'endpoint'
  | 'midpoint'
  | 'center'
  | 'intersection'
  | 'perpendicular'
  | 'parallel'
  | 'nearest'
  | 'quadrant'
  | 'grid';

export interface SnapCandidate {
  point: Point;
  type: SnapType;
  objectId: string;
  description: string;
  /** Screen distance from the cursor, filled by collectSnapCandidates. */
  screenDistance?: number;
}

export interface SnapSettings {
  grid: boolean;
  endpoint: boolean;
  midpoint: boolean;
  center: boolean;
  intersection: boolean;
  perpendicular: boolean;
  parallel: boolean;
  nearest: boolean;
  quadrant: boolean;
}

export const DEFAULT_SNAP_SETTINGS: SnapSettings = {
  grid: true,
  endpoint: true,
  midpoint: true,
  center: true,
  intersection: true,
  perpendicular: false,
  parallel: false,
  nearest: false,
  quadrant: false,
};

export interface SnapContext {
  objects: readonly GeometryObject[];
  layers: readonly GeometryLayer[];
  gridMm: number;
  settings: SnapSettings;
  /** Pixel tolerance converted to millimetres using the current zoom. */
  toleranceMm: number;
  zoom: number;
  pan: Point;
}

export const SNAP_LABEL: Record<SnapType, string> = {
  endpoint: 'End point',
  midpoint: 'Mid point',
  center: 'Centre',
  intersection: 'Intersection',
  perpendicular: 'Perpendicular',
  parallel: 'Parallel',
  nearest: 'Nearest',
  quadrant: 'Quadrant',
  grid: 'Grid',
};

export const SNAP_MARK: Record<SnapType, string> = {
  endpoint: '□',
  midpoint: '△',
  center: '○',
  intersection: '✕',
  perpendicular: '⊥',
  parallel: '∥',
  nearest: '⌖',
  quadrant: '◇',
  grid: '+',
};

export function worldToScreen(point: Point, zoom: number, pan: Point): Point {
  return { x: point.x * zoom + pan.x, y: point.y * zoom + pan.y };
}

export function screenToWorld(point: Point, zoom: number, pan: Point): Point {
  return { x: (point.x - pan.x) / zoom, y: (point.y - pan.y) / zoom };
}

function visibleObjects(context: SnapContext): GeometryObject[] {
  const hidden = new Set(context.layers.filter((layer) => !layer.visible).map((layer) => layer.id));
  const locked = new Set(context.layers.filter((layer) => layer.locked).map((layer) => layer.id));
  return context.objects.filter((object) => {
    if (object.layerId && hidden.has(object.layerId)) return false;
    if (object.layerId && locked.has(object.layerId)) return false;
    return !['text', 'note', 'measurement', 'linear-dimension', 'aligned-dimension', 'angular-dimension', 'radial-dimension', 'diameter-dimension'].includes(object.type);
  });
}

/**
 * Collect and rank snap candidates for the cursor position. The first result is
 * the best candidate; callers should use it directly.
 */
export function collectSnapCandidates(cursor: Point, context: SnapContext): SnapCandidate[] {
  const { settings, toleranceMm } = context;
  const objects = visibleObjects(context);
  const candidates: SnapCandidate[] = [];
  const push = (point: Point, type: SnapType, objectId: string) => {
    candidates.push({ point, type, objectId, description: SNAP_LABEL[type] });
  };

  const segments: { object: GeometryObject; a: Point; b: Point }[] = [];
  for (const object of objects) {
    if (object.points && object.points.length >= 2) {
      const closed = object.type === 'polygon' || object.type === 'room' || object.type === 'slab';
      const count = closed ? object.points.length : object.points.length - 1;
      for (let i = 0; i < count; i += 1) {
        segments.push({ object, a: object.points[i], b: object.points[(i + 1) % object.points.length] });
      }
    }
    if (object.type === 'circle' || object.type === 'ellipse' || object.type === 'arc') {
      const centre = circleCentre(object);
      if (settings.center) push(centre, 'center', object.id);
      if (settings.quadrant) {
        const r = object.type === 'circle' ? circleRadius(object) : Math.max(object.width ?? 0, object.height ?? 0) / 2;
        push({ x: centre.x + r, y: centre.y }, 'quadrant', object.id);
        push({ x: centre.x - r, y: centre.y }, 'quadrant', object.id);
        push({ x: centre.x, y: centre.y + r }, 'quadrant', object.id);
        push({ x: centre.x, y: centre.y - r }, 'quadrant', object.id);
      }
    }
  }

  if (settings.endpoint) {
    for (const object of objects) {
      for (const point of object.points ?? []) push(point, 'endpoint', object.id);
      if (!object.points?.length && object.width !== undefined && object.height !== undefined) {
        const corners = boxCorners(object);
        for (const corner of corners) push(corner, 'endpoint', object.id);
      }
    }
  }

  if (settings.midpoint) {
    for (const segment of segments) {
      push({ x: (segment.a.x + segment.b.x) / 2, y: (segment.a.y + segment.b.y) / 2 }, 'midpoint', segment.object.id);
    }
  }

  if (settings.center) {
    for (const object of objects) {
      if (object.points && object.points.length >= 3 && (object.type === 'polygon' || object.type === 'room')) {
        const centroid = centroidOf(object.points);
        push(centroid, 'center', object.id);
      }
      if (!object.points?.length && (object.type === 'rectangle' || object.type === 'column' || object.type === 'slab')) {
        push({ x: (object.x ?? 0) + (object.width ?? 0) / 2, y: (object.y ?? 0) + (object.height ?? 0) / 2 }, 'center', object.id);
      }
    }
  }

  if (settings.intersection) {
    for (let i = 0; i < segments.length; i += 1) {
      for (let j = i + 1; j < segments.length; j += 1) {
        if (segments[i].object.id === segments[j].object.id) continue;
        const hit = segmentIntersection(segments[i].a, segments[i].b, segments[j].a, segments[j].b);
        if (hit) push(hit, 'intersection', segments[i].object.id);
      }
    }
  }

  if (settings.perpendicular || settings.nearest) {
    for (const segment of segments) {
      const foot = nearestOnSegment(cursor, segment.a, segment.b, toleranceMm * 6);
      if (!foot) continue;
      if (settings.perpendicular) push(foot, 'perpendicular', segment.object.id);
      else if (settings.nearest) push(foot, 'nearest', segment.object.id);
    }
  }

  if (settings.parallel) {
    for (const segment of segments) {
      const dx = segment.b.x - segment.a.x;
      const dy = segment.b.y - segment.a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const t = ((cursor.x - segment.a.x) * dx + (cursor.y - segment.a.y) * dy) / (len * len);
      const base = { x: segment.a.x + dx * t, y: segment.a.y + dy * t };
      if (distance(base, cursor) <= toleranceMm * 8) push(base, 'parallel', segment.object.id);
    }
  }

  if (settings.grid && context.gridMm > 0) {
    push(
      {
        x: Math.round(cursor.x / context.gridMm) * context.gridMm,
        y: Math.round(cursor.y / context.gridMm) * context.gridMm,
      },
      'grid',
      'grid',
    );
  }

  const cursorScreen = worldToScreen(cursor, context.zoom, context.pan);
  for (const candidate of candidates) {
    candidate.screenDistance = distance(cursorScreen, worldToScreen(candidate.point, context.zoom, context.pan));
  }

  const priority: Record<SnapType, number> = {
    endpoint: 0,
    intersection: 0,
    midpoint: 1,
    center: 1,
    quadrant: 1,
    perpendicular: 2,
    parallel: 2,
    nearest: 3,
    grid: 4,
  };

  return candidates
    .filter((candidate) => (candidate.screenDistance ?? Infinity) <= context.toleranceMm * context.zoom * 2)
    .sort((a, b) => {
      const screenDelta = (a.screenDistance ?? 0) - (b.screenDistance ?? 0);
      if (Math.abs(screenDelta) > 6) return screenDelta;
      return priority[a.type] - priority[b.type];
    })
    .slice(0, 8);
}

export function bestSnap(cursor: Point, context: SnapContext): SnapCandidate | null {
  return collectSnapCandidates(cursor, context)[0] ?? null;
}

function boxCorners(object: GeometryObject): Point[] {
  const x = object.x ?? 0;
  const y = object.y ?? 0;
  const w = object.width ?? 0;
  const h = object.height ?? 0;
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
}

function circleCentre(object: GeometryObject): Point {
  if (object.points?.length) return object.points[0];
  return { x: (object.x ?? 0) + (object.width ?? 0) / 2, y: (object.y ?? 0) + (object.height ?? 0) / 2 };
}

function centroidOf(points: readonly Point[]): Point {
  let x = 0;
  let y = 0;
  for (const point of points) {
    x += point.x;
    y += point.y;
  }
  return { x: x / points.length, y: y / points.length };
}

export function segmentIntersection(a1: Point, a2: Point, b1: Point, b2: Point): Point | null {
  const d1x = a2.x - a1.x;
  const d1y = a2.y - a1.y;
  const d2x = b2.x - b1.x;
  const d2y = b2.y - b1.y;
  const denominator = d1x * d2y - d1y * d2x;
  if (Math.abs(denominator) < 1e-9) return null;
  const t = ((b1.x - a1.x) * d2y - (b1.y - a1.y) * d2x) / denominator;
  const u = ((b1.x - a1.x) * d1y - (b1.y - a1.y) * d1x) / denominator;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return { x: a1.x + t * d1x, y: a1.y + t * d1y };
}

/**
 * Extend the ray a→direction until it meets any object segment. Used by the
 * Extend edit operation.
 */
export function rayHit(
  origin: Point,
  direction: Point,
  objects: readonly GeometryObject[],
  excludeIds: ReadonlySet<string>,
  maxDistanceMm = 1_000_000,
): { point: Point; objectId: string } | null {
  const end = { x: origin.x + direction.x * maxDistanceMm, y: origin.y + direction.y * maxDistanceMm };
  let best: { point: Point; objectId: string } | null = null;
  let bestDistance = Infinity;
  for (const object of objects) {
    if (excludeIds.has(object.id) || !object.points || object.points.length < 2) continue;
    const closed = object.type === 'polygon' || object.type === 'room' || object.type === 'slab';
    const count = closed ? object.points.length : object.points.length - 1;
    for (let i = 0; i < count; i += 1) {
      const hit = segmentIntersection(origin, end, object.points[i], object.points[(i + 1) % object.points.length]);
      if (!hit) continue;
      const d = distance(origin, hit);
      if (d > 1e-6 && d < bestDistance) {
        bestDistance = d;
        best = { point: hit, objectId: object.id };
      }
    }
  }
  return best;
}

/** Distance from a point to the closest segment of an object (mm). */
export function distanceToObject(object: GeometryObject, point: Point): number {
  if (!object.points || object.points.length < 2) return Infinity;
  let best = Infinity;
  for (let i = 0; i < object.points.length - 1; i += 1) {
    best = Math.min(best, distanceToSegment(point, object.points[i], object.points[i + 1]));
  }
  return best;
}

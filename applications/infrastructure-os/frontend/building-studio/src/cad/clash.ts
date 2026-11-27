/**
 * Geometry-based clash detection.
 *
 * Checks are performed on the actual footprints and vertical extents of the
 * elements: wall/column, beam/column, slab/column, opening conflicts and
 * clearance violations. Nothing is invented — a clash record only exists when
 * two real geometries overlap or encroach on a declared clearance.
 *
 * Intentional structural connections (a column framing into a slab, a beam
 * landing on a column) are classified as `connection` with low severity so they
 * can be reviewed and suppressed instead of being reported as errors.
 */

import type { GeometryObject, Point } from './geometry-core';
import { boundsOf } from './geometry-core';
import { distance } from './units';
import { openingFromObject, wallFromObject, type WallLike } from './architectural-objects';

export type ClashType = 'hard' | 'clearance' | 'opening' | 'connection';
export type ClashSeverity = 'high' | 'medium' | 'low';
export type ClashStatus = 'open' | 'resolved' | 'suppressed' | 'reviewed';

export interface ClashRecord {
  id: string;
  floorId: string;
  drawingId: string;
  type: ClashType;
  kind: string;
  title: string;
  elementA: string;
  elementB: string;
  elementAName: string;
  elementBName: string;
  point: Point;
  elevationMm: number;
  /** Overlap area in mm² for footprint clashes, 0 for clearance violations. */
  overlapMm2: number;
  severity: ClashSeverity;
  status: ClashStatus;
  note?: string;
  detectedAt: string;
}

export interface ClashFloorInput {
  floorId: string;
  heightMm: number;
  elevationMm: number;
  drawings: { drawingId: string; objects: GeometryObject[] }[];
}

export interface ClashOptions {
  /** Pairs of element ids the user has chosen to ignore. */
  suppressed?: ReadonlySet<string>;
}

interface ElementBody {
  id: string;
  name: string;
  kind: 'wall' | 'column' | 'beam' | 'slab' | 'door' | 'window';
  footprint: Point[];
  zStartMm: number;
  zEndMm: number;
  clearanceMm: number;
  openingOfWall?: string;
  hostWall?: WallLike;
}

export function detectClashes(floors: readonly ClashFloorInput[], options: ClashOptions = {}): ClashRecord[] {
  const records: ClashRecord[] = [];
  const detectedAt = new Date().toISOString();
  const suppressed = options.suppressed ?? new Set<string>();

  for (const floor of floors) {
    for (const drawing of floor.drawings) {
      const bodies = collectBodies(drawing.objects, floor.heightMm);
      for (let i = 0; i < bodies.length; i += 1) {
        for (let j = i + 1; j < bodies.length; j += 1) {
          const a = bodies[i];
          const b = bodies[j];
          const pairKey = [a.id, b.id].sort().join('|');
          if (suppressed.has(pairKey)) continue;

          const zOverlap = Math.min(a.zEndMm, b.zEndMm) - Math.max(a.zStartMm, b.zStartMm);
          if (zOverlap <= 1) continue;

          const overlap = polygonOverlap(a.footprint, b.footprint);
          const hit = overlap.overlapMm2 > 1;

          if (hit) {
            const record = classify(a, b, overlap, floor, drawing.drawingId, detectedAt);
            if (record) records.push(record);
            continue;
          }

          const clearance = Math.max(a.clearanceMm, b.clearanceMm);
          if (clearance > 0) {
            const gap = polygonDistance(a.footprint, b.footprint);
            if (gap < clearance) {
              records.push({
                id: `clash-${a.id}-${b.id}-clearance`,
                floorId: floor.floorId,
                drawingId: drawing.drawingId,
                type: 'clearance',
                kind: 'clearance-violation',
                title: `${a.name} violates required clearance to ${b.name}`,
                elementA: a.id,
                elementB: b.id,
                elementAName: a.name,
                elementBName: b.name,
                point: midpoint(centroid(a.footprint), centroid(b.footprint)),
                elevationMm: floor.elevationMm + Math.max(a.zStartMm, b.zStartMm),
                overlapMm2: 0,
                severity: 'medium',
                status: 'open',
                note: `Required clearance ${clearance.toFixed(0)} mm, actual gap ${Math.max(0, gap).toFixed(0)} mm`,
                detectedAt,
              });
            }
          }
        }
      }
    }
  }

  return dedupe(records);
}

function collectBodies(objects: readonly GeometryObject[], floorHeightMm: number): ElementBody[] {
  const walls = objects.map((object) => wallFromObject(object)).filter((wall): wall is WallLike => wall !== null);
  const wallById = new Map(walls.map((wall) => [wall.id, wall]));
  const bodies: ElementBody[] = [];

  for (const object of objects) {
    const props = object.props ?? {};
    const clearanceMm = Math.max(0, (props.clearanceMm as number) ?? 0);
    switch (object.type) {
      case 'wall': {
        const wall = wallFromObject(object);
        if (!wall) break;
        bodies.push({
          id: object.id,
          name: object.label ?? 'Wall',
          kind: 'wall',
          footprint: wallFootprint(wall),
          zStartMm: wall.baseElevationMm,
          zEndMm: wall.baseElevationMm + wall.heightMm,
          clearanceMm,
        });
        break;
      }
      case 'column': {
        const box = boundsOf(object);
        if (box.width < 1 || box.height < 1) break;
        const height = (props.heightMm as number) ?? floorHeightMm;
        const base = (props.baseElevationMm as number) ?? 0;
        bodies.push({
          id: object.id,
          name: object.label ?? 'Column',
          kind: 'column',
          footprint: [
            { x: box.x, y: box.y },
            { x: box.x + box.width, y: box.y },
            { x: box.x + box.width, y: box.y + box.height },
            { x: box.x, y: box.y + box.height },
          ],
          zStartMm: base,
          zEndMm: base + height,
          clearanceMm,
        });
        break;
      }
      case 'beam': {
        const points = object.points ?? [];
        if (points.length < 2) break;
        const width = (props.widthMm as number) ?? 250;
        const depth = (props.depthMm as number) ?? 300;
        const base = (props.baseElevationMm as number) ?? Math.max(0, floorHeightMm - depth - 300);
        bodies.push({
          id: object.id,
          name: object.label ?? 'Beam',
          kind: 'beam',
          footprint: segmentFootprint(points[0], points[points.length - 1], width),
          zStartMm: base,
          zEndMm: base + depth,
          clearanceMm,
        });
        break;
      }
      case 'slab': {
        const points = object.points ?? [];
        if (points.length < 3) break;
        const thickness = (props.thicknessMm as number) ?? 200;
        const base = (props.baseElevationMm as number) ?? -thickness;
        bodies.push({
          id: object.id,
          name: object.label ?? 'Slab',
          kind: 'slab',
          footprint: points,
          zStartMm: base,
          zEndMm: base + thickness,
          clearanceMm,
        });
        break;
      }
      case 'door':
      case 'window': {
        const hostId = props.hostWallId as string | undefined;
        const wall = hostId ? wallById.get(hostId) ?? null : null;
        const opening = openingFromObject(object, wall);
        if (!opening || !wall) break;
        const length = distance(wall.start, wall.end) || 1;
        const dir = { x: (wall.end.x - wall.start.x) / length, y: (wall.end.y - wall.start.y) / length };
        const normal = { x: -dir.y, y: dir.x };
        const halfThickness = wall.thicknessMm / 2;
        const start = {
          x: wall.start.x + dir.x * opening.offsetMm,
          y: wall.start.y + dir.y * opening.offsetMm,
        };
        const end = {
          x: start.x + dir.x * opening.widthMm,
          y: start.y + dir.y * opening.widthMm,
        };
        bodies.push({
          id: object.id,
          name: object.label ?? (object.type === 'door' ? 'Door' : 'Window'),
          kind: object.type,
          footprint: [
            { x: start.x + normal.x * halfThickness, y: start.y + normal.y * halfThickness },
            { x: end.x + normal.x * halfThickness, y: end.y + normal.y * halfThickness },
            { x: end.x - normal.x * halfThickness, y: end.y - normal.y * halfThickness },
            { x: start.x - normal.x * halfThickness, y: start.y - normal.y * halfThickness },
          ],
          zStartMm: wall.baseElevationMm + opening.sillHeightMm,
          zEndMm: wall.baseElevationMm + opening.sillHeightMm + opening.heightMm,
          clearanceMm: 0,
          openingOfWall: wall.id,
          hostWall: wall,
        });
        break;
      }
      default:
        break;
    }
  }
  return bodies;
}

function classify(
  a: ElementBody,
  b: ElementBody,
  overlap: { overlapMm2: number; point: Point | null },
  floor: ClashFloorInput,
  drawingId: string,
  detectedAt: string,
): ClashRecord | null {
  const kinds = new Set([a.kind, b.kind]);
  const pair = [a.id, b.id].sort().join('|');
  const point = overlap.point ?? midpoint(centroid(a.footprint), centroid(b.footprint));
  const elevation = floor.elevationMm + Math.min(a.zEndMm, b.zEndMm);

  const base = {
    id: `clash-${pair.replace('|', '-')}`,
    floorId: floor.floorId,
    drawingId,
    elementA: a.id,
    elementB: b.id,
    elementAName: a.name,
    elementBName: b.name,
    point,
    elevationMm: elevation,
    overlapMm2: overlap.overlapMm2,
    status: 'open' as ClashStatus,
    detectedAt,
  };

  // Openings are never allowed to be blocked by walls or structure.
  const opening = a.kind === 'door' || a.kind === 'window' ? a : b.kind === 'door' || b.kind === 'window' ? b : null;
  if (opening && overlap.overlapMm2 > 100) {
    const other = opening === a ? b : a;
    if (other.id === opening.openingOfWall) return null; // the host wall is expected to surround the opening
    if (other.kind === 'door' || other.kind === 'window') {
      if (opening.openingOfWall && opening.openingOfWall === other.openingOfWall) {
        return {
          ...base,
          type: 'opening',
          kind: 'opening-overlap',
          title: `${opening.name} and ${other.name} overlap in the same wall`,
          severity: 'high',
          note: 'Two openings occupy the same host-wall length',
        };
      }
      return null;
    }
    return {
      ...base,
      type: 'opening',
      kind: 'opening-blocked',
      title: `${opening.name} is obstructed by ${other.name}`,
      severity: 'high',
      note: 'An opening intersects structural or architectural geometry',
    };
  }

  if (kinds.has('wall') && kinds.has('column')) {
    return {
      ...base,
      type: 'hard',
      kind: 'wall-column',
      title: `${a.name} intersects ${b.name}`,
      severity: 'high',
      note: 'Wall and column geometry occupy the same volume',
    };
  }

  if (kinds.has('beam') && kinds.has('column')) {
    return {
      ...base,
      type: 'connection',
      kind: 'beam-column',
      title: `${a.name} frames into ${b.name}`,
      severity: 'low',
      note: 'Beam landing on a column is normally intentional — review and suppress if expected',
    };
  }

  if (kinds.has('slab') && kinds.has('column')) {
    return {
      ...base,
      type: 'connection',
      kind: 'slab-column',
      title: `${a.name} penetrates ${b.name}`,
      severity: 'low',
      note: 'Column passing through a slab band is normally intentional — review and suppress if expected',
    };
  }

  if (kinds.has('beam') && kinds.has('wall')) {
    return {
      ...base,
      type: 'hard',
      kind: 'beam-wall',
      title: `${a.name} intersects ${b.name}`,
      severity: 'medium',
      note: 'Beam intersects a wall body',
    };
  }

  return null;
}

function dedupe(records: ClashRecord[]): ClashRecord[] {
  const seen = new Set<string>();
  return records.filter((record) => {
    if (seen.has(record.id)) return false;
    seen.add(record.id);
    return true;
  });
}

function wallFootprint(wall: WallLike): Point[] {
  return segmentFootprint(wall.start, wall.end, wall.thicknessMm);
}

export function segmentFootprint(start: Point, end: Point, thicknessMm: number): Point[] {
  const length = distance(start, end) || 1;
  const dx = (end.x - start.x) / length;
  const dy = (end.y - start.y) / length;
  const nx = (-dy * thicknessMm) / 2;
  const ny = (dx * thicknessMm) / 2;
  return [
    { x: start.x + nx, y: start.y + ny },
    { x: end.x + nx, y: end.y + ny },
    { x: end.x - nx, y: end.y - ny },
    { x: start.x - nx, y: start.y - ny },
  ];
}

function polygonAxes(polygon: readonly Point[]): Point[] {
  const axes: Point[] = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const edge = { x: b.x - a.x, y: b.y - a.y };
    const length = Math.hypot(edge.x, edge.y) || 1;
    axes.push({ x: -edge.y / length, y: edge.x / length });
  }
  return axes;
}

function project(polygon: readonly Point[], axis: Point): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const point of polygon) {
    const value = point.x * axis.x + point.y * axis.y;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return { min, max };
}

/**
 * Overlap test and overlap area.
 *
 * Separating-axis rejection first; the actual intersection polygon is then
 * computed by half-plane clipping (exact for the convex footprints used by
 * walls, columns and openings). Concave slabs fall back to the SAT bound.
 */
export function polygonOverlap(a: readonly Point[], b: readonly Point[]): { overlapMm2: number; point: Point | null } {
  if (a.length < 3 || b.length < 3) return { overlapMm2: 0, point: null };
  const axes = [...polygonAxes(a), ...polygonAxes(b)];
  let minOverlap = Infinity;

  for (const axis of axes) {
    const pa = project(a, axis);
    const pb = project(b, axis);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return { overlapMm2: 0, point: null };
    minOverlap = Math.min(minOverlap, overlap);
  }

  const intersection = isConvex(a) && isConvex(b) ? clipPolygon(a, b) : [];
  if (intersection.length >= 3) {
    const area = Math.abs(signedArea(intersection));
    if (area > 0) return { overlapMm2: area, point: centroid(intersection) };
    return { overlapMm2: 0, point: null };
  }

  const bounds = intersectionBounds(a, b);
  return { overlapMm2: bounds.area, point: centroid(bounds.points) };
}

function intersectionBounds(a: readonly Point[], b: readonly Point[]): { area: number; points: Point[] } {
  const ax = a.map((point) => point.x);
  const ay = a.map((point) => point.y);
  const bx = b.map((point) => point.x);
  const by = b.map((point) => point.y);
  const minX = Math.max(Math.min(...ax), Math.min(...bx));
  const maxX = Math.min(Math.max(...ax), Math.max(...bx));
  const minY = Math.max(Math.min(...ay), Math.min(...by));
  const maxY = Math.min(Math.max(...ay), Math.max(...by));
  if (maxX <= minX || maxY <= minY) return { area: 0, points: [] };
  return {
    area: (maxX - minX) * (maxY - minY),
    points: [
      { x: minX, y: minY },
      { x: maxX, y: minY },
      { x: maxX, y: maxY },
      { x: minX, y: maxY },
    ],
  };
}

export function isConvex(polygon: readonly Point[]): boolean {
  if (polygon.length < 4) return true;
  let sign = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const c = polygon[(i + 2) % polygon.length];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-9) continue;
    const current = Math.sign(cross);
    if (sign === 0) sign = current;
    else if (current !== sign) return false;
  }
  return true;
}

/** Sutherland–Hodgman clipping of `subject` against convex `clip`. */
export function clipPolygon(subject: readonly Point[], clip: readonly Point[]): Point[] {
  if (clip.length < 3) return [];
  const orientation = Math.sign(signedArea(clip)) || 1;
  let output: Point[] = [...subject];

  for (let i = 0; i < clip.length; i += 1) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    const input = output;
    output = [];
    if (!input.length) break;
    const inside = (point: Point) =>
      orientation * ((b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x)) >= -1e-6;
    for (let j = 0; j < input.length; j += 1) {
      const current = input[j];
      const previous = input[(j + input.length - 1) % input.length];
      const currentInside = inside(current);
      const previousInside = inside(previous);
      if (currentInside) {
        if (!previousInside) {
          const hit = lineIntersection(previous, current, a, b);
          if (hit) output.push(hit);
        }
        output.push(current);
      } else if (previousInside) {
        const hit = lineIntersection(previous, current, a, b);
        if (hit) output.push(hit);
      }
    }
  }
  return output;
}

function lineIntersection(p1: Point, p2: Point, p3: Point, p4: Point): Point | null {
  const d1x = p2.x - p1.x;
  const d1y = p2.y - p1.y;
  const d2x = p4.x - p3.x;
  const d2y = p4.y - p3.y;
  const denominator = d1x * d2y - d1y * d2x;
  if (Math.abs(denominator) < 1e-12) return null;
  const t = ((p3.x - p1.x) * d2y - (p3.y - p1.y) * d2x) / denominator;
  return { x: p1.x + t * d1x, y: p1.y + t * d1y };
}

function signedArea(points: readonly Point[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

function centroid(points: readonly Point[]): Point {
  let x = 0;
  let y = 0;
  for (const point of points) {
    x += point.x;
    y += point.y;
  }
  return { x: x / Math.max(1, points.length), y: y / Math.max(1, points.length) };
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function pointToSegment(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return distance(point, a);
  let t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

function polygonsIntersect(a: readonly Point[], b: readonly Point[]): boolean {
  return polygonOverlap(a, b).overlapMm2 > 0;
}

/** Shortest distance between two polygon outlines (0 when they overlap). */
export function polygonDistance(a: readonly Point[], b: readonly Point[]): number {
  if (polygonsIntersect(a, b)) return 0;
  let best = Infinity;
  for (const point of a) {
    for (let i = 0; i < b.length; i += 1) {
      best = Math.min(best, pointToSegment(point, b[i], b[(i + 1) % b.length]));
    }
  }
  for (const point of b) {
    for (let i = 0; i < a.length; i += 1) {
      best = Math.min(best, pointToSegment(point, a[i], a[(i + 1) % a.length]));
    }
  }
  return best;
}

export function clashPairKey(clash: Pick<ClashRecord, 'elementA' | 'elementB'>): string {
  return [clash.elementA, clash.elementB].sort().join('|');
}

export function clashSeverityLabel(severity: ClashSeverity): string {
  return severity === 'high' ? 'High' : severity === 'medium' ? 'Medium' : 'Low';
}

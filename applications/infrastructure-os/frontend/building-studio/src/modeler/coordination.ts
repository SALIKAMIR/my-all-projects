/**
 * Model coordination for the shared modeler scene.
 *
 * This is deliberately *not* an engineering safety check. It reports two
 * different things, and keeps them labelled:
 *
 *  - `intersection`: the evaluated solids occupy the same space. Surfaces are
 *    tested triangle-by-triangle; when a mesh is too dense for that budget the
 *    test degrades to bounding-volume overlap and says so in `method`.
 *  - `clearance`: no overlap, but the bounding volumes are closer than the
 *    requested working clearance — a coordination prompt, not an error.
 *
 * Parts of the same parametric assembly are skipped by default because they are
 * modelled to touch (a bearing sits on a pier); this avoids thousands of
 * meaningless "clashes" inside one bridge.
 */

import { meshBounds, triangulate, type Mesh } from './mesh-core';
import { transformMesh } from './mesh-ops';
import { evaluateMesh, isHelper, type SceneObject } from './scene-model';

export interface Bounds3 {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

export type CoordinationKind = 'intersection' | 'clearance';
export type CoordinationMethod = 'mesh' | 'bounds';

export interface CoordinationIssue {
  key: string;
  kind: CoordinationKind;
  method: CoordinationMethod;
  aId: string;
  bId: string;
  aName: string;
  bName: string;
  /** Bounding-volume overlap or gap, metres. */
  measureM: number;
}

export interface CoordinationReport {
  issues: CoordinationIssue[];
  checkedObjects: number;
  pairsChecked: number;
  skippedHelpers: number;
  skippedAssemblyInternals: number;
  boundsOnlyPairs: number;
  notes: string[];
}

export interface CoordinationOptions {
  clearanceM?: number;
  includeAssemblyInternals?: boolean;
  maxTriangles?: number;
}

export function coordinationKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

export function boundsOfWorldMesh(mesh: Mesh): Bounds3 {
  const bounds = meshBounds(mesh);
  return { min: bounds.min, max: bounds.max };
}

export function boundsIntersect(a: Bounds3, b: Bounds3, tolerance = 0.001): boolean {
  return (
    a.min.x < b.max.x - tolerance &&
    a.max.x > b.min.x + tolerance &&
    a.min.y < b.max.y - tolerance &&
    a.max.y > b.min.y + tolerance &&
    a.min.z < b.max.z - tolerance &&
    a.max.z > b.min.z + tolerance
  );
}

export function boundsGap(a: Bounds3, b: Bounds3): number {
  const axis = (aMin: number, aMax: number, bMin: number, bMax: number) =>
    Math.max(0, bMin - aMax, aMin - bMax);
  const dx = axis(a.min.x, a.max.x, b.min.x, b.max.x);
  const dy = axis(a.min.y, a.max.y, b.min.y, b.max.y);
  const dz = axis(a.min.z, a.max.z, b.min.z, b.max.z);
  return Math.hypot(dx, dy, dz);
}

export function boundsOverlapVolume(a: Bounds3, b: Bounds3): number {
  const span = (aMin: number, aMax: number, bMin: number, bMax: number) =>
    Math.max(0, Math.min(aMax, bMax) - Math.max(aMin, bMin));
  return span(a.min.x, a.max.x, b.min.x, b.max.x) * span(a.min.y, a.max.y, b.min.y, b.max.y) * span(a.min.z, a.max.z, b.min.z, b.max.z);
}

interface Triangle {
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  cx: number; cy: number; cz: number;
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
}

function trianglesOf(mesh: Mesh): Triangle[] {
  const { positions } = triangulate(mesh);
  const triangles: Triangle[] = [];
  for (let i = 0; i + 8 < positions.length; i += 9) {
    const ax = positions[i], ay = positions[i + 1], az = positions[i + 2];
    const bx = positions[i + 3], by = positions[i + 4], bz = positions[i + 5];
    const cx = positions[i + 6], cy = positions[i + 7], cz = positions[i + 8];
    triangles.push({
      ax, ay, az, bx, by, bz, cx, cy, cz,
      minX: Math.min(ax, bx, cx), maxX: Math.max(ax, bx, cx),
      minY: Math.min(ay, by, cy), maxY: Math.max(ay, by, cy),
      minZ: Math.min(az, bz, cz), maxZ: Math.max(az, bz, cz),
    });
  }
  return triangles;
}

function trianglesOverlap(a: Triangle, b: Triangle, tolerance = 1e-6): boolean {
  return (
    a.minX <= b.maxX + tolerance && a.maxX >= b.minX - tolerance &&
    a.minY <= b.maxY + tolerance && a.maxY >= b.minY - tolerance &&
    a.minZ <= b.maxZ + tolerance && a.maxZ >= b.minZ - tolerance
  );
}

/** Möller–Trumbore: does segment p0→p1 cross triangle (a,b,c)? */
function segmentHitsTriangle(
  p0: [number, number, number],
  p1: [number, number, number],
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
): boolean {
  const eps = 1e-8;
  const dir: [number, number, number] = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const e1: [number, number, number] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const e2: [number, number, number] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const h: [number, number, number] = [
    dir[1] * e2[2] - dir[2] * e2[1],
    dir[2] * e2[0] - dir[0] * e2[2],
    dir[0] * e2[1] - dir[1] * e2[0],
  ];
  const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
  if (Math.abs(det) < eps) return false;
  const inv = 1 / det;
  const s: [number, number, number] = [p0[0] - a[0], p0[1] - a[1], p0[2] - a[2]];
  const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) * inv;
  if (u < -eps || u > 1 + eps) return false;
  const q: [number, number, number] = [
    s[1] * e1[2] - s[2] * e1[1],
    s[2] * e1[0] - s[0] * e1[2],
    s[0] * e1[1] - s[1] * e1[0],
  ];
  const v = (dir[0] * q[0] + dir[1] * q[1] + dir[2] * q[2]) * inv;
  if (v < -eps || u + v > 1 + eps) return false;
  const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv;
  return t > eps && t < 1 - eps;
}

function meshIntersection(a: Triangle[], b: Triangle[], limit = 250_000): 'mesh' | 'bounds' {
  let tested = 0;
  for (const ta of a) {
    for (const tb of b) {
      if (!trianglesOverlap(ta, tb)) continue;
      tested += 1;
      if (tested > limit) return 'bounds';
      const A: [number, number, number][] = [[ta.ax, ta.ay, ta.az], [ta.bx, ta.by, ta.bz], [ta.cx, ta.cy, ta.cz]];
      const B: [number, number, number][] = [[tb.ax, tb.ay, tb.az], [tb.bx, tb.by, tb.bz], [tb.cx, tb.cy, tb.cz]];
      if (
        segmentHitsTriangle(A[0], A[1], B[0], B[1], B[2]) ||
        segmentHitsTriangle(A[1], A[2], B[0], B[1], B[2]) ||
        segmentHitsTriangle(A[2], A[0], B[0], B[1], B[2]) ||
        segmentHitsTriangle(B[0], B[1], A[0], A[1], A[2]) ||
        segmentHitsTriangle(B[1], B[2], A[0], A[1], A[2]) ||
        segmentHitsTriangle(B[2], B[0], A[0], A[1], A[2])
      ) {
        return 'mesh';
      }
    }
  }
  return 'bounds';
}

/**
 * Detect spatial overlaps and clearance warnings between visible, non-helper
 * objects. Geometry is evaluated through the object's own modifier stack and
 * placed in world coordinates before any test.
 */
export function detectCoordination(
  objects: SceneObject[],
  options: CoordinationOptions = {},
): CoordinationReport {
  const clearanceM = Math.max(0, options.clearanceM ?? 0);
  const maxTriangles = options.maxTriangles ?? 4000;
  const candidates = objects.filter((object) => object.visible && !isHelper(object));
  const skippedHelpers = objects.filter((object) => isHelper(object)).length;

  const prepared = candidates.map((object) => {
    const world = transformMesh(evaluateMesh(object, objects), object);
    return {
      object,
      world,
      bounds: boundsOfWorldMesh(world),
      triangles: triangulate(world).positions.length / 9 <= maxTriangles ? trianglesOf(world) : null,
    };
  });

  const issues: CoordinationIssue[] = [];
  let pairsChecked = 0;
  let skippedAssemblyInternals = 0;
  let boundsOnlyPairs = 0;

  for (let i = 0; i < prepared.length; i += 1) {
    for (let j = i + 1; j < prepared.length; j += 1) {
      const a = prepared[i];
      const b = prepared[j];
      const sameAssembly =
        a.object.parametric?.assemblyId &&
        a.object.parametric.assemblyId === b.object.parametric?.assemblyId;
      if (sameAssembly && !options.includeAssemblyInternals) {
        skippedAssemblyInternals += 1;
        continue;
      }
      pairsChecked += 1;

      const intersects = boundsIntersect(a.bounds, b.bounds);
      if (intersects) {
        const overlap = boundsOverlapVolume(a.bounds, b.bounds);
        if (overlap <= 0.000001) continue;
        let method: CoordinationMethod = 'bounds';
        if (a.triangles && b.triangles) {
          method = meshIntersection(a.triangles, b.triangles);
          if (method === 'bounds') boundsOnlyPairs += 1;
        } else {
          boundsOnlyPairs += 1;
        }
        issues.push({
          key: coordinationKey(a.object.id, b.object.id),
          kind: 'intersection',
          method,
          aId: a.object.id,
          bId: b.object.id,
          aName: a.object.name,
          bName: b.object.name,
          measureM: Math.cbrt(overlap),
        });
        continue;
      }

      if (clearanceM > 0) {
        const gap = boundsGap(a.bounds, b.bounds);
        if (gap <= clearanceM) {
          issues.push({
            key: coordinationKey(a.object.id, b.object.id),
            kind: 'clearance',
            method: 'bounds',
            aId: a.object.id,
            bId: b.object.id,
            aName: a.object.name,
            bName: b.object.name,
            measureM: gap,
          });
        }
      }
    }
  }

  issues.sort((x, y) => (x.kind === y.kind ? x.measureM - y.measureM : x.kind === 'intersection' ? -1 : 1));

  const notes = [
    `${issues.filter((issue) => issue.kind === 'intersection').length} spatial intersection(s), ${issues.filter((issue) => issue.kind === 'clearance').length} clearance warning(s).`,
    'Intersections are geometric only — they are coordination prompts, not engineering or safety certification.',
  ];
  if (skippedAssemblyInternals) {
    notes.push(`${skippedAssemblyInternals} pair(s) inside the same assembly were skipped because those parts are modelled to touch.`);
  }
  if (boundsOnlyPairs) {
    notes.push(`${boundsOnlyPairs} pair(s) were tested with bounding volumes only (mesh too dense for the triangle budget or triangle budget exhausted).`);
  }
  if (skippedHelpers) notes.push(`${skippedHelpers} helper object(s) excluded.`);

  return {
    issues,
    checkedObjects: prepared.length,
    pairsChecked,
    skippedHelpers,
    skippedAssemblyInternals,
    boundsOnlyPairs,
    notes,
  };
}

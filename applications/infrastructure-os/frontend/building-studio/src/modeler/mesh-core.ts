import { measureSurface, measureVolume } from '../core/measure';

/**
 * Modeler mesh kernel.
 *
 * A deliberately small polygon mesh: a shared vertex list and faces made of
 * vertex-index loops (quads wherever possible, n-gons allowed). This is the
 * same shape Blender's edit mode exposes, so extrude / inset / loop cut /
 * bevel / bridge can all work on topology instead of on rendered triangles.
 *
 * Units: 1 world unit = 1 metre.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type SelectMode = 'vertex' | 'face';

export interface Mesh {
  vertices: Vec3[];
  faces: number[][];
}

export const ORIGIN: Vec3 = { x: 0, y: 0, z: 0 };

export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const mul = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
export const len = (a: Vec3): number => Math.sqrt(dot(a, a));
export const distance = (a: Vec3, b: Vec3): number => len(sub(a, b));
export const norm = (a: Vec3): Vec3 => {
  const l = len(a);
  return l < 1e-9 ? v3(0, 0, 0) : mul(a, 1 / l);
};
export const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, mul(sub(b, a), t));
export const average = (points: Vec3[]): Vec3 => {
  if (!points.length) return { ...ORIGIN };
  const total = points.reduce((acc, point) => add(acc, point), ORIGIN);
  return mul(total, 1 / points.length);
};

export const cloneMesh = (mesh: Mesh): Mesh => ({
  vertices: mesh.vertices.map((vertex) => ({ ...vertex })),
  faces: mesh.faces.map((face) => [...face]),
});

export const emptyMesh = (): Mesh => ({ vertices: [], faces: [] });

export function faceNormal(mesh: Mesh, face: number[]): Vec3 {
  // Newell's method: stable for n-gons and slightly non-planar quads.
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let i = 0; i < face.length; i += 1) {
    const current = mesh.vertices[face[i]];
    const next = mesh.vertices[face[(i + 1) % face.length]];
    if (!current || !next) continue;
    nx += (current.y - next.y) * (current.z + next.z);
    ny += (current.z - next.z) * (current.x + next.x);
    nz += (current.x - next.x) * (current.y + next.y);
  }
  return norm(v3(nx, ny, nz));
}

export function faceCentroid(mesh: Mesh, face: number[]): Vec3 {
  return average(face.map((index) => mesh.vertices[index]));
}

export function vertexNormal(mesh: Mesh, index: number): Vec3 {
  let total = ORIGIN;
  for (const face of mesh.faces) {
    if (!face.includes(index)) continue;
    total = add(total, faceNormal(mesh, face));
  }
  return norm(total);
}

export function vertexNormals(mesh: Mesh): Vec3[] {
  const totals: Vec3[] = mesh.vertices.map(() => v3());
  for (const face of mesh.faces) {
    const normal = faceNormal(mesh, face);
    for (const index of face) {
      if (!totals[index]) continue;
      totals[index] = add(totals[index], normal);
    }
  }
  return totals.map((normal) => norm(normal));
}

/** Remove vertices no face references, preserving order. */
export function compactMesh(mesh: Mesh): Mesh {
  const used = new Map<number, number>();
  const vertices: Vec3[] = [];
  const faces = mesh.faces
    .map((face) => face.filter((index) => index >= 0 && index < mesh.vertices.length))
    .filter((face) => face.length >= 3)
    .map((face) => {
      const mapped = face.map((index) => {
        const existing = used.get(index);
        if (existing !== undefined) return existing;
        const next = vertices.length;
        used.set(index, next);
        vertices.push({ ...mesh.vertices[index] });
        return next;
      });
      // Drop a repeated closing vertex if a loop accidentally closed twice.
      if (mapped.length > 1 && mapped[0] === mapped[mapped.length - 1]) mapped.pop();
      return mapped;
    })
    .filter((face) => new Set(face).size >= 3);
  return { vertices, faces };
}

/** Weld coincident vertices (used by boolean, mirror and merge-by-distance). */
export function weldMesh(mesh: Mesh, epsilon = 1e-5): Mesh {
  const quantize = (value: number) => Math.round(value / epsilon);
  const lookup = new Map<string, number>();
  const remap = new Map<number, number>();
  const vertices: Vec3[] = [];
  mesh.vertices.forEach((vertex, index) => {
    const key = `${quantize(vertex.x)}:${quantize(vertex.y)}:${quantize(vertex.z)}`;
    const existing = lookup.get(key);
    if (existing !== undefined) {
      remap.set(index, existing);
      return;
    }
    lookup.set(key, vertices.length);
    remap.set(index, vertices.length);
    vertices.push({ ...vertex });
  });
  const faces: number[][] = [];
  for (const face of mesh.faces) {
    const mapped: number[] = [];
    for (const index of face) {
      const next = remap.get(index);
      if (next === undefined) continue;
      if (mapped.length && mapped[mapped.length - 1] === next) continue;
      mapped.push(next);
    }
    if (mapped.length > 1 && mapped[0] === mapped[mapped.length - 1]) mapped.pop();
    if (new Set(mapped).size >= 3) faces.push(mapped);
  }
  return { vertices, faces };
}

export interface MeshBounds {
  min: Vec3;
  max: Vec3;
  center: Vec3;
  size: Vec3;
}

export function meshBounds(mesh: Mesh): MeshBounds {
  if (!mesh.vertices.length) {
    return { min: v3(), max: v3(), center: v3(), size: v3() };
  }
  const min = v3(Infinity, Infinity, Infinity);
  const max = v3(-Infinity, -Infinity, -Infinity);
  for (const vertex of mesh.vertices) {
    min.x = Math.min(min.x, vertex.x);
    min.y = Math.min(min.y, vertex.y);
    min.z = Math.min(min.z, vertex.z);
    max.x = Math.max(max.x, vertex.x);
    max.y = Math.max(max.y, vertex.y);
    max.z = Math.max(max.z, vertex.z);
  }
  const center = mul(add(min, max), 0.5);
  return { min, max, center, size: sub(max, min) };
}

/** Fan triangulation with a mapping back to the polygon index. */
export function triangulate(mesh: Mesh): { positions: number[]; faceIndex: number[] } {
  const positions: number[] = [];
  const faceIndex: number[] = [];
  mesh.faces.forEach((face, index) => {
    if (face.length < 3) return;
    const first = mesh.vertices[face[0]];
    for (let i = 1; i < face.length - 1; i += 1) {
      const b = mesh.vertices[face[i]];
      const c = mesh.vertices[face[i + 1]];
      if (!first || !b || !c) continue;
      positions.push(first.x, first.y, first.z, b.x, b.y, b.z, c.x, c.y, c.z);
      faceIndex.push(index);
    }
  });
  return { positions, faceIndex };
}

// Both measurements live in `core/measure.ts`. These wrappers keep the kernel's
// historic signature (no closure/orientation requirement) while delegating to
// the single authoritative implementation, so the modeler, the BOM and the
// structural check can never disagree about how big an object is.
export function meshVolume(mesh: Mesh): number {
  return measureVolume(mesh, { requireClosed: false }).volumeM3;
}

export function meshArea(mesh: Mesh): number {
  return measureSurface(mesh).areaM2;
}

export const edgeKey = (a: number, b: number): string => (a < b ? `${a}:${b}` : `${b}:${a}`);

export interface EdgeUse {
  face: number;
  /** Position of the directed edge inside the face loop. */
  slot: number;
}

export function edgeUses(mesh: Mesh): Map<string, EdgeUse[]> {
  const map = new Map<string, EdgeUse[]>();
  mesh.faces.forEach((face, faceIndex) => {
    face.forEach((vertex, slot) => {
      const next = face[(slot + 1) % face.length];
      const key = edgeKey(vertex, next);
      const list = map.get(key) ?? [];
      list.push({ face: faceIndex, slot });
      map.set(key, list);
    });
  });
  return map;
}

/** Connected face islands, used by "separate" and by per-face selection helpers. */
export function faceIslands(mesh: Mesh): number[][] {
  const uses = edgeUses(mesh);
  const adjacency = new Map<number, Set<number>>();
  uses.forEach((list) => {
    for (const entry of list) {
      const set = adjacency.get(entry.face) ?? new Set<number>();
      for (const other of list) if (other.face !== entry.face) set.add(other.face);
      adjacency.set(entry.face, set);
    }
  });
  const seen = new Set<number>();
  const islands: number[][] = [];
  for (let face = 0; face < mesh.faces.length; face += 1) {
    if (seen.has(face)) continue;
    const island: number[] = [];
    const queue = [face];
    seen.add(face);
    while (queue.length) {
      const current = queue.pop()!;
      island.push(current);
      for (const next of adjacency.get(current) ?? []) {
        if (seen.has(next)) continue;
        seen.add(next);
        queue.push(next);
      }
    }
    islands.push(island);
  }
  return islands;
}

/** Boundary loops (edges used by exactly one face), chained into vertex loops. */
export function boundaryLoops(mesh: Mesh, faceIndices?: number[]): number[][] {
  const subset = faceIndices ? new Set(faceIndices) : null;
  const uses = edgeUses(mesh);
  const loose: [number, number][] = [];
  uses.forEach((list, key) => {
    const relevant = subset ? list.filter((entry) => subset.has(entry.face)) : list;
    if (relevant.length === 1) {
      const [a, b] = key.split(':').map(Number);
      loose.push([a, b]);
    }
  });
  const remaining = loose.map(([a, b]) => [a, b] as [number, number]);
  const loops: number[][] = [];
  while (remaining.length) {
    const [startA, startB] = remaining.shift()!;
    const loop = [startA, startB];
    let guard = 0;
    while (guard < 100000) {
      guard += 1;
      const tail = loop[loop.length - 1];
      if (tail === loop[0]) break;
      const index = remaining.findIndex(([a, b]) => a === tail || b === tail);
      if (index === -1) break;
      const [a, b] = remaining.splice(index, 1)[0];
      loop.push(a === tail ? b : a);
    }
    if (loop.length > 2) {
      if (loop[loop.length - 1] === loop[0]) loop.pop();
      loops.push(loop);
    }
  }
  return loops;
}

/** In-plane 2D basis for a polygon with the given normal. */
export function planeBasis(normal: Vec3): { u: Vec3; v: Vec3 } {
  const n = norm(normal);
  const helper = Math.abs(n.z) < 0.9 ? v3(0, 0, 1) : v3(1, 0, 0);
  const u = norm(cross(helper, n));
  const v = cross(n, u);
  return { u, v };
}

/**
 * Inset a polygon by `amount` inside its own plane using mitred edge offsets.
 * Returns null when the amount would collapse the polygon.
 */
export function insetPolygon(points: Vec3[], normal: Vec3, amount: number): Vec3[] | null {
  if (points.length < 3) return null;
  const { u, v } = planeBasis(normal);
  const flat = points.map((point) => ({ x: dot(point, u), y: dot(point, v) }));
  let perimeter = 0;
  for (let i = 0; i < flat.length; i += 1) {
    const a = flat[i];
    const b = flat[(i + 1) % flat.length];
    perimeter += Math.hypot(b.x - a.x, b.y - a.y);
  }
  if (perimeter < 1e-9) return null;
  const areaSigned = Math.abs(
    flat.reduce((total, point, index) => {
      const next = flat[(index + 1) % flat.length];
      return total + (point.x * next.y - next.x * point.y);
    }, 0) / 2,
  );
  // Inradius approximation; keeps a bevel/inset from inverting small faces.
  const limit = (2 * areaSigned) / Math.max(perimeter, 1e-9) * 0.9;
  const clamped = Math.min(amount, limit);
  if (clamped <= 1e-6) return points.map((point) => ({ ...point }));

  const inward: { x: number; y: number }[] = flat.map((point, index) => {
    const prev = flat[(index - 1 + flat.length) % flat.length];
    const next = flat[(index + 1) % flat.length];
    const e1 = { x: point.x - prev.x, y: point.y - prev.y };
    const e2 = { x: next.x - point.x, y: next.y - point.y };
    const l1 = Math.hypot(e1.x, e1.y) || 1;
    const l2 = Math.hypot(e2.x, e2.y) || 1;
    const n1 = { x: -e1.y / l1, y: e1.x / l1 };
    const n2 = { x: -e2.y / l2, y: e2.x / l2 };
    const denom = 1 + n1.x * n2.x + n1.y * n2.y;
    const scale = 1 / Math.max(denom, 0.2);
    return { x: (n1.x + n2.x) * scale, y: (n1.y + n2.y) * scale };
  });

  return points.map((point, index) => {
    const dir = inward[index];
    return add(point, add(mul(u, dir.x * clamped), mul(v, dir.y * clamped)));
  });
}

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

export function boxMesh(size = 1): Mesh {
  const h = size / 2;
  const vertices: Vec3[] = [
    v3(-h, -h, -h),
    v3(h, -h, -h),
    v3(h, h, -h),
    v3(-h, h, -h),
    v3(-h, -h, h),
    v3(h, -h, h),
    v3(h, h, h),
    v3(-h, h, h),
  ];
  const faces = [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
    [1, 2, 6, 5],
    [3, 0, 4, 7],
  ];
  return { vertices, faces };
}

export function planeMesh(size = 1): Mesh {
  const h = size / 2;
  return {
    vertices: [v3(-h, -h, 0), v3(h, -h, 0), v3(h, h, 0), v3(-h, h, 0)],
    faces: [[0, 1, 2, 3]],
  };
}

export function sphereMesh(segments = 24, rings = 12, radius = 0.5): Mesh {
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  vertices.push(v3(0, 0, -radius));
  for (let ring = 1; ring < rings; ring += 1) {
    const phi = (Math.PI * ring) / rings;
    const z = -radius * Math.cos(phi);
    const r = radius * Math.sin(phi);
    for (let segment = 0; segment < segments; segment += 1) {
      const theta = (2 * Math.PI * segment) / segments;
      vertices.push(v3(r * Math.cos(theta), r * Math.sin(theta), z));
    }
  }
  vertices.push(v3(0, 0, radius));
  const top = vertices.length - 1;

  const ringIndex = (ring: number, segment: number) =>
    1 + (ring - 1) * segments + ((segment + segments) % segments);

  // The south pole must fan to the *first* latitude ring, not the last: using
  // the far ring created cap triangles spanning the whole sphere, which
  // over-reported surface area by several percent.
  for (let segment = 0; segment < segments; segment += 1) {
    faces.push([0, ringIndex(1, segment + 1), ringIndex(1, segment)]);
  }
  for (let ring = 1; ring < rings - 1; ring += 1) {
    for (let segment = 0; segment < segments; segment += 1) {
      faces.push([
        ringIndex(ring, segment),
        ringIndex(ring, segment + 1),
        ringIndex(ring + 1, segment + 1),
        ringIndex(ring + 1, segment),
      ]);
    }
  }
  for (let segment = 0; segment < segments; segment += 1) {
    faces.push([top, ringIndex(rings - 1, segment), ringIndex(rings - 1, segment + 1)]);
  }
  return { vertices, faces };
}

export function cylinderMesh(segments = 24, radius = 0.5, height = 1): Mesh {
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  const hz = height / 2;
  for (let segment = 0; segment < segments; segment += 1) {
    const theta = (2 * Math.PI * segment) / segments;
    vertices.push(v3(radius * Math.cos(theta), radius * Math.sin(theta), -hz));
  }
  for (let segment = 0; segment < segments; segment += 1) {
    const theta = (2 * Math.PI * segment) / segments;
    vertices.push(v3(radius * Math.cos(theta), radius * Math.sin(theta), hz));
  }
  for (let segment = 0; segment < segments; segment += 1) {
    const next = (segment + 1) % segments;
    faces.push([segment, next, segments + next, segments + segment]);
  }
  const bottom = Array.from({ length: segments }, (_, index) => segments - 1 - index);
  faces.push(bottom);
  faces.push(Array.from({ length: segments }, (_, index) => segments + index));
  return { vertices, faces };
}

export function coneMesh(segments = 24, radius = 0.5, height = 1): Mesh {
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  for (let segment = 0; segment < segments; segment += 1) {
    const theta = (2 * Math.PI * segment) / segments;
    vertices.push(v3(radius * Math.cos(theta), radius * Math.sin(theta), 0));
  }
  const apex = vertices.length;
  vertices.push(v3(0, 0, height));
  for (let segment = 0; segment < segments; segment += 1) {
    const next = (segment + 1) % segments;
    faces.push([segment, next, apex]);
  }
  faces.push(Array.from({ length: segments }, (_, index) => segments - 1 - index));
  return { vertices, faces };
}

export function torusMesh(radial = 24, tubular = 12, radius = 0.4, tube = 0.15): Mesh {
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  for (let i = 0; i < radial; i += 1) {
    const u = (2 * Math.PI * i) / radial;
    for (let j = 0; j < tubular; j += 1) {
      const v = (2 * Math.PI * j) / tubular;
      const x = (radius + tube * Math.cos(v)) * Math.cos(u);
      const y = (radius + tube * Math.cos(v)) * Math.sin(u);
      const z = tube * Math.sin(v);
      vertices.push(v3(x, y, z));
    }
  }
  const index = (i: number, j: number) => ((i + radial) % radial) * tubular + ((j + tubular) % tubular);
  for (let i = 0; i < radial; i += 1) {
    for (let j = 0; j < tubular; j += 1) {
      faces.push([index(i, j), index(i + 1, j), index(i + 1, j + 1), index(i, j + 1)]);
    }
  }
  return { vertices, faces };
}

/** 2D outline (metres) extruded vertically — the 2D → 3D bridge. */
export function extrudeProfile(outline: { x: number; y: number }[], height: number): Mesh {
  const clean = outline.filter(
    (point, index) =>
      outline.findIndex((other) => Math.abs(other.x - point.x) < 1e-9 && Math.abs(other.y - point.y) < 1e-9) === index,
  );
  if (clean.length < 3 || height === 0) return emptyMesh();
  const vertices: Vec3[] = clean.map((point) => v3(point.x, point.y, 0));
  vertices.push(...clean.map((point) => v3(point.x, point.y, height)));
  const count = clean.length;
  const faces: number[][] = [];
  // Determine winding so the volume points up (facing normals outward).
  let area = 0;
  for (let i = 0; i < count; i += 1) {
    const a = clean[i];
    const b = clean[(i + 1) % count];
    area += a.x * b.y - b.x * a.y;
  }
  const ccw = area > 0;
  for (let i = 0; i < count; i += 1) {
    const next = (i + 1) % count;
    faces.push(ccw ? [i, next, count + next, count + i] : [next, i, count + i, count + next]);
  }
  faces.push(ccw ? Array.from({ length: count }, (_, index) => count - 1 - index) : Array.from({ length: count }, (_, index) => index));
  faces.push(ccw ? Array.from({ length: count }, (_, index) => count + index) : Array.from({ length: count }, (_, index) => 2 * count - 1 - index));
  return { vertices, faces };
}

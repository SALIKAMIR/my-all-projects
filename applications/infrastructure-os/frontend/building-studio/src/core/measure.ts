/**
 * Shared mesh measurement kernel.
 *
 * This is the single authoritative place where an arbitrary polygon mesh is
 * turned into physical quantities. Before this module existed, volume was
 * computed three times (materials.ts, structural-check.ts, mesh-core.ts) and
 * surface area was estimated as the cube-equivalent 6·V^(2/3), which is simply
 * wrong for a wall, slab, beam, pipe or any non-cube. Everything that reports a
 * geometry-derived number now calls in here.
 *
 * Units: 1 world unit = 1 metre, so areas are m² and volumes are m³.
 */

import type { Mesh, Vec3 } from '../modeler/mesh-core';

export type MeasureStatus = 'calculated' | 'unavailable';

export interface MeasureIssue {
  code:
    | 'empty-mesh'
    | 'degenerate-triangles'
    | 'not-closed'
    | 'non-manifold'
    | 'inconsistent-orientation'
    | 'zero-area'
    | 'invalid-transform';
  detail: string;
  /** Number of offending elements, when the issue is countable. */
  count?: number;
}

export interface Triangle {
  a: Vec3;
  b: Vec3;
  c: Vec3;
  /** Index of the source polygon the triangle came from. */
  face: number;
}

/** Fan-triangulate every polygon face. No geometry is invented or dropped. */
export function triangulateFaces(mesh: Mesh): Triangle[] {
  const triangles: Triangle[] = [];
  mesh.faces.forEach((face, faceIndex) => {
    if (face.length < 3) return;
    const first = mesh.vertices[face[0]];
    if (!first) return;
    for (let i = 1; i < face.length - 1; i += 1) {
      const b = mesh.vertices[face[i]];
      const c = mesh.vertices[face[i + 1]];
      if (!b || !c) continue;
      triangles.push({ a: first, b, c, face: faceIndex });
    }
  });
  return triangles;
}

function crossLength(a: Vec3, b: Vec3): number {
  const x = a.y * b.z - a.z * b.y;
  const y = a.z * b.x - a.x * b.z;
  const z = a.x * b.y - a.y * b.x;
  return Math.hypot(x, y, z);
}

function triangleArea(t: Triangle): number {
  return (
    crossLength(
      { x: t.b.x - t.a.x, y: t.b.y - t.a.y, z: t.b.z - t.a.z },
      { x: t.c.x - t.a.x, y: t.c.y - t.a.y, z: t.c.z - t.a.z },
    ) / 2
  );
}

const DEGENERATE_AREA = 1e-10;

/**
 * Apply an object transform to its mesh, then clean the vertex list.
 *
 * Non-uniform scale matters: a 1 m cube scaled 4×0.25×1 is a 4 m × 0.25 m box,
 * so its surface area is 10.5 m², not 6 m² and not 6·V^(2/3). Measuring the
 * transformed vertices is the only way to get that right.
 */
export function transformedMesh(
  mesh: Mesh,
  transform: { scale?: Vec3; position?: Vec3 } = {},
): Mesh {
  const sx = transform.scale?.x ?? 1;
  const sy = transform.scale?.y ?? 1;
  const sz = transform.scale?.z ?? 1;
  const px = transform.position?.x ?? 0;
  const py = transform.position?.y ?? 0;
  const pz = transform.position?.z ?? 0;
  if (sx === 1 && sy === 1 && sz === 1 && px === 0 && py === 0 && pz === 0) return mesh;
  return {
    vertices: mesh.vertices.map((v) => ({ x: v.x * sx + px, y: v.y * sy + py, z: v.z * sz + pz })),
    faces: mesh.faces.map((face) => [...face]),
  };
}

export interface EdgeAudit {
  /** Directed edge keys `a>b`. */
  directed: Map<string, number>;
  boundaryEdges: number;
  nonManifoldEdges: number;
  /** A closed surface must use every undirected edge once in each direction. */
  misorientedEdges: number;
  totalUndirectedEdges: number;
}

/**
 * Inspect the edge topology of a mesh.
 *
 * - An edge used by one face is a boundary (open) edge.
 * - An edge used by three or more faces is non-manifold.
 * - On a correctly oriented closed mesh each undirected edge appears exactly
 *   once as a→b and once as b→a.
 */
export function auditEdges(mesh: Mesh): EdgeAudit {
  const directed = new Map<string, number>();
  const undirected = new Map<string, number>();
  for (const face of mesh.faces) {
    for (let i = 0; i < face.length; i += 1) {
      const a = face[i];
      const b = face[(i + 1) % face.length];
      if (a === b) continue;
      directed.set(`${a}>${b}`, (directed.get(`${a}>${b}`) ?? 0) + 1);
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      undirected.set(key, (undirected.get(key) ?? 0) + 1);
    }
  }
  let boundaryEdges = 0;
  let nonManifoldEdges = 0;
  let misorientedEdges = 0;
  undirected.forEach((count, key) => {
    if (count === 1) boundaryEdges += 1;
    if (count > 2) nonManifoldEdges += 1;
    const [a, b] = key.split(':');
    const forward = directed.get(`${a}>${b}`) ?? 0;
    const backward = directed.get(`${b}>${a}`) ?? 0;
    if (count === 2 && (forward !== 1 || backward !== 1)) misorientedEdges += 1;
  });
  return { directed, boundaryEdges, nonManifoldEdges, misorientedEdges, totalUndirectedEdges: undirected.size };
}

export interface SurfaceReport {
  status: MeasureStatus;
  areaM2: number;
  /** Area contributed by each polygon face, in face order. */
  areaByFace: number[];
  triangleCount: number;
  degenerateTriangles: number;
  issues: MeasureIssue[];
}

export interface VolumeReport {
  status: MeasureStatus;
  /** Signed volume: positive when face normals point outward. */
  signedVolumeM3: number;
  /** |signed| — what a builder means by "how much concrete". */
  volumeM3: number;
  closed: boolean;
  boundaryEdges: number;
  nonManifoldEdges: number;
  misorientedEdges: number;
  issues: MeasureIssue[];
}

export function measureSurface(mesh: Mesh): SurfaceReport {
  const issues: MeasureIssue[] = [];
  if (!mesh.vertices.length || !mesh.faces.length) {
    return {
      status: 'unavailable',
      areaM2: 0,
      areaByFace: [],
      triangleCount: 0,
      degenerateTriangles: 0,
      issues: [{ code: 'empty-mesh', detail: 'The mesh has no vertices or faces, so it has no measurable surface.' }],
    };
  }

  const triangles = triangulateFaces(mesh);
  const areaByFace = new Array<number>(mesh.faces.length).fill(0);
  let areaM2 = 0;
  let degenerateTriangles = 0;

  for (const triangle of triangles) {
    const area = triangleArea(triangle);
    if (!Number.isFinite(area)) continue;
    if (area <= DEGENERATE_AREA) {
      degenerateTriangles += 1;
      continue;
    }
    areaByFace[triangle.face] += area;
    areaM2 += area;
  }

  if (degenerateTriangles > 0) {
    issues.push({
      code: 'degenerate-triangles',
      count: degenerateTriangles,
      detail: `${degenerateTriangles} zero-area triangle(s) were ignored; they contribute nothing to surface area.`,
    });
  }
  if (areaM2 <= DEGENERATE_AREA) {
    issues.push({ code: 'zero-area', detail: 'Every face is degenerate; no surface area can be measured.' });
    return { status: 'unavailable', areaM2: 0, areaByFace, triangleCount: triangles.length, degenerateTriangles, issues };
  }

  return { status: 'calculated', areaM2, areaByFace, triangleCount: triangles.length, degenerateTriangles, issues };
}

/**
 * Signed volume by the divergence theorem:
 *
 *   V = (1/6) · Σ A · (B × C)
 *
 * summed over the triangles of a closed, outward-oriented surface. The sign is
 * kept because it is the cheapest orientation test we have.
 */
export function measureVolume(mesh: Mesh, options: { requireClosed?: boolean } = {}): VolumeReport {
  const issues: MeasureIssue[] = [];
  const requireClosed = options.requireClosed ?? true;

  if (!mesh.vertices.length || !mesh.faces.length) {
    return {
      status: 'unavailable',
      signedVolumeM3: 0,
      volumeM3: 0,
      closed: false,
      boundaryEdges: 0,
      nonManifoldEdges: 0,
      misorientedEdges: 0,
      issues: [{ code: 'empty-mesh', detail: 'The mesh has no faces, so it encloses no volume.' }],
    };
  }

  const audit = auditEdges(mesh);
  const closed = audit.boundaryEdges === 0 && audit.nonManifoldEdges === 0;

  let signed = 0;
  let degenerate = 0;
  for (const t of triangulateFaces(mesh)) {
    if (triangleArea(t) <= DEGENERATE_AREA) {
      degenerate += 1;
      continue;
    }
    signed +=
      (t.a.x * (t.b.y * t.c.z - t.b.z * t.c.y) +
        t.b.x * (t.c.y * t.a.z - t.c.z * t.a.y) +
        t.c.x * (t.a.y * t.b.z - t.a.z * t.b.y)) /
      6;
  }

  if (degenerate > 0) {
    issues.push({
      code: 'degenerate-triangles',
      count: degenerate,
      detail: `${degenerate} zero-area triangle(s) were ignored in the volume integral.`,
    });
  }
  if (audit.boundaryEdges > 0) {
    issues.push({
      code: 'not-closed',
      count: audit.boundaryEdges,
      detail: `${audit.boundaryEdges} boundary edge(s): the surface is open, so it does not bound a solid volume.`,
    });
  }
  if (audit.nonManifoldEdges > 0) {
    issues.push({
      code: 'non-manifold',
      count: audit.nonManifoldEdges,
      detail: `${audit.nonManifoldEdges} edge(s) are shared by three or more faces; the solid is not a simple manifold.`,
    });
  }
  if (audit.misorientedEdges > 0) {
    issues.push({
      code: 'inconsistent-orientation',
      count: audit.misorientedEdges,
      detail: `${audit.misorientedEdges} edge(s) are traversed the same way by both adjoining faces; those faces disagree about which way is out.`,
    });
  }

  const volumeM3 = Math.abs(signed);
  const unusable =
    (requireClosed && !closed) ||
    !Number.isFinite(signed) ||
    volumeM3 <= 1e-12;

  if (unusable && !issues.length) {
    issues.push({ code: 'zero-area', detail: 'The enclosed volume is zero or not finite.' });
  }

  return {
    status: unusable ? 'unavailable' : 'calculated',
    signedVolumeM3: signed,
    volumeM3: unusable ? 0 : volumeM3,
    closed,
    boundaryEdges: audit.boundaryEdges,
    nonManifoldEdges: audit.nonManifoldEdges,
    misorientedEdges: audit.misorientedEdges,
    issues,
  };
}

/** Sum of the areas of faces whose normal points mostly along `axis`. */
export function projectedArea(
  mesh: Mesh,
  direction: 'up' | 'down' | 'vertical',
): number {
  let total = 0;
  for (const face of mesh.faces) {
    if (face.length < 3) continue;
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
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-12) continue;
    const unitZ = nz / length;
    const matches =
      direction === 'up' ? unitZ > 0.7071 : direction === 'down' ? unitZ < -0.7071 : Math.abs(unitZ) < 0.7071;
    if (!matches) continue;
    // Face area from the same Newell walk (equivalent to triangle-fan area).
    const first = mesh.vertices[face[0]];
    for (let i = 1; i < face.length - 1; i += 1) {
      const b = mesh.vertices[face[i]];
      const c = mesh.vertices[face[i + 1]];
      if (!first || !b || !c) continue;
      total +=
        crossLength(
          { x: b.x - first.x, y: b.y - first.y, z: b.z - first.z },
          { x: c.x - first.x, y: c.y - first.y, z: c.z - first.z },
        ) / 2;
    }
  }
  return total;
}

// ---------------------------------------------------------------------------
// Analytic primitives — used as independent reference values for the mesh path.
// These are exact formulae, not approximations of the polygonal version.
// ---------------------------------------------------------------------------

export interface PrimitiveMeasure {
  surfaceAreaM2: number;
  volumeM3: number;
}

export const analytic = {
  box(length: number, width: number, height: number): PrimitiveMeasure {
    return {
      surfaceAreaM2: 2 * (length * width + width * height + length * height),
      volumeM3: length * width * height,
    };
  },
  cylinder(radius: number, height: number): PrimitiveMeasure {
    return {
      surfaceAreaM2: 2 * Math.PI * radius * (radius + height),
      volumeM3: Math.PI * radius * radius * height,
    };
  },
  cone(radius: number, height: number): PrimitiveMeasure {
    const slant = Math.hypot(radius, height);
    return {
      surfaceAreaM2: Math.PI * radius * (radius + slant),
      volumeM3: (Math.PI * radius * radius * height) / 3,
    };
  },
  sphere(radius: number): PrimitiveMeasure {
    return {
      surfaceAreaM2: 4 * Math.PI * radius * radius,
      volumeM3: (4 / 3) * Math.PI * radius ** 3,
    };
  },
  /** Regular prism with an n-sided polygon cross-section. */
  prism(sides: number, radius: number, height: number): PrimitiveMeasure {
    const baseArea = (sides / 2) * radius * radius * Math.sin((2 * Math.PI) / sides);
    const sideLength = 2 * radius * Math.sin(Math.PI / sides);
    return {
      surfaceAreaM2: 2 * baseArea + sides * sideLength * height,
      volumeM3: baseArea * height,
    };
  },
};

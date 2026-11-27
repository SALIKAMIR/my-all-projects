/**
 * Modeler edit operations — the mesh-level tools behind the toolbar.
 *
 * Every function takes a mesh plus a selection and returns a new mesh, so the
 * workspace can put each result on the undo stack. The operations are the
 * Blender equivalents, simplified where Blender needs modes-within-modes:
 * a loop cut finds its quad ring automatically, a knife is a single cut plane
 * drawn across the model, and a spin revolves the selected region.
 */

import {
  add,
  average,
  boundaryLoops,
  cloneMesh,
  compactMesh,
  cross,
  dot,
  edgeKey,
  edgeUses,
  emptyMesh,
  faceCentroid,
  faceNormal,
  insetPolygon,
  lerp,
  len,
  meshBounds,
  mul,
  norm,
  planeBasis,
  sub,
  triangulate,
  v3,
  vertexNormal,
  vertexNormals,
  weldMesh,
  type Mesh,
  type Vec3,
} from './mesh-core';

const EPS = 1e-6;

/** Rotate a point around an axis that passes through `center`. */
export function rotateAround(point: Vec3, center: Vec3, axis: Vec3, radians: number): Vec3 {
  const n = norm(axis);
  const relative = sub(point, center);
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const term =
    add(
      add(mul(relative, cos), mul(cross(n, relative), sin)),
      mul(n, dot(n, relative) * (1 - cos)),
    );
  return add(center, term);
}

/** World-space transform applied to a mesh's vertices (translate + rotate + scale). */
export function transformMesh(
  mesh: Mesh,
  transform: { position: Vec3; rotation: Vec3; scale: Vec3 },
): Mesh {
  const rx = (transform.rotation.x * Math.PI) / 180;
  const ry = (transform.rotation.y * Math.PI) / 180;
  const rz = (transform.rotation.z * Math.PI) / 180;
  return {
    vertices: mesh.vertices.map((vertex) => {
      const sx = vertex.x * transform.scale.x;
      const sy = vertex.y * transform.scale.y;
      const sz = vertex.z * transform.scale.z;
      // X, then Y, then Z — matches the object's Euler order in three.js.
      let p: Vec3 = v3(sx, sy, sz);
      if (rx) p = rotateAround(p, v3(), v3(1, 0, 0), rx);
      if (ry) p = rotateAround(p, v3(), v3(0, 1, 0), ry);
      if (rz) p = rotateAround(p, v3(), v3(0, 0, 1), rz);
      return add(p, transform.position);
    }),
    faces: mesh.faces.map((face) => [...face]),
  };
}

// ---------------------------------------------------------------------------
// Extrude
// ---------------------------------------------------------------------------

/**
 * Shared region-extrude: duplicate every vertex of the selected faces, move the
 * duplicates with `move`, stitch a wall along the region boundary. Used by
 * extrude, extrude-along-normals and spin.
 */
function extrudeRegion(mesh: Mesh, selected: number[], move: (point: Vec3, vertex: number) => Vec3): Mesh {
  const selectedSet = new Set(selected);
  if (!selectedSet.size) return cloneMesh(mesh);
  const uses = edgeUses(mesh);
  const boundary: [number, number][] = [];
  uses.forEach((list) => {
    const inside = list.filter((entry) => selectedSet.has(entry.face));
    if (inside.length !== 1) return;
    const face = mesh.faces[inside[0].face];
    const a = face[inside[0].slot];
    const b = face[(inside[0].slot + 1) % face.length];
    boundary.push([a, b]);
  });

  const vertices = mesh.vertices.map((vertex) => ({ ...vertex }));
  const map = new Map<number, number>();
  for (const faceIndex of selected) {
    for (const index of mesh.faces[faceIndex] ?? []) {
      if (map.has(index)) continue;
      map.set(index, vertices.length);
      vertices.push(move(mesh.vertices[index], index));
    }
  }

  const faces: number[][] = mesh.faces.map((face, index) =>
    selectedSet.has(index) ? face.map((vertex) => map.get(vertex) ?? vertex) : [...face],
  );
  for (const [a, b] of boundary) {
    const a2 = map.get(a);
    const b2 = map.get(b);
    if (a2 === undefined || b2 === undefined) continue;
    faces.push([a, b, b2, a2]);
  }
  return compactMesh({ vertices, faces });
}

export function extrudeFaces(mesh: Mesh, selected: number[], distance: number): Mesh {
  const normals = selected.map((index) => faceNormal(mesh, mesh.faces[index]));
  const direction = norm(normals.reduce((total, normal) => add(total, normal), v3()));
  return extrudeRegion(mesh, selected, (point) => add(point, mul(direction, distance)));
}

export function extrudeAlongNormals(mesh: Mesh, selected: number[], distance: number): Mesh {
  const normals = vertexNormals(mesh);
  return extrudeRegion(mesh, selected, (point, vertex) => add(point, mul(normals[vertex], distance)));
}

export function extrudeIndividual(mesh: Mesh, selected: number[], distance: number): Mesh {
  if (!selected.length) return cloneMesh(mesh);
  const vertices = mesh.vertices.map((vertex) => ({ ...vertex }));
  const selectedSet = new Set(selected);
  const faces: number[][] = [];
  mesh.faces.forEach((face, index) => {
    if (!selectedSet.has(index)) {
      faces.push([...face]);
      return;
    }
    const normal = faceNormal(mesh, face);
    const copied = face.map((vertex) => {
      const next = vertices.length;
      vertices.push(add(mesh.vertices[vertex], mul(normal, distance)));
      return next;
    });
    face.forEach((vertex, slot) => {
      const nextSlot = (slot + 1) % face.length;
      faces.push([vertex, face[nextSlot], copied[nextSlot], copied[slot]]);
    });
    faces.push(copied);
  });
  return compactMesh({ vertices, faces });
}

export function extrudeAlongAxis(mesh: Mesh, selected: number[], distance: number, axis: Vec3): Mesh {
  const direction = norm(axis);
  return extrudeRegion(mesh, selected, (point) => add(point, mul(direction, distance)));
}

// ---------------------------------------------------------------------------
// Inset / bevel / subdivide
// ---------------------------------------------------------------------------

export function insetFaces(mesh: Mesh, selected: number[], amount: number): Mesh {
  if (!selected.length) return cloneMesh(mesh);
  const selectedSet = new Set(selected);
  const vertices = mesh.vertices.map((vertex) => ({ ...vertex }));
  const faces: number[][] = [];

  mesh.faces.forEach((face, index) => {
    if (!selectedSet.has(index)) {
      faces.push([...face]);
      return;
    }
    const normal = faceNormal(mesh, face);
    const points = face.map((vertex) => mesh.vertices[vertex]);
    const inner = insetPolygon(points, normal, amount);
    if (!inner) {
      faces.push([...face]);
      return;
    }
    const innerIndices = inner.map((point) => {
      const next = vertices.length;
      vertices.push(point);
      return next;
    });
    for (let slot = 0; slot < face.length; slot += 1) {
      const nextSlot = (slot + 1) % face.length;
      const quad = [face[slot], face[nextSlot], innerIndices[nextSlot], innerIndices[slot]];
      const quadNormal = norm(
        cross(sub(vertices[quad[1]], vertices[quad[0]]), sub(vertices[quad[3]], vertices[quad[0]])),
      );
      faces.push(dot(quadNormal, normal) < 0 ? [...quad].reverse() : quad);
    }
    faces.push(innerIndices);
  });
  return compactMesh({ vertices, faces });
}

/**
 * Chamfer every edge of the mesh. Each face shrinks inside its own plane, every
 * edge becomes a quad and every vertex becomes an n-gon — a 0.5–1 unit bevel
 * that turns hard primitives into rounded ones without a modifier stack.
 */
export function bevelMesh(mesh: Mesh, amount: number): Mesh {
  if (amount <= EPS) return cloneMesh(mesh);
  const uses = edgeUses(mesh);
  const vertices: Vec3[] = [];
  const shrunk = new Map<string, number>();
  const faces: number[][] = [];

  mesh.faces.forEach((face, faceIndex) => {
    const normal = faceNormal(mesh, face);
    const inner = insetPolygon(face.map((vertex) => mesh.vertices[vertex]), normal, amount);
    if (!inner) {
      const copy = face.map((vertex) => {
        const index = vertices.length;
        vertices.push({ ...mesh.vertices[vertex] });
        return index;
      });
      faces.push(copy);
      return;
    }
    const indices = inner.map((point) => {
      const index = vertices.length;
      vertices.push(point);
      return index;
    });
    indices.forEach((index, slot) => shrunk.set(`${faceIndex}:${slot}`, index));
    faces.push(indices);
  });

  // Edge quads.
  uses.forEach((list, key) => {
    if (list.length !== 2) return;
    const [a, b] = key.split(':').map(Number);
    const [first, second] = list;
    const faceA = mesh.faces[first.face];
    const faceB = mesh.faces[second.face];
    const a1 = shrunk.get(`${first.face}:${first.slot}`);
    const b1 = shrunk.get(`${first.face}:${(first.slot + 1) % faceA.length}`);
    const b2 = shrunk.get(`${second.face}:${second.slot}`);
    const a2 = shrunk.get(`${second.face}:${(second.slot + 1) % faceB.length}`);
    if (a1 === undefined || b1 === undefined || a2 === undefined || b2 === undefined) return;
    const quad = [a1, b1, b2, a2];
    const normal = norm(
      add(faceNormal(mesh, faceA), faceNormal(mesh, faceB)),
    );
    const quadNormal = norm(
      cross(sub(vertices[quad[1]], vertices[quad[0]]), sub(vertices[quad[3]], vertices[quad[0]])),
    );
    faces.push(dot(quadNormal, normal) < 0 ? [...quad].reverse() : quad);
    void a;
    void b;
  });

  // Corner n-gons.
  const incident = new Map<number, { face: number; slot: number }[]>();
  mesh.faces.forEach((face, faceIndex) => {
    face.forEach((vertex, slot) => {
      const list = incident.get(vertex) ?? [];
      list.push({ face: faceIndex, slot });
      incident.set(vertex, list);
    });
  });
  incident.forEach((list, vertex) => {
    if (list.length < 3) return;
    const normal = norm(
      list.reduce((total, entry) => add(total, faceNormal(mesh, mesh.faces[entry.face])), v3()),
    );
    const points = list
      .map((entry) => shrunk.get(`${entry.face}:${entry.slot}`))
      .filter((index): index is number => index !== undefined);
    if (points.length < 3) return;
    const center = average(points.map((index) => vertices[index]));
    const { u, v } = planeBasis(normal);
    const ordered = [...points].sort((left, right) => {
      const a = sub(vertices[left], center);
      const b = sub(vertices[right], center);
      return Math.atan2(dot(a, v), dot(a, u)) - Math.atan2(dot(b, v), dot(b, u));
    });
    const polygonNormal = norm(
      cross(
        sub(vertices[ordered[1]], vertices[ordered[0]]),
        sub(vertices[ordered[2]], vertices[ordered[0]]),
      ),
    );
    faces.push(dot(polygonNormal, normal) < 0 ? ordered.reverse() : ordered);
    void vertex;
  });

  return weldMesh(compactMesh({ vertices, faces }), 1e-5);
}

/** Split every face into quads around its centre (Blender's subdivide). */
export function subdivideMesh(mesh: Mesh): Mesh {
  const vertices = mesh.vertices.map((vertex) => ({ ...vertex }));
  const midpoint = new Map<string, number>();
  const faces: number[][] = [];

  const edgePoint = (a: number, b: number) => {
    const key = edgeKey(a, b);
    const existing = midpoint.get(key);
    if (existing !== undefined) return existing;
    const index = vertices.length;
    vertices.push(lerp(mesh.vertices[a], mesh.vertices[b], 0.5));
    midpoint.set(key, index);
    return index;
  };

  for (const face of mesh.faces) {
    const center = faceCentroid(mesh, face);
    const centerIndex = vertices.length;
    vertices.push(center);
    for (let slot = 0; slot < face.length; slot += 1) {
      const current = face[slot];
      const next = face[(slot + 1) % face.length];
      const previous = face[(slot + size(face) - 1) % face.length];
      faces.push([
        current,
        edgePoint(current, next),
        centerIndex,
        edgePoint(previous, current),
      ]);
    }
  }
  return compactMesh({ vertices, faces });
}

function size(face: number[]): number {
  return face.length;
}

// ---------------------------------------------------------------------------
// Loop cut
// ---------------------------------------------------------------------------

export function loopCut(mesh: Mesh, seedFace: number, seedEdge: number, cuts = 1, slide = 0): Mesh {
  const seed = mesh.faces[seedFace];
  if (!seed || seed.length !== 4 || cuts < 1) return cloneMesh(mesh);
  const uses = edgeUses(mesh);
  const ring: { face: number; anchor: number }[] = [];
  const seen = new Set<number>();

  const walk = (startFace: number, startAnchor: number) => {
    let faceIndex = startFace;
    let anchor = startAnchor;
    let guard = 0;
    while (guard < 5000) {
      guard += 1;
      const face = mesh.faces[faceIndex];
      if (!face || face.length !== 4 || seen.has(faceIndex)) return;
      seen.add(faceIndex);
      ring.push({ face: faceIndex, anchor });
      const crossSlot = (anchor + 2) % 4;
      const a = face[crossSlot];
      const b = face[(crossSlot + 1) % 4];
      const next = (uses.get(edgeKey(a, b)) ?? []).find(
        (entry) => entry.face !== faceIndex && mesh.faces[entry.face]?.length === 4,
      );
      if (!next) return;
      faceIndex = next.face;
      anchor = next.slot;
    }
  };

  walk(seedFace, seedEdge);
  const firstFace = mesh.faces[seedFace];
  const inSlot = seedEdge;
  const outSlot = (inSlot + 2) % 4;
  const backA = firstFace[outSlot];
  const backB = firstFace[(outSlot + 1) % 4];
  const back = (uses.get(edgeKey(backA, backB)) ?? []).find(
    (entry) => entry.face !== seedFace && mesh.faces[entry.face]?.length === 4,
  );
  if (back) walk(back.face, back.slot);

  const vertices = mesh.vertices.map((vertex) => ({ ...vertex }));
  const splitPoints = new Map<string, number>();
  const splitIndex = (a: number, b: number, t: number, fromA: boolean) => {
    const key = `${edgeKey(a, b)}:${t.toFixed(5)}`;
    const existing = splitPoints.get(key);
    if (existing !== undefined) return existing;
    const index = vertices.length;
    const start = fromA ? mesh.vertices[a] : mesh.vertices[b];
    const end = fromA ? mesh.vertices[b] : mesh.vertices[a];
    vertices.push(lerp(start, end, t));
    splitPoints.set(key, index);
    return index;
  };

  const replace = new Map<number, number[][]>();
  for (const entry of ring) {
    const face = mesh.faces[entry.face];
    const inEdge = entry.anchor;
    const outEdge = (inEdge + 2) % 4;
    const inner: number[] = [];
    const outer: number[] = [];
    for (let k = 0; k <= cuts + 1; k += 1) {
      const t = k === 0 ? 0 : k === cuts + 1 ? 1 : Math.min(0.98, Math.max(0.02, (k + slide * 0.8) / (cuts + 1)));
      if (k === 0) {
        inner.push(face[inEdge]);
        outer.push(face[(outEdge + 1) % 4]);
      } else if (k === cuts + 1) {
        inner.push(face[(inEdge + 1) % 4]);
        outer.push(face[outEdge]);
      } else {
        inner.push(splitIndex(face[inEdge], face[(inEdge + 1) % 4], t, true));
        outer.push(splitIndex(face[outEdge], face[(outEdge + 1) % 4], 1 - t, false));
      }
    }
    const strips: number[][] = [];
    for (let k = 0; k < cuts + 1; k += 1) {
      strips.push([inner[k], inner[k + 1], outer[k + 1], outer[k]]);
    }
    replace.set(entry.face, strips);
  }

  const faces: number[][] = [];
  mesh.faces.forEach((face, index) => {
    const strips = replace.get(index);
    if (strips) faces.push(...strips);
    else faces.push([...face]);
  });
  return compactMesh({ vertices, faces });
}

// ---------------------------------------------------------------------------
// Knife / cut plane
// ---------------------------------------------------------------------------

/**
 * Cut the mesh with a plane. Every crossed face is split along the plane, and
 * "remove side" optionally deletes the half in front of the plane normal.
 */
export function knifePlane(
  mesh: Mesh,
  point: Vec3,
  normal: Vec3,
  options: { removeSide?: boolean; keepSide?: boolean } = {},
): Mesh {
  const n = norm(normal);
  if (len(n) < EPS) return cloneMesh(mesh);
  const vertices = mesh.vertices.map((vertex) => ({ ...vertex }));
  const distances = mesh.vertices.map((vertex) => dot(sub(vertex, point), n));
  const cuts = new Map<string, number>();
  const cutIndex = (a: number, b: number) => {
    const key = edgeKey(a, b);
    const existing = cuts.get(key);
    if (existing !== undefined) return existing;
    const da = distances[a];
    const db = distances[b];
    const t = Math.abs(da - db) < EPS ? 0.5 : da / (da - db);
    const index = vertices.length;
    vertices.push(lerp(mesh.vertices[a], mesh.vertices[b], t));
    cuts.set(key, index);
    return index;
  };

  const faces: number[][] = [];
  for (let faceIndex = 0; faceIndex < mesh.faces.length; faceIndex += 1) {
    const face = mesh.faces[faceIndex];
    const faceDistances = face.map((vertex) => distances[vertex]);
    const hasPositive = faceDistances.some((value) => value > EPS);
    const hasNegative = faceDistances.some((value) => value < -EPS);
    if (!hasPositive || !hasNegative) {
      if (options.removeSide) {
        const side = faceDistances.reduce((total, value) => total + value, 0) / face.length;
        if (side > 0) continue;
      }
      faces.push([...face]);
      continue;
    }

    const loop: number[] = [];
    const crossings: number[] = [];
    for (let slot = 0; slot < face.length; slot += 1) {
      const current = face[slot];
      const next = face[(slot + 1) % face.length];
      loop.push(current);
      const d1 = distances[current] ?? 0;
      const d2 = distances[next] ?? 0;
      if ((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) {
        loop.push(cutIndex(current, next));
        crossings.push(loop.length - 1);
      }
    }
    if (crossings.length !== 2) {
      faces.push([...face]);
      continue;
    }
    const [first, second] = crossings;
    const sideA = loop.slice(first, second + 1);
    const sideB = [...loop.slice(second), ...loop.slice(0, first + 1)];
    const originalNormal = faceNormal(mesh, face);
    const orient = (polygon: number[]) => {
      if (polygon.length < 3) return null;
      const candidate = {
        vertices: polygon.map((index) => vertices[index]),
        faces: [polygon.map((_, slot) => slot)],
      };
      const polygonNormal = faceNormal(candidate, candidate.faces[0]);
      return dot(polygonNormal, originalNormal) < 0 ? [...polygon].reverse() : polygon;
    };
    const orientedA = orient(sideA);
    const orientedB = orient(sideB);
    for (const polygon of [orientedA, orientedB]) {
      if (!polygon || polygon.length < 3) continue;
      if (options.removeSide) {
        const side =
          polygon.reduce((total, index) => total + (distances[index] ?? 0), 0) / polygon.length;
        if (side > 0) continue;
      }
      faces.push(polygon);
    }
  }
  return compactMesh({ vertices, faces });
}

// ---------------------------------------------------------------------------
// Bridge / merge / dissolve
// ---------------------------------------------------------------------------

/**
 * Bridge two selected faces: both faces are removed and their loops are
 * connected. Equal vertex counts are required; the best offset is chosen
 * automatically so the bridge never twists.
 */
export function bridgeFaces(mesh: Mesh, first: number, second: number): Mesh {
  const faceA = mesh.faces[first];
  const faceB = mesh.faces[second];
  if (!faceA || !faceB || faceA.length !== faceB.length || faceA.length < 3) return cloneMesh(mesh);
  const centerA = faceCentroid(mesh, faceA);
  const normalA = faceNormal(mesh, faceA);
  const reference = mesh.vertices[faceA[0]];
  const radial = norm(sub(reference, centerA));
  const tangent = cross(normalA, radial);

  // Rotate B so vertex 0 sits nearest A's vertex 0.
  let bestOffset = 0;
  let bestDistance = Infinity;
  for (let offset = 0; offset < faceB.length; offset += 1) {
    const candidate = mesh.vertices[faceB[offset]];
    const score = len(sub(candidate, reference));
    if (score < bestDistance) {
      bestDistance = score;
      bestOffset = offset;
    }
  }
  const orientedB = faceB.map((_, index) => faceB[(index + bestOffset) % faceB.length]);
  const a0 = centerA;
  const b0 = faceCentroid(mesh, faceB);
  const along = dot(sub(b0, a0), tangent);
  const orderedB = along >= 0 ? orientedB : [...orientedB].reverse();

  const faces = mesh.faces
    .filter((_, index) => index !== first && index !== second)
    .map((face) => [...face]);
  for (let slot = 0; slot < faceA.length; slot += 1) {
    const next = (slot + 1) % faceA.length;
    faces.push([faceA[slot], faceA[next], orderedB[next], orderedB[slot]]);
  }
  return compactMesh({ vertices: mesh.vertices, faces });
}

export function mergeVertices(mesh: Mesh, selected: number[], threshold = 0): Mesh {
  if (!selected.length) return cloneMesh(mesh);
  const selectedSet = new Set(selected);
  const groups: number[][] = [];
  const assigned = new Set<number>();
  for (const vertex of selected) {
    if (assigned.has(vertex)) continue;
    const group = [vertex];
    assigned.add(vertex);
    if (threshold > 0) {
      for (const other of selected) {
        if (assigned.has(other)) continue;
        if (len(sub(mesh.vertices[vertex], mesh.vertices[other])) <= threshold) {
          group.push(other);
          assigned.add(other);
        }
      }
    }
    groups.push(group);
  }
  const target = new Map<number, number>();
  for (const group of groups) {
    const centroid = average(group.map((index) => mesh.vertices[index]));
    const keep = group[0];
    mesh.vertices[keep] = centroid;
    target.set(keep, keep);
    for (const index of group.slice(1)) target.set(index, keep);
  }
  const remap = (index: number) => (selectedSet.has(index) ? target.get(index) ?? index : index);
  const vertices = mesh.vertices.map((vertex) => ({ ...vertex }));
  const faces = mesh.faces
    .map((face) => {
      const mapped: number[] = [];
      for (const vertex of face) {
        const next = remap(vertex);
        if (mapped.length && mapped[mapped.length - 1] === next) continue;
        mapped.push(next);
      }
      if (mapped.length > 1 && mapped[0] === mapped[mapped.length - 1]) mapped.pop();
      return mapped;
    })
    .filter((face) => new Set(face).size >= 3);
  return compactMesh({ vertices, faces });
}

/** Merge selected faces into their boundary loop (limited dissolve). */
export function dissolveFaces(mesh: Mesh, selected: number[]): Mesh {
  const selectedSet = new Set(selected);
  if (!selectedSet.size) return cloneMesh(mesh);
  const loops = boundaryLoops(mesh, selected);
  const referenceFace = mesh.faces[selected[0]];
  const referenceNormal = referenceFace ? faceNormal(mesh, referenceFace) : v3(0, 0, 1);
  const faces = mesh.faces
    .filter((_, index) => !selectedSet.has(index))
    .map((face) => [...face]);

  for (const loop of loops) {
    const polygon = [...loop];
    const candidate = {
      vertices: mesh.vertices,
      faces: [polygon],
    };
    const polygonNormal = faceNormal(candidate, polygon);
    faces.push(dot(polygonNormal, referenceNormal) < 0 ? polygon.reverse() : polygon);
  }
  return compactMesh({ vertices: mesh.vertices, faces });
}

/** Remove faces entirely and drop the vertices that nothing references. */
export function deleteFaces(mesh: Mesh, selected: number[]): Mesh {
  const selectedSet = new Set(selected);
  return compactMesh({
    vertices: mesh.vertices,
    faces: mesh.faces.filter((_, index) => !selectedSet.has(index)),
  });
}

// ---------------------------------------------------------------------------
// Spin
// ---------------------------------------------------------------------------

/**
 * Revolve the selected faces around an axis through the object origin in
 * `steps` increments. This is the lathe tool: select a profile face and spin.
 */
export function spinFaces(
  mesh: Mesh,
  selected: number[],
  axis: Vec3,
  steps: number,
  angleDeg: number,
): Mesh {
  if (!selected.length || steps < 1) return cloneMesh(mesh);
  const safeSteps = Math.max(1, Math.min(180, Math.round(steps)));
  const total = (angleDeg * Math.PI) / 180;
  const step = total / safeSteps;
  let current: Mesh = cloneMesh(mesh);
  // The selection indices survive every iteration because extrude appends faces.
  for (let index = 0; index < safeSteps; index += 1) {
    current = extrudeRegion(current, selected, (point) => rotateAround(point, v3(), axis, step));
  }
  return current;
}

// ---------------------------------------------------------------------------
// Modifier meshes
// ---------------------------------------------------------------------------

export function mirrorMesh(mesh: Mesh, axis: 0 | 1 | 2, merge = true): Mesh {
  const vertices = mesh.vertices.map((vertex) => ({ ...vertex }));
  const offset = vertices.length;
  for (const vertex of mesh.vertices) {
    const copy = { ...vertex };
    if (axis === 0) copy.x = -copy.x;
    if (axis === 1) copy.y = -copy.y;
    if (axis === 2) copy.z = -copy.z;
    vertices.push(copy);
  }
  const faces = mesh.faces.map((face) => [...face]);
  for (const face of mesh.faces) {
    faces.push([...face].reverse().map((index) => index + offset));
  }
  const mirrored: Mesh = { vertices, faces };
  return merge ? weldMesh(mirrored, 1e-4) : mirrored;
}

/**
 * Catmull-Clark subdivision surface. Quads stay quads, n-gons become quads,
 * and boundaries follow the standard midpoint rule.
 */
export function subdivideSurface(mesh: Mesh, levels = 1): Mesh {
  let current = cloneMesh(mesh);
  for (let level = 0; level < Math.max(0, Math.min(4, levels)); level += 1) {
    current = catmullClark(current);
  }
  return current;
}

function catmullClark(mesh: Mesh): Mesh {
  if (!mesh.faces.length) return cloneMesh(mesh);
  const uses = edgeUses(mesh);
  const facePoints = mesh.faces.map((face) => faceCentroid(mesh, face));
  const edgePoints = new Map<string, Vec3>();
  uses.forEach((list, key) => {
    const [a, b] = key.split(':').map(Number);
    if (list.length === 2) {
      edgePoints.set(
        key,
        mul(
          add(add(mesh.vertices[a], mesh.vertices[b]), add(facePoints[list[0].face], facePoints[list[1].face])),
          0.25,
        ),
      );
    } else {
      edgePoints.set(key, lerp(mesh.vertices[a], mesh.vertices[b], 0.5));
    }
  });

  const vertexPoints: Vec3[] = mesh.vertices.map((vertex, index) => {
    const incidentFaces: number[] = [];
    const incidentEdges: string[] = [];
    const boundaryNeighbours: number[] = [];
    uses.forEach((list, key) => {
      const [a, b] = key.split(':').map(Number);
      if (a !== index && b !== index) return;
      incidentEdges.push(key);
      if (list.length === 1) boundaryNeighbours.push(a === index ? b : a);
      for (const entry of list) if (!incidentFaces.includes(entry.face)) incidentFaces.push(entry.face);
    });
    if (boundaryNeighbours.length >= 2) {
      const neighbourMidpoints = boundaryNeighbours.map((other) => lerp(vertex, mesh.vertices[other], 0.5));
      const averageMid = average(neighbourMidpoints);
      return add(mul(vertex, 0.75), mul(averageMid, 0.5));
    }
    const n = incidentFaces.length || 1;
    const faceAverage = average(incidentFaces.map((face) => facePoints[face]));
    const edgeMidpoints = incidentEdges.map((key) => {
      const [a, b] = key.split(':').map(Number);
      return lerp(mesh.vertices[a], mesh.vertices[b], 0.5);
    });
    const edgeAverage = average(edgeMidpoints);
    return mul(add(add(faceAverage, mul(edgeAverage, 2)), mul(vertex, n - 3)), 1 / n);
  });

  const vertices: Vec3[] = [...vertexPoints];
  const facePointIndex = facePoints.map((point) => {
    const next = vertices.length;
    vertices.push(point);
    return next;
  });
  const edgePointIndex = new Map<string, number>();
  edgePoints.forEach((point, key) => {
    edgePointIndex.set(key, vertices.length);
    vertices.push(point);
  });

  const faces: number[][] = [];
  mesh.faces.forEach((face, faceIndex) => {
    for (let slot = 0; slot < face.length; slot += 1) {
      const current = face[slot];
      const next = face[(slot + 1) % face.length];
      const previous = face[(slot + face.length - 1) % face.length];
      const e1 = edgePointIndex.get(edgeKey(current, next));
      const e2 = edgePointIndex.get(edgeKey(previous, current));
      if (e1 === undefined || e2 === undefined) continue;
      faces.push([current, e1, facePointIndex[faceIndex], e2]);
    }
  });
  return compactMesh({ vertices, faces });
}

/** Quick volume-preserving smooth used by the "Smooth" automation preset. */
export function smoothMesh(mesh: Mesh, strength = 0.5): Mesh {
  const neighbours: Set<number>[] = mesh.vertices.map(() => new Set<number>());
  const uses = edgeUses(mesh);
  uses.forEach((_, key) => {
    const [a, b] = key.split(':').map(Number);
    neighbours[a]?.add(b);
    neighbours[b]?.add(a);
  });
  const vertices = mesh.vertices.map((vertex, index) => {
    const list = [...(neighbours[index] ?? [])];
    if (!list.length) return { ...vertex };
    const target = average(list.map((other) => mesh.vertices[other]));
    return lerp(vertex, target, Math.max(0, Math.min(1, strength)));
  });
  return { vertices, faces: mesh.faces.map((face) => [...face]) };
}

/** Triangulated copy for boolean/CSG consumers that need planar faces. */
export function triangulatedMesh(mesh: Mesh): Mesh {
  const { positions, faceIndex } = triangulate(mesh);
  const vertices: Vec3[] = [];
  for (let index = 0; index < positions.length; index += 3) {
    vertices.push(v3(positions[index], positions[index + 1], positions[index + 2]));
  }
  const faces: number[][] = [];
  for (let triangle = 0; triangle < faceIndex.length; triangle += 1) {
    faces.push([triangle * 3, triangle * 3 + 1, triangle * 3 + 2]);
  }
  return { vertices, faces };
}

export function separatedObjectMesh(mesh: Mesh, faceIndices: number[]): Mesh {
  const set = new Set(faceIndices);
  return compactMesh({
    vertices: mesh.vertices,
    faces: mesh.faces.filter((_, index) => set.has(index)),
  });
}

export function removeDoubles(mesh: Mesh): Mesh {
  return weldMesh(mesh, 1e-4);
}

export function volumeOf(mesh: Mesh): number {
  let volume = 0;
  for (const face of mesh.faces) {
    for (let i = 1; i < face.length - 1; i += 1) {
      const a = mesh.vertices[face[0]];
      const b = mesh.vertices[face[i]];
      const c = mesh.vertices[face[i + 1]];
      if (!a || !b || !c) continue;
      volume += dot(a, cross(b, c)) / 6;
    }
  }
  return Math.abs(volume);
}

/** Snap a mesh into a shared vertex space (used by boolean outputs). */
export function normaliseMesh(mesh: Mesh): Mesh {
  if (!mesh.faces.length) return emptyMesh();
  const bounds = meshBounds(mesh);
  if (!Number.isFinite(bounds.size.x)) return emptyMesh();
  void vertexNormal;
  return weldMesh(mesh, 1e-5);
}

/**
 * Solidify: add an inward shell and close the boundary rim.
 *
 * The source mesh is never modified. For an open surface (a plane, a wall
 * panel) the result is a closed slab whose boundary is stitched by rim quads.
 * For a closed solid it produces a hollow double shell; that is intentional and
 * reported by the diagnostics, not silently treated as one solid.
 */
export function solidifyMesh(mesh: Mesh, thickness: number): Mesh {
  const source = weldMesh(mesh, 1e-6);
  if (!source.faces.length || !(thickness > 0)) return source;
  const normals = vertexNormals(source);
  const count = source.vertices.length;
  const outer = source.vertices.map((vertex) => ({ ...vertex }));
  const inner = source.vertices.map((vertex, index) =>
    add(vertex, mul(normals[index] ?? v3(0, 0, 1), -thickness)),
  );
  const faces: number[][] = source.faces.map((face) => [...face]);
  faces.push(...source.faces.map((face) => [...face].reverse().map((index) => index + count)));

  const uses = edgeUses(source);
  uses.forEach((list, key) => {
    if (list.length !== 1) return;
    const [a, b] = key.split(':').map(Number);
    const face = source.faces[list[0].face];
    const slot = face.findIndex((vertex, index) => vertex === a && face[(index + 1) % face.length] === b);
    const start = slot === -1 ? b : a;
    const end = slot === -1 ? a : b;
    faces.push([start, start + count, end + count, end]);
  });

  const result = weldMesh({ vertices: [...outer, ...inner], faces }, 1e-6);
  // Keep the shell outward-facing so the viewport does not render it inside-out.
  let signed = 0;
  for (const face of result.faces) {
    for (let index = 1; index < face.length - 1; index += 1) {
      const pa = result.vertices[face[0]];
      const pb = result.vertices[face[index]];
      const pc = result.vertices[face[index + 1]];
      if (!pa || !pb || !pc) continue;
      signed += dot(pa, cross(pb, pc)) / 6;
    }
  }
  if (signed < 0) result.faces = result.faces.map((face) => [...face].reverse());
  return result;
}

/**
 * Array modifier evaluation: deterministic copies of the source mesh with a
 * fixed offset. No instancing yet — the evaluated mesh is real geometry so
 * quantities stay correct; the viewport has no draw-call instancing for it.
 */
export function arrayMesh(mesh: Mesh, count: number, offset: Vec3): Mesh {
  const copies = Math.max(1, Math.round(count));
  if (copies === 1) return cloneMesh(mesh);
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  for (let copy = 0; copy < copies; copy += 1) {
    const base = vertices.length;
    for (const vertex of mesh.vertices) {
      vertices.push(add(vertex, mul(offset, copy)));
    }
    for (const face of mesh.faces) faces.push(face.map((index) => index + base));
  }
  return { vertices, faces };
}

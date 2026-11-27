/**
 * Placement engine.
 *
 * One place decides where new geometry lands. Before this module the modeler
 * used `document.objects.length * 1.6` for primitives, `length * 2.2` for
 * templates and raw template coordinates for assemblies, which made two
 * insertions land on top of each other or off-screen. Everything inserted now
 * goes through:
 *
 *   bounds → anchor → snap → collision search → translation
 *
 * The engine is pure: it never mutates the document and never talks to three.js.
 * The viewport only supplies a world point (ray/ground-plane intersection) and
 * the caller commits the returned objects as one undo step.
 */

import { transformMesh } from './mesh-ops';
import { meshBounds, v3, type Mesh, type Vec3 } from './mesh-core';
import { evaluateMesh, type SceneObject } from './scene-model';

export interface Bounds {
  min: Vec3;
  max: Vec3;
  center: Vec3;
  size: Vec3;
}

export type SnapKind = 'grid' | 'free';

export interface PlacementOptions {
  /** Snap step in metres. 0 disables grid snapping. */
  gridSize?: number;
  /** Minimum clear gap kept between the insertion and existing geometry, m. */
  gapM?: number;
  /** Search for a non-overlapping spot when the cursor position is occupied. */
  avoidOverlap?: boolean;
  /** Ground height the assembly base is placed on, m. */
  planeZ?: number;
  /** Rotation applied about the assembly's own vertical axis before placement. */
  rotationYDeg?: number;
  /** Safety limit for the collision search. */
  maxAttempts?: number;
}

export interface PlacementResult {
  /** New SceneObjects, cloned and translated. Input objects are untouched. */
  objects: SceneObject[];
  /** World point where the assembly anchor landed. */
  anchor: Vec3;
  /** True when the requested point was moved to the nearest free spot. */
  shifted: boolean;
  /** Ids of existing objects the final position still overlaps (empty unless intentional). */
  collisions: string[];
  /** How many candidate positions were tried before one was accepted. */
  attempts: number;
}

const EPS = 1e-6;

export function emptyBounds(): Bounds {
  return { min: v3(), max: v3(), center: v3(), size: v3() };
}

/** World-space axis-aligned bounds of one object, including its modifier stack. */
export function objectBounds(object: SceneObject, scene: SceneObject[] = [object]): Bounds {
  const evaluated = evaluateMesh(object, scene.length ? scene : [object]);
  const world = transformMesh(evaluated, object);
  const bounds = meshBounds(world);
  return {
    min: { ...bounds.min },
    max: { ...bounds.max },
    center: { ...bounds.center },
    size: { ...bounds.size },
  };
}

/** Union bounds of several objects; null when nothing has geometry. */
export function boundsOfObjects(objects: SceneObject[], scene: SceneObject[] = objects): Bounds | null {
  let result: Bounds | null = null;
  for (const object of objects) {
    if (!object.mesh.vertices.length) continue;
    const box = objectBounds(object, scene);
    if (!result) {
      result = { min: { ...box.min }, max: { ...box.max }, center: { ...box.center }, size: { ...box.size } };
      continue;
    }
    result.min.x = Math.min(result.min.x, box.min.x);
    result.min.y = Math.min(result.min.y, box.min.y);
    result.min.z = Math.min(result.min.z, box.min.z);
    result.max.x = Math.max(result.max.x, box.max.x);
    result.max.y = Math.max(result.max.y, box.max.y);
    result.max.z = Math.max(result.max.z, box.max.z);
  }
  if (!result) return null;
  result.center = v3(
    (result.min.x + result.max.x) / 2,
    (result.min.y + result.max.y) / 2,
    (result.min.z + result.max.z) / 2,
  );
  result.size = v3(result.max.x - result.min.x, result.max.y - result.min.y, result.max.z - result.min.z);
  return result;
}

/**
 * True when the two boxes share volume. Touching faces are not an overlap:
 * a wall standing exactly on a slab is intended contact, not a collision.
 */
export function boundsOverlap(a: Bounds, b: Bounds, gapM = 0): boolean {
  const overlap = (minA: number, maxA: number, minB: number, maxB: number) =>
    Math.min(maxA, maxB) - Math.max(minA, minB) > EPS + gapM;
  return (
    overlap(a.min.x, a.max.x, b.min.x, b.max.x) &&
    overlap(a.min.y, a.max.y, b.min.y, b.max.y) &&
    overlap(a.min.z, a.max.z, b.min.z, b.max.z)
  );
}

/** Existing objects whose world bounds overlap the candidate box. */
export function collidingObjects(bounds: Bounds, scene: SceneObject[], gapM = 0): string[] {
  const hits: string[] = [];
  for (const object of scene) {
    if (!object.visible || !object.mesh.vertices.length) continue;
    // A helper cutter marks a void, not an obstacle: placing next to it is fine.
    if (object.role === 'helper') continue;
    if (boundsOverlap(bounds, objectBounds(object, scene), gapM)) hits.push(object.id);
  }
  return hits;
}

/** Translate a clone of every object; the source objects are not modified. */
export function translateObjects(objects: SceneObject[], delta: Vec3): SceneObject[] {
  return objects.map((object) => ({
    ...object,
    position: v3(object.position.x + delta.x, object.position.y + delta.y, object.position.z + delta.z),
    mesh: { vertices: object.mesh.vertices.map((vertex) => ({ ...vertex })), faces: object.mesh.faces.map((face) => [...face]) },
    modifiers: object.modifiers.map((modifier) => ({ ...modifier })),
  }));
}

/** Clone an assembly and rotate it about the assembly's own vertical centre. */
export function rotateObjectsAround(
  objects: SceneObject[],
  centre: Vec3,
  rotationYDeg: number,
): SceneObject[] {
  if (!rotationYDeg) return objects.map((object) => ({ ...object }));
  const radians = (rotationYDeg * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return objects.map((object) => {
    const dx = object.position.x - centre.x;
    const dy = object.position.y - centre.y;
    return {
      ...object,
      position: v3(centre.x + dx * cos - dy * sin, centre.y + dx * sin + dy * cos, object.position.z),
      rotation: v3(object.rotation.x, object.rotation.y + rotationYDeg, object.rotation.z),
    };
  });
}

/** Grid snap in the ground plane. */
export function snapToGrid(point: Vec3, gridSize: number): { point: Vec3; kind: SnapKind } {
  if (!(gridSize > 0)) return { point: { ...point }, kind: 'free' };
  const snapped = v3(
    Math.round(point.x / gridSize) * gridSize,
    Math.round(point.y / gridSize) * gridSize,
    point.z,
  );
  const moved = Math.hypot(snapped.x - point.x, snapped.y - point.y);
  return { point: snapped, kind: moved > 1e-9 ? 'grid' : 'free' };
}

/**
 * Assemble the ghost preview: all parts merged into one mesh whose bottom
 * centre sits at the local origin, so the preview tracks the cursor naturally.
 */
export function placementGhost(objects: SceneObject[], scene: SceneObject[] = objects): Mesh {
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  for (const object of objects) {
    const world = transformMesh(evaluateMesh(object, scene.length ? scene : objects), object);
    const offset = vertices.length;
    for (const vertex of world.vertices) vertices.push({ ...vertex });
    for (const face of world.faces) faces.push(face.map((index) => index + offset));
  }
  if (!vertices.length) return { vertices, faces };
  const bounds = meshBounds({ vertices, faces });
  const dx = bounds.center.x;
  const dy = bounds.center.y;
  const dz = bounds.min.z;
  return {
    vertices: vertices.map((vertex) => v3(vertex.x - dx, vertex.y - dy, vertex.z - dz)),
    faces,
  };
}

/** Bounds of the merged ghost mesh — used for collision warnings before commit. */
export function ghostBoundsAt(mesh: Mesh, position: Vec3): Bounds {
  const box = meshBounds(mesh);
  return {
    min: v3(box.min.x + position.x, box.min.y + position.y, box.min.z + position.z),
    max: v3(box.max.x + position.x, box.max.y + position.y, box.max.z + position.z),
    center: v3(box.center.x + position.x, box.center.y + position.y, box.center.z + position.z),
    size: box.size,
  };
}

/**
 * Place an assembly/template/primitive at `target`.
 *
 * The anchor is the bottom-centre of the assembly's actual world bounds, so an
 * L-shaped assembly and a cube both sit on the ground where the user clicked.
 * When the spot is occupied, candidates are stepped along +X (then +Y rows)
 * by the assembly width plus a gap, and the first free one is used. Nothing is
 * ever placed by object count.
 */
export function placeObjects(
  objects: SceneObject[],
  scene: SceneObject[],
  target: Vec3,
  options: PlacementOptions = {},
): PlacementResult {
  const { gridSize = 0, gapM = 0.15, avoidOverlap = true, planeZ = 0, rotationYDeg = 0, maxAttempts = 200 } = options;

  const initialBounds = boundsOfObjects(objects, objects);
  if (!initialBounds) {
    return { objects: translateObjects(objects, target), anchor: { ...target }, shifted: false, collisions: [], attempts: 1 };
  }

  const rotated = rotateObjectsAround(objects, initialBounds.center, rotationYDeg);
  let bounds = boundsOfObjects(rotated, rotated) ?? initialBounds;

  const snapped = snapToGrid(target, gridSize).point;
  let delta = v3(
    snapped.x - bounds.center.x,
    snapped.y - bounds.center.y,
    planeZ - bounds.min.z,
  );
  let placed = translateObjects(rotated, delta);
  let placedBounds = boundsOfObjects(placed, placed) ?? bounds;
  let collisions = avoidOverlap ? collidingObjects(placedBounds, scene, gapM) : [];
  let attempts = 1;
  let shifted = false;

  if (collisions.length && avoidOverlap) {
    const stepX = Math.max(0.2, placedBounds.size.x + gapM);
    const stepY = Math.max(0.2, placedBounds.size.y + gapM);
    const columns = 12;
    outer: for (let row = 0; row < Math.ceil(maxAttempts / columns); row += 1) {
      for (let column = 1; column <= columns; column += 1) {
        attempts += 1;
        if (attempts > maxAttempts) break outer;
        const candidateDelta = v3(delta.x + column * stepX, delta.y + row * stepY, delta.z);
        const candidate = translateObjects(rotated, candidateDelta);
        const candidateBounds = boundsOfObjects(candidate, candidate) ?? placedBounds;
        const candidateCollisions = collidingObjects(candidateBounds, scene, gapM);
        if (!candidateCollisions.length) {
          placed = candidate;
          placedBounds = candidateBounds;
          delta = candidateDelta;
          collisions = [];
          shifted = true;
          break outer;
        }
        // Keep the last candidate so the caller can still report what overlaps.
        placed = candidate;
        placedBounds = candidateBounds;
        collisions = candidateCollisions;
        delta = candidateDelta;
      }
    }
  }

  return {
    objects: placed,
    anchor: placedBounds.center,
    shifted,
    collisions,
    attempts,
  };
}

/**
 * A safe default point when the cursor position is unknown (keyboard/Enter).
 * Places the assembly to the right of the current scene, or at the origin when
 * the scene is empty — never on top of existing geometry.
 */
export function freeSpotFor(objects: SceneObject[], scene: SceneObject[], gapM = 0.5): Vec3 {
  const own = boundsOfObjects(objects, objects);
  if (!own) return v3(0, 0, 0);
  const existing = boundsOfObjects(scene, scene);
  // Empty scene: the cursor preview starts at the origin, not at whatever
  // arbitrary coordinates a template happened to be authored with.
  if (!existing || !scene.length) return v3(0, 0, 0);
  return v3(existing.max.x + gapM + own.size.x / 2, existing.min.y + own.size.y / 2, 0);
}

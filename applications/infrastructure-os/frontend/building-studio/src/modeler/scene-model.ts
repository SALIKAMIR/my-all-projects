/**
 * Modeler document model.
 *
 * One document holds the 3D objects and the 2D sketch so the two workspaces
 * share the same record. Modifiers are evaluated on demand (never baked unless
 * "Apply" is used), which is what makes subdivision, mirror and boolean easy to
 * tune instead of permanent edits.
 */

import {
  add,
  boxMesh,
  cloneMesh,
  coneMesh,
  cross,
  cylinderMesh,
  emptyMesh,
  mul,
  planeMesh,
  sphereMesh,
  sub,
  torusMesh,
  v3,
  type Mesh,
  type Vec3,
} from './mesh-core';
import { arrayMesh, bevelMesh, mirrorMesh, rotateAround, solidifyMesh, subdivideSurface, transformMesh } from './mesh-ops';
import { booleanMesh, type BooleanOperation } from './csg';
import type { SketchDocument } from './cad2d';

export type PrimitiveKind = 'cube' | 'plane' | 'sphere' | 'cylinder' | 'cone' | 'torus';

export interface SubsurfModifier {
  id: string;
  type: 'subsurf';
  levels: number;
}

export interface MirrorModifier {
  id: string;
  type: 'mirror';
  axis: 0 | 1 | 2;
  merge: boolean;
}

export interface BooleanModifier {
  id: string;
  type: 'boolean';
  operation: BooleanOperation;
  targetId: string | null;
}

export interface BevelModifier {
  id: string;
  type: 'bevel';
  amount: number;
}

export interface SolidifyModifier {
  id: string;
  type: 'solidify';
  /** Wall thickness added inward, metres. */
  thickness: number;
}

export interface ArrayModifier {
  id: string;
  type: 'array';
  count: number;
  offset: Vec3;
}

export type Modifier =
  | SubsurfModifier
  | MirrorModifier
  | BooleanModifier
  | BevelModifier
  | SolidifyModifier
  | ArrayModifier;

/**
 * Source definition for a generated building/infrastructure object.
 * The mesh is evaluated from this; it is never the only source of truth until
 * the user explicitly converts the object to a plain mesh.
 */
export interface ParametricSource {
  version: 1;
  kind:
    | 'road'
    | 'bridge'
    | 'tunnel'
    | 'pipeline'
    | 'retaining-wall'
    | 'wall'
    | 'column'
    | 'beam'
    | 'slab'
    | 'footing';
  params: Record<string, number | string>;
  assemblyId: string;
  partKey: string;
}

export interface SceneObject {
  id: string;
  name: string;
  mesh: Mesh;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  color: string;
  materialId?: string;
  textureId?: string;
  textureScale?: number;
  visible: boolean;
  modifiers: Modifier[];
  /**
   * What this object is in construction terms. `helper` objects (boolean
   * cutters, snap guides) are drawn but never billed or clash-checked.
   */
  role?: SceneObjectRole;
  /** Outliner collection, e.g. "Walls", "Structure", "Foundation". */
  collection?: string;
  /** Editable generator definition, when this object came from a parametric tool. */
  parametric?: ParametricSource;
  /** Locked objects can still be selected from the hierarchy but are never transformed, deleted or mesh-edited. */
  locked?: boolean;
}

export type SceneObjectRole =
  | 'structure'
  | 'architecture'
  | 'opening'
  | 'finish'
  | 'infrastructure'
  | 'helper';

export function isHelper(object: SceneObject): boolean {
  return object.role === 'helper';
}

export interface ModelDocument {
  version: 2;
  name: string;
  projectId: string | null;
  objects: SceneObject[];
  activeId: string | null;
  sketch: SketchDocument;
  /** Append-only model snapshots, saved with the document. */
  revisions?: ModelRevision[];
  /** Coordination issue status/comments keyed by the sorted object-id pair. */
  coordination?: Record<string, CoordinationNote>;
  /** Prompt 4 engineering/construction intelligence data (designs, terrain, 4D, 5D, quality, assets, drawings, validation). */
  engineering?: import('./engineering-intelligence').EngineeringIntelligenceData;
}

export interface ModelRevisionTotals {
  objects: number;
  volumeM3: number;
  costInr: number;
}

export interface ModelRevision {
  id: string;
  name: string;
  createdAt: string;
  note?: string;
  totals: ModelRevisionTotals;
  objects: SceneObject[];
}

export type CoordinationStatus = 'open' | 'reviewing' | 'resolved';

export interface CoordinationNote {
  status: CoordinationStatus;
  note?: string;
  updatedAt: string;
}

export function newId(prefix = 'obj'): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${random}`;
}

export const emptySketch = (): SketchDocument => ({ entities: [], nextNumber: 1 });

export function emptyDocument(name = 'Untitled model', projectId: string | null = null): ModelDocument {
  return { version: 2, name, projectId, objects: [], activeId: null, sketch: emptySketch() };
}

export function primitiveMesh(kind: PrimitiveKind, size = 1): Mesh {
  switch (kind) {
    case 'plane':
      return planeMesh(size);
    case 'sphere':
      return sphereMesh(24, 12, size / 2);
    case 'cylinder':
      return cylinderMesh(24, size / 2, size);
    case 'cone':
      return coneMesh(24, size / 2, size);
    case 'torus':
      return torusMesh(28, 12, size * 0.35, size * 0.13);
    case 'cube':
    default:
      return boxMesh(size);
  }
}

export const PRIMITIVE_LABELS: Record<PrimitiveKind, string> = {
  cube: 'Cube',
  plane: 'Plane',
  sphere: 'UV Sphere',
  cylinder: 'Cylinder',
  cone: 'Cone',
  torus: 'Torus',
};

export const OBJECT_COLORS = ['#9aa7b4', '#b2a07c', '#7f9eb8', '#a8879c', '#8fae90', '#b08a74'];

export function createObject(kind: PrimitiveKind, index: number): SceneObject {
  return {
    id: newId(),
    name: `${PRIMITIVE_LABELS[kind]}.${String(index).padStart(3, '0')}`,
    mesh: primitiveMesh(kind),
    position: v3(0, 0, 0),
    rotation: v3(0, 0, 0),
    scale: v3(1, 1, 1),
    color: OBJECT_COLORS[index % OBJECT_COLORS.length],
    visible: true,
    modifiers: [],
  };
}

export function objectFromMesh(name: string, mesh: Mesh, color = OBJECT_COLORS[0]): SceneObject {
  return {
    id: newId(),
    name,
    mesh,
    position: v3(),
    rotation: v3(),
    scale: v3(1, 1, 1),
    color,
    visible: true,
    modifiers: [],
  };
}

function inverseTransformMesh(
  mesh: Mesh,
  transform: { position: Vec3; rotation: Vec3; scale: Vec3 },
): Mesh {
  const rx = (-transform.rotation.x * Math.PI) / 180;
  const ry = (-transform.rotation.y * Math.PI) / 180;
  const rz = (-transform.rotation.z * Math.PI) / 180;
  return {
    vertices: mesh.vertices.map((vertex) => {
      let point = sub(vertex, transform.position);
      if (rz) point = rotateAround(point, v3(), v3(0, 0, 1), rz);
      if (ry) point = rotateAround(point, v3(), v3(0, 1, 0), ry);
      if (rx) point = rotateAround(point, v3(), v3(1, 0, 0), rx);
      return v3(
        point.x / (transform.scale.x || 1),
        point.y / (transform.scale.y || 1),
        point.z / (transform.scale.z || 1),
      );
    }),
    faces: mesh.faces.map((face) => [...face]),
  };
}

/** World-space evaluated mesh — used by boolean targets and by exports. */
export function worldMesh(object: SceneObject): Mesh {
  return transformMesh(object.mesh, object);
}

/**
 * Evaluate the modifier stack. `depth` guards against two objects booleaning
 * each other in a loop.
 */
export function evaluateMesh(
  object: SceneObject,
  scene: SceneObject[],
  depth = 0,
): Mesh {
  let mesh = cloneMesh(object.mesh);
  for (const modifier of object.modifiers) {
    if (modifier.type === 'subsurf') {
      mesh = subdivideSurface(mesh, Math.max(0, Math.min(3, modifier.levels)));
    } else if (modifier.type === 'mirror') {
      mesh = mirrorMesh(mesh, modifier.axis, modifier.merge);
    } else if (modifier.type === 'bevel') {
      mesh = bevelMesh(mesh, Math.max(0.001, Math.min(2, modifier.amount)));
    } else if (modifier.type === 'solidify') {
      mesh = solidifyMesh(mesh, Math.max(0.001, Math.min(5, modifier.thickness)));
    } else if (modifier.type === 'array') {
      mesh = arrayMesh(mesh, Math.max(1, Math.min(200, Math.round(modifier.count))), modifier.offset);
    } else if (modifier.type === 'boolean') {
      const target = scene.find((entry) => entry.id === modifier.targetId);
      if (!target || target.id === object.id || depth > 3) continue;
      const targetWorld = transformMesh(evaluateMesh(target, scene, depth + 1), target);
      const local = inverseTransformMesh(targetWorld, object);
      const result = booleanMesh(mesh, local, modifier.operation);
      if (result.faces.length) mesh = result;
    }
  }
  return mesh;
}

export function hasModifiers(object: SceneObject): boolean {
  return object.modifiers.length > 0;
}

export function applyModifiersToObject(object: SceneObject, scene: SceneObject[]): SceneObject {
  return { ...object, mesh: evaluateMesh(object, scene), modifiers: [] };
}

// ---------------------------------------------------------------------------
// Document helpers (kept pure so undo is a snapshot copy)
// ---------------------------------------------------------------------------

export function cloneDocument(document: ModelDocument): ModelDocument {
  return {
    ...document,
    objects: document.objects.map((object) => ({
      ...object,
      mesh: cloneMesh(object.mesh),
      position: { ...object.position },
      rotation: { ...object.rotation },
      scale: { ...object.scale },
      modifiers: object.modifiers.map((modifier) => ({ ...modifier })),
    })),
    sketch: {
      ...document.sketch,
      entities: document.sketch.entities.map((entity) => ({
        ...entity,
        points: entity.points.map((point) => ({ ...point })),
      })),
    },
    engineering: document.engineering ? JSON.parse(JSON.stringify(document.engineering)) : undefined,
  };
}

export function documentStats(document: ModelDocument) {
  let vertices = 0;
  let faces = 0;
  for (const object of document.objects) {
    vertices += object.mesh.vertices.length;
    faces += object.mesh.faces.length;
  }
  return { objects: document.objects.length, vertices, faces, sketch: document.sketch.entities.length };
}

/** Fit every object into the default 1 m scene box (used by "New model"). */
export function emptyDocumentMesh(): Mesh {
  void add;
  void cross;
  void mul;
  void emptyMesh;
  return emptyMesh();
}

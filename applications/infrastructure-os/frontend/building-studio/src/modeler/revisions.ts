/**
 * Model revisions for the shared modeler document.
 *
 * A revision is an immutable, JSON-safe copy of the scene object set plus the
 * measured totals at capture time. It is stored inside ModelDocument.revisions,
 * so the existing studio-model persistence (and draft autosave) carries it
 * without a second save system. Snapshots only need to be captured explicitly;
 * undo/redo never writes revisions.
 */

import type { ModelRevision, ModelRevisionTotals, SceneObject } from './scene-model';

export interface ObjectChange {
  id: string;
  name: string;
  fields: string[];
}

export interface RevisionDiff {
  added: { id: string; name: string }[];
  removed: { id: string; name: string }[];
  modified: ObjectChange[];
  volumeDeltaM3: number;
  costDeltaInr: number;
}

function cloneObjects(objects: SceneObject[]): SceneObject[] {
  return JSON.parse(JSON.stringify(objects)) as SceneObject[];
}

export function createRevision(
  name: string,
  objects: SceneObject[],
  totals: ModelRevisionTotals,
  id: string,
  createdAt = new Date().toISOString(),
  note?: string,
): ModelRevision {
  return {
    id,
    name: name.trim() || 'Untitled revision',
    createdAt,
    note,
    totals,
    objects: cloneObjects(objects),
  };
}

function signature(object: SceneObject): string {
  const { mesh, position, rotation, scale } = object;
  return JSON.stringify({
    mesh: {
      vertices: mesh.vertices.length,
      faces: mesh.faces.length,
      // Sample vertices so a shape change is detected without a full O(V) JSON
      // comparison on every object in the scene.
      sample: mesh.vertices.slice(0, 24).map((v) => [round(v.x), round(v.y), round(v.z)]),
    },
    position: [round(position.x), round(position.y), round(position.z)],
    rotation: [round(rotation.x), round(rotation.y), round(rotation.z)],
    scale: [round(scale.x), round(scale.y), round(scale.z)],
    materialId: object.materialId ?? null,
    parametric: object.parametric ? { ...object.parametric.params, kind: object.parametric.kind } : null,
    modifiers: object.modifiers,
    visible: object.visible,
    locked: Boolean(object.locked),
    name: object.name,
    role: object.role ?? null,
    collection: object.collection ?? null,
  });
}

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export function diffRevisions(
  base: { objects: SceneObject[]; totals: ModelRevisionTotals },
  current: { objects: SceneObject[]; totals: ModelRevisionTotals },
): RevisionDiff {
  const baseById = new Map(base.objects.map((object) => [object.id, object]));
  const currentById = new Map(current.objects.map((object) => [object.id, object]));
  const added: { id: string; name: string }[] = [];
  const removed: { id: string; name: string }[] = [];
  const modified: ObjectChange[] = [];

  for (const object of current.objects) {
    if (!baseById.has(object.id)) added.push({ id: object.id, name: object.name });
  }
  for (const object of base.objects) {
    if (!currentById.has(object.id)) {
      removed.push({ id: object.id, name: object.name });
    }
  }
  for (const object of current.objects) {
    if (!baseById.has(object.id)) continue;
    const previous = baseById.get(object.id)!;
    if (signature(previous) === signature(object)) continue;
    modified.push({
      id: object.id,
      name: object.name,
      fields: changedFields(previous, object),
    });
  }

  return {
    added,
    removed,
    modified,
    volumeDeltaM3: current.totals.volumeM3 - base.totals.volumeM3,
    costDeltaInr: current.totals.costInr - base.totals.costInr,
  };
}

function changedFields(a: SceneObject, b: SceneObject): string[] {
  const fields: string[] = [];
  if (a.name !== b.name) fields.push('name');
  if (JSON.stringify(a.position) !== JSON.stringify(b.position)) fields.push('position');
  if (JSON.stringify(a.rotation) !== JSON.stringify(b.rotation)) fields.push('rotation');
  if (JSON.stringify(a.scale) !== JSON.stringify(b.scale)) fields.push('scale');
  if (a.materialId !== b.materialId) fields.push('material');
  if (JSON.stringify(a.modifiers) !== JSON.stringify(b.modifiers)) fields.push('modifiers');
  if (JSON.stringify(a.parametric?.params) !== JSON.stringify(b.parametric?.params)) fields.push('parameters');
  if (JSON.stringify(a.mesh.vertices) !== JSON.stringify(b.mesh.vertices) || JSON.stringify(a.mesh.faces) !== JSON.stringify(b.mesh.faces)) {
    fields.push('geometry');
  }
  if (a.visible !== b.visible) fields.push('visibility');
  if (Boolean(a.locked) !== Boolean(b.locked)) fields.push('lock');
  if ((a.collection ?? '') !== (b.collection ?? '')) fields.push('collection');
  return fields.length ? fields : ['properties'];
}

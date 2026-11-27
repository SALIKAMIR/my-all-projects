/**
 * Selection operations shared by the viewport, outliner, inspector and the
 * command palette. Pure functions over the same SceneObject[] the document
 * already uses — no second selection store.
 */

import type { SceneObject } from './scene-model';

export function selectableIds(objects: SceneObject[], includeHidden = false): string[] {
  return objects.filter((object) => (includeHidden || object.visible)).map((object) => object.id);
}

export function invertSelection(
  objects: SceneObject[],
  selected: string[],
  includeHidden = false,
): string[] {
  const chosen = new Set(selected);
  return selectableIds(objects, includeHidden).filter((id) => !chosen.has(id));
}

export function selectByRole(objects: SceneObject[], role: SceneObject['role']): string[] {
  return objects
    .filter((object) => object.visible && object.role === role)
    .map((object) => object.id);
}

export function selectByCollection(objects: SceneObject[], collection: string): string[] {
  return objects
    .filter((object) => object.visible && (object.collection ?? 'Objects') === collection)
    .map((object) => object.id);
}

/**
 * "Select similar" compares the properties a user actually recognises as the
 * same kind of part: parametric generator kind, construction role, collection
 * and material. Nothing is matched on geometry alone.
 */
export function selectSimilar(objects: SceneObject[], reference: SceneObject): string[] {
  const kind = reference.parametric?.kind;
  return objects
    .filter((object) => {
      if (!object.visible || object.id === reference.id) return false;
      if (kind) return object.parametric?.kind === kind;
      return (
        object.role === reference.role &&
        (object.collection ?? 'Objects') === (reference.collection ?? 'Objects') &&
        object.materialId === reference.materialId
      );
    })
    .map((object) => object.id);
}

/** Select linked parts: every object that shares the reference's assembly/component source. */
export function selectLinked(objects: SceneObject[], selectedIds: string[]): string[] {
  const assemblies = new Set(
    objects
      .filter((object) => selectedIds.includes(object.id) && object.parametric)
      .map((object) => object.parametric!.assemblyId),
  );
  if (!assemblies.size) return selectedIds;
  return objects
    .filter((object) => object.visible && object.parametric && assemblies.has(object.parametric.assemblyId))
    .map((object) => object.id);
}

export interface ObjectFilters {
  search?: string;
  role?: SceneObject['role'] | 'all';
  collection?: string | 'all';
  visibleOnly?: boolean;
}

export function filterObjects(objects: SceneObject[], filters: ObjectFilters): SceneObject[] {
  const search = filters.search?.trim().toLowerCase() ?? '';
  return objects.filter((object) => {
    if (filters.visibleOnly && !object.visible) return false;
    if (filters.role && filters.role !== 'all' && object.role !== filters.role) return false;
    if (filters.collection && filters.collection !== 'all' && (object.collection ?? 'Objects') !== filters.collection) {
      return false;
    }
    if (search && !object.name.toLowerCase().includes(search)) return false;
    return true;
  });
}

export function collectionNames(objects: SceneObject[]): string[] {
  return [...new Set(objects.map((object) => object.collection ?? 'Objects'))].sort((a, b) => a.localeCompare(b));
}

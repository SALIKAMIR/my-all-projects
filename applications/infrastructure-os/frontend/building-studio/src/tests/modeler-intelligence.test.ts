import { describe, expect, it } from 'vitest';
import { boxMesh, v3 } from '../modeler/mesh-core';
import type { ModelDocument, SceneObject } from '../modeler/scene-model';
import {
  filterObjects,
  invertSelection,
  selectByCollection,
  selectByRole,
  selectLinked,
  selectSimilar,
} from '../modeler/selection';
import { coordinationKey, detectCoordination } from '../modeler/coordination';
import { createRevision, diffRevisions } from '../modeler/revisions';

function object(partial: Partial<SceneObject> & { id: string; name: string }): SceneObject {
  return {
    mesh: boxMesh(1),
    position: v3(),
    rotation: v3(),
    scale: v3(1, 1, 1),
    color: '#888888',
    visible: true,
    modifiers: [],
    ...partial,
  };
}

const road = object({
  id: 'road-1',
  name: 'Road layer',
  role: 'infrastructure',
  collection: 'Roads',
  parametric: { version: 1, kind: 'road', params: { widthM: 7 }, assemblyId: 'asm-road', partKey: 'wearing' },
});
const road2 = object({
  id: 'road-2',
  name: 'Road binder',
  role: 'infrastructure',
  collection: 'Roads',
  parametric: { version: 1, kind: 'road', params: { widthM: 7 }, assemblyId: 'asm-road', partKey: 'binder' },
});
const column = object({ id: 'col-1', name: 'Column', role: 'structure', collection: 'Structure' });
const hidden = object({ id: 'hidden-1', name: 'Hidden wall', role: 'architecture', visible: false });

describe('selection tools', () => {
  it('inverts only over visible objects by default', () => {
    expect(invertSelection([road, road2, column, hidden], ['road-1'])).toEqual(['road-2', 'col-1']);
    expect(invertSelection([road, road2, column, hidden], [], true)).toContain('hidden-1');
  });

  it('selects by role and collection', () => {
    expect(selectByRole([road, road2, column], 'structure')).toEqual(['col-1']);
    expect(selectByCollection([road, road2, column], 'Roads')).toEqual(['road-1', 'road-2']);
  });

  it('selects similar parametric parts rather than a whole assembly', () => {
    const otherRoad = object({
      id: 'road-3',
      name: 'Another road',
      role: 'infrastructure',
      parametric: { version: 1, kind: 'road', params: {}, assemblyId: 'asm-other', partKey: 'wearing' },
    });
    expect(selectSimilar([road, road2, otherRoad, column], road)).toEqual(['road-2', 'road-3']);
  });

  it('selects every part linked to the same assembly', () => {
    expect(selectLinked([road, road2, column], ['road-1'])).toEqual(['road-1', 'road-2']);
    expect(selectLinked([column], ['col-1'])).toEqual(['col-1']);
  });

  it('filters the outliner by search, role and collection', () => {
    expect(filterObjects([road, road2, column, hidden], { search: 'binder' }).map((o) => o.id)).toEqual(['road-2']);
    expect(filterObjects([road, road2, column, hidden], { role: 'structure' }).map((o) => o.id)).toEqual(['col-1']);
    expect(filterObjects([road, road2, column, hidden], { visibleOnly: true, search: 'hidden' })).toEqual([]);
  });
});

describe('coordination', () => {
  it('detects a real mesh intersection and reports the method', () => {
    const a = object({ id: 'a', name: 'Pipe A', position: v3(0, 0, 0) });
    const b = object({ id: 'b', name: 'Beam B', position: v3(0.5, 0, 0) });
    const report = detectCoordination([a, b]);
    expect(report.issues).toHaveLength(1);
    expect(report.issues[0]).toMatchObject({ kind: 'intersection', method: 'mesh', key: coordinationKey('a', 'b') });
  });

  it('does not call separated or just-touching solids a clash', () => {
    const a = object({ id: 'a', name: 'A', position: v3(0, 0, 0) });
    const apart = object({ id: 'b', name: 'B', position: v3(5, 0, 0) });
    expect(detectCoordination([a, apart]).issues).toHaveLength(0);

    const touching = object({ id: 'c', name: 'C', position: v3(1, 0, 0) });
    expect(detectCoordination([a, touching]).issues).toHaveLength(0);
  });

  it('reports clearance separately from intersection', () => {
    const a = object({ id: 'a', name: 'A', position: v3(0, 0, 0) });
    const near = object({ id: 'b', name: 'B', position: v3(1.2, 0, 0) });
    const report = detectCoordination([a, near], { clearanceM: 0.3 });
    expect(report.issues).toHaveLength(1);
    expect(report.issues[0].kind).toBe('clearance');
    expect(report.issues[0].measureM).toBeCloseTo(0.2, 6);
  });

  it('skips helpers and parts that belong to the same assembly', () => {
    const helper = object({ id: 'h', name: 'Cutter', role: 'helper', position: v3(0.2, 0, 0) });
    expect(detectCoordination([object({ id: 'a', name: 'A' }), helper]).issues).toHaveLength(0);

    const partA = object({
      id: 'pa',
      name: 'Pier',
      parametric: { version: 1, kind: 'bridge', params: {}, assemblyId: 'asm-bridge', partKey: 'pier' },
    });
    const partB = object({
      id: 'pb',
      name: 'Bearing',
      position: v3(0.2, 0, 0),
      parametric: { version: 1, kind: 'bridge', params: {}, assemblyId: 'asm-bridge', partKey: 'bearing' },
    });
    const skipped = detectCoordination([partA, partB]);
    expect(skipped.issues).toHaveLength(0);
    expect(skipped.skippedAssemblyInternals).toBe(1);
    expect(detectCoordination([partA, partB], { includeAssemblyInternals: true }).issues).toHaveLength(1);
  });

  it('ignores hidden objects', () => {
    const a = object({ id: 'a', name: 'A' });
    const b = object({ id: 'b', name: 'B', position: v3(0.3, 0, 0), visible: false });
    expect(detectCoordination([a, b]).issues).toHaveLength(0);
  });
});

describe('model revisions', () => {
  function totals(objects: number, volumeM3: number, costInr: number) {
    return { objects, volumeM3, costInr };
  }

  it('captures an immutable snapshot and detects add/remove/modify', () => {
    const base = createRevision('R0', [road, column], totals(2, 10, 1000), 'rev-1', '2026-01-01T00:00:00.000Z');
    const currentObjects = [
      { ...road, position: v3(2, 0, 0), parametric: { ...road.parametric!, params: { widthM: 12 } } },
      road2,
    ];
    const diff = diffRevisions(
      { objects: base.objects, totals: base.totals },
      { objects: currentObjects, totals: totals(2, 14, 1400) },
    );
    expect(diff.added.map((entry) => entry.id)).toEqual(['road-2']);
    expect(diff.removed.map((entry) => entry.id)).toEqual(['col-1']);
    expect(diff.modified.map((entry) => entry.id)).toEqual(['road-1']);
    expect(diff.modified[0].fields).toEqual(expect.arrayContaining(['position', 'parameters']));
    expect(diff.volumeDeltaM3).toBe(4);
    expect(diff.costDeltaInr).toBe(400);

    // Mutating the live scene must not rewrite the stored snapshot.
    road.position.x = 99;
    expect(base.objects[0].position.x).toBe(0);
  });

  it('round-trips revisions and coordination notes through JSON', () => {
    const doc: ModelDocument = {
      version: 2,
      name: 'Model',
      projectId: null,
      objects: [road, road2],
      activeId: road.id,
      sketch: { entities: [], nextNumber: 1 },
      revisions: [createRevision('R0', [road], totals(1, 1, 100), 'rev-1', '2026-01-01T00:00:00.000Z')],
      coordination: { [coordinationKey('a', 'b')]: { status: 'reviewing', note: 'Check duct', updatedAt: '2026-01-01T00:00:00.000Z' } },
    };
    const restored = JSON.parse(JSON.stringify(doc)) as ModelDocument;
    expect(restored.revisions?.[0].objects).toHaveLength(1);
    expect(restored.revisions?.[0].totals.costInr).toBe(100);
    expect(restored.coordination?.[coordinationKey('a', 'b')].status).toBe('reviewing');
  });
});

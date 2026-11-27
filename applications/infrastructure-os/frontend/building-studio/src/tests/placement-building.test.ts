import { describe, expect, it } from 'vitest';
import { measureVolume, transformedMesh } from '../core/measure';
import { boxMesh, v3 } from '../modeler/mesh-core';
import { createObject, type SceneObject } from '../modeler/scene-model';
import {
  boundsOfObjects,
  collidingObjects,
  ghostBoundsAt,
  placeObjects,
  placementGhost,
  snapToGrid,
} from '../modeler/placement';
import {
  buildBeam,
  buildColumn,
  buildFooting,
  buildSlab,
  buildWall,
} from '../modeler/building-elements';
import { estimateBom } from '../modeler/materials';
import { changedPrices, sanitizePriceOverrides } from '../modeler/materials-store';
import { transformedBounds, projectMeshToSketchLines } from '../modeler/cad2d';

function cubeAt(position = v3()) {
  const object = createObject('cube', 0);
  object.position = position;
  object.materialId = 'concrete_m25';
  return object;
}

function volumeOf(object: SceneObject): number {
  return measureVolume(transformedMesh(object.mesh, object)).volumeM3;
}

describe('placement engine', () => {
  it('sits primitives on the ground at the requested point', () => {
    const result = placeObjects([cubeAt()], [], v3(2.3, -1.1, 0), { gridSize: 0 });
    expect(result.shifted).toBe(false);
    expect(result.objects[0].position.z).toBeCloseTo(0.5, 6);
    const bounds = boundsOfObjects(result.objects, result.objects)!;
    expect(bounds.min.z).toBeCloseTo(0, 6);
    expect(bounds.center.x).toBeCloseTo(2.3, 6);
    expect(bounds.center.y).toBeCloseTo(-1.1, 6);
  });

  it('never stacks a second insertion on the first one', () => {
    const first = placeObjects([cubeAt()], [], v3(0, 0, 0));
    const second = placeObjects([cubeAt()], first.objects, v3(0, 0, 0), { gapM: 0.15 });
    expect(second.shifted).toBe(true);
    expect(second.collisions).toHaveLength(0);
    const a = boundsOfObjects(first.objects, first.objects)!;
    const b = boundsOfObjects(second.objects, second.objects)!;
    const overlapX = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
    expect(overlapX).toBeLessThanOrEqual(0);
  });

  it('keeps the relative layout of an assembly while translating it', () => {
    const left = cubeAt(v3(-2, 0, 0));
    const right = cubeAt(v3(2, 0, 0));
    const result = placeObjects([left, right], [], v3(10, 5, 0), { avoidOverlap: false });
    const dx = result.objects[1].position.x - result.objects[0].position.x;
    expect(dx).toBeCloseTo(4, 6);
    expect(result.objects[0].position.x).toBeLessThan(result.objects[1].position.x);
  });

  it('snaps to the grid and reports the step', () => {
    const snap = snapToGrid(v3(1.13, -0.62, 0), 0.25);
    expect(snap.point.x).toBeCloseTo(1.25, 6);
    expect(snap.point.y).toBeCloseTo(-0.5, 6);
    expect(snap.kind).toBe('grid');
    expect(snapToGrid(v3(1, 1, 0), 0).kind).toBe('free');
  });

  it('reports a collision for the ghost preview', () => {
    const wall = buildWall({ lengthM: 4, heightM: 3, thicknessM: 0.23, materialId: 'brick_class_a' }).objects;
    const ghost = placementGhost(wall, wall);
    const blocked = collidingObjects(ghostBoundsAt(ghost, v3(0, 0, 0)), wall, 0);
    expect(blocked.length).toBeGreaterThan(0);
  });
});

describe('building elements', () => {
  it('cuts a door out of the wall instead of adding a billed cutter', () => {
    const built = buildWall({
      lengthM: 4,
      heightM: 3,
      thicknessM: 0.23,
      materialId: 'brick_class_a',
      openings: [{ startM: 1.5, widthM: 1, heightM: 2.1, sillM: 0, kind: 'door' }],
    });
    const wall = built.objects[0];
    const expected = (4 * 3 - 1 * 2.1) * 0.23;
    expect(volumeOf(wall)).toBeCloseTo(expected, 6);
    expect(built.summary.openingAreaM2).toBeCloseTo(2.1, 6);
    // Door leaf is a real, scheduled object in the hole.
    expect(built.objects).toHaveLength(2);
    expect(built.objects[1].name).toMatch(/Door/);
    expect(built.objects.some((object) => object.role === 'helper')).toBe(false);
  });

  it('builds a window sill and header that conserve the wall volume', () => {
    const built = buildWall({
      lengthM: 5,
      heightM: 3,
      thicknessM: 0.2,
      materialId: 'aac_block',
      openings: [{ startM: 1, widthM: 1.2, heightM: 1.2, sillM: 0.9, kind: 'window' }],
    });
    expect(volumeOf(built.objects[0])).toBeCloseTo((5 * 3 - 1.2 * 1.2) * 0.2, 6);
  });

  it('measures a circular column from its real section', () => {
    const built = buildColumn({ shape: 'circular', widthM: 0.3, depthM: 0.3, heightM: 3.2, materialId: 'concrete_m25' });
    expect(built.summary.volumeM3).toBeCloseTo(Math.PI * 0.15 * 0.15 * 3.2, 2);
  });

  it('stacks a footing starter on the pad without overlap', () => {
    const built = buildFooting({
      lengthM: 1.5,
      widthM: 1.5,
      depthM: 0.3,
      columnWidthM: 0.3,
      columnDepthM: 0.3,
      starterHeightM: 0.6,
      materialId: 'concrete_m20',
    });
    expect(built.objects).toHaveLength(2);
    expect(built.summary.volumeM3).toBeCloseTo(1.5 * 1.5 * 0.3 + 0.3 * 0.3 * 0.6, 6);
    expect(built.objects[1].position.z).toBeCloseTo(0.3 + 0.6 / 2, 6);
  });

  it('builds beams and slabs from their section and thickness', () => {
    const beam = buildBeam({ lengthM: 4, widthM: 0.23, depthM: 0.45, materialId: 'concrete_m25' });
    expect(beam.summary.volumeM3).toBeCloseTo(4 * 0.23 * 0.45, 6);
    const slab = buildSlab({ lengthM: 4, widthM: 4, thicknessM: 0.15, materialId: 'concrete_m20' });
    expect(slab.summary.volumeM3).toBeCloseTo(4 * 4 * 0.15, 6);
  });
});

describe('material integrity and persistence', () => {
  it('reports an unassigned material instead of pricing it as M25', () => {
    const object = createObject('cube', 0);
    object.position = v3(0, 0, 0.5);
    object.materialId = undefined;
    const bom = estimateBom([object]);
    expect(bom.missingMaterialObjects).toBe(1);
    expect(bom.lines[0].isMissingMaterial).toBe(true);
    expect(bom.lines[0].measurement).toBe('unavailable');
    expect(bom.lines[0].costInr).toBe(0);
    expect(bom.totalCostInr).toBe(0);
    expect(bom.lines[0].notes.join(' ')).toMatch(/No catalogue material/);
  });

  it('excludes helper cutters from the bill', () => {
    const cutter = createObject('cube', 1);
    cutter.role = 'helper';
    cutter.materialId = 'concrete_m25';
    cutter.position = v3(0, 0, 0.5);
    const bom = estimateBom([cutter]);
    expect(bom.helperObjects).toBe(1);
    expect(bom.lines).toHaveLength(0);
    expect(bom.totalCostInr).toBe(0);
  });

  it('uses edited rates from the override map', () => {
    const object = cubeAt(v3(0, 0, 0.5));
    const base = estimateBom([object]);
    const edited = estimateBom([object], { concrete_m25: 10000 });
    expect(edited.totalCostInr).toBeGreaterThan(base.totalCostInr);
    expect(edited.totalCostInr).toBeCloseTo(edited.lines[0].quantity * 10000, 4);
  });

  it('sanitises stored rates', () => {
    const cleaned = sanitizePriceOverrides({
      concrete_m25: 7100,
      unknown_material: 5,
      brick_class_a: -3,
      cement_opc53: 'not a number',
    });
    expect(cleaned).toEqual({ concrete_m25: 7100 });
    expect(changedPrices({ concrete_m25: 7100, concrete_m20: 6200 })).toEqual({ concrete_m25: 7100 });
  });
});

describe('2D projection follows the real transform', () => {
  it('accounts for a Z rotation in transformed bounds', () => {
    const box = boxMesh(1);
    const straight = transformedBounds(box, { position: v3(), rotation: v3(), scale: v3(1, 1, 1) });
    const rotated = transformedBounds(box, { position: v3(), rotation: v3(0, 0, 45), scale: v3(1, 1, 1) });
    expect(straight.width).toBeCloseTo(1, 6);
    expect(rotated.width).toBeCloseTo(Math.SQRT2, 4);
    expect(rotated.depth).toBeCloseTo(Math.SQRT2, 4);
  });

  it('projects a Z-rotated outline with rotated coordinates', () => {
    const box = boxMesh(2);
    const lines = projectMeshToSketchLines(box, { position: v3(), rotation: v3(0, 0, 90), scale: v3(1, 1, 1) });
    expect(lines.length).toBeGreaterThan(0);
    // A 2 m square rotated 90° still spans 2 m, but the extreme points swap.
    const xs = lines[0].map((point) => point.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(2000, 0);
  });
});

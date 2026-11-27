import { describe, expect, it } from 'vitest';
import { boxMesh, cylinderMesh, meshArea, meshVolume, planeMesh, sphereMesh, v3 } from '../modeler/mesh-core';
import { analytic, auditEdges, measureSurface, measureVolume, transformedMesh } from '../core/measure';
import {
  earthworkVolume,
  masonryQuantity,
  paintQuantity,
  rccQuantity,
  roadLayerQuantity,
  tileQuantity,
} from '../core/construction';
import { estimateBom } from '../modeler/materials';
import type { SceneObject } from '../modeler/scene-model';

function object(mesh: SceneObject['mesh'], overrides: Partial<SceneObject> = {}): SceneObject {
  return {
    id: 'obj-1',
    name: 'Test part',
    mesh,
    position: v3(),
    rotation: v3(),
    scale: v3(1, 1, 1),
    color: '#ffffff',
    visible: true,
    modifiers: [],
    ...overrides,
  };
}

describe('mesh measurement kernel', () => {
  it('measures a unit cube exactly', () => {
    expect(meshVolume(boxMesh(1))).toBeCloseTo(1, 9);
    expect(meshArea(boxMesh(1))).toBeCloseTo(6, 9);
  });

  it('applies non-uniform scale before measuring instead of multiplying afterwards', () => {
    // A 4 m × 0.25 m × 1 m box: 2(4·0.25 + 0.25·1 + 4·1) = 10.5 m².
    const stretched = transformedMesh(boxMesh(1), { scale: v3(4, 0.25, 1) });
    const reference = analytic.box(4, 0.25, 1);
    expect(measureSurface(stretched).areaM2).toBeCloseTo(reference.surfaceAreaM2, 9);
    expect(measureVolume(stretched).volumeM3).toBeCloseTo(reference.volumeM3, 9);
    // The retired cube-equivalent estimate would have said 6·1^(2/3) = 6 m².
    expect(measureSurface(stretched).areaM2).not.toBeCloseTo(6, 3);
  });

  it('agrees with analytic cylinder and sphere values within the polygon tolerance', () => {
    const cylinder = transformedMesh(cylinderMesh(96, 0.5, 2));
    const cylinderRef = analytic.cylinder(0.5, 2);
    // A 96-gon is inscribed in the circle, so its area is marginally smaller.
    expect(measureVolume(cylinder).volumeM3 / cylinderRef.volumeM3).toBeCloseTo(1, 2);
    expect(measureSurface(cylinder).areaM2 / cylinderRef.surfaceAreaM2).toBeCloseTo(1, 2);

    const sphere = transformedMesh(sphereMesh(64, 32, 0.5));
    const sphereRef = analytic.sphere(0.5);
    expect(measureVolume(sphere).volumeM3 / sphereRef.volumeM3).toBeCloseTo(1, 2);
    expect(measureSurface(sphere).areaM2 / sphereRef.surfaceAreaM2).toBeCloseTo(1, 2);
  });

  it('refuses to report a volume for an open surface and names the open edges', () => {
    const plane = planeMesh(1);
    const report = measureVolume(plane);
    expect(report.status).toBe('unavailable');
    expect(report.closed).toBe(false);
    expect(report.boundaryEdges).toBe(4);
    expect(report.issues.map((issue) => issue.code)).toContain('not-closed');
    // It still has a real, measurable surface area.
    expect(measureSurface(plane).areaM2).toBeCloseTo(1, 9);
  });

  it('detects a face that is wound the wrong way', () => {
    const box = boxMesh(1);
    const flipped = { vertices: box.vertices, faces: box.faces.map((face, index) => (index === 0 ? [...face].reverse() : face)) };
    expect(auditEdges(flipped).misorientedEdges).toBeGreaterThan(0);
    expect(measureVolume(flipped).issues.map((issue) => issue.code)).toContain('inconsistent-orientation');
  });

  it('detects non-manifold edges', () => {
    const box = boxMesh(1);
    const doubled = { vertices: box.vertices, faces: [...box.faces, ...box.faces.map((face) => [...face])] };
    expect(auditEdges(doubled).nonManifoldEdges).toBeGreaterThan(0);
  });
});

describe('bill of materials uses measured geometry', () => {
  it('bills a distorted box by its true surface area, not 6·V^(2/3)', () => {
    // 10 m² of vitrified tile material is sold per sq ft.
    const part = object(boxMesh(1), {
      scale: v3(4, 0.25, 1),
      materialId: 'tiles_vitrified',
    });
    const bom = estimateBom([part]);
    const line = bom.lines[0];
    expect(line.surfaceAreaM2).toBeCloseTo(10.5, 9);
    expect(line.basis).toBe('area');
    expect(line.quantity).toBeCloseTo(10.5 * 10.7639104, 6);
    expect(line.measurement).toBe('calculated');
  });

  it('multiplies volume by the evaluated mirror modifier instead of a hard-coded doubling rule', () => {
    const part = object(boxMesh(1), {
      materialId: 'concrete_m25',
      modifiers: [{ id: 'm1', type: 'mirror', axis: 0, merge: false }],
    });
    const bom = estimateBom([part], undefined, [part]);
    // A mirrored cube is two cubes: 2 m³ of concrete.
    expect(bom.lines[0].volumeM3).toBeCloseTo(2, 6);
  });

  it('reports an unmeasurable solid as unavailable with a reason instead of a number', () => {
    const part = object(planeMesh(1), { materialId: 'concrete_m25' });
    const bom = estimateBom([part]);
    const line = bom.lines[0];
    expect(line.measurement).not.toBe('calculated');
    expect(line.quantity).toBe(0);
    expect(line.costInr).toBe(0);
    expect(line.notes.join(' ')).toMatch(/boundary edge|does not bound|open/i);
    expect(bom.unmeasuredObjects).toBe(1);
  });

  it('totals only lines that were actually measurable', () => {
    const solid = object(boxMesh(1), { id: 'a', materialId: 'concrete_m25' });
    const open = object(planeMesh(1), { id: 'b', materialId: 'concrete_m25' });
    const bom = estimateBom([solid, open]);
    expect(bom.totalVolumeM3).toBeCloseTo(1, 9);
    // The cube contributes 6 m² and the open plane still contributes its real 1 m².
    expect(bom.totalSurfaceAreaM2).toBeCloseTo(7, 9);
  });
});

describe('construction quantity rules', () => {
  it('computes RCC concrete, steel and formwork with wastage', () => {
    const result = rccQuantity({
      concreteVolumeM3: 10,
      concreteGrade: 'M25',
      steelKgPerM3: 100,
      formworkAreaM2: 52,
      wastagePercent: 5,
    });
    expect(result.status).toBe('calculated');
    expect(result.details.find((d) => d.label.startsWith('Concrete (net)'))!.value).toBeCloseTo(10, 9);
    expect(result.details.find((d) => d.label.startsWith('Concrete (incl'))!.value).toBeCloseTo(10.5, 9);
    expect(result.details.find((d) => d.label === 'Reinforcement steel')!.value).toBeCloseTo(1000, 9);
    expect(result.details.find((d) => d.label === 'Formwork contact area')!.value).toBeCloseTo(52, 9);
  });

  it('omits reinforcement rather than inventing a ratio', () => {
    const result = rccQuantity({ concreteVolumeM3: 4 });
    expect(result.status).toBe('calculated');
    expect(result.details.find((d) => d.label === 'Reinforcement steel')!.value).toBe(0);
    expect(result.warnings.join(' ')).toMatch(/reinforcement ratio/i);
  });

  it('counts modular bricks against a 10 mm joint module', () => {
    // 190 × 90 × 90 brick with 10 mm joints → 200 × 100 × 100 = 0.002 m³ → 500/m³.
    const result = masonryQuantity({
      wallAreaM2: 1,
      thicknessM: 0.1,
      brick: { lengthMm: 190, widthMm: 90, heightMm: 90 },
      jointM: 0.01,
      wastagePercent: 0,
    });
    expect(result.status).toBe('calculated');
    expect(result.bricksPerM3).toBeCloseTo(500, 6);
    expect(result.brickCount).toBe(50);
    expect(result.details.find((d) => d.label === 'Wall volume')!.value).toBeCloseTo(0.1, 9);
    expect(result.details.find((d) => d.label === 'Mortar (wet)')!.value).toBeCloseTo(0.1 - 50 * 0.001539, 6);
  });

  it('rejects a brick with no thickness instead of returning a number', () => {
    const result = masonryQuantity({
      wallAreaM2: 10,
      thicknessM: 0.23,
      brick: { lengthMm: 190, widthMm: 0, heightMm: 90 },
    });
    expect(result.status).toBe('unavailable');
    expect(result.value).toBe(0);
  });

  it('computes paint from net area, coats and coverage', () => {
    const result = paintQuantity({ netAreaM2: 100, coats: 2, coverageM2PerLitre: 10, wastagePercent: 0 });
    expect(result.value).toBeCloseTo(20, 9);
    expect(result.details.find((d) => d.label === 'Painted area')!.value).toBeCloseTo(200, 9);
  });

  it('computes tiles, adhesive and grout from the tile module', () => {
    const result = tileQuantity({
      areaM2: 10,
      tileLengthMm: 600,
      tileWidthMm: 600,
      jointMm: 0,
      cuttingWastePercent: 0,
    });
    // 10 / 0.36 = 27.78 → 28 whole tiles.
    expect(result.value).toBe(28);
    expect(result.details.find((d) => d.label === 'Adhesive')!.value).toBeCloseTo(40, 9);
  });

  it('computes a road layer in compacted, loose and tonnage terms', () => {
    const result = roadLayerQuantity({
      lengthM: 100,
      widthM: 7,
      thicknessM: 0.2,
      densityTPerM3: 2.2,
      looseFactor: 1.25,
      wastagePercent: 0,
    });
    expect(result.value).toBeCloseTo(140, 9);
    expect(result.details.find((d) => d.label === 'Loose volume')!.value).toBeCloseTo(175, 9);
    expect(result.details.find((d) => d.label === 'Tonnage')!.value).toBeCloseTo(308, 9);
  });

  it('integrates earthwork with the average end area method', () => {
    const result = earthworkVolume({
      sections: [
        { stationM: 100, areaM2: 30 },
        { stationM: 0, areaM2: 10 },
      ],
    });
    // Sorted by chainage, then (10 + 30) / 2 × 100 = 2000 m³.
    expect(result.value).toBeCloseTo(2000, 9);
  });

  it('rejects duplicate chainages that would hide a survey error', () => {
    const result = earthworkVolume({
      sections: [
        { stationM: 0, areaM2: 10 },
        { stationM: 50, areaM2: 20 },
        { stationM: 50, areaM2: 25 },
      ],
    });
    expect(result.status).toBe('unavailable');
    expect(result.warnings.join(' ')).toMatch(/duplicate chainage/i);
  });
});

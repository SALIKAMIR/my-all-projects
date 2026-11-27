import { describe, expect, it } from 'vitest';
import { measureSurface, measureVolume, transformedMesh } from '../core/measure';
import { earthworkVolume } from '../core/construction';
import { MATERIALS } from '../modeler/materials';
import {
  ASSEMBLIES,
  assemblyById,
  assemblyToObjects,
  defaultMaterials,
  defaultValues,
  takeoffAssembly,
  wallPanels,
  type AssemblyId,
  type AssemblyPart,
  type AssemblyValues,
} from '../modeler/assemblies';

function takeoff(id: AssemblyId, patch: AssemblyValues = {}) {
  const definition = assemblyById(id);
  const values = { ...defaultValues(definition), ...patch };
  const materials = defaultMaterials(definition);
  return { definition, values, materials, result: takeoffAssembly(id, values, materials) };
}

function partBox(entry: AssemblyPart) {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const vertex of entry.mesh.vertices) {
    const x = vertex.x + entry.position.x;
    const y = vertex.y + entry.position.y;
    const z = vertex.z + entry.position.z;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, z);
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

/** True when two axis-aligned boxes share a non-zero volume. */
function overlaps(a: AssemblyPart, b: AssemblyPart): boolean {
  const ab = partBox(a);
  const bb = partBox(b);
  const x = Math.min(ab.maxX, bb.maxX) - Math.max(ab.minX, bb.minX);
  const y = Math.min(ab.maxY, bb.maxY) - Math.max(ab.minY, bb.minY);
  const z = Math.min(ab.maxZ, bb.maxZ) - Math.max(ab.minZ, bb.minZ);
  return x > 1e-9 && y > 1e-9 && z > 1e-9;
}

function measured(parts: AssemblyPart[], roles: string[]): number {
  return parts
    .filter((entry) => roles.includes(entry.role))
    .reduce((total, entry) => total + measureVolume(transformedMesh(entry.mesh, { position: entry.position })).volumeM3, 0);
}

describe('parametric assemblies — geometry integrity', () => {
  it('every template builds closed, measurable solids from catalogue materials', () => {
    for (const definition of ASSEMBLIES) {
      const parts = definition.build(defaultValues(definition), defaultMaterials(definition));
      expect(parts.length, definition.id).toBeGreaterThan(0);
      for (const entry of parts) {
        const world = transformedMesh(entry.mesh, { position: entry.position });
        const volume = measureVolume(world);
        const surface = measureSurface(world);
        expect(volume.closed, `${definition.id} · ${entry.name} should be closed`).toBe(true);
        expect(volume.boundaryEdges, `${definition.id} · ${entry.name} boundary edges`).toBe(0);
        expect(volume.nonManifoldEdges, `${definition.id} · ${entry.name} non-manifold edges`).toBe(0);
        expect(volume.misorientedEdges, `${definition.id} · ${entry.name} misoriented edges`).toBe(0);
        expect(volume.status, `${definition.id} · ${entry.name} volume`).toBe('calculated');
        expect(surface.status, `${definition.id} · ${entry.name} area`).toBe('calculated');
        expect(MATERIALS.some((spec) => spec.id === entry.materialId), `${entry.name} material ${entry.materialId}`).toBe(true);
      }
      const result = definition.takeoff(defaultValues(definition), defaultMaterials(definition));
      expect(result.unmeasuredParts, definition.id).toBe(0);
      expect(result.totals.volumeM3).toBeGreaterThan(0);
      expect(result.bom.totalCostInr).toBeGreaterThan(0);
      expect(result.parts.length).toBe(parts.length);
    }
  });

  it('converts parts to editable scene objects that keep their material', () => {
    const { result } = takeoff('small-house');
    const objects = assemblyToObjects(result.parts);
    expect(objects).toHaveLength(result.parts.length);
    expect(objects.every((object) => object.visible && object.modifiers.length === 0)).toBe(true);
    expect(objects[0].materialId).toBe(result.parts[0].materialId);
  });
});

describe('parametric assemblies — walls and openings', () => {
  it('tiles a wall exactly once around an opening', () => {
    const panels = wallPanels(6, 3, [{ startM: 2, widthM: 1, heightM: 2.1, sillM: 0 }]);
    const solidArea = panels.reduce((sum, panel) => sum + panel.widthM * panel.heightM, 0);
    // 18 m² gross − 2.1 m² opening = 15.9 m² solid.
    expect(solidArea).toBeCloseTo(15.9, 9);
    expect(panels.map((panel) => panel.kind).sort()).toEqual(['header', 'pier', 'pier']);
  });

  it('adds sill and header panels for a window opening', () => {
    const panels = wallPanels(5, 3, [{ startM: 2, widthM: 1.2, heightM: 1.2, sillM: 0.9 }]);
    const solidArea = panels.reduce((sum, panel) => sum + panel.widthM * panel.heightM, 0);
    expect(solidArea).toBeCloseTo(5 * 3 - 1.2 * 1.2, 9);
    const sill = panels.find((panel) => panel.kind === 'sill');
    const header = panels.find((panel) => panel.kind === 'header');
    expect(sill?.heightM).toBeCloseTo(0.9, 9);
    expect(header?.bottomM).toBeCloseTo(2.1, 9);
  });

  it('reduces measured masonry exactly by the opening volume when a window grows', () => {
    const baseline = takeoff('small-house');
    const taller = takeoff('small-house', { windowHeightMm: 1650 });
    const t = 0.23;
    const windowCount = baseline.result.parts.filter((entry) => entry.role === 'wall' && entry.name.includes('sill')).length;
    expect(windowCount).toBeGreaterThan(0);
    const expectedDrop = windowCount * 0.3 * 1.2 * t;
    // The opening grows into the concrete lintel band, so wall + lintel volume drops.
    const solid = (parts: AssemblyPart[]) =>
      parts
        .filter((entry) => entry.role === 'wall' || entry.role === 'lintel')
        .reduce(
          (total, entry) =>
            total + measureVolume(transformedMesh(entry.mesh, { position: entry.position })).volumeM3,
          0,
        );
    const drop = solid(baseline.result.parts) - solid(taller.result.parts);
    expect(drop).toBeCloseTo(expectedDrop, 9);
  });
});

describe('parametric assemblies — multi-storey frame', () => {
  it('matches the parametric concrete volume and stacks without overlaps', () => {
    const { result } = takeoff('multi-storey');
    const lengthM = 18;
    const widthM = 12;
    const baysX = 4;
    const baysY = 3;
    const storeys = 3;
    const storeyH = 3.3;
    const col = 0.3;
    const beamW = 0.3;
    const beamD = 0.45;
    const slabT = 0.125;
    const footM = 1.8;
    const footT = 0.45;
    const nodes = (baysX + 1) * (baysY + 1);
    const clearStorey = storeyH - slabT - beamD;
    const secondaryLength = widthM / baysY - beamW;
    const analytic =
      nodes * footM * footM * footT +
      nodes * storeys * col * col * clearStorey +
      storeys * ((baysY + 1) * lengthM * beamW * beamD) +
      storeys * (baysX + 1) * baysY * secondaryLength * beamW * beamD +
      storeys * lengthM * widthM * slabT;
    expect(result.totals.concreteM3).toBeCloseTo(analytic, 6);

    const concrete = result.parts.filter((entry) => ['footing', 'column', 'beam', 'slab'].includes(entry.role));
    for (let i = 0; i < concrete.length; i += 1) {
      for (let j = i + 1; j < concrete.length; j += 1) {
        expect(overlaps(concrete[i], concrete[j]), `${concrete[i].name} overlaps ${concrete[j].name}`).toBe(false);
      }
    }
  });

  it('keeps footings from merging when the bay spacing is small', () => {
    const { result } = takeoff('multi-storey', { baysX: 8, baysY: 8, lengthM: 6, widthM: 6, footingSizeM: 5 });
    const footings = result.parts.filter((entry) => entry.role === 'footing');
    for (let i = 0; i < footings.length; i += 1) {
      for (let j = i + 1; j < footings.length; j += 1) {
        expect(overlaps(footings[i], footings[j]), `${footings[i].name} overlaps ${footings[j].name}`).toBe(false);
      }
    }
    expect(result.warnings.some((warning) => warning.includes('reduced'))).toBe(true);
  });
});

describe('parametric assemblies — road section', () => {
  it('stacks the crust at the requested thickness and tonnage', () => {
    const { result, values } = takeoff('urban-road');
    const lengthM = values.lengthM;
    const widthM = values.carriagewayWidthM;
    const crust =
      (values.bcMm + values.dbmMm + values.wmmMm + values.gsbMm) / 1000;
    const measuredCrust = measured(result.parts, ['road-layer']);
    expect(measuredCrust).toBeCloseTo(lengthM * widthM * crust, 6);
    expect(result.calculations).toHaveLength(4);

    const expectedTonnage =
      (values.bcMm / 1000) * values.bcDensity +
      (values.dbmMm / 1000) * values.dbmDensity +
      (values.wmmMm / 1000) * values.wmmDensity +
      (values.gsbMm / 1000) * values.gsbDensity;
    // Each layer adds 2% wastage in its tonnage.
    const reported = result.calculations.reduce(
      (total, calculation) =>
        total + (calculation.result.details.find((detail) => detail.label === 'Tonnage')?.value ?? 0),
      0,
    );
    expect(reported / (lengthM * widthM)).toBeCloseTo(expectedTonnage * 1.02, 6);
    expect(result.totals.floorAreaM2).toBeCloseTo(lengthM * widthM, 9);
  });

  it('omits a zero-thickness layer instead of reporting a fake quantity', () => {
    const { result } = takeoff('urban-road', { dbmMm: 0 });
    expect(result.calculations.map((calculation) => calculation.id)).not.toContain('dbm');
    expect(measured(result.parts, ['road-layer'])).toBeGreaterThan(0);
  });
});

describe('parametric assemblies — drainage line', () => {
  it('measures hollow pipes, not solid cylinders', () => {
    const { result, values } = takeoff('drainage-line');
    const outer = (values.pipeDiameterMm / 2 + values.pipeWallMm) / 1000;
    const inner = values.pipeDiameterMm / 2000;
    const annulus = Math.PI * (outer * outer - inner * inner) * result.totals.pipeLengthM;
    const measuredPipe = measured(result.parts, ['pipe']);
    // A 24-sided polygon is 1.1% smaller than the true circle; that is the only error.
    expect(measuredPipe / annulus).toBeCloseTo(1, 1);
    expect(measuredPipe).toBeLessThan(Math.PI * outer * outer * result.totals.pipeLengthM * 0.99);
  });

  it('derives trench excavation from the chamber sections', () => {
    const { result, values } = takeoff('drainage-line');
    const count = Math.max(2, Math.ceil(values.lengthM / values.chamberSpacingM) + 1);
    const spacing = values.lengthM / (count - 1);
    const sections = Array.from({ length: count }, (_, index) => {
      const x = index * spacing;
      const depth = values.invertStartM + (x * values.slopePercent) / 100;
      return {
        stationM: x,
        areaM2: (values.trenchWidthMm / 1000) * (depth + values.beddingMm / 1000 + values.baseThicknessMm / 1000),
      };
    });
    const reference = earthworkVolume({ sections: sections, swellFactor: 1.25, shrinkageFactor: 1.1 });
    expect(result.totals.earthworkM3).toBeCloseTo(reference.value, 6);
    expect(result.totals.pipeLengthM).toBeGreaterThan(0);
  });

  it('keeps chamber bases, walls and covers from overlapping', () => {
    const { result } = takeoff('drainage-line');
    const chambers = result.parts.filter((entry) =>
      ['chamber-base', 'chamber-wall', 'chamber-cover'].includes(entry.role),
    );
    for (let i = 0; i < chambers.length; i += 1) {
      for (let j = i + 1; j < chambers.length; j += 1) {
        expect(overlaps(chambers[i], chambers[j]), `${chambers[i].name} overlaps ${chambers[j].name}`).toBe(false);
      }
    }
  });
});

function expectNoOverlaps(parts: AssemblyPart[], label: string) {
  for (let i = 0; i < parts.length; i += 1) {
    for (let j = i + 1; j < parts.length; j += 1) {
      expect(overlaps(parts[i], parts[j]), `${label}: ${parts[i].name} overlaps ${parts[j].name}`).toBe(false);
    }
  }
}

describe('boundary wall + gate', () => {
  it('deducts the gate opening and counts piers once', () => {
    const { result } = takeoff('boundary-wall');
    const L = 30;
    const H = 2.4;
    const t = 0.23;
    const pierSize = 0.3;
    const gateW = 3;
    const piers = result.parts.filter((entry) => entry.name.startsWith('Pier')).length;
    // Brick is absent over the full gate height because the lintel above is concrete.
    const analytic = (L * H - gateW * H - piers * pierSize * H) * t + piers * pierSize * pierSize * H;
    expect(result.totals.masonryM3).toBeCloseTo(analytic, 6);
    expect(piers).toBeGreaterThan(0);
    expectNoOverlaps(result.parts, 'boundary wall');
  });
});

describe('RCC retaining wall', () => {
  it('measures stem plus base exactly', () => {
    const { result } = takeoff('retaining-wall');
    const analytic = 20 * 2.4 * 0.4 + 20 * 0.3 * 3;
    expect(result.totals.concreteM3).toBeCloseTo(analytic, 6);
    expectNoOverlaps(result.parts, 'retaining wall');
  });
});

describe('straight stair flight', () => {
  it('matches the closed-form stepped solid volume', () => {
    const { result } = takeoff('stair-flight');
    const risers = 16;
    const riser = 0.15;
    const tread = 0.28;
    const width = 1.2;
    const waist = 0.15;
    const analytic = width * (risers * tread * (riser / 2 + waist));
    expect(result.totals.concreteM3).toBeCloseTo(analytic, 6);
    const volume = measureVolume(transformedMesh(result.parts[0].mesh, { position: result.parts[0].position }));
    expect(volume.closed).toBe(true);
    expect(volume.signedVolumeM3).toBeGreaterThan(0);
  });
});

describe('covered storm-water drain', () => {
  it('measures base, walls and cover without overlap', () => {
    const { result } = takeoff('storm-drain');
    const L = 100;
    const inner = 0.6;
    const depth = 0.8;
    const wallT = 0.15;
    const baseT = 0.15;
    const coverT = 0.1;
    const outer = inner + 2 * wallT;
    const analytic = L * outer * baseT + 2 * L * wallT * (depth - coverT) + L * outer * coverT;
    expect(result.totals.concreteM3).toBeCloseTo(analytic, 6);
    expect(result.totals.earthworkM3).toBeCloseTo(L * (outer + 0.6) * (depth + baseT), 6);
    expectNoOverlaps(result.parts, 'storm drain');
  });
});

describe('underground RCC sump', () => {
  it('measures six concrete parts and the pit excavation', () => {
    const { result } = takeoff('underground-sump');
    const L = 4;
    const W = 3;
    const D = 2.5;
    const wallT = 0.2;
    const baseT = 0.2;
    const coverT = 0.15;
    const outerL = L + 2 * wallT;
    const outerW = W + 2 * wallT;
    const wallH = D - coverT;
    const analytic =
      outerL * outerW * baseT +
      2 * outerL * wallT * wallH +
      2 * W * wallT * wallH +
      outerL * outerW * coverT;
    expect(result.totals.concreteM3).toBeCloseTo(analytic, 6);
    const pit = (outerL + 0.8) * (outerW + 0.8) * (D + baseT);
    expect(result.totals.earthworkM3).toBeCloseTo(pit, 6);
    expectNoOverlaps(result.parts, 'sump');
  });
});

describe('industrial shed steel frame', () => {
  it('derives steel mass from measured members', () => {
    const { result } = takeoff('industrial-shed');
    const steelM3 = result.parts
      .filter((entry) => entry.role === 'steel')
      .reduce((total, entry) => total + measureVolume(transformedMesh(entry.mesh, { position: entry.position })).volumeM3, 0);
    const concreteM3 = measured(result.parts, ['footing', 'slab']);
    expect(concreteM3).toBeCloseTo(12 * 1.5 * 1.5 * 0.4 + 30 * 15 * 0.15, 6);
    expect(result.totals.steelKg).toBeCloseTo(steelM3 * 7850 + concreteM3 * 50, 4);
    expect(result.totals.steelKg).toBeGreaterThan(20000);
    expectNoOverlaps(result.parts, 'industrial shed');
  });
});

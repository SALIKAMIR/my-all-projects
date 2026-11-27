import { describe, expect, it } from 'vitest';
import { measureSurface, measureVolume } from '../core/measure';
import { planeMesh, boxMesh, v3 } from '../modeler/mesh-core';
import { transformMesh, solidifyMesh, arrayMesh } from '../modeler/mesh-ops';
import {
  convertAssemblyToMesh,
  defaultParams,
  generate,
  instantiateInfrastructure,
  parseAlignment,
  rebuildAssembly,
  summariseParts,
  type GeneratedPart,
  type ParamBag,
} from '../modeler/infrastructure';
import type { SceneObject } from '../modeler/scene-model';

function worldOf(part: GeneratedPart) {
  return transformMesh(part.mesh, {
    position: part.position,
    rotation: part.rotation ?? v3(),
    scale: v3(1, 1, 1),
  });
}

describe('infrastructure generators', () => {
  it('builds straight road layers whose measured volumes match the swept section', () => {
    const params: ParamBag = {
      ...defaultParams('road'),
      alignment: '0,0,0; 100,0,0',
      widthM: 7,
      crossfallPct: 0,
      wearingThicknessMm: 40,
      binderThicknessMm: 50,
      baseThicknessMm: 250,
      gsbThicknessMm: 200,
      subgradeThicknessMm: 300,
    };
    const result = generate('road', params);
    expect(result.parts).toHaveLength(5);
    const wearing = result.parts.find((part) => part.key === 'layer-wearing')!;
    const volume = measureVolume(worldOf(wearing));
    expect(volume.status).toBe('calculated');
    expect(volume.closed).toBe(true);
    expect(volume.volumeM3).toBeCloseTo(100 * 7 * 0.04, 3);
    for (const part of result.parts) {
      expect(measureVolume(worldOf(part)).boundaryEdges, part.key).toBe(0);
      expect(measureSurface(worldOf(part)).status).toBe('calculated');
    }
    expect(summariseParts(result.parts).measuredParts).toBe(5);
  });

  it('follows a bent alignment and rejects malformed alignment text', () => {
    const bent = generate('road', {
      ...defaultParams('road'),
      alignment: '0,0,0; 30,0,0; 30,25,0',
      crossfallPct: 0,
    });
    expect(bent.parts.length).toBe(5);
    const bounds = measureVolume(worldOf(bent.parts[0]));
    expect(bounds.status).toBe('calculated');
    expect(parseAlignment('0,0\nnot-a-point\n3,4').error).toMatch(/line 2/i);
    expect(parseAlignment('0,0').error).toMatch(/two points/i);
    const failed = generate('road', { ...defaultParams('road'), alignment: 'oops' });
    expect(failed.parts).toHaveLength(0);
    expect(failed.notes[0]).toMatch(/Nothing was generated/);
  });

  it('keeps every bridge component independent and stacked without overlap', () => {
    const params = {
      ...defaultParams('bridge'),
      spans: 2,
      spanLengthM: 20,
      deckWidthM: 10,
      deckThicknessM: 0.6,
      girderDepthM: 1.2,
      girderCount: 4,
      pierWidthM: 1.2,
    };
    const result = generate('bridge', params);
    const keys = result.parts.map((part) => part.key);
    expect(keys).toContain('deck');
    expect(keys).toContain('pier-1');
    expect(keys).toContain('girder-1');
    expect(keys).toContain('parapet-2');
    expect(result.parts.filter((part) => part.key.startsWith('girder-'))).toHaveLength(4);
    expect(result.parts.filter((part) => part.key.startsWith('bearing-'))).toHaveLength(12);

    const deck = result.parts.find((part) => part.key === 'deck')!;
    expect(measureVolume(worldOf(deck)).volumeM3).toBeCloseTo(40 * 10 * 0.6, 4);
    expect(measureVolume(worldOf(deck)).closed).toBe(true);

    const pier = result.parts.find((part) => part.key === 'pier-1')!;
    const pierTop = pier.position.z + 6 * 0; // local box is centred on position
    // Pier height is derived from deck level and bearing stack; the top must
    // meet the bearing underside (8 − 0.6 − 1.2 − 0.15 = 6.05).
    expect(pier.position.z * 2).toBeCloseTo(6.05, 6);
    void pierTop;
  });

  it('builds a hollow circular tunnel lining along the alignment', () => {
    const params = {
      ...defaultParams('tunnel'),
      profile: 'circular',
      radiusM: 3,
      liningThicknessM: 0.3,
      alignment: '0,0,0; 50,0,0',
    };
    const result = generate('tunnel', params);
    const lining = result.parts.find((part) => part.key === 'lining')!;
    const volume = measureVolume(worldOf(lining));
    expect(volume.closed).toBe(true);
    // A 32-segment swept circle is a 32-gon prism; compare against the exact
    // polygon area rather than the ideal circle so the test does not hide the
    // discretisation that the generator actually produces.
    const polygonArea = (radius: number, segments: number) =>
      0.5 * segments * radius * radius * Math.sin((2 * Math.PI) / segments);
    expect(volume.volumeM3).toBeCloseTo((polygonArea(3, 32) - polygonArea(2.7, 32)) * 50, 3);
    expect(result.parts.filter((part) => part.key.startsWith('portal-'))).toHaveLength(2);
  });

  it('builds horseshoe and rectangular tunnel linings as closed hollow bands', () => {
    for (const profile of ['horseshoe', 'rectangular'] as const) {
      const result = generate('tunnel', {
        ...defaultParams('tunnel'),
        profile,
        widthM: 8,
        heightM: 6,
        liningThicknessM: 0.3,
      });
      const lining = result.parts[0];
      const volume = measureVolume(worldOf(lining));
      expect(volume.status, profile).toBe('calculated');
      expect(volume.closed, profile).toBe(true);
      expect(volume.volumeM3, profile).toBeGreaterThan(1);
    }
  });

  it('creates hollow pipe segments with invert slopes and node chambers', () => {
    const params = {
      ...defaultParams('pipeline'),
      alignment: '0,0,-1.5; 30,0,-1.8; 60,0,-1.6',
      diameterM: 0.6,
      wallThicknessM: 0.05,
      manholes: 1,
    };
    const result = generate('pipeline', params);
    expect(result.parts.filter((part) => part.key.startsWith('pipe-'))).toHaveLength(2);
    expect(result.parts.filter((part) => part.key.startsWith('manhole-'))).toHaveLength(3);
    const pipe = result.parts[0];
    const volume = measureVolume(worldOf(pipe));
    expect(volume.closed).toBe(true);
    expect(volume.volumeM3).toBeLessThan(Math.PI * 0.3 * 0.3 * 31);
    expect(result.notes.join(' ')).toMatch(/slope/);
    expect(result.notes.join(' ')).toMatch(/Hydraulic capacity/i);
  });

  it('stacks the retaining wall stem on the base without overlap', () => {
    const params = {
      ...defaultParams('retaining-wall'),
      lengthM: 10,
      heightM: 4,
      baseWidthM: 2.5,
      baseThicknessM: 0.5,
      stemThicknessM: 0.35,
    };
    const result = generate('retaining-wall', params);
    const base = result.parts.find((part) => part.key === 'base')!;
    const stem = result.parts.find((part) => part.key === 'stem')!;
    expect(measureVolume(worldOf(base)).volumeM3).toBeCloseTo(10 * 2.5 * 0.5, 6);
    expect(measureVolume(worldOf(stem)).volumeM3).toBeCloseTo(10 * 0.35 * 3.5, 6);
    expect(stem.position.z - 3.5 / 2).toBeCloseTo(0.5, 6);
  });
});

describe('parametric editing and persistence', () => {
  it('regenerates a road in place, keeps object ids and recalculates quantities', () => {
    const created = instantiateInfrastructure('road', {
      ...defaultParams('road'),
      alignment: '0,0,0; 50,0,0',
      widthM: 7,
      crossfallPct: 0,
      wearingThicknessMm: 40,
    });
    const before = created.objects;
    const beforeVolume = measureVolume(
      transformMesh(before.find((object) => object.parametric?.partKey === 'layer-wearing')!.mesh, {
        position: v3(),
        rotation: v3(),
        scale: v3(1, 1, 1),
      }),
    ).volumeM3;

    const rebuilt = rebuildAssembly(before, created.assemblyId, {
      ...(before[0].parametric!.params as ParamBag),
      widthM: 14,
    });
    expect(rebuilt.failed).toBe(false);
    expect(rebuilt.scene).toHaveLength(before.length);
    const ids = rebuilt.scene.map((object) => object.id).sort();
    expect(ids).toEqual(before.map((object) => object.id).sort());
    const afterVolume = measureVolume(
      transformMesh(rebuilt.scene.find((object) => object.parametric?.partKey === 'layer-wearing')!.mesh, {
        position: v3(),
        rotation: v3(),
        scale: v3(1, 1, 1),
      }),
    ).volumeM3;
    expect(afterVolume).toBeCloseTo(beforeVolume * 2, 3);
    expect(rebuilt.scene[0].parametric!.params.widthM).toBe(14);
  });

  it('survives a JSON save/reopen and stays editable', () => {
    const created = instantiateInfrastructure('tunnel', {
      ...defaultParams('tunnel'),
      alignment: '0,0,0; 40,0,0',
    });
    const restored = JSON.parse(JSON.stringify(created.objects)) as SceneObject[];
    expect(restored[0].parametric?.kind).toBe('tunnel');
    const rebuilt = rebuildAssembly(restored, created.assemblyId, {
      ...(restored[0].parametric!.params as ParamBag),
      radiusM: 4,
    });
    expect(rebuilt.failed).toBe(false);
    expect(rebuilt.scene[0].parametric!.params.radiusM).toBe(4);
    expect(rebuilt.scene[0].id).toBe(restored[0].id);
  });

  it('converts a parametric assembly to plain editable meshes on request', () => {
    const created = instantiateInfrastructure('bridge', defaultParams('bridge'));
    const converted = convertAssemblyToMesh(created.objects, created.assemblyId);
    expect(converted.every((object) => object.parametric === undefined)).toBe(true);
    expect(converted).toHaveLength(created.objects.length);
    const rebuild = rebuildAssembly(converted, created.assemblyId, defaultParams('bridge'));
    expect(rebuild.failed).toBe(true);
  });

  it('regenerates a parametric wall and keeps its identity', () => {
    const created = instantiateInfrastructure('wall', { ...defaultParams('wall'), heightM: 3 });
    const id = created.objects[0].id;
    const rebuilt = rebuildAssembly(created.objects, created.assemblyId, {
      ...(created.objects[0].parametric!.params as ParamBag),
      heightM: 4,
    });
    expect(rebuilt.failed).toBe(false);
    expect(rebuilt.scene[0].id).toBe(id);
    const volumeOf = (object: SceneObject) =>
      measureVolume(
        transformMesh(object.mesh, { position: object.position, rotation: object.rotation, scale: object.scale }),
      ).volumeM3;
    expect(volumeOf(rebuilt.scene[0])).toBeGreaterThan(volumeOf(created.objects[0]));
  });
});

describe('new non-destructive modifiers', () => {
  it('solidifies an open plane into a closed slab of the requested thickness', () => {
    const slab = solidifyMesh(planeMesh(1), 0.2);
    const volume = measureVolume(slab);
    expect(volume.closed).toBe(true);
    expect(volume.boundaryEdges).toBe(0);
    expect(volume.volumeM3).toBeCloseTo(1 * 1 * 0.2, 6);
  });

  it('arrays a mesh deterministically without welding copies together', () => {
    const copies = arrayMesh(boxMesh(1), 3, v3(2, 0, 0));
    expect(measureVolume(copies).volumeM3).toBeCloseTo(3, 6);
    expect(measureSurface(copies).areaM2).toBeCloseTo(18, 6);
  });
});

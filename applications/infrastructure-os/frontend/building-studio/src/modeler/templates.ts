// Ready-made infrastructure components and assemblies.
// Every part is a real editable mesh in the scene, so a builder can drop a room
// or a footing and change its dimensions instead of modelling from zero.

import { boxMesh, cylinderMesh, v3, type Mesh } from './mesh-core';
import { newId, type SceneObject } from './scene-model';

export interface TemplatePart {
  name: string;
  mesh: Mesh;
  position: { x: number; y: number; z: number };
  materialId: string;
  color: string;
}

export interface StudioTemplate {
  id: string;
  name: string;
  category: 'Structure' | 'Room' | 'Site' | 'MEP' | 'Road';
  description: string;
  parts: () => TemplatePart[];
}

function box(w: number, d: number, h: number): Mesh {
  // boxMesh is unit-sized; scale vertices directly so the mesh itself carries
  // the real dimensions and downstream tools see true geometry.
  const mesh = boxMesh(1);
  return {
    vertices: mesh.vertices.map((vertex) => v3(vertex.x * w, vertex.y * d, vertex.z * h)),
    faces: mesh.faces.map((face) => [...face]),
  };
}

function part(
  name: string,
  size: [number, number, number],
  position: [number, number, number],
  materialId: string,
  color = '#a8a9ad',
): TemplatePart {
  return { name, mesh: box(...size), position: { x: position[0], y: position[1], z: position[2] }, materialId, color };
}

/** Horizontal pipe run: cylinder rotated from Z to Y so it lies in plan. */
function pipeRun(length: number, diameter: number): Mesh {
  const mesh = cylinderMesh(16, diameter / 2, length);
  return {
    vertices: mesh.vertices.map((v) => v3(v.x, -v.z, v.y)),
    faces: mesh.faces.map((face) => [...face]),
  };
}

function pipePart(
  name: string,
  length: number,
  diameter: number,
  position: [number, number, number],
  materialId: string,
  color: string,
): TemplatePart {
  return { name, mesh: pipeRun(length, diameter), position: { x: position[0], y: position[1], z: position[2] }, materialId, color };
}

export const TEMPLATES: StudioTemplate[] = [
  {
    id: 'footing',
    name: 'Isolated footing + column',
    category: 'Structure',
    description: '2.0 × 2.0 × 0.45 m footing with a 300 mm column stub — the standard Delhi frame start.',
    parts: () => [
      part('Footing', [2, 2, 0.45], [0, 0, 0.225], 'concrete_m25', '#9ea0a4'),
      part('Column', [0.3, 0.3, 3], [0, 0, 1.95], 'concrete_m25', '#b0b2b6'),
    ],
  },
  {
    id: 'room',
    name: '3 × 3 m room shell',
    category: 'Room',
    description: 'Four 230 mm brick walls with a 125 mm slab — editable as separate parts.',
    parts: () => {
      const wallH = 3;
      const t = 0.23;
      return [
        part('Wall N', [3, t, wallH], [0, 1.5 - t / 2, wallH / 2], 'brick_class_a', '#b86b4a'),
        part('Wall S', [3, t, wallH], [0, -1.5 + t / 2, wallH / 2], 'brick_class_a', '#b86b4a'),
        part('Wall E', [t, 3, wallH], [1.5 - t / 2, 0, wallH / 2], 'brick_class_a', '#b86b4a'),
        part('Wall W', [t, 3, wallH], [-1.5 + t / 2, 0, wallH / 2], 'brick_class_a', '#b86b4a'),
        part('Slab', [3.3, 3.3, 0.125], [0, 0, wallH + 0.0625], 'concrete_m25', '#a8a9ad'),
        part('Plinth', [3.3, 3.3, 0.15], [0, 0, -0.075], 'concrete_m20', '#8f9195'),
      ];
    },
  },
  {
    id: 'beam',
    name: 'RCC beam 300 × 600',
    category: 'Structure',
    description: '4 m span beam with 2 support stubs, ready for load checks.',
    parts: () => [
      part('Beam', [4, 0.3, 0.6], [0, 0, 3], 'concrete_m25', '#a2a4a8'),
      part('Support A', [0.3, 0.3, 3], [-1.8, 0, 1.5], 'concrete_m25', '#b0b2b6'),
      part('Support B', [0.3, 0.3, 3], [1.8, 0, 1.5], 'concrete_m25', '#b0b2b6'),
    ],
  },
  {
    id: 'stair',
    name: 'Straight stair flight',
    category: 'Structure',
    description: '8 risers of 150 mm with a waist slab, 1.2 m wide.',
    parts: () => {
      const riser = 0.15;
      const tread = 0.28;
      const width = 1.2;
      const parts: TemplatePart[] = [];
      for (let i = 0; i < 8; i += 1) {
        parts.push(
          part(
            `Riser ${i + 1}`,
            [tread, width, riser * (i + 1)],
            [i * tread, 0, (riser * (i + 1)) / 2],
            'concrete_m25',
            '#a8a9ad',
          ),
        );
      }
      parts.push(
        part('Waist slab', [8 * tread, width, 0.18], [3.5 * tread, 0, 0.68], 'concrete_m25', '#9c9ea2'),
      );
      return parts;
    },
  },
  {
    id: 'boundary',
    name: 'Boundary wall 20 m',
    category: 'Site',
    description: '230 mm brick wall, 2.4 m high, with a 300 mm plinth beam.',
    parts: () => [
      part('Wall', [20, 0.23, 2.4], [0, 0, 1.5], 'brick_class_a', '#b06b4c'),
      part('Plinth beam', [20, 0.3, 0.3], [0, 0, 0.15], 'concrete_m20', '#94969a'),
    ],
  },
  {
    id: 'road',
    name: 'Road segment 30 m',
    category: 'Road',
    description: '7 m carriageway, 1.5 m shoulders and a 300 mm WMM base — for road estimate tests.',
    parts: () => [
      part('Carriageway', [30, 7, 0.05], [0, 0, 0.025], 'concrete_m30', '#7c7f84'),
      part('Shoulder N', [30, 1.5, 0.05], [0, 4.25, 0.025], 'sand_m', '#cbbd9a'),
      part('Shoulder S', [30, 1.5, 0.05], [0, -4.25, 0.025], 'sand_m', '#cbbd9a'),
      part('WMM base', [30, 10, 0.3], [0, 0, -0.15], 'aggregate_20', '#b8b2a8'),
    ],
  },
  {
    id: 'frame_2storey',
    name: 'Two-storey RCC frame',
    category: 'Structure',
    description: '4 columns, 2 floor slabs and perimeter beams — a quick multi-level test model.',
    parts: () => {
      const cols: TemplatePart[] = [];
      for (const [x, y, tag] of [[-2.5, -2.5, 'C1'], [2.5, -2.5, 'C2'], [2.5, 2.5, 'C3'], [-2.5, 2.5, 'C4']] as const) {
        cols.push(part(`Column ${tag}`, [0.3, 0.3, 6], [x, y, 3], 'concrete_m25', '#b0b2b6'));
      }
      return [
        ...cols,
        part('Slab L1', [5.3, 5.3, 0.125], [0, 0, 3], 'concrete_m25', '#a8a9ad'),
        part('Slab L2', [5.3, 5.3, 0.125], [0, 0, 6], 'concrete_m25', '#a8a9ad'),
        part('Beam L1 N', [5.3, 0.3, 0.45], [0, -2.5, 2.7], 'concrete_m25', '#a2a4a8'),
        part('Beam L1 S', [5.3, 0.3, 0.45], [0, 2.5, 2.7], 'concrete_m25', '#a2a4a8'),
        part('Beam L1 E', [0.3, 5.3, 0.45], [2.5, 0, 2.7], 'concrete_m25', '#a2a4a8'),
        part('Beam L1 W', [0.3, 5.3, 0.45], [-2.5, 0, 2.7], 'concrete_m25', '#a2a4a8'),
        part('Beam L2 N', [5.3, 0.3, 0.45], [0, -2.5, 5.7], 'concrete_m25', '#a2a4a8'),
        part('Beam L2 S', [5.3, 0.3, 0.45], [0, 2.5, 5.7], 'concrete_m25', '#a2a4a8'),
        part('Beam L2 E', [0.3, 5.3, 0.45], [2.5, 0, 5.7], 'concrete_m25', '#a2a4a8'),
        part('Beam L2 W', [0.3, 5.3, 0.45], [-2.5, 0, 5.7], 'concrete_m25', '#a2a4a8'),
      ];
    },
  },
  {
    id: 'waterproofing',
    name: 'Terrace waterproofing',
    category: 'MEP',
    description: '4 × 4 m APP membrane with a 40 mm protective screed.',
    parts: () => [
      part('Waterproof membrane', [4, 4, 0.003], [0, 0, 0.0015], 'waterproof_membrane', '#2b2b2b'),
      part('Protective screed', [4, 4, 0.04], [0, 0, 0.023], 'concrete_m20', '#b9b6ae'),
    ],
  },
  {
    id: 'drainage_run',
    name: 'Drainage run 6 m',
    category: 'MEP',
    description: '110 mm PVC drain with two inspection chambers at 0.6 m depth.',
    parts: () => [
      pipePart('Drain pipe', 6, 0.11, [0, 0, 0.6], 'pvc_pipe', '#d7d9dc'),
      part('Chamber A', [0.6, 0.6, 0.9], [-2.7, 0, 0.45], 'brick_class_a', '#a06a50'),
      part('Chamber B', [0.6, 0.6, 0.9], [2.7, 0, 0.45], 'brick_class_a', '#a06a50'),
    ],
  },
  {
    id: 'hvac_run',
    name: 'HVAC duct run 6 m',
    category: 'MEP',
    description: '600 × 400 mm GI duct at 3 m with two hanger supports.',
    parts: () => [
      part('Supply duct', [6, 0.6, 0.4], [0, 0, 3], 'gi_duct', '#aeb7c2'),
      part('Hanger A', [0.08, 0.08, 0.8], [-2, 0, 3.4], 'steel_structural', '#5b6168'),
      part('Hanger B', [0.08, 0.08, 0.8], [2, 0, 3.4], 'steel_structural', '#5b6168'),
    ],
  },
  {
    id: 'mep_riser',
    name: 'Wet-area MEP riser',
    category: 'MEP',
    description: 'Water, drainage and electrical conduit riser ready for clash checks.',
    parts: () => [
      {
        name: 'Water riser',
        mesh: cylinderMesh(16, 0.025, 4),
        position: { x: -0.25, y: 0, z: 2 },
        materialId: 'copper_pipe',
        color: '#b8734a',
      },
      {
        name: 'Drain riser',
        mesh: cylinderMesh(16, 0.055, 4),
        position: { x: 0.15, y: 0, z: 2 },
        materialId: 'pvc_pipe',
        color: '#d7d9dc',
      },
      {
        name: 'Conduit riser',
        mesh: cylinderMesh(12, 0.0125, 4),
        position: { x: 0.45, y: 0, z: 2 },
        materialId: 'conduit_pvc',
        color: '#e2e4e7',
      },
      part('Riser shaft', [1.2, 1.2, 0.1], [0.1, 0, 0.05], 'concrete_m20', '#9c9ea2'),
    ],
  },
  {
    id: 'water_tank',
    name: 'Overhead water tank',
    category: 'MEP',
    description: '1000 L cylindrical tank on a 2 m stand.',
    parts: () => [
      {
        name: 'Tank',
        mesh: cylinderMesh(24, 0.6, 1.5),
        position: { x: 0, y: 0, z: 2.75 },
        materialId: 'concrete_m25',
        color: '#c8ccd1',
      },
      part('Stand', [1, 1, 2], [0, 0, 1], 'steel_structural', '#5b6168'),
    ],
  },
];

export function instantiateTemplate(template: StudioTemplate, origin: { x: number; y: number }): SceneObject[] {
  return template.parts().map((entry) => ({
    id: newId(),
    name: entry.name,
    mesh: entry.mesh,
    position: v3(origin.x + entry.position.x, origin.y + entry.position.y, entry.position.z),
    rotation: v3(),
    scale: v3(1, 1, 1),
    color: entry.color,
    materialId: entry.materialId,
    visible: true,
    modifiers: [],
  }));
}

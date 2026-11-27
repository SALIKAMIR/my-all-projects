/**
 * Parametric construction assemblies.
 *
 * These are whole-building / whole-infrastructure templates, not pictures:
 * every dimension you type produces real, closed meshes that the modeler can
 * edit and that the shared measurement kernel turns into quantities.
 *
 * Design rules kept throughout this module:
 *
 *  - Geometry is built from the parameters. Nothing is a placeholder box.
 *  - Openings are cut by assembling wall panels around them, so the masonry
 *    volume and paint area exclude the hole instead of counting a solid wall.
 *  - Floor slabs, beams, columns and footings are stacked without overlaps, so
 *    summing their measured volumes does not double-count concrete.
 *  - Pipes are modelled as annular tubes (inner and outer wall), not solid
 *    cylinders, so the pipe mass is a pipe mass.
 *  - Every take-off number comes from `core/measure` (volume / surface of the
 *    evaluated solids) or from `core/construction` (bricks, paint, tiles, road
 *    layers, earthwork). No quantity is hand-typed.
 *  - Limitations are returned with the take-off, not hidden: no openings in
 *    the multi-storey infill, no mix design, no bar-bending schedule, no rate
 *    for materials that are not in the catalogue.
 */

import { boxMesh, v3, type Mesh, type Vec3 } from './mesh-core';
import { measureSurface, measureVolume, transformedMesh } from '../core/measure';
import {
  earthworkVolume,
  masonryQuantity,
  paintQuantity,
  rccQuantity,
  roadLayerQuantity,
  tileQuantity,
  type DetailedCalcResult,
} from '../core/construction';
import { MATERIALS, estimateBom, materialById, type BomLine, type BomResult } from './materials';
import { newId, type SceneObject } from './scene-model';

export type AssemblyId =
  | 'small-house'
  | 'multi-storey'
  | 'urban-road'
  | 'drainage-line'
  | 'boundary-wall'
  | 'retaining-wall'
  | 'stair-flight'
  | 'storm-drain'
  | 'underground-sump'
  | 'industrial-shed';

export type ParamUnit = 'm' | 'mm' | 'nr' | '%';

export interface ParamDef {
  key: string;
  label: string;
  unit: ParamUnit;
  min: number;
  max: number;
  step: number;
  default: number;
  group: string;
  note?: string;
}

export interface MaterialSlotDef {
  key: string;
  label: string;
  defaultMaterialId: string;
  optionIds: string[];
}

export type ElementRole =
  | 'wall'
  | 'lintel'
  | 'slab'
  | 'plinth'
  | 'column'
  | 'beam'
  | 'footing'
  | 'pipe'
  | 'chamber-wall'
  | 'chamber-base'
  | 'chamber-cover'
  | 'bedding'
  | 'road-layer'
  | 'kerb'
  | 'footpath'
  | 'steel';

export interface AssemblyPart {
  name: string;
  role: ElementRole;
  /** Mesh in local coordinates; `position` places it in the world (metres). */
  mesh: Mesh;
  position: Vec3;
  materialId: string;
  color: string;
}

export interface AssemblyValues {
  [key: string]: number;
}

export interface AssemblyMaterials {
  [slot: string]: string;
}

export interface TakeoffCalculation {
  id: string;
  title: string;
  result: DetailedCalcResult;
}

export interface AssemblyTakeoff {
  parts: AssemblyPart[];
  bom: BomResult;
  lines: BomLine[];
  calculations: TakeoffCalculation[];
  totals: {
    concreteM3: number;
    masonryM3: number;
    steelKg: number;
    formworkM2: number;
    earthworkM3: number;
    paintM2: number;
    floorAreaM2: number;
    pipeLengthM: number;
    volumeM3: number;
    massKg: number;
    costInr: number;
  };
  assumptions: string[];
  limitations: string[];
  warnings: string[];
  /** True when the geometry needed by at least one quantity could not be measured. */
  unmeasuredParts: number;
}

export interface AssemblyDefinition {
  id: AssemblyId;
  name: string;
  category: 'Building' | 'Infrastructure';
  description: string;
  params: ParamDef[];
  materials: MaterialSlotDef[];
  build: (values: AssemblyValues, materials: AssemblyMaterials) => AssemblyPart[];
  takeoff: (values: AssemblyValues, materials: AssemblyMaterials) => AssemblyTakeoff;
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

export function sizedBox(width: number, depth: number, height: number): Mesh {
  const mesh = boxMesh(1);
  return {
    vertices: mesh.vertices.map((vertex) => v3(vertex.x * width, vertex.y * depth, vertex.z * height)),
    faces: mesh.faces.map((face) => [...face]),
  };
}

function part(
  name: string,
  role: ElementRole,
  size: [number, number, number],
  position: [number, number, number],
  materialId: string,
  color?: string,
): AssemblyPart {
  return {
    name,
    role,
    mesh: sizedBox(size[0], size[1], size[2]),
    position: v3(position[0], position[1], position[2]),
    materialId,
    color: color ?? materialById(materialId).defaultColor,
  };
}

/** Hollow tube along local Z: outer wall, inner wall and two annular ends. */
export function tubeMesh(segments: number, outerRadius: number, innerRadius: number, length: number): Mesh {
  const n = Math.max(6, Math.round(segments));
  const hz = length / 2;
  const vertices: Vec3[] = [];
  for (let ring = 0; ring < 4; ring += 1) {
    const radius = ring < 2 ? outerRadius : innerRadius;
    const z = ring % 2 === 0 ? -hz : hz;
    for (let i = 0; i < n; i += 1) {
      const theta = (2 * Math.PI * i) / n;
      vertices.push(v3(radius * Math.cos(theta), radius * Math.sin(theta), z));
    }
  }
  const ob = 0;
  const ot = n;
  const ib = 2 * n;
  const it = 3 * n;
  const faces: number[][] = [];
  for (let i = 0; i < n; i += 1) {
    const next = (i + 1) % n;
    faces.push([ob + i, ob + next, ot + next, ot + i]);
    faces.push([ib + i, it + i, it + next, ib + next]);
    faces.push([ob + i, ib + i, ib + next, ob + next]);
    faces.push([ot + i, ot + next, it + next, it + i]);
  }
  return { vertices, faces };
}

/** Pipe segment between two points in the X–Z plane (X along the run). */
export function pipeSegment(
  start: { x: number; z: number },
  end: { x: number; z: number },
  outerRadius: number,
  innerRadius: number,
  segments = 24,
): { mesh: Mesh; position: Vec3 } {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const length = Math.hypot(dx, dz);
  const ux = length > 0 ? dx / length : 1;
  const uz = length > 0 ? dz / length : 0;
  const local = tubeMesh(segments, outerRadius, innerRadius, length);
  const midX = (start.x + end.x) / 2;
  const midZ = (start.z + end.z) / 2;
  // Local Z follows the pipe axis; local X is the perpendicular in the X–Z plane.
  const mesh: Mesh = {
    vertices: local.vertices.map((vertex) =>
      v3(
        vertex.x * -uz + vertex.z * ux,
        vertex.y,
        vertex.x * ux + vertex.z * uz,
      ),
    ),
    faces: local.faces.map((face) => [...face]),
  };
  return { mesh, position: v3(midX, 0, midZ) };
}

/** Box with a top face that slopes along X (used for bedding on a graded invert). */
export function slopedBox(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  zTop0: number,
  zTop1: number,
  thickness: number,
): Mesh {
  const vertices: Vec3[] = [
    v3(x0, y0, zTop0),
    v3(x1, y0, zTop1),
    v3(x1, y1, zTop1),
    v3(x0, y1, zTop0),
    v3(x0, y0, zTop0 - thickness),
    v3(x1, y0, zTop1 - thickness),
    v3(x1, y1, zTop1 - thickness),
    v3(x0, y1, zTop0 - thickness),
  ];
  const faces = [
    [0, 1, 2, 3],
    [7, 6, 5, 4],
    [0, 4, 5, 1],
    [1, 5, 6, 2],
    [2, 6, 7, 3],
    [3, 7, 4, 0],
  ];
  return { vertices, faces };
}

// ---------------------------------------------------------------------------
// Wall panelling around rectangular openings
// ---------------------------------------------------------------------------

export interface WallOpening {
  /** Offset of the opening from the start of the wall, m. */
  startM: number;
  widthM: number;
  heightM: number;
  sillM: number;
}

export interface WallPanel {
  kind: 'pier' | 'sill' | 'header';
  /** Centre offset from the start of the wall, m. */
  centerM: number;
  widthM: number;
  /** Bottom of the panel above the wall base, m. */
  bottomM: number;
  heightM: number;
}

/**
 * Split a wall into solid rectangles around its openings.
 *
 * The panels tile the wall exactly once: full-height piers between openings,
 * a sill block under each opening and a header block above it. The panel areas
 * therefore add up to `length × height − Σ(opening width × height)`.
 */
export function wallPanels(lengthM: number, heightM: number, openings: WallOpening[]): WallPanel[] {
  if (!(lengthM > 0) || !(heightM > 0)) return [];
  const cleaned = openings
    .filter(
      (opening) =>
        opening.widthM > 0 &&
        opening.heightM > 0 &&
        opening.sillM < heightM &&
        opening.startM < lengthM,
    )
    .map((opening) => ({
      startM: Math.max(0, opening.startM),
      widthM: Math.min(opening.widthM, lengthM - Math.max(0, opening.startM)),
      heightM: Math.min(opening.heightM, heightM - opening.sillM),
      sillM: Math.max(0, opening.sillM),
    }))
    .filter((opening) => opening.widthM > 0 && opening.heightM > 0)
    .sort((a, b) => a.startM - b.startM);

  const panels: WallPanel[] = [];
  let cursor = 0;
  for (const opening of cleaned) {
    if (opening.startM < cursor) continue; // overlapping openings are rejected, not merged
    if (opening.startM > cursor) {
      panels.push({
        kind: 'pier',
        centerM: (cursor + opening.startM) / 2,
        widthM: opening.startM - cursor,
        bottomM: 0,
        heightM,
      });
    }
    if (opening.sillM > 0) {
      panels.push({
        kind: 'sill',
        centerM: opening.startM + opening.widthM / 2,
        widthM: opening.widthM,
        bottomM: 0,
        heightM: opening.sillM,
      });
    }
    const headerBottom = opening.sillM + opening.heightM;
    if (headerBottom < heightM) {
      panels.push({
        kind: 'header',
        centerM: opening.startM + opening.widthM / 2,
        widthM: opening.widthM,
        bottomM: headerBottom,
        heightM: heightM - headerBottom,
      });
    }
    cursor = opening.startM + opening.widthM;
  }
  if (cursor < lengthM) {
    panels.push({ kind: 'pier', centerM: (cursor + lengthM) / 2, widthM: lengthM - cursor, bottomM: 0, heightM });
  }
  return panels;
}

function addWall(
  parts: AssemblyPart[],
  options: {
    name: string;
    lengthM: number;
    heightM: number;
    thicknessM: number;
    axis: 'x' | 'y';
    offsetM: number;
    startM: number;
    baseZM: number;
    openings: WallOpening[];
    wallMaterialId: string;
    lintelMaterialId: string;
  },
): { wallVolumeM3: number; openingAreaM2: number } {
  const { lengthM, heightM, thicknessM, axis, offsetM, startM, baseZM } = options;
  const panels = wallPanels(lengthM, heightM, options.openings);
  let wallVolumeM3 = 0;
  let pierCount = 0;
  let sillCount = 0;
  let headerCount = 0;
  for (const panel of panels) {
    const materialId = panel.kind === 'header' ? options.lintelMaterialId : options.wallMaterialId;
    const role: ElementRole = panel.kind === 'header' ? 'lintel' : 'wall';
    const label =
      panel.kind === 'pier' ? `pier ${(pierCount += 1)}` : panel.kind === 'sill' ? `sill ${(sillCount += 1)}` : `lintel ${(headerCount += 1)}`;
    const along = startM + panel.centerM;
    const z = baseZM + panel.bottomM + panel.heightM / 2;
    if (axis === 'x') {
      parts.push(
        part(
          `${options.name} ${label}`,
          role,
          [panel.widthM, thicknessM, panel.heightM],
          [along, offsetM, z],
          materialId,
        ),
      );
    } else {
      parts.push(
        part(
          `${options.name} ${label}`,
          role,
          [thicknessM, panel.widthM, panel.heightM],
          [offsetM, along, z],
          materialId,
        ),
      );
    }
    if (role === 'wall') wallVolumeM3 += panel.widthM * panel.heightM * thicknessM;
  }
  const grossArea = lengthM * heightM;
  const solidArea = panels.reduce((sum, panel) => sum + panel.widthM * panel.heightM, 0);
  return { wallVolumeM3, openingAreaM2: Math.max(0, grossArea - solidArea) };
}

/** Evenly spaced opening starts for `count` windows on a wall of `lengthM`. */
function spreadOpenings(count: number, lengthM: number, widthM: number): number[] {
  if (count <= 0 || widthM <= 0) return [];
  const gap = (lengthM - count * widthM) / (count + 1);
  if (!(gap > 0)) return [];
  return Array.from({ length: count }, (_, index) => gap + index * (widthM + gap));
}

// ---------------------------------------------------------------------------
// Shared take-off plumbing
// ---------------------------------------------------------------------------

function toSceneObject(entry: AssemblyPart): SceneObject {
  return {
    id: newId(),
    name: entry.name,
    mesh: entry.mesh,
    position: { ...entry.position },
    rotation: v3(),
    scale: v3(1, 1, 1),
    color: entry.color,
    materialId: entry.materialId,
    visible: true,
    modifiers: [],
  };
}

/** Turn built parts into editable scene objects (the modeler's document units). */
export function assemblyToObjects(parts: AssemblyPart[]): SceneObject[] {
  return parts.map(toSceneObject);
}

function measuredVolume(entry: AssemblyPart): number {
  return measureVolume(transformedMesh(entry.mesh, { position: entry.position })).volumeM3;
}

function assembleTakeoff(
  parts: AssemblyPart[],
  calculations: TakeoffCalculation[],
  options: {
    assumptions: string[];
    limitations: string[];
    warnings: string[];
    totals: Omit<AssemblyTakeoff['totals'], 'volumeM3' | 'massKg' | 'costInr'>;
  },
): AssemblyTakeoff {
  const objects = assemblyToObjects(parts);
  const bom = estimateBom(objects);
  const warnings = [...options.warnings];
  let unmeasured = 0;
  for (const entry of parts) {
    const world = transformedMesh(entry.mesh, { position: entry.position });
    const volume = measureVolume(world);
    const surface = measureSurface(world);
    if (volume.status !== 'calculated') {
      unmeasured += 1;
      warnings.push(`${entry.name}: ${volume.issues.map((issue) => issue.detail).join(' ')}`);
    }
    if (surface.status !== 'calculated') {
      warnings.push(`${entry.name}: ${surface.issues.map((issue) => issue.detail).join(' ')}`);
    }
  }
  for (const material of new Set(parts.map((entry) => entry.materialId))) {
    if (!MATERIALS.some((spec) => spec.id === material)) {
      warnings.push(`Material "${material}" is not in the catalogue, so its rate is unknown.`);
    }
  }
  return {
    parts,
    bom,
    lines: bom.lines,
    calculations,
    totals: {
      ...options.totals,
      volumeM3: bom.totalVolumeM3,
      massKg: bom.totalMassKg,
      costInr: bom.totalCostInr,
    },
    assumptions: options.assumptions,
    limitations: options.limitations,
    warnings,
    unmeasuredParts: unmeasured,
  };
}

function numeric(values: AssemblyValues, key: string, fallback: number): number {
  const value = values[key];
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sumMeasured(parts: AssemblyPart[], roles: ElementRole[]): number {
  return parts
    .filter((entry) => roles.includes(entry.role))
    .reduce((total, entry) => total + measuredVolume(entry), 0);
}

// ---------------------------------------------------------------------------
// 1. Small house (single storey, brick walls, RCC roof)
// ---------------------------------------------------------------------------

const HOUSE_PARAMS: ParamDef[] = [
  { key: 'lengthM', label: 'Plan length', unit: 'm', min: 4, max: 30, step: 0.1, default: 9, group: 'Plan' },
  { key: 'widthM', label: 'Plan width', unit: 'm', min: 3, max: 20, step: 0.1, default: 7.5, group: 'Plan' },
  { key: 'storeyHeightM', label: 'Wall height', unit: 'm', min: 2.4, max: 4.5, step: 0.05, default: 3, group: 'Plan' },
  { key: 'wallThicknessMm', label: 'Wall thickness', unit: 'mm', min: 100, max: 450, step: 10, default: 230, group: 'Plan' },
  { key: 'plinthHeightMm', label: 'Plinth height', unit: 'mm', min: 0, max: 1200, step: 25, default: 450, group: 'Plan' },
  { key: 'slabThicknessMm', label: 'Roof slab', unit: 'mm', min: 75, max: 300, step: 5, default: 125, group: 'Structure' },
  { key: 'steelKgPerM3', label: 'Steel ratio', unit: 'nr', min: 40, max: 200, step: 5, default: 90, group: 'Structure', note: 'kg per m³ of RCC, from your structural design' },
  { key: 'parapetHeightMm', label: 'Parapet height', unit: 'mm', min: 0, max: 1500, step: 50, default: 900, group: 'Structure' },
  { key: 'doorWidthMm', label: 'Door width', unit: 'mm', min: 700, max: 2400, step: 50, default: 1050, group: 'Openings' },
  { key: 'doorHeightMm', label: 'Door height', unit: 'mm', min: 1800, max: 2700, step: 50, default: 2100, group: 'Openings' },
  { key: 'windowWidthMm', label: 'Window width', unit: 'mm', min: 600, max: 3000, step: 50, default: 1200, group: 'Openings' },
  { key: 'windowHeightMm', label: 'Window height', unit: 'mm', min: 600, max: 2400, step: 50, default: 1350, group: 'Openings' },
  { key: 'windowSillMm', label: 'Window sill', unit: 'mm', min: 300, max: 1800, step: 50, default: 900, group: 'Openings' },
];

const HOUSE_MATERIALS: MaterialSlotDef[] = [
  { key: 'wall', label: 'Walling', defaultMaterialId: 'brick_class_a', optionIds: ['brick_class_a', 'brick_modular', 'flyash_brick', 'aac_block'] },
  { key: 'concrete', label: 'RCC', defaultMaterialId: 'concrete_m25', optionIds: ['concrete_m20', 'concrete_m25', 'concrete_m30'] },
  { key: 'plinth', label: 'Plinth / PCC', defaultMaterialId: 'concrete_m20', optionIds: ['concrete_m20', 'concrete_m25'] },
  { key: 'finish', label: 'Floor finish', defaultMaterialId: 'tiles_vitrified', optionIds: ['tiles_vitrified', 'concrete_m30'] },
];

function buildHouse(values: AssemblyValues, materials: AssemblyMaterials): AssemblyPart[] {
  const lengthM = clamp(numeric(values, 'lengthM', 9), 4, 30);
  const widthM = clamp(numeric(values, 'widthM', 7.5), 3, 20);
  const heightM = clamp(numeric(values, 'storeyHeightM', 3), 2.4, 4.5);
  const thickness = clamp(numeric(values, 'wallThicknessMm', 230) / 1000, 0.1, Math.min(lengthM, widthM) / 4);
  const plinth = clamp(numeric(values, 'plinthHeightMm', 450) / 1000, 0, 1.2);
  const slabT = clamp(numeric(values, 'slabThicknessMm', 125) / 1000, 0.075, 0.3);
  const parapetH = clamp(numeric(values, 'parapetHeightMm', 900) / 1000, 0, 1.5);
  const doorW = clamp(numeric(values, 'doorWidthMm', 1050) / 1000, 0.7, lengthM - 0.4);
  const doorH = clamp(numeric(values, 'doorHeightMm', 2100) / 1000, 1.8, heightM - 0.2);
  const winW = clamp(numeric(values, 'windowWidthMm', 1200) / 1000, 0.6, lengthM - 0.4);
  const winH = clamp(numeric(values, 'windowHeightMm', 1350) / 1000, 0.6, heightM - 0.3);
  const sill = clamp(numeric(values, 'windowSillMm', 900) / 1000, 0.3, Math.max(0.35, heightM - winH - 0.15));

  const wallMaterialId = materials.wall ?? 'brick_class_a';
  const concreteMaterialId = materials.concrete ?? 'concrete_m25';
  const plinthMaterialId = materials.plinth ?? 'concrete_m20';

  const parts: AssemblyPart[] = [];
  const halfL = lengthM / 2;
  const halfW = widthM / 2;

  // Plinth slab: everything sits on top of it.
  parts.push(
    part('Plinth slab', 'plinth', [lengthM, widthM, plinth], [0, 0, plinth / 2], plinthMaterialId),
  );

  const doorStart = (lengthM - doorW) / 2;
  const southOpenings: WallOpening[] = [{ startM: doorStart, widthM: doorW, heightM: doorH, sillM: 0 }];
  for (const [spanStart, spanEnd] of [
    [0, doorStart],
    [doorStart + doorW, lengthM],
  ]) {
    const span = spanEnd - spanStart;
    if (span >= winW + 0.3) {
      southOpenings.push({
        startM: spanStart + (span - winW) / 2,
        widthM: winW,
        heightM: winH,
        sillM: sill,
      });
    }
  }

  const longWallWindowCount = Math.max(1, Math.min(4, Math.floor(lengthM / (winW + 0.9))));
  const northOpenings: WallOpening[] = spreadOpenings(longWallWindowCount, lengthM, winW).map((startM) => ({
    startM,
    widthM: winW,
    heightM: winH,
    sillM: sill,
  }));

  const sideLength = Math.max(0, widthM - 2 * thickness);
  const sideWindowCount = Math.max(0, Math.min(2, Math.floor(sideLength / (winW + 0.9))));
  const sideOpenings: WallOpening[] = spreadOpenings(sideWindowCount, sideLength, winW).map((startM) => ({
    startM,
    widthM: winW,
    heightM: winH,
    sillM: sill,
  }));

  const wallOptions = {
    lengthM,
    heightM,
    thicknessM: thickness,
    baseZM: plinth,
    wallMaterialId,
    lintelMaterialId: concreteMaterialId,
  };
  addWall(parts, {
    ...wallOptions,
    name: 'South wall',
    axis: 'x',
    offsetM: -halfW + thickness / 2,
    startM: -halfL,
    openings: southOpenings,
  });
  addWall(parts, {
    ...wallOptions,
    name: 'North wall',
    axis: 'x',
    offsetM: halfW - thickness / 2,
    startM: -halfL,
    openings: northOpenings,
  });
  addWall(parts, {
    ...wallOptions,
    name: 'West wall',
    axis: 'y',
    offsetM: -halfL + thickness / 2,
    startM: -widthM / 2 + thickness,
    lengthM: sideLength,
    openings: sideOpenings,
  });
  addWall(parts, {
    ...wallOptions,
    name: 'East wall',
    axis: 'y',
    offsetM: halfL - thickness / 2,
    startM: -widthM / 2 + thickness,
    lengthM: sideLength,
    openings: sideOpenings,
  });

  // Roof slab sits on the walls; the parapet sits on the slab edge.
  parts.push(
    part('Roof slab', 'slab', [lengthM, widthM, slabT], [0, 0, plinth + heightM + slabT / 2], concreteMaterialId),
  );
  if (parapetH > 0) {
    const parT = thickness;
    const parZ = plinth + heightM + slabT + parapetH / 2;
    parts.push(
      part('Parapet south', 'wall', [lengthM, parT, parapetH], [0, -halfW + parT / 2, parZ], wallMaterialId),
      part('Parapet north', 'wall', [lengthM, parT, parapetH], [0, halfW - parT / 2, parZ], wallMaterialId),
      part('Parapet west', 'wall', [parT, widthM - 2 * parT, parapetH], [-halfL + parT / 2, 0, parZ], wallMaterialId),
      part('Parapet east', 'wall', [parT, widthM - 2 * parT, parapetH], [halfL - parT / 2, 0, parZ], wallMaterialId),
    );
  }

  return parts;
}

function takeoffHouse(values: AssemblyValues, materials: AssemblyMaterials): AssemblyTakeoff {
  const parts = buildHouse(values, materials);
  const thickness = clamp(numeric(values, 'wallThicknessMm', 230) / 1000, 0.1, 5);
  const lengthM = clamp(numeric(values, 'lengthM', 9), 4, 30);
  const widthM = clamp(numeric(values, 'widthM', 7.5), 3, 20);
  const heightM = clamp(numeric(values, 'storeyHeightM', 3), 2.4, 4.5);
  const slabT = clamp(numeric(values, 'slabThicknessMm', 125) / 1000, 0.075, 0.3);
  const steelRatio = clamp(numeric(values, 'steelKgPerM3', 90), 0, 200);
  const tEff = clamp(thickness, 0.1, Math.min(lengthM, widthM) / 4);
  const innerLength = Math.max(0, lengthM - 2 * tEff);
  const innerWidth = Math.max(0, widthM - 2 * tEff);
  const floorAreaM2 = innerLength * innerWidth;
  const ceilingAreaM2 = floorAreaM2;

  const masonryM3 = sumMeasured(parts, ['wall']);
  const rccM3 = sumMeasured(parts, ['slab', 'lintel']);
  const plinthM3 = sumMeasured(parts, ['plinth']);
  const houseWallM3 = parts
    .filter((entry) => entry.role === 'wall' && !entry.name.startsWith('Parapet'))
    .reduce((total, entry) => total + measuredVolume(entry), 0);
  // Wall face area: measured wall volume / wall thickness (one face of each wall).
  const wallFaceAreaM2 = tEff > 0 ? houseWallM3 / tEff : 0;

  const slabSoffitM2 = lengthM * widthM;
  const slabEdgeM2 = 2 * (lengthM + widthM) * slabT;
  const rcc = rccQuantity({
    concreteVolumeM3: rccM3,
    concreteGrade: materials.concrete ?? 'concrete_m25',
    steelKgPerM3: steelRatio,
    formworkAreaM2: slabSoffitM2 + slabEdgeM2,
    wastagePercent: 3,
  });

  const masonry = masonryQuantity({
    wallAreaM2: tEff > 0 ? masonryM3 / tEff : 0,
    thicknessM: tEff,
    brick: { lengthMm: 230, widthMm: 115, heightMm: 75 },
    jointM: 0.01,
    wastagePercent: 5,
  });

  const paint = paintQuantity({
    netAreaM2: wallFaceAreaM2 + ceilingAreaM2,
    coats: 2,
    coverageM2PerLitre: 9.5,
    wastagePercent: 5,
  });

  const tiles = tileQuantity({
    areaM2: floorAreaM2,
    tileLengthMm: 600,
    tileWidthMm: 600,
    jointMm: 3,
    cuttingWastePercent: 8,
  });

  const warnings: string[] = [];
  if (masonryM3 <= 0) warnings.push('The wall volume measured zero; check the wall thickness against the plan size.');
  if (rccM3 <= 0) warnings.push('No RCC volume was measured.');

  return assembleTakeoff(parts, [
      { id: 'rcc', title: 'RCC roof + lintels', result: rcc },
      { id: 'masonry', title: 'Brick masonry', result: masonry },
      { id: 'paint', title: 'Emulsion paint (2 coats)', result: paint },
      { id: 'tiles', title: 'Floor tiles 600 × 600', result: tiles },
    ], {
      assumptions: [
        `Internal floor area ${floorAreaM2.toFixed(2)} m² after the ${(tEff * 1000).toFixed(0)} mm walls.`,
        'Windows sit one on each short wall and are spread evenly on the long walls; the door is centred on the south wall.',
        'Bricks are 230 × 115 × 75 mm with 10 mm joints; 5% wastage; dry mortar factor 1.3.',
        'Paint area is the internal wall face plus the ceiling; external painting and plaster are excluded.',
        'Wall face area comes from measured wall volume ÷ thickness, so openings are already deducted.',
      ],
      limitations: [
        'The parapet is modelled as plain brickwork; coping, flashings and rainwater outlets are not included.',
        'No staircase, doors, windows, frames, shutters, plumbing or electrical items are modelled.',
        'Reinforcement is a ratio of the measured RCC volume, not a bar-bending schedule; no beam/column design is performed.',
        'Tile layout, skirting and pattern direction are not modelled; cutting waste is the only allowance.',
      ],
      warnings,
      totals: {
        concreteM3: rccM3 + plinthM3,
        masonryM3,
        steelKg: rcc.steelKg,
        formworkM2: rcc.formworkAreaM2,
        earthworkM3: 0,
        paintM2: wallFaceAreaM2 + ceilingAreaM2,
        floorAreaM2,
        pipeLengthM: 0,
      },
    });
}

// ---------------------------------------------------------------------------
// 2. Multi-storey RCC frame
// ---------------------------------------------------------------------------

const MULTI_PARAMS: ParamDef[] = [
  { key: 'lengthM', label: 'Plan length', unit: 'm', min: 6, max: 60, step: 0.5, default: 18, group: 'Plan' },
  { key: 'widthM', label: 'Plan width', unit: 'm', min: 6, max: 40, step: 0.5, default: 12, group: 'Plan' },
  { key: 'baysX', label: 'Bays along length', unit: 'nr', min: 1, max: 8, step: 1, default: 4, group: 'Plan' },
  { key: 'baysY', label: 'Bays along width', unit: 'nr', min: 1, max: 8, step: 1, default: 3, group: 'Plan' },
  { key: 'storeys', label: 'Storeys', unit: 'nr', min: 1, max: 12, step: 1, default: 3, group: 'Frame' },
  { key: 'storeyHeightM', label: 'Storey height', unit: 'm', min: 2.7, max: 5, step: 0.05, default: 3.3, group: 'Frame' },
  { key: 'columnSizeMm', label: 'Column size', unit: 'mm', min: 200, max: 900, step: 25, default: 300, group: 'Frame' },
  { key: 'beamWidthMm', label: 'Beam width', unit: 'mm', min: 150, max: 600, step: 25, default: 300, group: 'Frame' },
  { key: 'beamDepthMm', label: 'Beam depth below slab', unit: 'mm', min: 200, max: 1200, step: 25, default: 450, group: 'Frame' },
  { key: 'slabThicknessMm', label: 'Slab thickness', unit: 'mm', min: 100, max: 400, step: 5, default: 125, group: 'Frame' },
  { key: 'footingSizeM', label: 'Footing size', unit: 'm', min: 0.8, max: 5, step: 0.1, default: 1.8, group: 'Foundation' },
  { key: 'footingThicknessMm', label: 'Footing thickness', unit: 'mm', min: 200, max: 1200, step: 25, default: 450, group: 'Foundation' },
  { key: 'steelKgPerM3', label: 'Steel ratio', unit: 'nr', min: 40, max: 250, step: 5, default: 110, group: 'Rates', note: 'kg per m³ of RCC, from your structural design' },
];

const MULTI_MATERIALS: MaterialSlotDef[] = [
  { key: 'concrete', label: 'RCC grade', defaultMaterialId: 'concrete_m25', optionIds: ['concrete_m20', 'concrete_m25', 'concrete_m30'] },
];

function buildMultiStorey(values: AssemblyValues, materials: AssemblyMaterials): AssemblyPart[] {
  const lengthM = clamp(numeric(values, 'lengthM', 18), 6, 60);
  const widthM = clamp(numeric(values, 'widthM', 12), 6, 40);
  const baysX = Math.round(clamp(numeric(values, 'baysX', 4), 1, 8));
  const baysY = Math.round(clamp(numeric(values, 'baysY', 3), 1, 8));
  const storeys = Math.round(clamp(numeric(values, 'storeys', 3), 1, 12));
  const storeyH = clamp(numeric(values, 'storeyHeightM', 3.3), 2.7, 5);
  const col = clamp(numeric(values, 'columnSizeMm', 300) / 1000, 0.2, 0.9);
  const beamW = clamp(numeric(values, 'beamWidthMm', 300) / 1000, 0.15, 0.6);
  const beamD = clamp(numeric(values, 'beamDepthMm', 450) / 1000, 0.2, 1.2);
  const slabT = clamp(Math.min(numeric(values, 'slabThicknessMm', 125) / 1000, storeyH / 4), 0.1, 0.4);
  const footM = Math.min(
    clamp(numeric(values, 'footingSizeM', 1.8), 0.8, 5),
    lengthM / baysX - 0.1,
    widthM / baysY - 0.1,
  );
  const footT = clamp(numeric(values, 'footingThicknessMm', 450) / 1000, 0.2, 1.2);
  const materialId = materials.concrete ?? 'concrete_m25';

  const xs = Array.from({ length: baysX + 1 }, (_, index) => -lengthM / 2 + (index * lengthM) / baysX);
  const ys = Array.from({ length: baysY + 1 }, (_, index) => -widthM / 2 + (index * widthM) / baysY);
  const parts: AssemblyPart[] = [];

  for (const x of xs) {
    for (const y of ys) {
      parts.push(part(`Footing ${x.toFixed(1)}/${y.toFixed(1)}`, 'footing', [footM, footM, footT], [x, y, -footT / 2], materialId));
    }
  }

  // Columns stop at the soffit of the beams they support, so no column volume
  // is counted twice inside a beam.
  const clearStorey = Math.max(0.4, storeyH - slabT - beamD);
  for (let storey = 0; storey < storeys; storey += 1) {
    const base = storey * storeyH;
    for (const x of xs) {
      for (const y of ys) {
        parts.push(
          part(
            `Column L${storey + 1} ${x.toFixed(1)}/${y.toFixed(1)}`,
            'column',
            [col, col, clearStorey],
            [x, y, base + clearStorey / 2],
            materialId,
          ),
        );
      }
    }
  }

  const bayLengthY = widthM / baysY;
  const secondaryLength = Math.max(0, bayLengthY - beamW);
  for (let floor = 1; floor <= storeys; floor += 1) {
    const level = floor * storeyH;
    const slabBottom = level - slabT;
    const beamCentreZ = slabBottom - beamD / 2;
    parts.push(part(`Slab L${floor}`, 'slab', [lengthM, widthM, slabT], [0, 0, level - slabT / 2], materialId));
    for (const y of ys) {
      parts.push(
        part(`Beam X L${floor} y=${y.toFixed(1)}`, 'beam', [lengthM, beamW, beamD], [0, y, beamCentreZ], materialId),
      );
    }
    // Secondary beams frame between the primary beams instead of crossing them.
    if (secondaryLength > 0.05) {
      for (const x of xs) {
        for (let bay = 0; bay < baysY; bay += 1) {
          const centre = -widthM / 2 + bay * bayLengthY + bayLengthY / 2;
          parts.push(
            part(
              `Beam Y L${floor} x=${x.toFixed(1)} bay ${bay + 1}`,
              'beam',
              [beamW, secondaryLength, beamD],
              [x, centre, beamCentreZ],
              materialId,
            ),
          );
        }
      }
    }
  }

  return parts;
}

function takeoffMultiStorey(values: AssemblyValues, materials: AssemblyMaterials): AssemblyTakeoff {
  const parts = buildMultiStorey(values, materials);
  const lengthM = clamp(numeric(values, 'lengthM', 18), 6, 60);
  const widthM = clamp(numeric(values, 'widthM', 12), 6, 40);
  const baysX = Math.round(clamp(numeric(values, 'baysX', 4), 1, 8));
  const baysY = Math.round(clamp(numeric(values, 'baysY', 3), 1, 8));
  const storeys = Math.round(clamp(numeric(values, 'storeys', 3), 1, 12));
  const storeyH = clamp(numeric(values, 'storeyHeightM', 3.3), 2.7, 5);
  const col = clamp(numeric(values, 'columnSizeMm', 300) / 1000, 0.2, 0.9);
  const beamW = clamp(numeric(values, 'beamWidthMm', 300) / 1000, 0.15, 0.6);
  const beamD = clamp(numeric(values, 'beamDepthMm', 450) / 1000, 0.2, 1.2);
  const slabT = clamp(Math.min(numeric(values, 'slabThicknessMm', 125) / 1000, storeyH / 4), 0.1, 0.4);
  const requestedFooting = clamp(numeric(values, 'footingSizeM', 1.8), 0.8, 5);
  const footM = Math.min(requestedFooting, lengthM / baysX - 0.1, widthM / baysY - 0.1);
  const footT = clamp(numeric(values, 'footingThicknessMm', 450) / 1000, 0.2, 1.2);
  const steelRatio = clamp(numeric(values, 'steelKgPerM3', 110), 0, 250);

  const nodes = (baysX + 1) * (baysY + 1);
  const clearStorey = Math.max(0.4, storeyH - slabT - beamD);
  const secondaryLength = Math.max(0, widthM / baysY - beamW);
  const secondaryBeamVolume = (baysX + 1) * baysY * secondaryLength * beamW * beamD;
  const concreteM3 =
    nodes * footM * footM * footT +
    nodes * storeys * col * col * clearStorey +
    storeys * ((baysY + 1) * lengthM * beamW * beamD) +
    storeys * secondaryBeamVolume +
    storeys * lengthM * widthM * slabT;

  const formworkM2 =
    nodes * 4 * footM * footT +
    nodes * storeys * 4 * col * clearStorey +
    storeys * (baysY + 1) * lengthM * (2 * beamD + beamW) +
    storeys * (baysX + 1) * baysY * secondaryLength * (2 * beamD + beamW) +
    storeys * (lengthM * widthM + 2 * (lengthM + widthM) * slabT);

  const measuredConcreteM3 = sumMeasured(parts, ['footing', 'column', 'beam', 'slab']);
  const floorAreaM2 = storeys * lengthM * widthM;

  const rcc = rccQuantity({
    concreteVolumeM3: measuredConcreteM3,
    concreteGrade: materials.concrete ?? 'concrete_m25',
    steelKgPerM3: steelRatio,
    formworkAreaM2: formworkM2,
    wastagePercent: 3,
  });

  const warnings: string[] = [];
  if (footM < requestedFooting - 1e-9) {
    warnings.push(
      `Footing size reduced from ${requestedFooting.toFixed(2)} m to ${footM.toFixed(2)} m to keep footings from overlapping at this bay spacing.`,
    );
  }
  const deviation = concreteM3 > 0 ? Math.abs(measuredConcreteM3 - concreteM3) / concreteM3 : 0;
  if (deviation > 0.01) {
    warnings.push(
      `Measured concrete (${measuredConcreteM3.toFixed(2)} m³) differs from the parametric check (${concreteM3.toFixed(2)} m³) by ${(deviation * 100).toFixed(2)}%.`,
    );
  }

  return assembleTakeoff(
    parts,
    [{ id: 'rcc', title: 'RCC frame (footings, columns, beams, slabs)', result: rcc }],
    {
      assumptions: [
        `${nodes} grid nodes, ${storeys} storey/storeys at ${storeyH.toFixed(2)} m.`,
        'Columns stop at the slab soffit and beams sit below the slab, so no concrete volume is counted twice.',
        'Beam depth is the clear depth below the slab soffit; slab thickness is additional.',
        `Formwork: footing sides, column four sides, beam sides + soffit, slab soffit + edges (${formworkM2.toFixed(1)} m²).`,
        `Floor area ${floorAreaM2.toFixed(0)} m²; concrete intensity ${(measuredConcreteM3 / Math.max(1, floorAreaM2)).toFixed(3)} m³/m².`,
      ],
      limitations: [
        'This is a structural frame template: infill walls, stairs, lift core, finishes, facades and MEP are not modelled.',
        'Reinforcement comes from the kg/m³ ratio you supply; no member design, load combination or bar schedule is performed.',
        'Formwork areas are contact areas of the modelled boxes and ignore beam–column intersections and re-use allowances.',
        'No foundation bearing check is performed; footing size is your input.',
      ],
      warnings,
      totals: {
        concreteM3: measuredConcreteM3,
        masonryM3: 0,
        steelKg: rcc.steelKg,
        formworkM2,
        earthworkM3: 0,
        paintM2: 0,
        floorAreaM2,
        pipeLengthM: 0,
      },
    },
  );
}

// ---------------------------------------------------------------------------
// 3. Urban road section
// ---------------------------------------------------------------------------

const ROAD_PARAMS: ParamDef[] = [
  { key: 'lengthM', label: 'Length', unit: 'm', min: 10, max: 5000, step: 5, default: 100, group: 'Geometry' },
  { key: 'carriagewayWidthM', label: 'Carriageway width', unit: 'm', min: 3, max: 30, step: 0.25, default: 7, group: 'Geometry' },
  { key: 'footpathWidthM', label: 'Footpath (each side)', unit: 'm', min: 0, max: 6, step: 0.1, default: 1.5, group: 'Geometry' },
  { key: 'kerbWidthMm', label: 'Kerb width', unit: 'mm', min: 100, max: 600, step: 25, default: 300, group: 'Geometry' },
  { key: 'kerbHeightMm', label: 'Kerb height', unit: 'mm', min: 75, max: 450, step: 25, default: 150, group: 'Geometry' },
  { key: 'gsbMm', label: 'GSB thickness', unit: 'mm', min: 0, max: 600, step: 25, default: 200, group: 'Pavement layers' },
  { key: 'wmmMm', label: 'WMM thickness', unit: 'mm', min: 0, max: 500, step: 25, default: 250, group: 'Pavement layers' },
  { key: 'dbmMm', label: 'DBM thickness', unit: 'mm', min: 0, max: 200, step: 5, default: 50, group: 'Pavement layers' },
  { key: 'bcMm', label: 'BC thickness', unit: 'mm', min: 0, max: 100, step: 5, default: 40, group: 'Pavement layers' },
  { key: 'gsbDensity', label: 'GSB density', unit: 'nr', min: 1.6, max: 2.6, step: 0.05, default: 2.1, group: 'Layer densities', note: 'tonne per m³, compacted' },
  { key: 'wmmDensity', label: 'WMM density', unit: 'nr', min: 1.6, max: 2.6, step: 0.05, default: 2.2, group: 'Layer densities' },
  { key: 'dbmDensity', label: 'DBM density', unit: 'nr', min: 1.8, max: 2.8, step: 0.05, default: 2.35, group: 'Layer densities' },
  { key: 'bcDensity', label: 'BC density', unit: 'nr', min: 1.8, max: 2.8, step: 0.05, default: 2.35, group: 'Layer densities' },
];

const ROAD_MATERIALS: MaterialSlotDef[] = [
  { key: 'granular', label: 'GSB / WMM', defaultMaterialId: 'aggregate_20', optionIds: ['aggregate_20', 'sand_m'] },
  { key: 'bituminous', label: 'DBM / BC', defaultMaterialId: 'bituminous_mix', optionIds: ['bituminous_mix'] },
  { key: 'concrete', label: 'Kerb / footpath', defaultMaterialId: 'concrete_m20', optionIds: ['concrete_m20', 'concrete_m25', 'concrete_m30'] },
];

interface RoadLayers {
  gsb: number;
  wmm: number;
  dbm: number;
  bc: number;
}

function roadLayers(values: AssemblyValues): RoadLayers {
  return {
    gsb: clamp(numeric(values, 'gsbMm', 200) / 1000, 0, 0.6),
    wmm: clamp(numeric(values, 'wmmMm', 250) / 1000, 0, 0.5),
    dbm: clamp(numeric(values, 'dbmMm', 50) / 1000, 0, 0.2),
    bc: clamp(numeric(values, 'bcMm', 40) / 1000, 0, 0.1),
  };
}

function buildRoad(values: AssemblyValues, materials: AssemblyMaterials): AssemblyPart[] {
  const lengthM = clamp(numeric(values, 'lengthM', 100), 10, 5000);
  const carriageway = clamp(numeric(values, 'carriagewayWidthM', 7), 3, 30);
  const footpath = clamp(numeric(values, 'footpathWidthM', 1.5), 0, 6);
  const kerbW = clamp(numeric(values, 'kerbWidthMm', 300) / 1000, 0.1, 0.6);
  const kerbH = clamp(numeric(values, 'kerbHeightMm', 150) / 1000, 0.075, 0.45);
  const layers = roadLayers(values);
  const granularId = materials.granular ?? 'aggregate_20';
  const bituminousId = materials.bituminous ?? 'bituminous_mix';
  const concreteId = materials.concrete ?? 'concrete_m20';

  const parts: AssemblyPart[] = [];
  let z = 0;
  const push = (name: string, thickness: number, materialId: string) => {
    if (thickness <= 0) return;
    parts.push(
      part(name, 'road-layer', [lengthM, carriageway, thickness], [0, 0, z - thickness / 2], materialId),
    );
    z -= thickness;
  };
  push('Bituminous wearing course (BC)', layers.bc, bituminousId);
  push('Dense bituminous macadam (DBM)', layers.dbm, bituminousId);
  push('Wet mix macadam (WMM)', layers.wmm, granularId);
  push('Granular sub-base (GSB)', layers.gsb, granularId);

  for (const side of [-1, 1] as const) {
    const kerbY = side * (carriageway / 2 + kerbW / 2);
    parts.push(part(`Kerb ${side < 0 ? 'south' : 'north'}`, 'kerb', [lengthM, kerbW, kerbH], [0, kerbY, kerbH / 2], concreteId));
    if (footpath > 0) {
      const pathY = side * (carriageway / 2 + kerbW + footpath / 2);
      parts.push(
        part(
          `Footpath ${side < 0 ? 'south' : 'north'}`,
          'footpath',
          [lengthM, footpath, kerbH],
          [0, pathY, kerbH / 2],
          concreteId,
        ),
      );
    }
  }
  return parts;
}

function takeoffRoad(values: AssemblyValues, materials: AssemblyMaterials): AssemblyTakeoff {
  const parts = buildRoad(values, materials);
  const lengthM = clamp(numeric(values, 'lengthM', 100), 10, 5000);
  const carriageway = clamp(numeric(values, 'carriagewayWidthM', 7), 3, 30);
  const footpath = clamp(numeric(values, 'footpathWidthM', 1.5), 0, 6);
  const kerbW = clamp(numeric(values, 'kerbWidthMm', 300) / 1000, 0.1, 0.6);
  const kerbH = clamp(numeric(values, 'kerbHeightMm', 150) / 1000, 0.075, 0.45);
  const layers = roadLayers(values);

  const layerSpecs = [
    { id: 'gsb', title: 'Granular sub-base (GSB)', thickness: layers.gsb, density: numeric(values, 'gsbDensity', 2.1), loose: 1.25 },
    { id: 'wmm', title: 'Wet mix macadam (WMM)', thickness: layers.wmm, density: numeric(values, 'wmmDensity', 2.2), loose: 1.2 },
    { id: 'dbm', title: 'Dense bituminous macadam (DBM)', thickness: layers.dbm, density: numeric(values, 'dbmDensity', 2.35), loose: 1.05 },
    { id: 'bc', title: 'Bituminous concrete (BC)', thickness: layers.bc, density: numeric(values, 'bcDensity', 2.35), loose: 1.05 },
  ].filter((layer) => layer.thickness > 0);

  let tonnage = 0;
  let compactedM3 = 0;
  const calculations: TakeoffCalculation[] = [];
  const warnings: string[] = [];

  for (const layer of layerSpecs) {
    const result = roadLayerQuantity({
      lengthM,
      widthM: carriageway,
      thicknessM: layer.thickness,
      densityTPerM3: layer.density,
      looseFactor: layer.loose,
      wastagePercent: 2,
    });
    calculations.push({ id: layer.id, title: layer.title, result });
    tonnage += result.details.find((detail) => detail.label === 'Tonnage')?.value ?? 0;
    compactedM3 += result.details.find((detail) => detail.label === 'Compacted volume')?.value ?? 0;

    const namePrefix: Record<string, string> = {
      gsb: 'Granular sub-base',
      wmm: 'Wet mix macadam',
      dbm: 'Dense bituminous',
      bc: 'Bituminous wearing',
    };
    const measured = parts
      .filter((entry) => entry.role === 'road-layer' && entry.name.startsWith(namePrefix[layer.id]))
      .reduce((total, entry) => total + measuredVolume(entry), 0);
    const expected = lengthM * carriageway * layer.thickness;
    if (expected > 0 && Math.abs(measured - expected) / expected > 0.005) {
      warnings.push(`${layer.title}: measured ${measured.toFixed(2)} m³ against ${expected.toFixed(2)} m³ from L × W × t.`);
    }
  }

  const concreteM3 = sumMeasured(parts, ['kerb', 'footpath']);
  const footpathArea = footpath > 0 ? 2 * footpath * lengthM : 0;
  const kerbLength = 2 * lengthM;

  return assembleTakeoff(parts, calculations, {
      assumptions: [
        `Carriageway ${carriageway.toFixed(2)} m wide, ${lengthM.toFixed(0)} m long, ${footpath.toFixed(2)} m footpath each side.`,
        'Crust is stacked BC / DBM / WMM / GSB from the finished level down; each layer shares the carriageway width.',
        `Compacted crust thickness ${((layers.bc + layers.dbm + layers.wmm + layers.gsb) * 1000).toFixed(0)} mm.`,
        'Aggregate layers use a loose factor (GSB 1.25, WMM 1.20) and 2% wastage.',
        `Kerb ${(kerbW * 1000).toFixed(0)} mm wide × ${(kerbH * 1000).toFixed(0)} mm high on both edges; footpath slab is the same thickness as the kerb.`,
        `Pavement tonnage ${tonnage.toFixed(1)} t over ${compactedM3.toFixed(1)} m³ compacted.`,
        `Kerb length ${kerbLength.toFixed(0)} m; footpath area ${footpathArea.toFixed(1)} m².`,
      ],
      limitations: [
        'A constant width and thickness is assumed over the whole run. Split the run where the cross-section changes (widening, superelevation, junction).',
        'Compaction is a volume factor, not a field density/moisture acceptance test.',
        'No subgrade preparation, earthwork, drain, marking, signage, street lighting or utility duct is included.',
        'DBM/BC rates are an indicative catalogue figure; replace them with the hot-mix plant quotation before billing.',
      ],
      warnings,
      totals: {
        concreteM3,
        masonryM3: 0,
        steelKg: 0,
        formworkM2: 0,
        earthworkM3: 0,
        paintM2: 0,
        floorAreaM2: carriageway * lengthM,
        pipeLengthM: 0,
      },
  });
}

// ---------------------------------------------------------------------------
// 4. Drainage line
// ---------------------------------------------------------------------------

const DRAIN_PARAMS: ParamDef[] = [
  { key: 'lengthM', label: 'Run length', unit: 'm', min: 10, max: 500, step: 1, default: 60, group: 'Alignment' },
  { key: 'pipeDiameterMm', label: 'Pipe internal diameter', unit: 'mm', min: 110, max: 1200, step: 10, default: 300, group: 'Alignment' },
  { key: 'pipeWallMm', label: 'Pipe wall thickness', unit: 'mm', min: 3, max: 40, step: 1, default: 8, group: 'Alignment' },
  { key: 'slopePercent', label: 'Gradient', unit: '%', min: 0.2, max: 5, step: 0.05, default: 0.7, group: 'Alignment' },
  { key: 'invertStartM', label: 'Invert depth at start', unit: 'm', min: 0.6, max: 6, step: 0.05, default: 1.2, group: 'Alignment' },
  { key: 'chamberSpacingM', label: 'Chamber spacing', unit: 'm', min: 6, max: 60, step: 1, default: 15, group: 'Chambers' },
  { key: 'chamberSizeMm', label: 'Chamber outer size', unit: 'mm', min: 600, max: 2400, step: 50, default: 1200, group: 'Chambers' },
  { key: 'chamberWallMm', label: 'Chamber wall', unit: 'mm', min: 115, max: 450, step: 5, default: 230, group: 'Chambers' },
  { key: 'trenchWidthMm', label: 'Trench width', unit: 'mm', min: 400, max: 3000, step: 50, default: 900, group: 'Trench' },
  { key: 'beddingMm', label: 'Bedding thickness', unit: 'mm', min: 50, max: 400, step: 25, default: 150, group: 'Trench' },
  { key: 'baseThicknessMm', label: 'Chamber base slab', unit: 'mm', min: 75, max: 400, step: 25, default: 150, group: 'Trench' },
  { key: 'coverThicknessMm', label: 'Chamber cover slab', unit: 'mm', min: 75, max: 300, step: 25, default: 125, group: 'Trench' },
  { key: 'steelKgPerM3', label: 'Steel ratio (concrete)', unit: 'nr', min: 0, max: 200, step: 5, default: 60, group: 'Trench', note: 'kg per m³ of chamber/bedding concrete' },
];

const DRAIN_MATERIALS: MaterialSlotDef[] = [
  { key: 'pipe', label: 'Pipe', defaultMaterialId: 'pvc_pipe', optionIds: ['pvc_pipe'] },
  { key: 'masonry', label: 'Chamber walls', defaultMaterialId: 'brick_class_a', optionIds: ['brick_class_a', 'brick_modular', 'concrete_m20'] },
  { key: 'concrete', label: 'Base / cover / bedding', defaultMaterialId: 'concrete_m20', optionIds: ['concrete_m20', 'concrete_m25'] },
];

interface DrainNode {
  x: number;
  depthM: number;
}

interface DrainLayout {
  lengthM: number;
  nodes: DrainNode[];
  outerRadius: number;
  innerRadius: number;
  chamberOuter: number;
  chamberWall: number;
  trenchWidth: number;
  bedding: number;
  baseT: number;
  coverT: number;
}

function drainLayout(values: AssemblyValues): DrainLayout {
  const lengthM = clamp(numeric(values, 'lengthM', 60), 10, 500);
  const diameter = clamp(numeric(values, 'pipeDiameterMm', 300) / 1000, 0.11, 1.2);
  const wall = clamp(numeric(values, 'pipeWallMm', 8) / 1000, 0.003, Math.min(0.04, diameter / 2.5));
  const slope = clamp(numeric(values, 'slopePercent', 0.7), 0.2, 5) / 100;
  const invertStart = clamp(numeric(values, 'invertStartM', 1.2), 0.6, 6);
  const spacing = clamp(numeric(values, 'chamberSpacingM', 15), 6, 60);
  const chamberOuter = clamp(numeric(values, 'chamberSizeMm', 1200) / 1000, 0.6, 2.4);
  const chamberWall = clamp(numeric(values, 'chamberWallMm', 230) / 1000, 0.115, Math.min(0.45, chamberOuter / 4));
  const trenchWidth = clamp(numeric(values, 'trenchWidthMm', 900) / 1000, 0.4, 3);
  const bedding = clamp(numeric(values, 'beddingMm', 150) / 1000, 0.05, 0.4);
  const baseT = clamp(numeric(values, 'baseThicknessMm', 150) / 1000, 0.075, 0.4);
  const coverT = clamp(numeric(values, 'coverThicknessMm', 125) / 1000, 0.075, 0.3);

  const count = Math.max(2, Math.ceil(lengthM / spacing) + 1);
  const actualSpacing = lengthM / (count - 1);
  const nodes: DrainNode[] = Array.from({ length: count }, (_, index) => {
    const x = index * actualSpacing;
    return { x, depthM: invertStart + x * slope };
  });

  return {
    lengthM,
    nodes,
    outerRadius: diameter / 2 + wall,
    innerRadius: diameter / 2,
    chamberOuter,
    chamberWall,
    trenchWidth,
    bedding,
    baseT,
    coverT,
  };
}

function buildDrainage(values: AssemblyValues, materials: AssemblyMaterials): AssemblyPart[] {
  const layout = drainLayout(values);
  const pipeId = materials.pipe ?? 'pvc_pipe';
  const masonryId = materials.masonry ?? 'brick_class_a';
  const concreteId = materials.concrete ?? 'concrete_m20';
  const parts: AssemblyPart[] = [];

  for (let index = 0; index < layout.nodes.length - 1; index += 1) {
    const from = layout.nodes[index];
    const to = layout.nodes[index + 1];
    const startX = from.x + layout.chamberOuter / 2;
    const endX = to.x - layout.chamberOuter / 2;
    if (endX - startX <= 0.05) continue;
    const zAt = (x: number) => {
      const ratio = (x - from.x) / Math.max(1e-9, to.x - from.x);
      const depth = from.depthM + (to.depthM - from.depthM) * ratio;
      return -(depth + layout.outerRadius);
    };
    const segment = pipeSegment(
      { x: startX, z: zAt(startX) },
      { x: endX, z: zAt(endX) },
      layout.outerRadius,
      layout.innerRadius,
      24,
    );
    parts.push({
      name: `Drain pipe ${index + 1}`,
      role: 'pipe',
      mesh: segment.mesh,
      position: segment.position,
      materialId: pipeId,
      color: materialById(pipeId).defaultColor,
    });

    const beddingMesh = slopedBox(
      startX,
      endX,
      -layout.trenchWidth / 2,
      layout.trenchWidth / 2,
      zAt(startX) - layout.outerRadius,
      zAt(endX) - layout.outerRadius,
      layout.bedding,
    );
    parts.push({
      name: `Bedding ${index + 1}`,
      role: 'bedding',
      mesh: beddingMesh,
      position: v3(),
      materialId: concreteId,
      color: materialById(concreteId).defaultColor,
    });
  }

  for (const [index, node] of layout.nodes.entries()) {
    const size = layout.chamberOuter;
    const wallT = layout.chamberWall;
    const half = size / 2;
    const baseTop = -(node.depthM + layout.bedding);
    const baseBottom = baseTop - layout.baseT;
    // Walls stop at the underside of the cover slab, which then sits on them.
    const wallHeight = Math.max(0.2, node.depthM + layout.bedding - layout.coverT);
    const wallZ = baseTop + wallHeight / 2;

    parts.push(
      part(`Chamber ${index + 1} base`, 'chamber-base', [size, size, layout.baseT], [node.x, 0, baseBottom + layout.baseT / 2], concreteId),
      part(`Chamber ${index + 1} wall S`, 'chamber-wall', [size, wallT, wallHeight], [node.x, -half + wallT / 2, wallZ], masonryId),
      part(`Chamber ${index + 1} wall N`, 'chamber-wall', [size, wallT, wallHeight], [node.x, half - wallT / 2, wallZ], masonryId),
      part(`Chamber ${index + 1} wall W`, 'chamber-wall', [wallT, size - 2 * wallT, wallHeight], [node.x - half + wallT / 2, 0, wallZ], masonryId),
      part(`Chamber ${index + 1} wall E`, 'chamber-wall', [wallT, size - 2 * wallT, wallHeight], [node.x + half - wallT / 2, 0, wallZ], masonryId),
      part(`Chamber ${index + 1} cover`, 'chamber-cover', [size, size, layout.coverT], [node.x, 0, -layout.coverT / 2], concreteId),
    );
  }

  return parts;
}

function takeoffDrainage(values: AssemblyValues, materials: AssemblyMaterials): AssemblyTakeoff {
  const parts = buildDrainage(values, materials);
  const layout = drainLayout(values);
  const wallT = layout.chamberWall;
  const steelRatio = clamp(numeric(values, 'steelKgPerM3', 60), 0, 200);

  const trenchSections = layout.nodes.map((node) => ({
    stationM: node.x,
    areaM2: layout.trenchWidth * (node.depthM + layout.bedding + layout.baseT),
  }));
  const earthwork = earthworkVolume({ sections: trenchSections, swellFactor: 1.25, shrinkageFactor: 1.1 });

  const masonryM3 = sumMeasured(parts, ['chamber-wall']);
  const concreteM3 = sumMeasured(parts, ['chamber-base', 'chamber-cover', 'bedding']);
  const pipeLengthM = layout.nodes.length > 1
    ? layout.nodes.slice(1).reduce((total, node, index) => {
        const previous = layout.nodes[index];
        const dx = node.x - previous.x - layout.chamberOuter;
        if (dx <= 0) return total;
        const dz = (node.depthM - previous.depthM) * (dx / (node.x - previous.x));
        return total + Math.hypot(dx, dz);
      }, 0)
    : 0;

  const masonry = masonryQuantity({
    wallAreaM2: wallT > 0 ? masonryM3 / wallT : 0,
    thicknessM: wallT,
    brick: { lengthMm: 230, widthMm: 115, heightMm: 75 },
    jointM: 0.01,
    wastagePercent: 5,
  });

  const rcc = rccQuantity({
    concreteVolumeM3: concreteM3,
    concreteGrade: materials.concrete ?? 'concrete_m20',
    steelKgPerM3: steelRatio,
    formworkAreaM2: 0,
    wastagePercent: 3,
  });

  const warnings: string[] = [];
  const pipeMass = parts
    .filter((entry) => entry.role === 'pipe')
    .reduce((total, entry) => total + measuredVolume(entry) * materialById(entry.materialId).densityKgM3, 0);
  if (layout.nodes.length * layout.chamberOuter >= layout.lengthM) {
    warnings.push('Chambers are so closely spaced that the pipe run between them disappears; reduce chamber size or increase spacing.');
  }

  return assembleTakeoff(parts, [
      { id: 'earthwork', title: 'Trench excavation (average end area)', result: earthwork },
      { id: 'masonry', title: 'Chamber brickwork', result: masonry },
      { id: 'concrete', title: 'Chamber base, cover and bedding', result: rcc },
    ], {
      assumptions: [
        `${layout.nodes.length} chambers at ${(layout.lengthM / Math.max(1, layout.nodes.length - 1)).toFixed(2)} m centres.`,
        `Gradient ${(clamp(numeric(values, 'slopePercent', 0.7), 0.2, 5)).toFixed(2)}% falling away from the start; invert depth ${layout.nodes[0].depthM.toFixed(2)} m to ${layout.nodes[layout.nodes.length - 1].depthM.toFixed(2)} m.`,
        `Pipe ${(layout.innerRadius * 2000).toFixed(0)} mm internal diameter, ${((layout.outerRadius - layout.innerRadius) * 1000).toFixed(0)} mm wall, modelled as a hollow tube.`,
        `Trench ${layout.trenchWidth.toFixed(2)} m wide; bedding ${(layout.bedding * 1000).toFixed(0)} mm; base slab ${(layout.baseT * 1000).toFixed(0)} mm; cover ${(layout.coverT * 1000).toFixed(0)} mm.`,
        `Pipe mass ${pipeMass.toFixed(0)} kg from the measured tube volume × PVC density.`,
        'Excavation depth is measured to the underside of the chamber base slab, with the average end area method between chambers.',
      ],
      limitations: [
        'The trench is not modelled as geometry; excavation comes from surveyed section widths and depths (rectangular sections assumed).',
        'Chamber cover slabs are solid: no manhole opening, frame, cover or step iron is modelled.',
        'Pipes pass through the chamber walls in the model; the small wall volume where a pipe penetrates is not deducted.',
        'No bedding compaction test, infiltration check, hydraulic capacity check or invert level survey is performed.',
        'Pipe support, thrust blocks, soil classification and dewatering are not included.',
      ],
      warnings,
      totals: {
        concreteM3,
        masonryM3,
        steelKg: rcc.steelKg,
        formworkM2: 0,
        earthworkM3: earthwork.value,
        paintM2: 0,
        floorAreaM2: 0,
        pipeLengthM,
      },
    });
}

// ---------------------------------------------------------------------------
// 5. Boundary wall with gate
// ---------------------------------------------------------------------------

const BOUNDARY_PARAMS: ParamDef[] = [
  { key: 'lengthM', label: 'Wall length', unit: 'm', min: 5, max: 500, step: 0.5, default: 30, group: 'Wall' },
  { key: 'heightM', label: 'Wall height', unit: 'm', min: 1.2, max: 6, step: 0.1, default: 2.4, group: 'Wall' },
  { key: 'thicknessMm', label: 'Wall thickness', unit: 'mm', min: 100, max: 450, step: 10, default: 230, group: 'Wall' },
  { key: 'plinthHeightMm', label: 'Plinth beam height', unit: 'mm', min: 0, max: 900, step: 25, default: 450, group: 'Wall' },
  { key: 'pierSpacingM', label: 'Pier spacing', unit: 'm', min: 1.5, max: 12, step: 0.25, default: 3, group: 'Piers' },
  { key: 'pierSizeMm', label: 'Pier size', unit: 'mm', min: 230, max: 600, step: 10, default: 300, group: 'Piers' },
  { key: 'gateWidthMm', label: 'Gate opening width', unit: 'mm', min: 900, max: 9000, step: 50, default: 3000, group: 'Gate' },
  { key: 'gateHeightMm', label: 'Gate opening height', unit: 'mm', min: 1800, max: 4500, step: 50, default: 2100, group: 'Gate' },
  { key: 'steelKgPerM3', label: 'Steel ratio (concrete)', unit: 'nr', min: 0, max: 150, step: 5, default: 60, group: 'Rates' },
];

const BOUNDARY_MATERIALS: MaterialSlotDef[] = [
  { key: 'wall', label: 'Walling', defaultMaterialId: 'brick_class_a', optionIds: ['brick_class_a', 'brick_modular', 'flyash_brick', 'aac_block'] },
  { key: 'concrete', label: 'Plinth / lintel / coping', defaultMaterialId: 'concrete_m20', optionIds: ['concrete_m20', 'concrete_m25'] },
];

interface BoundaryLayout {
  lengthM: number;
  heightM: number;
  thickness: number;
  plinth: number;
  pierSize: number;
  pierSpacing: number;
  plinthWidth: number;
  gateWidth: number;
  gateHeight: number;
  gateStart: number;
  pierXs: number[];
}

function boundaryLayout(values: AssemblyValues): BoundaryLayout {
  const lengthM = clamp(numeric(values, 'lengthM', 30), 5, 500);
  const heightM = clamp(numeric(values, 'heightM', 2.4), 1.2, 6);
  const thickness = clamp(numeric(values, 'thicknessMm', 230) / 1000, 0.1, 0.45);
  const plinth = clamp(numeric(values, 'plinthHeightMm', 450) / 1000, 0, 0.9);
  const pierSpacing = clamp(numeric(values, 'pierSpacingM', 3), 1.5, 12);
  const pierSize = clamp(numeric(values, 'pierSizeMm', 300) / 1000, 0.23, 0.6);
  const gateWidth = clamp(numeric(values, 'gateWidthMm', 3000) / 1000, 0.9, Math.max(0.9, lengthM - 1));
  const gateHeight = clamp(numeric(values, 'gateHeightMm', 2100) / 1000, 1.8, Math.min(heightM - 0.1, 4.5));
  const gateStart = (lengthM - gateWidth) / 2;
  const gateEnd = gateStart + gateWidth;

  const pierXs: number[] = [];
  for (let x = pierSize / 2; x <= lengthM - pierSize / 2 + 1e-9; x += pierSpacing) {
    if (x - pierSize / 2 < gateEnd + 0.1 && x + pierSize / 2 > gateStart - 0.1) continue;
    pierXs.push(x);
  }
  return {
    lengthM,
    heightM,
    thickness,
    plinth,
    pierSize,
    pierSpacing,
    plinthWidth: thickness + 0.07,
    gateWidth,
    gateHeight,
    gateStart,
    pierXs,
  };
}

function buildBoundaryWall(values: AssemblyValues, materials: AssemblyMaterials): AssemblyPart[] {
  const layout = boundaryLayout(values);
  const wallId = materials.wall ?? 'brick_class_a';
  const concreteId = materials.concrete ?? 'concrete_m20';
  const parts: AssemblyPart[] = [];
  const baseZ = layout.plinth;

  parts.push(
    part('Plinth beam', 'plinth', [layout.lengthM, layout.plinthWidth, layout.plinth], [0, 0, layout.plinth / 2], concreteId),
  );

  const openings: WallOpening[] = [
    { startM: layout.gateStart, widthM: layout.gateWidth, heightM: layout.gateHeight, sillM: 0 },
    ...layout.pierXs.map((x) => ({ startM: x - layout.pierSize / 2, widthM: layout.pierSize, heightM: layout.heightM, sillM: 0 })),
  ];
  addWall(parts, {
    name: 'Wall',
    lengthM: layout.lengthM,
    heightM: layout.heightM,
    thicknessM: layout.thickness,
    axis: 'x',
    offsetM: 0,
    startM: -layout.lengthM / 2,
    baseZM: baseZ,
    openings,
    wallMaterialId: wallId,
    lintelMaterialId: concreteId,
  });

  for (const [index, x] of layout.pierXs.entries()) {
    parts.push(
      part(
        `Pier ${index + 1}`,
        'wall',
        [layout.pierSize, layout.pierSize, layout.heightM],
        [x - layout.lengthM / 2, 0, baseZ + layout.heightM / 2],
        wallId,
      ),
    );
  }

  parts.push(
    part(
      'Coping',
      'lintel',
      [layout.lengthM, layout.thickness + 0.05, 0.075],
      [0, 0, baseZ + layout.heightM + 0.0375],
      concreteId,
    ),
  );

  return parts;
}

function takeoffBoundaryWall(values: AssemblyValues, materials: AssemblyMaterials): AssemblyTakeoff {
  const parts = buildBoundaryWall(values, materials);
  const layout = boundaryLayout(values);
  const steelRatio = clamp(numeric(values, 'steelKgPerM3', 60), 0, 150);

  const wallPanelsM3 = parts
    .filter((entry) => entry.role === 'wall' && !entry.name.startsWith('Pier'))
    .reduce((total, entry) => total + measuredVolume(entry), 0);
  const pierM3 = parts
    .filter((entry) => entry.name.startsWith('Pier'))
    .reduce((total, entry) => total + measuredVolume(entry), 0);
  const concreteM3 = sumMeasured(parts, ['plinth', 'lintel']);
  const faceArea = wallPanelsM3 / layout.thickness + pierM3 / layout.pierSize;

  const masonry = masonryQuantity({
    wallAreaM2: faceArea,
    thicknessM: layout.thickness,
    brick: { lengthMm: 230, widthMm: 115, heightMm: 75 },
    jointM: 0.01,
    wastagePercent: 5,
  });

  const rcc = rccQuantity({
    concreteVolumeM3: concreteM3,
    concreteGrade: materials.concrete ?? 'concrete_m20',
    steelKgPerM3: steelRatio,
    formworkAreaM2: layout.lengthM * layout.plinth * 2 + layout.pierXs.length * layout.pierSize * layout.heightM * 4,
    wastagePercent: 3,
  });

  const paint = paintQuantity({
    netAreaM2: faceArea * 2,
    coats: 2,
    coverageM2PerLitre: 9.5,
    wastagePercent: 5,
  });

  return assembleTakeoff(
    parts,
    [
      { id: 'masonry', title: 'Brick wall and piers', result: masonry },
      { id: 'concrete', title: 'Plinth, gate lintel and coping', result: rcc },
      { id: 'paint', title: 'Paint both faces (2 coats)', result: paint },
    ],
    {
      assumptions: [
        `${layout.pierXs.length} piers at ${layout.pierSpacing.toFixed(2)} m centres, skipped where they would fall in the gate opening.`,
        `Gate opening ${(layout.gateWidth * 1000).toFixed(0)} × ${(layout.gateHeight * 1000).toFixed(0)} mm, deducted from the wall volume and added as a concrete lintel above.`,
        'Piers are thicker than the wall and are modelled as full-height blocks filling the wall gap, so no masonry is counted twice.',
        'Plinth beam width is the wall thickness + 70 mm; coping is 75 mm thick concrete.',
        'Paint area is both faces of the wall and the pier faces; gate leaves, grills and railings are excluded.',
      ],
      limitations: [
        'No gate leaf, frame, hinge, grill or gate automation is modelled.',
        'No expansion joints, damp-proof course, foundation or soil bearing check.',
        'Wall is straight; corners, returns and stepped heights are not modelled.',
      ],
      warnings: [],
      totals: {
        concreteM3,
        masonryM3: wallPanelsM3 + pierM3,
        steelKg: rcc.steelKg,
        formworkM2: rcc.formworkAreaM2,
        earthworkM3: 0,
        paintM2: faceArea * 2,
        floorAreaM2: 0,
        pipeLengthM: 0,
      },
    },
  );
}

// ---------------------------------------------------------------------------
// 6. RCC cantilever retaining wall
// ---------------------------------------------------------------------------

const RETAINING_PARAMS: ParamDef[] = [
  { key: 'lengthM', label: 'Wall length', unit: 'm', min: 2, max: 300, step: 0.5, default: 20, group: 'Geometry' },
  { key: 'retainedHeightM', label: 'Retained height', unit: 'm', min: 1, max: 12, step: 0.1, default: 3, group: 'Geometry' },
  { key: 'stemThicknessMm', label: 'Stem thickness', unit: 'mm', min: 150, max: 900, step: 25, default: 300, group: 'Geometry' },
  { key: 'baseWidthM', label: 'Base slab width', unit: 'm', min: 0.8, max: 8, step: 0.1, default: 2.4, group: 'Base' },
  { key: 'baseThicknessMm', label: 'Base slab thickness', unit: 'mm', min: 200, max: 1200, step: 25, default: 400, group: 'Base' },
  { key: 'steelKgPerM3', label: 'Steel ratio', unit: 'nr', min: 60, max: 250, step: 5, default: 120, group: 'Rates' },
];

const RETAINING_MATERIALS: MaterialSlotDef[] = [
  { key: 'concrete', label: 'RCC grade', defaultMaterialId: 'concrete_m25', optionIds: ['concrete_m20', 'concrete_m25', 'concrete_m30'] },
];

interface RetainingLayout {
  lengthM: number;
  heightM: number;
  stemT: number;
  baseWidth: number;
  baseT: number;
}

function retainingLayout(values: AssemblyValues): RetainingLayout {
  return {
    lengthM: clamp(numeric(values, 'lengthM', 20), 2, 300),
    heightM: clamp(numeric(values, 'retainedHeightM', 3), 1, 12),
    stemT: clamp(numeric(values, 'stemThicknessMm', 300) / 1000, 0.15, 0.9),
    baseWidth: clamp(numeric(values, 'baseWidthM', 2.4), 0.8, 8),
    baseT: clamp(numeric(values, 'baseThicknessMm', 400) / 1000, 0.2, 1.2),
  };
}

function buildRetainingWall(values: AssemblyValues, materials: AssemblyMaterials): AssemblyPart[] {
  const layout = retainingLayout(values);
  const materialId = materials.concrete ?? 'concrete_m25';
  const stemY = layout.baseWidth / 2 - layout.stemT / 2;
  return [
    part('Base slab', 'footing', [layout.lengthM, layout.baseWidth, layout.baseT], [0, 0, -layout.baseT / 2], materialId),
    part('Stem', 'slab', [layout.lengthM, layout.stemT, layout.heightM], [0, stemY, layout.heightM / 2], materialId),
  ];
}

function takeoffRetainingWall(values: AssemblyValues, materials: AssemblyMaterials): AssemblyTakeoff {
  const parts = buildRetainingWall(values, materials);
  const layout = retainingLayout(values);
  const steelRatio = clamp(numeric(values, 'steelKgPerM3', 120), 0, 250);
  const concreteM3 = sumMeasured(parts, ['footing', 'slab']);
  const formworkM2 =
    2 * layout.lengthM * layout.heightM +
    2 * layout.stemT * layout.heightM +
    2 * layout.lengthM * layout.baseT +
    2 * layout.baseWidth * layout.baseT;

  const rcc = rccQuantity({
    concreteVolumeM3: concreteM3,
    concreteGrade: materials.concrete ?? 'concrete_m25',
    steelKgPerM3: steelRatio,
    formworkAreaM2: formworkM2,
    wastagePercent: 3,
  });

  return assembleTakeoff(parts, [{ id: 'rcc', title: 'Retaining wall RCC', result: rcc }], {
    assumptions: [
      `Stem ${(layout.stemT * 1000).toFixed(0)} mm thick, ${layout.heightM.toFixed(2)} m retained height, base ${layout.baseWidth.toFixed(2)} m wide.`,
      'The stem sits on the base slab and the base slab is below finished ground, so the two volumes are adjacent, not overlapping.',
      `Formwork: stem both faces and ends, plus base slab sides (${formworkM2.toFixed(1)} m²).`,
    ],
    limitations: [
      'No earth pressure, surcharge, sliding, overturning or bearing check is performed. This is a geometry and quantity template, not a design.',
      'Backfill, drainage layer, weep holes, expansion joints and waterproofing are not modelled.',
      'The stem is prismatic; a tapered or counterfort wall needs a different template.',
    ],
    warnings: [],
    totals: {
      concreteM3,
      masonryM3: 0,
      steelKg: rcc.steelKg,
      formworkM2,
      earthworkM3: 0,
      paintM2: 0,
      floorAreaM2: 0,
      pipeLengthM: 0,
    },
  });
}

// ---------------------------------------------------------------------------
// 7. Straight stair flight
// ---------------------------------------------------------------------------

const STAIR_PARAMS: ParamDef[] = [
  { key: 'risers', label: 'Number of risers', unit: 'nr', min: 3, max: 24, step: 1, default: 16, group: 'Geometry' },
  { key: 'riserMm', label: 'Riser height', unit: 'mm', min: 100, max: 200, step: 5, default: 150, group: 'Geometry' },
  { key: 'treadMm', label: 'Tread depth', unit: 'mm', min: 200, max: 350, step: 5, default: 280, group: 'Geometry' },
  { key: 'widthM', label: 'Flight width', unit: 'm', min: 0.75, max: 3, step: 0.05, default: 1.2, group: 'Geometry' },
  { key: 'waistThicknessMm', label: 'Waist slab thickness', unit: 'mm', min: 100, max: 300, step: 10, default: 150, group: 'Geometry' },
  { key: 'steelKgPerM3', label: 'Steel ratio', unit: 'nr', min: 60, max: 200, step: 5, default: 110, group: 'Rates' },
];

const STAIR_MATERIALS: MaterialSlotDef[] = [
  { key: 'concrete', label: 'RCC grade', defaultMaterialId: 'concrete_m25', optionIds: ['concrete_m20', 'concrete_m25', 'concrete_m30'] },
];

/**
 * Extrude a closed X–Z profile across `width` in Y.
 *
 * The face winding is generated once, then verified with the signed volume from
 * the measurement kernel; a negative volume means the whole surface is inside
 * out, so every face is reversed. That keeps the stair solid measurable without
 * hand-tuning vertex order.
 */
function extrudeProfile(profile: { x: number; z: number }[], width: number): Mesh {
  const n = profile.length;
  const half = width / 2;
  const vertices = [
    ...profile.map((point) => v3(point.x, -half, point.z)),
    ...profile.map((point) => v3(point.x, half, point.z)),
  ];
  const faces: number[][] = [];
  for (let i = 0; i < n; i += 1) {
    const next = (i + 1) % n;
    faces.push([i, next, n + next, n + i]);
  }
  faces.push(Array.from({ length: n }, (_, i) => n - 1 - i));
  faces.push(Array.from({ length: n }, (_, i) => n + i));

  const mesh = { vertices, faces };
  if (measureVolume(mesh).signedVolumeM3 < 0) {
    return { vertices, faces: faces.map((face) => [...face].reverse()) };
  }
  return mesh;
}

interface StairLayout {
  risers: number;
  riser: number;
  tread: number;
  width: number;
  waist: number;
  profile: { x: number; z: number }[];
}

function stairLayout(values: AssemblyValues): StairLayout {
  const risers = Math.round(clamp(numeric(values, 'risers', 16), 3, 24));
  const riser = clamp(numeric(values, 'riserMm', 150) / 1000, 0.1, 0.2);
  const tread = clamp(numeric(values, 'treadMm', 280) / 1000, 0.2, 0.35);
  const width = clamp(numeric(values, 'widthM', 1.2), 0.75, 3);
  const waist = clamp(numeric(values, 'waistThicknessMm', 150) / 1000, 0.1, 0.3);

  const profile: { x: number; z: number }[] = [
    { x: 0, z: -waist },
    { x: 0, z: 0 },
  ];
  for (let i = 0; i < risers; i += 1) {
    profile.push({ x: i * tread, z: (i + 1) * riser });
    profile.push({ x: (i + 1) * tread, z: (i + 1) * riser });
  }
  profile.push({ x: risers * tread, z: risers * riser - waist });
  return { risers, riser, tread, width, waist, profile };
}

function buildStair(values: AssemblyValues, materials: AssemblyMaterials): AssemblyPart[] {
  const layout = stairLayout(values);
  const materialId = materials.concrete ?? 'concrete_m25';
  return [
    {
      name: 'Stair flight',
      role: 'slab',
      mesh: extrudeProfile(layout.profile, layout.width),
      position: v3(),
      materialId,
      color: materialById(materialId).defaultColor,
    },
  ];
}

function takeoffStair(values: AssemblyValues, materials: AssemblyMaterials): AssemblyTakeoff {
  const parts = buildStair(values, materials);
  const layout = stairLayout(values);
  const steelRatio = clamp(numeric(values, 'steelKgPerM3', 110), 0, 200);
  const horizontal = layout.risers * layout.tread;
  const vertical = layout.risers * layout.riser;
  const soffitLength = Math.hypot(horizontal, vertical);
  const volumePerMetreWidth = (layout.risers * layout.tread * (layout.riser / 2 + layout.waist));
  const concreteM3 = sumMeasured(parts, ['slab']);

  const formworkM2 =
    soffitLength * layout.width +
    layout.risers * layout.riser * layout.width +
    2 * volumePerMetreWidth;

  const rcc = rccQuantity({
    concreteVolumeM3: concreteM3,
    concreteGrade: materials.concrete ?? 'concrete_m25',
    steelKgPerM3: steelRatio,
    formworkAreaM2: formworkM2,
    wastagePercent: 3,
  });

  const warnings: string[] = [];
  if (layout.riser > 0.19) warnings.push('Riser exceeds 190 mm; check the stair against NBC 2016 comfort limits before construction.');
  if (layout.tread < 0.25) warnings.push('Tread is below 250 mm; check the stair against NBC 2016 comfort limits.');

  return assembleTakeoff(parts, [{ id: 'rcc', title: 'Stair flight RCC', result: rcc }], {
    assumptions: [
      `${layout.risers} risers × ${(layout.riser * 1000).toFixed(0)} mm, treads ${(layout.tread * 1000).toFixed(0)} mm, flight ${layout.width.toFixed(2)} m wide.`,
      `Total rise ${vertical.toFixed(2)} m, going ${horizontal.toFixed(2)} m, waist ${(layout.waist * 1000).toFixed(0)} mm measured vertically.`,
      'The flight is one closed stepped solid: the steps and the waist slab share the same surface, so no volume is counted twice.',
      `Formwork: sloping soffit, riser faces and both side faces (${formworkM2.toFixed(1)} m²).`,
    ],
    limitations: [
      'No landing, handrail, nosing, anti-skid finish or balustrade is modelled.',
      'Waist thickness is a vertical offset, not a perpendicular thickness; the difference is small for normal stair pitches.',
      'No stair design, deflection check or reinforcement schedule is performed.',
    ],
    warnings,
    totals: {
      concreteM3,
      masonryM3: 0,
      steelKg: rcc.steelKg,
      formworkM2,
      earthworkM3: 0,
      paintM2: 0,
      floorAreaM2: horizontal * layout.width,
      pipeLengthM: 0,
    },
  });
}

// ---------------------------------------------------------------------------
// 8. Covered RCC storm-water drain
// ---------------------------------------------------------------------------

const STORM_PARAMS: ParamDef[] = [
  { key: 'lengthM', label: 'Run length', unit: 'm', min: 5, max: 1000, step: 1, default: 100, group: 'Channel' },
  { key: 'internalWidthM', label: 'Internal width', unit: 'm', min: 0.3, max: 3, step: 0.05, default: 0.6, group: 'Channel' },
  { key: 'depthM', label: 'Internal depth', unit: 'm', min: 0.3, max: 3, step: 0.05, default: 0.8, group: 'Channel' },
  { key: 'wallThicknessMm', label: 'Wall thickness', unit: 'mm', min: 75, max: 400, step: 25, default: 150, group: 'Section' },
  { key: 'baseThicknessMm', label: 'Base slab thickness', unit: 'mm', min: 75, max: 400, step: 25, default: 150, group: 'Section' },
  { key: 'coverThicknessMm', label: 'Cover slab thickness', unit: 'mm', min: 75, max: 300, step: 25, default: 100, group: 'Section' },
  { key: 'workingSpaceMm', label: 'Working space each side', unit: 'mm', min: 0, max: 1000, step: 50, default: 300, group: 'Trench' },
  { key: 'steelKgPerM3', label: 'Steel ratio', unit: 'nr', min: 0, max: 150, step: 5, default: 80, group: 'Rates' },
];

const STORM_MATERIALS: MaterialSlotDef[] = [
  { key: 'concrete', label: 'RCC grade', defaultMaterialId: 'concrete_m25', optionIds: ['concrete_m20', 'concrete_m25', 'concrete_m30'] },
];

interface StormLayout {
  lengthM: number;
  internal: number;
  depth: number;
  wallT: number;
  baseT: number;
  coverT: number;
  workingSpace: number;
}

function stormLayout(values: AssemblyValues): StormLayout {
  const depth = clamp(numeric(values, 'depthM', 0.8), 0.3, 3);
  return {
    lengthM: clamp(numeric(values, 'lengthM', 100), 5, 1000),
    internal: clamp(numeric(values, 'internalWidthM', 0.6), 0.3, 3),
    depth,
    wallT: clamp(numeric(values, 'wallThicknessMm', 150) / 1000, 0.075, 0.4),
    baseT: clamp(numeric(values, 'baseThicknessMm', 150) / 1000, 0.075, 0.4),
    coverT: clamp(Math.min(numeric(values, 'coverThicknessMm', 100) / 1000, depth / 3), 0.075, 0.3),
    workingSpace: clamp(numeric(values, 'workingSpaceMm', 300) / 1000, 0, 1),
  };
}

function buildStormDrain(values: AssemblyValues, materials: AssemblyMaterials): AssemblyPart[] {
  const layout = stormLayout(values);
  const materialId = materials.concrete ?? 'concrete_m25';
  const outer = layout.internal + 2 * layout.wallT;
  const wallHeight = Math.max(0.15, layout.depth - layout.coverT);
  const wallZ = -layout.depth + wallHeight / 2;
  return [
    part('Drain base', 'bedding', [layout.lengthM, outer, layout.baseT], [0, 0, -layout.depth - layout.baseT / 2], materialId),
    part('Drain wall S', 'chamber-wall', [layout.lengthM, layout.wallT, wallHeight], [0, -layout.internal / 2 - layout.wallT / 2, wallZ], materialId),
    part('Drain wall N', 'chamber-wall', [layout.lengthM, layout.wallT, wallHeight], [0, layout.internal / 2 + layout.wallT / 2, wallZ], materialId),
    part('Cover slab', 'chamber-cover', [layout.lengthM, outer, layout.coverT], [0, 0, -layout.coverT / 2], materialId),
  ];
}

function takeoffStormDrain(values: AssemblyValues, materials: AssemblyMaterials): AssemblyTakeoff {
  const parts = buildStormDrain(values, materials);
  const layout = stormLayout(values);
  const steelRatio = clamp(numeric(values, 'steelKgPerM3', 80), 0, 200);
  const concreteM3 = sumMeasured(parts, ['bedding', 'chamber-wall', 'chamber-cover']);
  const wallHeight = Math.max(0.15, layout.depth - layout.coverT);
  const formworkM2 =
    2 * layout.lengthM * wallHeight +
    layout.lengthM * layout.internal +
    layout.lengthM * layout.internal;
  const trenchWidth = layout.internal + 2 * layout.wallT + 2 * layout.workingSpace;
  const trenchDepth = layout.depth + layout.baseT;
  const earthwork = earthworkVolume({
    sections: [
      { stationM: 0, areaM2: trenchWidth * trenchDepth },
      { stationM: layout.lengthM, areaM2: trenchWidth * trenchDepth },
    ],
    swellFactor: 1.25,
    shrinkageFactor: 1.1,
  });

  const rcc = rccQuantity({
    concreteVolumeM3: concreteM3,
    concreteGrade: materials.concrete ?? 'concrete_m25',
    steelKgPerM3: steelRatio,
    formworkAreaM2: formworkM2,
    wastagePercent: 3,
  });

  return assembleTakeoff(
    parts,
    [
      { id: 'rcc', title: 'Drain base, walls and cover', result: rcc },
      { id: 'earthwork', title: 'Trench excavation', result: earthwork },
    ],
    {
      assumptions: [
        `Internal section ${layout.internal.toFixed(2)} m wide × ${layout.depth.toFixed(2)} m deep, walls ${(layout.wallT * 1000).toFixed(0)} mm, base ${(layout.baseT * 1000).toFixed(0)} mm, cover ${(layout.coverT * 1000).toFixed(0)} mm.`,
        'Walls stop at the underside of the cover slab and the cover sits on them, so no concrete is counted twice.',
        `Formwork counts both internal wall faces, the internal base and the cover soffit over the channel (${formworkM2.toFixed(1)} m²).`,
        `Trench ${trenchWidth.toFixed(2)} m wide × ${trenchDepth.toFixed(2)} m deep with ${(layout.workingSpace * 1000).toFixed(0)} mm working space each side.`,
      ],
      limitations: [
        'The invert is flat. Split the run and set depths per reach where the drain has a gradient.',
        'No inlet, outlet, drop, junction, silt trap, grating or manhole is modelled.',
        'No hydraulic capacity, gradient or structural design check is performed; cover is a continuous cast-in-situ slab, not precast units.',
      ],
      warnings: [],
      totals: {
        concreteM3,
        masonryM3: 0,
        steelKg: rcc.steelKg,
        formworkM2,
        earthworkM3: earthwork.value,
        paintM2: 0,
        floorAreaM2: 0,
        pipeLengthM: 0,
      },
    },
  );
}

// ---------------------------------------------------------------------------
// 9. Underground RCC sump
// ---------------------------------------------------------------------------

const SUMP_PARAMS: ParamDef[] = [
  { key: 'lengthM', label: 'Internal length', unit: 'm', min: 1, max: 30, step: 0.1, default: 4, group: 'Tank' },
  { key: 'widthM', label: 'Internal width', unit: 'm', min: 1, max: 30, step: 0.1, default: 3, group: 'Tank' },
  { key: 'depthM', label: 'Internal depth', unit: 'm', min: 1, max: 12, step: 0.1, default: 2.5, group: 'Tank' },
  { key: 'wallThicknessMm', label: 'Wall thickness', unit: 'mm', min: 100, max: 500, step: 25, default: 200, group: 'Structure' },
  { key: 'baseThicknessMm', label: 'Base slab thickness', unit: 'mm', min: 100, max: 500, step: 25, default: 200, group: 'Structure' },
  { key: 'coverThicknessMm', label: 'Cover slab thickness', unit: 'mm', min: 75, max: 400, step: 25, default: 150, group: 'Structure' },
  { key: 'workingSpaceMm', label: 'Working space each side', unit: 'mm', min: 0, max: 1200, step: 50, default: 400, group: 'Excavation' },
  { key: 'steelKgPerM3', label: 'Steel ratio', unit: 'nr', min: 60, max: 250, step: 5, default: 100, group: 'Rates' },
];

const SUMP_MATERIALS: MaterialSlotDef[] = [
  { key: 'concrete', label: 'RCC grade', defaultMaterialId: 'concrete_m25', optionIds: ['concrete_m20', 'concrete_m25', 'concrete_m30'] },
];

interface SumpLayout {
  lengthM: number;
  widthM: number;
  depthM: number;
  wallT: number;
  baseT: number;
  coverT: number;
  workingSpace: number;
  outerLength: number;
  outerWidth: number;
}

function sumpLayout(values: AssemblyValues): SumpLayout {
  const lengthM = clamp(numeric(values, 'lengthM', 4), 1, 30);
  const widthM = clamp(numeric(values, 'widthM', 3), 1, 30);
  const depthM = clamp(numeric(values, 'depthM', 2.5), 1, 12);
  const wallT = clamp(numeric(values, 'wallThicknessMm', 200) / 1000, 0.1, 0.5);
  const baseT = clamp(numeric(values, 'baseThicknessMm', 200) / 1000, 0.1, 0.5);
  const coverT = clamp(Math.min(numeric(values, 'coverThicknessMm', 150) / 1000, depthM / 3), 0.075, 0.4);
  return {
    lengthM,
    widthM,
    depthM,
    wallT,
    baseT,
    coverT,
    workingSpace: clamp(numeric(values, 'workingSpaceMm', 400) / 1000, 0, 1.2),
    outerLength: lengthM + 2 * wallT,
    outerWidth: widthM + 2 * wallT,
  };
}

function buildUndergroundSump(values: AssemblyValues, materials: AssemblyMaterials): AssemblyPart[] {
  const layout = sumpLayout(values);
  const materialId = materials.concrete ?? 'concrete_m25';
  const wallHeight = Math.max(0.2, layout.depthM - layout.coverT);
  const wallZ = -layout.depthM + wallHeight / 2;
  const halfL = layout.outerLength / 2;
  const halfW = layout.outerWidth / 2;
  const baseCentre = -layout.depthM - layout.baseT / 2;

  return [
    part('Sump base', 'chamber-base', [layout.outerLength, layout.outerWidth, layout.baseT], [0, 0, baseCentre], materialId),
    part('Sump wall S', 'chamber-wall', [layout.outerLength, layout.wallT, wallHeight], [0, -halfW + layout.wallT / 2, wallZ], materialId),
    part('Sump wall N', 'chamber-wall', [layout.outerLength, layout.wallT, wallHeight], [0, halfW - layout.wallT / 2, wallZ], materialId),
    part('Sump wall W', 'chamber-wall', [layout.wallT, layout.widthM, wallHeight], [-halfL + layout.wallT / 2, 0, wallZ], materialId),
    part('Sump wall E', 'chamber-wall', [layout.wallT, layout.widthM, wallHeight], [halfL - layout.wallT / 2, 0, wallZ], materialId),
    part('Sump cover', 'chamber-cover', [layout.outerLength, layout.outerWidth, layout.coverT], [0, 0, -layout.coverT / 2], materialId),
  ];
}

function takeoffUndergroundSump(values: AssemblyValues, materials: AssemblyMaterials): AssemblyTakeoff {
  const parts = buildUndergroundSump(values, materials);
  const layout = sumpLayout(values);
  const steelRatio = clamp(numeric(values, 'steelKgPerM3', 100), 0, 250);
  const concreteM3 = sumMeasured(parts, ['chamber-base', 'chamber-wall', 'chamber-cover']);
  const wallHeight = Math.max(0.2, layout.depthM - layout.coverT);
  const wallFace = 2 * layout.outerLength * wallHeight + 2 * layout.widthM * wallHeight;
  const formworkM2 = wallFace * 2 + layout.lengthM * layout.widthM * 2;
  const pitLength = layout.outerLength + 2 * layout.workingSpace;
  const pitWidth = layout.outerWidth + 2 * layout.workingSpace;
  const earthwork = earthworkVolume({
    sections: [
      { stationM: 0, areaM2: pitLength * pitWidth },
      { stationM: layout.depthM + layout.baseT, areaM2: pitLength * pitWidth },
    ],
    swellFactor: 1.25,
    shrinkageFactor: 1.1,
  });

  const rcc = rccQuantity({
    concreteVolumeM3: concreteM3,
    concreteGrade: materials.concrete ?? 'concrete_m25',
    steelKgPerM3: steelRatio,
    formworkAreaM2: formworkM2,
    wastagePercent: 3,
  });

  return assembleTakeoff(
    parts,
    [
      { id: 'rcc', title: 'Sump base, walls and cover', result: rcc },
      { id: 'earthwork', title: 'Pit excavation', result: earthwork },
    ],
    {
      assumptions: [
        `Internal ${layout.lengthM.toFixed(2)} × ${layout.widthM.toFixed(2)} × ${layout.depthM.toFixed(2)} m; walls ${(layout.wallT * 1000).toFixed(0)} mm, base ${(layout.baseT * 1000).toFixed(0)} mm, cover ${(layout.coverT * 1000).toFixed(0)} mm.`,
        'Walls sit inside the base outline and stop under the cover slab, so the six concrete parts do not overlap.',
        `Formwork counts both faces of the walls plus the base and cover soffit (${formworkM2.toFixed(1)} m²).`,
        `Pit ${pitLength.toFixed(2)} × ${pitWidth.toFixed(2)} m in plan, ${(layout.depthM + layout.baseT).toFixed(2)} m deep.`,
        `Usable storage volume ${(layout.lengthM * layout.widthM * layout.depthM).toFixed(2)} m³ (${(layout.lengthM * layout.widthM * layout.depthM * 1000).toFixed(0)} litres) before freeboard.`,
      ],
      limitations: [
        'No manhole opening, ladder, inlet, outlet, overflow, pump or waterproofing is modelled.',
        'No water-tightness, buoyancy, earth pressure or structural design check is performed.',
        'Excavation assumes vertical sides with the stated working space; shoring and dewatering are excluded.',
      ],
      warnings: [],
      totals: {
        concreteM3,
        masonryM3: 0,
        steelKg: rcc.steelKg,
        formworkM2,
        earthworkM3: earthwork.value,
        paintM2: 0,
        floorAreaM2: layout.lengthM * layout.widthM,
        pipeLengthM: 0,
      },
    },
  );
}

// ---------------------------------------------------------------------------
// 10. Industrial shed — steel portal frame
// ---------------------------------------------------------------------------

const SHED_PARAMS: ParamDef[] = [
  { key: 'lengthM', label: 'Building length', unit: 'm', min: 6, max: 200, step: 1, default: 30, group: 'Frame' },
  { key: 'spanM', label: 'Clear span', unit: 'm', min: 6, max: 40, step: 0.5, default: 15, group: 'Frame' },
  { key: 'bays', label: 'Number of bays', unit: 'nr', min: 1, max: 20, step: 1, default: 5, group: 'Frame' },
  { key: 'eaveHeightM', label: 'Eave height', unit: 'm', min: 3, max: 15, step: 0.1, default: 6, group: 'Frame' },
  { key: 'columnSizeMm', label: 'Column section', unit: 'mm', min: 150, max: 600, step: 25, default: 300, group: 'Members' },
  { key: 'rafterDepthMm', label: 'Rafter depth', unit: 'mm', min: 200, max: 1200, step: 25, default: 500, group: 'Members' },
  { key: 'purlinSpacingM', label: 'Purlin spacing', unit: 'm', min: 0.8, max: 4, step: 0.1, default: 1.5, group: 'Members' },
  { key: 'footingSizeM', label: 'Footing size', unit: 'm', min: 0.8, max: 4, step: 0.1, default: 1.5, group: 'Foundation' },
  { key: 'footingThicknessMm', label: 'Footing thickness', unit: 'mm', min: 200, max: 1000, step: 25, default: 400, group: 'Foundation' },
  { key: 'slabThicknessMm', label: 'Floor slab thickness', unit: 'mm', min: 75, max: 300, step: 25, default: 150, group: 'Floor' },
  { key: 'steelKgPerM3', label: 'Concrete steel ratio', unit: 'nr', min: 0, max: 150, step: 5, default: 50, group: 'Rates' },
];

const SHED_MATERIALS: MaterialSlotDef[] = [
  { key: 'steel', label: 'Structural steel', defaultMaterialId: 'steel_structural', optionIds: ['steel_structural'] },
  { key: 'concrete', label: 'Concrete', defaultMaterialId: 'concrete_m25', optionIds: ['concrete_m20', 'concrete_m25', 'concrete_m30'] },
];

interface ShedLayout {
  lengthM: number;
  spanM: number;
  bays: number;
  eaveH: number;
  column: number;
  rafterD: number;
  purlinSpacing: number;
  footM: number;
  footT: number;
  slabT: number;
  frames: number;
  baysCount: number;
  bayLength: number;
  purlinYs: number[];
}

function shedLayout(values: AssemblyValues): ShedLayout {
  const lengthM = clamp(numeric(values, 'lengthM', 30), 6, 200);
  const spanM = clamp(numeric(values, 'spanM', 15), 6, 40);
  const bays = Math.round(clamp(numeric(values, 'bays', 5), 1, 20));
  const bayLength = lengthM / bays;
  const footM = Math.min(clamp(numeric(values, 'footingSizeM', 1.5), 0.8, 4), bayLength - 0.1);
  const purlinSpacing = clamp(numeric(values, 'purlinSpacingM', 1.5), 0.8, 4);
  const purlinYs: number[] = [];
  for (let y = -spanM / 2 + purlinSpacing; y <= spanM / 2 - purlinSpacing / 2; y += purlinSpacing) purlinYs.push(y);
  return {
    lengthM,
    spanM,
    bays,
    eaveH: clamp(numeric(values, 'eaveHeightM', 6), 3, 15),
    column: clamp(numeric(values, 'columnSizeMm', 300) / 1000, 0.15, 0.6),
    rafterD: clamp(numeric(values, 'rafterDepthMm', 500) / 1000, 0.2, 1.2),
    purlinSpacing,
    footM,
    footT: clamp(numeric(values, 'footingThicknessMm', 400) / 1000, 0.2, 1),
    slabT: clamp(numeric(values, 'slabThicknessMm', 150) / 1000, 0.075, 0.3),
    frames: bays + 1,
    baysCount: bays,
    bayLength,
    purlinYs,
  };
}

function buildIndustrialShed(values: AssemblyValues, materials: AssemblyMaterials): AssemblyPart[] {
  const layout = shedLayout(values);
  const steelId = materials.steel ?? 'steel_structural';
  const concreteId = materials.concrete ?? 'concrete_m25';
  const parts: AssemblyPart[] = [];
  const frameXs = Array.from({ length: layout.frames }, (_, index) => -layout.lengthM / 2 + index * layout.bayLength);
  const columnBase = layout.slabT;
  const rafterZ = columnBase + layout.eaveH + layout.rafterD / 2;
  const purlinPurlinZ = columnBase + layout.eaveH + layout.rafterD + 0.075;

  parts.push(
    part('Floor slab', 'slab', [layout.lengthM, layout.spanM, layout.slabT], [0, 0, layout.slabT / 2], concreteId),
  );

  for (const [index, x] of frameXs.entries()) {
    for (const side of [-1, 1] as const) {
      const y = (side * layout.spanM) / 2;
      parts.push(
        part(`Footing F${index + 1}${side < 0 ? 'W' : 'E'}`, 'footing', [layout.footM, layout.footM, layout.footT], [x, y, -layout.footT / 2], concreteId),
        part(`Column F${index + 1}${side < 0 ? 'W' : 'E'}`, 'steel', [layout.column, layout.column, layout.eaveH], [x, y, columnBase + layout.eaveH / 2], steelId),
      );
    }
    parts.push(part(`Rafter F${index + 1}`, 'steel', [layout.column, layout.spanM, layout.rafterD], [x, 0, rafterZ], steelId));
  }

  const purlinLength = Math.max(0, layout.bayLength - layout.column);
  if (purlinLength > 0.05) {
    for (let bay = 0; bay < layout.baysCount; bay += 1) {
      const centre = -layout.lengthM / 2 + bay * layout.bayLength + layout.bayLength / 2;
      for (const [index, y] of layout.purlinYs.entries()) {
        parts.push(
          part(`Purlin B${bay + 1}.${index + 1}`, 'steel', [purlinLength, 0.1, 0.15], [centre, y, purlinPurlinZ], steelId),
        );
      }
    }
  }

  return parts;
}

function takeoffIndustrialShed(values: AssemblyValues, materials: AssemblyMaterials): AssemblyTakeoff {
  const parts = buildIndustrialShed(values, materials);
  const layout = shedLayout(values);
  const steelRatio = clamp(numeric(values, 'steelKgPerM3', 50), 0, 150);
  const concreteM3 = sumMeasured(parts, ['footing', 'slab']);
  const steelM3 = sumMeasured(parts, ['steel']);
  const steelMass = steelM3 * 7850;
  const formworkM2 =
    layout.frames * 2 * 4 * layout.footM * layout.footT +
    2 * (layout.lengthM + layout.spanM) * layout.slabT;

  const rcc = rccQuantity({
    concreteVolumeM3: concreteM3,
    concreteGrade: materials.concrete ?? 'concrete_m25',
    steelKgPerM3: steelRatio,
    formworkAreaM2: formworkM2,
    wastagePercent: 3,
  });

  const warnings: string[] = [];
  if (layout.purlinYs.length === 0) warnings.push('Purlin spacing leaves no purlins across this span.');

  return assembleTakeoff(
    parts,
    [{ id: 'concrete', title: 'Footings and floor slab', result: rcc }],
    {
      assumptions: [
        `${layout.frames} portal frames at ${layout.bayLength.toFixed(2)} m centres, ${layout.spanM.toFixed(2)} m clear span, ${layout.eaveH.toFixed(2)} m eaves.`,
        `Steel mass ${(steelMass / 1000).toFixed(2)} t from the measured member volumes × 7850 kg/m³ (columns, rafters, purlins).`,
        `Floor slab ${(layout.slabT * 1000).toFixed(0)} mm on grade; footings below it at every column, so nothing overlaps.`,
        `Steel intensity ${(steelMass / Math.max(1, layout.lengthM * layout.spanM)).toFixed(1)} kg/m² of floor area.`,
        'Purlins frame between the rafters, not through them, so the member volumes are additive.',
      ],
      limitations: [
        'Roof sheeting, wall cladding, insulation, gutters, bracing, base plates, bolts and crane runway are not modelled.',
        'Members are solid boxes of the given size, not I-sections; replace the section sizes with your actual profiles and the mass follows the volume.',
        'No frame analysis, wind/seismic load, connection design or deflection check is performed.',
      ],
      warnings,
      totals: {
        concreteM3,
        masonryM3: 0,
        steelKg: rcc.steelKg + steelMass,
        formworkM2,
        earthworkM3: 0,
        paintM2: 0,
        floorAreaM2: layout.lengthM * layout.spanM,
        pipeLengthM: 0,
      },
    },
  );
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

export const ASSEMBLIES: AssemblyDefinition[] = [
  {
    id: 'small-house',
    name: 'Small house (G+0)',
    category: 'Building',
    description: 'Single-storey brick house: plinth, walls with real door/window openings, RCC roof slab and parapet.',
    params: HOUSE_PARAMS,
    materials: HOUSE_MATERIALS,
    build: buildHouse,
    takeoff: takeoffHouse,
  },
  {
    id: 'multi-storey',
    name: 'Multi-storey RCC frame',
    category: 'Building',
    description: 'Column–beam–slab frame on isolated footings for any bay grid and storey count, with formwork quantities.',
    params: MULTI_PARAMS,
    materials: MULTI_MATERIALS,
    build: buildMultiStorey,
    takeoff: takeoffMultiStorey,
  },
  {
    id: 'urban-road',
    name: 'Urban road section',
    category: 'Infrastructure',
    description: 'Carriageway with BC/DBM/WMM/GSB crust, kerbs and footpaths, quantified by layer tonnage.',
    params: ROAD_PARAMS,
    materials: ROAD_MATERIALS,
    build: buildRoad,
    takeoff: takeoffRoad,
  },
  {
    id: 'drainage-line',
    name: 'Drainage line',
    category: 'Infrastructure',
    description: 'Falling pipe run with hollow pipes, inspection chambers, bedding, cover slabs and trench excavation.',
    params: DRAIN_PARAMS,
    materials: DRAIN_MATERIALS,
    build: buildDrainage,
    takeoff: takeoffDrainage,
  },
  {
    id: 'boundary-wall',
    name: 'Boundary wall + gate',
    category: 'Building',
    description: 'Brick boundary wall on a concrete plinth beam, with piers, a gate opening and coping.',
    params: BOUNDARY_PARAMS,
    materials: BOUNDARY_MATERIALS,
    build: buildBoundaryWall,
    takeoff: takeoffBoundaryWall,
  },
  {
    id: 'retaining-wall',
    name: 'RCC retaining wall',
    category: 'Infrastructure',
    description: 'Cantilever stem on a base slab, with concrete volume, steel ratio and contact formwork.',
    params: RETAINING_PARAMS,
    materials: RETAINING_MATERIALS,
    build: buildRetainingWall,
    takeoff: takeoffRetainingWall,
  },
  {
    id: 'stair-flight',
    name: 'Straight stair flight',
    category: 'Building',
    description: 'Stepped flight with a sloping waist slab, built as one closed solid with soffit formwork.',
    params: STAIR_PARAMS,
    materials: STAIR_MATERIALS,
    build: buildStair,
    takeoff: takeoffStair,
  },
  {
    id: 'storm-drain',
    name: 'Covered storm-water drain',
    category: 'Infrastructure',
    description: 'RCC channel with base, walls and cover slab, quantified with its trench excavation.',
    params: STORM_PARAMS,
    materials: STORM_MATERIALS,
    build: buildStormDrain,
    takeoff: takeoffStormDrain,
  },
  {
    id: 'underground-sump',
    name: 'Underground RCC sump',
    category: 'Infrastructure',
    description: 'Four-walled sump with base and cover slab, plus the pit excavation and usable storage volume.',
    params: SUMP_PARAMS,
    materials: SUMP_MATERIALS,
    build: buildUndergroundSump,
    takeoff: takeoffUndergroundSump,
  },
  {
    id: 'industrial-shed',
    name: 'Industrial shed (steel frame)',
    category: 'Building',
    description: 'Portal frames on pad footings with rafters, purlins and a floor slab — steel mass from measured members.',
    params: SHED_PARAMS,
    materials: SHED_MATERIALS,
    build: buildIndustrialShed,
    takeoff: takeoffIndustrialShed,
  },
];

export function assemblyById(id: string): AssemblyDefinition {
  return ASSEMBLIES.find((entry) => entry.id === id) ?? ASSEMBLIES[0];
}

export function defaultValues(definition: AssemblyDefinition): AssemblyValues {
  const values: AssemblyValues = {};
  for (const param of definition.params) values[param.key] = param.default;
  return values;
}

export function defaultMaterials(definition: AssemblyDefinition): AssemblyMaterials {
  const materials: AssemblyMaterials = {};
  for (const slot of definition.materials) materials[slot.key] = slot.defaultMaterialId;
  return materials;
}

export function paramGroups(definition: AssemblyDefinition): { group: string; params: ParamDef[] }[] {
  const groups: { group: string; params: ParamDef[] }[] = [];
  for (const param of definition.params) {
    const existing = groups.find((entry) => entry.group === param.group);
    if (existing) existing.params.push(param);
    else groups.push({ group: param.group, params: [param] });
  }
  return groups;
}

export function takeoffAssembly(
  id: AssemblyId,
  values: AssemblyValues,
  materials: AssemblyMaterials,
): AssemblyTakeoff {
  return assemblyById(id).takeoff(values, materials);
}

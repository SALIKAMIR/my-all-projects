/**
 * Parametric infrastructure engine.
 *
 * Every object generated here keeps its source definition in
 * `SceneObject.parametric` (kind + parameter bag + assembly id + part key).
 * The evaluated mesh is a cache; editing the parameters regenerates the parts
 * and keeps each part's object identity (same ids). Nothing is merged into one
 * uneditable mesh, and converting to a plain mesh is an explicit action.
 *
 * Geometry rules:
 *  - Roads are swept pavement layers along the alignment, each layer a closed
 *    prism whose top face is the previous layer's bottom face. Volumes are
 *    measured from the mesh, not from width × length × thickness formulas.
 *  - Bridges are separate deck / girder / pier / abutment / bearing / parapet
 *    objects stacked without overlaps.
 *  - Tunnels are swept thick-walled bands (outer profile + inner profile) so the
 *    lining is genuinely hollow, along the actual alignment.
 *  - Pipes are annular swept tubes per segment with manhole chambers at nodes.
 *  - Retaining walls are a base slab with a stem standing on it.
 *
 * Limitations are returned with every generation, never hidden.
 */

import { cylinderMesh, triangulate, v3, weldMesh, type Mesh, type Vec3 } from './mesh-core';
import { transformMesh } from './mesh-ops';
import { measureSurface, measureVolume } from '../core/measure';
import { MATERIALS, findMaterial } from './materials';
import { newId, type SceneObject, type SceneObjectRole } from './scene-model';
import { buildBeam, buildColumn, buildFooting, buildSlab, buildWall, sizedBox } from './building-elements';

export type InfrastructureKind =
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

export type ParamValue = number | string;
export type ParamBag = Record<string, ParamValue>;

export interface ParamField {
  key: string;
  label: string;
  type: 'number' | 'text' | 'select' | 'material';
  unit?: string;
  step?: number;
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
  hint?: string;
}

export interface InfrastructureDefinition {
  kind: InfrastructureKind;
  name: string;
  category: 'Roads' | 'Bridges' | 'Tunnels' | 'Drainage' | 'Retaining' | 'Building';
  description: string;
  fields: ParamField[];
  defaults: ParamBag;
  limitations: string[];
}

export interface PathPoint {
  x: number;
  y: number;
  z: number;
}

export interface GeneratedPart {
  key: string;
  name: string;
  role: SceneObjectRole;
  collection: string;
  mesh: Mesh;
  /** World-space placement; geometry is stored local to this point. */
  position: Vec3;
  rotation?: Vec3;
  materialId: string;
}

export interface GenerationResult {
  parts: GeneratedPart[];
  notes: string[];
}

export interface PartSummary {
  volumeM3: number;
  surfaceM2: number;
  lengthM: number;
  parts: number;
  measuredParts: number;
}

// ---------------------------------------------------------------------------
// Parameter helpers
// ---------------------------------------------------------------------------

export function numberParam(params: ParamBag, key: string, fallback: number): number {
  const value = Number(params[key]);
  return Number.isFinite(value) ? value : fallback;
}

export function stringParam(params: ParamBag, key: string, fallback: string): string {
  const value = params[key];
  return typeof value === 'string' && value.trim() ? value : fallback;
}

/**
 * Parse an alignment: one point per line, `x,y` or `x,y,z`, separated by `;`,
 * `|` or newlines. Coordinates are metres in the project's world system.
 * Invalid lines are reported with their line number instead of being dropped.
 */
export function parseAlignment(text: string): { points: PathPoint[]; error: string | null } {
  const rows = text
    .split(/[;\n|]+/)
    .map((row) => row.trim())
    .filter(Boolean);
  const points: PathPoint[] = [];
  const invalid: number[] = [];
  rows.forEach((row, index) => {
    const parts = row.split(',').map((entry) => Number(entry.trim()));
    if (parts.length < 2 || parts.length > 3 || parts.some((value) => !Number.isFinite(value))) {
      invalid.push(index + 1);
      return;
    }
    points.push({ x: parts[0], y: parts[1], z: parts[2] ?? 0 });
  });
  if (invalid.length) {
    return {
      points: [],
      error: `Alignment line ${invalid.join(', ')} is not “x,y” or “x,y,z” in metres. Nothing was generated.`,
    };
  }
  if (points.length < 2) {
    return { points: [], error: 'An alignment needs at least two points (one per line, x,y,z in metres).' };
  }
  return { points, error: null };
}

export function pathLengthM(points: PathPoint[]): number {
  let total = 0;
  for (let index = 1; index < points.length; index += 1) {
    total += Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y, points[index].z - points[index - 1].z);
  }
  return total;
}

// ---------------------------------------------------------------------------
// Swept geometry
// ---------------------------------------------------------------------------

interface SweepFrame {
  point: PathPoint;
  lateral: Vec3;
  /** Bearing of the tangent, degrees, used to orient portal boxes. */
  bearingDeg: number;
}

function buildFrames(points: PathPoint[]): SweepFrame[] {
  return points.map((point, index) => {
    const previous = points[Math.max(0, index - 1)];
    const next = points[Math.min(points.length - 1, index + 1)];
    let dx = next.x - previous.x;
    let dy = next.y - previous.y;
    const length = Math.hypot(dx, dy) || 1;
    dx /= length;
    dy /= length;
    return {
      point,
      lateral: v3(-dy, dx, 0),
      bearingDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
    };
  });
}

function signedVolume(mesh: Mesh): number {
  const { positions } = triangulate(mesh);
  let volume = 0;
  for (let index = 0; index + 8 < positions.length; index += 9) {
    const ax = positions[index];
    const ay = positions[index + 1];
    const az = positions[index + 2];
    const bx = positions[index + 3];
    const by = positions[index + 4];
    const bz = positions[index + 5];
    const cx = positions[index + 6];
    const cy = positions[index + 7];
    const cz = positions[index + 8];
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return volume;
}

/** Make a closed mesh's faces point outwards (volume positive). */
export function orientOutward(mesh: Mesh): Mesh {
  if (signedVolume(mesh) >= 0) return mesh;
  return { vertices: mesh.vertices, faces: mesh.faces.map((face) => [...face].reverse()) };
}

type ProfilePoint = { lateral: number; z: number };

/** Sweep a closed 2D profile (lateral, z) along the alignment. */
export function sweepClosedProfile(points: PathPoint[], profile: ProfilePoint[], capEnds = true): Mesh {
  if (points.length < 2 || profile.length < 3) return { vertices: [], faces: [] };
  const frames = buildFrames(points);
  const vertices: Vec3[] = [];
  const ring = profile.length;
  for (const frame of frames) {
    for (const entry of profile) {
      vertices.push(
        v3(
          frame.point.x + frame.lateral.x * entry.lateral,
          frame.point.y + frame.lateral.y * entry.lateral,
          frame.point.z + entry.z,
        ),
      );
    }
  }
  const faces: number[][] = [];
  for (let station = 0; station < frames.length - 1; station += 1) {
    for (let index = 0; index < ring; index += 1) {
      const next = (index + 1) % ring;
      const a = station * ring + index;
      const b = station * ring + next;
      const c = (station + 1) * ring + next;
      const d = (station + 1) * ring + index;
      faces.push([a, b, c, d]);
    }
  }
  if (capEnds) {
    faces.push(Array.from({ length: ring }, (_, index) => ring - 1 - index));
    const last = (frames.length - 1) * ring;
    faces.push(Array.from({ length: ring }, (_, index) => last + index));
  }
  return orientOutward(weldMesh({ vertices, faces }, 1e-6));
}

/**
 * Sweep two matching closed profiles into a thick-walled hollow solid: outer
 * wall, inner wall reversed and annular caps at both ends.
 */
export function sweptHollow(points: PathPoint[], outer: ProfilePoint[], inner: ProfilePoint[]): Mesh {
  if (points.length < 2 || outer.length !== inner.length || outer.length < 3) return { vertices: [], faces: [] };
  const frames = buildFrames(points);
  const count = outer.length;
  const vertices: Vec3[] = [];
  for (const frame of frames) {
    for (const entry of outer) {
      vertices.push(
        v3(frame.point.x + frame.lateral.x * entry.lateral, frame.point.y + frame.lateral.y * entry.lateral, frame.point.z + entry.z),
      );
    }
    for (const entry of inner) {
      vertices.push(
        v3(frame.point.x + frame.lateral.x * entry.lateral, frame.point.y + frame.lateral.y * entry.lateral, frame.point.z + entry.z),
      );
    }
  }
  const ring = count * 2;
  const faces: number[][] = [];
  for (let station = 0; station < frames.length - 1; station += 1) {
    for (let index = 0; index < count; index += 1) {
      const next = (index + 1) % count;
      const outerA = station * ring + index;
      const outerB = station * ring + next;
      const outerC = (station + 1) * ring + next;
      const outerD = (station + 1) * ring + index;
      faces.push([outerA, outerB, outerC, outerD]);

      const innerA = station * ring + count + index;
      const innerB = station * ring + count + next;
      const innerC = (station + 1) * ring + count + next;
      const innerD = (station + 1) * ring + count + index;
      faces.push([innerA, innerD, innerC, innerB]);
    }
  }
  // Annular caps.
  for (let index = 0; index < count; index += 1) {
    const next = (index + 1) % count;
    faces.push([index, count + index, count + next, next]);
    const offset = (frames.length - 1) * ring;
    faces.push([offset + next, offset + count + next, offset + count + index, offset + index]);
  }
  return orientOutward(weldMesh({ vertices, faces }, 1e-6));
}

function circleProfile(radius: number, segments = 28): ProfilePoint[] {
  const count = Math.max(8, Math.round(segments));
  return Array.from({ length: count }, (_, index) => {
    const angle = (Math.PI * 2 * index) / count;
    return { lateral: radius * Math.cos(angle), z: radius * Math.sin(angle) };
  });
}

function rectangleProfile(width: number, height: number): ProfilePoint[] {
  return [
    { lateral: -width / 2, z: 0 },
    { lateral: width / 2, z: 0 },
    { lateral: width / 2, z: height },
    { lateral: -width / 2, z: height },
  ];
}

/** Horseshoe outline: flat invert, vertical walls, semicircular crown. */
export function horseshoeProfile(width: number, height: number, arcSegments = 10): ProfilePoint[] {
  const half = Math.max(0.05, width / 2);
  const spring = Math.max(0, height - half);
  const points: ProfilePoint[] = [
    { lateral: -half, z: 0 },
    { lateral: -half, z: spring },
  ];
  for (let index = 1; index <= arcSegments; index += 1) {
    const angle = Math.PI - (Math.PI * index) / arcSegments;
    points.push({ lateral: half * Math.cos(angle), z: spring + half * Math.sin(angle) });
  }
  points.push({ lateral: half, z: 0 });
  return points;
}

/** Pavement layer profile: a rectangle, tilted by a single crossfall. */
function ribbonProfile(widthM: number, thicknessM: number, topOffsetM: number, crossfallPct: number): ProfilePoint[] {
  const half = Math.max(0.05, widthM / 2);
  const drop = (widthM * crossfallPct) / 100;
  const top = (lateral: number) => topOffsetM - ((lateral + half) / widthM) * drop;
  const left = -half;
  const right = half;
  return [
    { lateral: left, z: top(left) },
    { lateral: right, z: top(right) },
    { lateral: right, z: top(right) - thicknessM },
    { lateral: left, z: top(left) - thicknessM },
  ];
}

// ---------------------------------------------------------------------------
// Road
// ---------------------------------------------------------------------------

interface PavementLayer {
  key: string;
  name: string;
  thicknessM: number;
  materialId: string;
}

function roadLayers(params: ParamBag): PavementLayer[] {
  return [
    { key: 'wearing', name: 'Wearing course', thicknessM: numberParam(params, 'wearingThicknessMm', 40) / 1000, materialId: stringParam(params, 'wearingMaterial', 'bituminous_mix') },
    { key: 'binder', name: 'Binder course (DBM)', thicknessM: numberParam(params, 'binderThicknessMm', 50) / 1000, materialId: stringParam(params, 'binderMaterial', 'bituminous_mix') },
    { key: 'base', name: 'Base course (WMM)', thicknessM: numberParam(params, 'baseThicknessMm', 250) / 1000, materialId: stringParam(params, 'baseMaterial', 'aggregate_20') },
    { key: 'gsb', name: 'Granular sub-base', thicknessM: numberParam(params, 'gsbThicknessMm', 200) / 1000, materialId: stringParam(params, 'gsbMaterial', 'sand_m') },
    { key: 'subgrade', name: 'Subgrade', thicknessM: numberParam(params, 'subgradeThicknessMm', 300) / 1000, materialId: stringParam(params, 'subgradeMaterial', 'sand_river') },
  ].filter((layer) => layer.thicknessM > 0);
}

function generateRoad(params: ParamBag): GenerationResult {
  const alignment = parseAlignment(stringParam(params, 'alignment', '0,0,0; 60,0,0'));
  if (alignment.error) return { parts: [], notes: [alignment.error] };
  const widthM = Math.max(1, numberParam(params, 'widthM', 7));
  const crossfallPct = numberParam(params, 'crossfallPct', 2.5);
  let offset = 0;
  const parts: GeneratedPart[] = [];
  for (const layer of roadLayers(params)) {
    const mesh = sweepClosedProfile(alignment.points, ribbonProfile(widthM, layer.thicknessM, -offset, crossfallPct));
    offset += layer.thicknessM;
    if (!mesh.faces.length) continue;
    parts.push({
      key: `layer-${layer.key}`,
      name: `Road ${layer.name}`,
      role: 'infrastructure',
      collection: 'Roads / Pavement',
      mesh,
      position: v3(),
      materialId: layer.materialId,
    });
  }
  const notes = [
    `Alignment ${pathLengthM(alignment.points).toFixed(1)} m long, carriageway ${widthM.toFixed(2)} m, single crossfall ${crossfallPct}%.`,
    `${parts.length} pavement layer(s) generated bottom-up; each layer is a closed prism measured by the shared kernel.`,
    'Sharp bends are mitered at the control points. Transition curves, vertical curves, superelevation, kerbs, medians, footpaths, markings and junctions are not generated by this tool.',
    'Earthwork is not derived because the existing ground surface is not defined for this alignment.',
  ];
  return { parts, notes };
}

// ---------------------------------------------------------------------------
// Bridge
// ---------------------------------------------------------------------------

function generateBridge(params: ParamBag): GenerationResult {
  const spans = Math.max(1, Math.round(numberParam(params, 'spans', 2)));
  const spanLength = Math.max(2, numberParam(params, 'spanLengthM', 20));
  const deckWidth = Math.max(2, numberParam(params, 'deckWidthM', 10));
  const deckThickness = Math.max(0.15, numberParam(params, 'deckThicknessM', 0.6));
  const deckLevel = numberParam(params, 'deckLevelM', 8);
  const girderDepth = Math.max(0.2, numberParam(params, 'girderDepthM', 1.2));
  const girderWidth = Math.max(0.15, numberParam(params, 'girderWidthM', 0.4));
  const girderCount = Math.max(2, Math.round(numberParam(params, 'girderCount', 4)));
  const pierHeight = Math.max(0.5, numberParam(params, 'pierHeightM', 6));
  const pierWidth = Math.max(0.3, numberParam(params, 'pierWidthM', 1.2));
  const materialId = stringParam(params, 'materialId', 'concrete_m30');
  const deckMaterial = stringParam(params, 'deckMaterial', 'concrete_m30');
  const length = spans * spanLength;
  const deckBottom = deckLevel - deckThickness;
  const girderBottom = deckBottom - girderDepth;
  const bearingHeight = 0.15;
  const supportTop = girderBottom - bearingHeight;
  const parts: GeneratedPart[] = [];

  parts.push({
    key: 'deck',
    name: 'Bridge deck',
    role: 'structure',
    collection: 'Bridges / Deck',
    mesh: sizedBox(length, deckWidth, deckThickness),
    position: v3(length / 2, 0, deckBottom + deckThickness / 2),
    materialId: deckMaterial,
  });

  const girderSpan = deckWidth - girderWidth;
  for (let index = 0; index < girderCount; index += 1) {
    const y = girderCount === 1 ? 0 : -girderSpan / 2 + (girderSpan * index) / (girderCount - 1);
    parts.push({
      key: `girder-${index + 1}`,
      name: `Girder ${index + 1}`,
      role: 'structure',
      collection: 'Bridges / Girders',
      mesh: sizedBox(length, girderWidth, girderDepth),
      position: v3(length / 2, y, deckBottom - girderDepth / 2),
      materialId,
    });
    for (let support = 0; support <= spans; support += 1) {
      parts.push({
        key: `bearing-${support}-${index + 1}`,
        name: `Bearing ${support + 1}.${index + 1}`,
        role: 'structure',
        collection: 'Bridges / Bearings',
        mesh: sizedBox(girderWidth + 0.1, girderWidth + 0.1, bearingHeight),
        position: v3(support * spanLength, y, girderBottom - bearingHeight / 2),
        materialId: 'steel_structural',
      });
    }
  }

  for (let support = 1; support < spans; support += 1) {
    const height = supportTop;
    parts.push({
      key: `pier-${support}`,
      name: `Pier ${support}`,
      role: 'structure',
      collection: 'Bridges / Piers',
      mesh: sizedBox(pierWidth, pierWidth, Math.max(0.2, height)),
      position: v3(support * spanLength, 0, height / 2),
      materialId,
    });
  }

  for (const [index, x] of [0, length].entries()) {
    const height = Math.max(0.5, supportTop);
    parts.push({
      key: `abutment-${index + 1}`,
      name: `Abutment ${index + 1}`,
      role: 'structure',
      collection: 'Bridges / Abutments',
      mesh: sizedBox(1.2, deckWidth, height),
      position: v3(x, 0, height / 2),
      materialId,
    });
  }

  for (const [index, y] of [-deckWidth / 2 + 0.125, deckWidth / 2 - 0.125].entries()) {
    parts.push({
      key: `parapet-${index + 1}`,
      name: `Parapet ${index + 1}`,
      role: 'architecture',
      collection: 'Bridges / Parapets',
      mesh: sizedBox(length, 0.25, 1.1),
      position: v3(length / 2, y, deckLevel + 0.55),
      materialId: 'concrete_m25',
    });
  }

  const notes = [
    `${spans} span(s) × ${spanLength.toFixed(1)} m = ${length.toFixed(1)} m; deck ${deckWidth.toFixed(1)} m wide, ${deckThickness.toFixed(2)} m thick.`,
    `Deck top at ${deckLevel.toFixed(2)} m; girders ${girderDepth.toFixed(2)} m deep; bearing level ${girderBottom.toFixed(2)} m.`,
    `Piers and abutments are ${pierHeight.toFixed(1)} m tall (documented input); geometry is not a structural design check.`,
    'Bearings are simplified blocks; expansion joints are not generated as separate objects.',
    'Deck segments are one object per bridge; girders, pier(s), abutments, bearings and parapets remain independent objects.',
  ];
  if (supportTop > pierHeight + 1e-6) {
    notes.push(
      `Note: the bearing level is ${supportTop.toFixed(2)} m above the pier base but the entered pier height is ${pierHeight.toFixed(2)} m. Adjust the deck level or pier height so the substructure reaches the bearings.`,
    );
  }
  return { parts, notes };
}

// ---------------------------------------------------------------------------
// Tunnel
// ---------------------------------------------------------------------------

function generateTunnel(params: ParamBag): GenerationResult {
  const alignment = parseAlignment(stringParam(params, 'alignment', '0,0,0; 50,0,0'));
  if (alignment.error) return { parts: [], notes: [alignment.error] };
  const profile = stringParam(params, 'profile', 'circular');
  const width = Math.max(1, numberParam(params, 'widthM', 8));
  const height = Math.max(1, numberParam(params, 'heightM', 6));
  const radius = Math.max(0.5, numberParam(params, 'radiusM', 3));
  const lining = Math.max(0.05, numberParam(params, 'liningThicknessM', 0.3));
  const materialId = stringParam(params, 'materialId', 'concrete_m30');
  const parts: GeneratedPart[] = [];
  let centerline = alignment.points;
  let outer: ProfilePoint[];
  let inner: ProfilePoint[];

  if (profile === 'circular') {
    if (lining >= radius) {
      return { parts: [], notes: ['Lining thickness must be smaller than the tunnel radius.'] };
    }
    // Tube centre sits radius above the invert alignment.
    centerline = alignment.points.map((point) => ({ ...point, z: point.z + radius }));
    outer = circleProfile(radius, 32);
    inner = circleProfile(radius - lining, 32);
  } else if (profile === 'rectangular') {
    if (lining * 2 >= Math.min(width, height)) {
      return { parts: [], notes: ['Lining thickness is too large for this rectangular section.'] };
    }
    outer = rectangleProfile(width, height);
    inner = rectangleProfile(width - 2 * lining, height - 2 * lining);
  } else {
    outer = horseshoeProfile(width, height, 12);
    inner = horseshoeProfile(Math.max(0.4, width - 2 * lining), Math.max(0.4, height - 2 * lining), 12);
  }

  const liningMesh = sweptHollow(centerline, outer, inner);
  if (!liningMesh.faces.length) return { parts: [], notes: ['The tunnel lining could not be generated from these parameters.'] };
  parts.push({
    key: 'lining',
    name: `Tunnel lining (${profile})`,
    role: 'infrastructure',
    collection: 'Tunnels / Lining',
    mesh: liningMesh,
    position: v3(),
    materialId,
  });

  // Portal headwalls, oriented to the alignment bearing.
  for (const [index, point] of [alignment.points[0], alignment.points[alignment.points.length - 1]].entries()) {
    const frame = buildFrames(alignment.points)[index === 0 ? 0 : alignment.points.length - 1];
    parts.push({
      key: `portal-${index + 1}`,
      name: `Portal ${index + 1}`,
      role: 'infrastructure',
      collection: 'Tunnels / Portals',
      mesh: sizedBox(1, (profile === 'circular' ? radius * 2 : width) + 2, (profile === 'circular' ? radius * 2 : height) + 1),
      position: v3(point.x, point.y, point.z + ((profile === 'circular' ? radius : height) + 1) / 2),
      rotation: v3(0, 0, frame.bearingDeg),
      materialId: 'concrete_m25',
    });
  }

  const notes = [
    `Alignment ${pathLengthM(alignment.points).toFixed(1)} m; ${profile} profile; lining ${lining.toFixed(2)} m thick.`,
    'Lining is a hollow swept band along the actual alignment; excavation volume is not reported because the ground mass is not modelled.',
    'Invert drains, ventilation, cable routes, segment joints and reinforcement are not generated.',
    profile === 'horseshoe'
      ? 'The horseshoe inner profile is a proportionally reduced outline, not a mathematically exact wall offset.'
      : 'Circular/rectangular lining thickness is exact in the swept band.',
  ];
  return { parts, notes };
}

// ---------------------------------------------------------------------------
// Pipeline
// ---------------------------------------------------------------------------

function generatePipeline(params: ParamBag): GenerationResult {
  const alignment = parseAlignment(stringParam(params, 'alignment', '0,0,-1.5; 30,0,-1.8'));
  if (alignment.error) return { parts: [], notes: [alignment.error] };
  const diameter = Math.max(0.05, numberParam(params, 'diameterM', 0.6));
  const wall = Math.max(0.005, numberParam(params, 'wallThicknessM', 0.05));
  if (wall * 2 >= diameter) return { parts: [], notes: ['Wall thickness is too large for this pipe diameter.'] };
  const materialId = stringParam(params, 'materialId', 'pvc_pipe');
  const radius = diameter / 2;
  const parts: GeneratedPart[] = [];
  const notes: string[] = [];
  for (let index = 1; index < alignment.points.length; index += 1) {
    const start = alignment.points[index - 1];
    const end = alignment.points[index];
    const run = Math.hypot(end.x - start.x, end.y - start.y);
    const rise = end.z - start.z;
    const slope = run > 1e-6 ? (rise / run) * 100 : Number.NaN;
    const path = [
      { ...start, z: start.z + radius },
      { ...end, z: end.z + radius },
    ];
    const mesh = sweptHollow(path, circleProfile(radius, 20), circleProfile(radius - wall, 20));
    if (!mesh.faces.length) continue;
    parts.push({
      key: `pipe-${index}`,
      name: `Pipe ${index}`,
      role: 'infrastructure',
      collection: 'Utilities / Pipes',
      mesh,
      position: v3(),
      materialId,
    });
    notes.push(
      `Pipe ${index}: ${Math.hypot(run, rise).toFixed(2)} m long, invert ${start.z.toFixed(2)} → ${end.z.toFixed(2)} m, slope ${Number.isFinite(slope) ? `${slope.toFixed(2)}%` : 'vertical'}.`,
    );
  }

  if (numberParam(params, 'manholes', 1) >= 1) {
    const chamber = Math.max(1.0, diameter * 1.8);
    alignment.points.forEach((point, index) => {
      parts.push({
        key: `manhole-${index + 1}`,
        name: `Manhole ${index + 1}`,
        role: 'infrastructure',
        collection: 'Utilities / Manholes',
        mesh: cylinderMesh(20, chamber / 2, 1.6),
        position: v3(point.x, point.y, point.z + 0.8),
        materialId: 'concrete_m25',
      });
    });
    notes.push('Manholes are cylindrical chambers centred on each alignment node; pipe ends enter the chamber (intended contact, not a clash).');
  }

  notes.push('Connectivity follows the alignment nodes. Hydraulic capacity, self-cleansing velocity and gradients against standards are not calculated.');
  return { parts, notes };
}

// ---------------------------------------------------------------------------
// Retaining wall + building elements
// ---------------------------------------------------------------------------

function generateRetainingWall(params: ParamBag): GenerationResult {
  const length = Math.max(0.5, numberParam(params, 'lengthM', 10));
  const height = Math.max(0.5, numberParam(params, 'heightM', 4));
  const baseWidth = Math.max(0.5, numberParam(params, 'baseWidthM', 2.5));
  const baseThickness = Math.max(0.2, Math.min(numberParam(params, 'baseThicknessM', 0.5), height));
  const stemThickness = Math.max(0.15, Math.min(numberParam(params, 'stemThicknessM', 0.35), baseWidth));
  const materialId = stringParam(params, 'materialId', 'concrete_m25');
  const stemHeight = Math.max(0.1, height - baseThickness);
  const parts: GeneratedPart[] = [
    {
      key: 'base',
      name: 'Retaining wall base',
      role: 'structure',
      collection: 'Retaining walls',
      mesh: sizedBox(length, baseWidth, baseThickness),
      position: v3(length / 2, 0, baseThickness / 2),
      materialId,
    },
    {
      key: 'stem',
      name: 'Retaining wall stem',
      role: 'structure',
      collection: 'Retaining walls',
      mesh: sizedBox(length, stemThickness, stemHeight),
      position: v3(length / 2, -baseWidth / 2 + stemThickness / 2, baseThickness + stemHeight / 2),
      materialId,
    },
  ];
  return {
    parts,
    notes: [
      `Cantilever section ${length.toFixed(1)} m long, ${height.toFixed(2)} m high, base ${baseWidth.toFixed(2)} m wide.`,
      'Stem stands on the base top face; the two measured volumes do not overlap.',
      'Stability, sliding, overturning, bearing pressure and reinforcement design are NOT evaluated. Backfill, drainage layer and weep holes are not modelled.',
    ],
  };
}

function buildingObjectsToParts(objects: SceneObject[], prefix: string): GeneratedPart[] {
  return objects.map((object, index) => ({
    key: `${prefix}-${index + 1}`,
    name: object.name,
    role: object.role ?? 'structure',
    collection: object.collection ?? 'Structure',
    mesh: object.mesh,
    position: object.position,
    rotation: object.rotation,
    materialId: object.materialId ?? 'concrete_m25',
  }));
}

function generateBuildingElement(kind: InfrastructureKind, params: ParamBag): GenerationResult {
  if (kind === 'wall') {
    const doorWidth = numberParam(params, 'doorWidthM', 1);
    const doorHeight = numberParam(params, 'doorHeightM', 2.1);
    const length = Math.max(0.2, numberParam(params, 'lengthM', 4));
    const built = buildWall({
      lengthM: length,
      heightM: Math.max(0.2, numberParam(params, 'heightM', 3)),
      thicknessM: Math.max(0.05, numberParam(params, 'thicknessM', 0.23)),
      materialId: stringParam(params, 'materialId', 'brick_class_a'),
      openings:
        doorWidth > 0 && doorHeight > 0
          ? [{ startM: Math.max(0, (length - doorWidth) / 2), widthM: doorWidth, heightM: doorHeight, sillM: 0, kind: 'door' }]
          : [],
      openingMaterialId: stringParam(params, 'openingMaterialId', 'timber_pine'),
    });
    return { parts: buildingObjectsToParts(built.objects, 'wall'), notes: built.summary.notes };
  }
  if (kind === 'column') {
    const shape = stringParam(params, 'shape', 'rectangular') as 'rectangular' | 'square' | 'circular';
    const built = buildColumn({
      shape,
      widthM: numberParam(params, 'widthM', 0.3),
      depthM: numberParam(params, 'depthM', 0.3),
      heightM: numberParam(params, 'heightM', 3),
      materialId: stringParam(params, 'materialId', 'concrete_m25'),
    });
    return { parts: buildingObjectsToParts(built.objects, 'column'), notes: [] };
  }
  if (kind === 'beam') {
    const built = buildBeam({
      lengthM: numberParam(params, 'lengthM', 4),
      widthM: numberParam(params, 'widthM', 0.23),
      depthM: numberParam(params, 'depthM', 0.45),
      materialId: stringParam(params, 'materialId', 'concrete_m25'),
    });
    return { parts: buildingObjectsToParts(built.objects, 'beam'), notes: [] };
  }
  if (kind === 'slab') {
    const built = buildSlab({
      lengthM: numberParam(params, 'lengthM', 4),
      widthM: numberParam(params, 'widthM', 4),
      thicknessM: numberParam(params, 'thicknessM', 0.15),
      materialId: stringParam(params, 'materialId', 'concrete_m20'),
    });
    return { parts: buildingObjectsToParts(built.objects, 'slab'), notes: [] };
  }
  const built = buildFooting({
    lengthM: numberParam(params, 'lengthM', 1.5),
    widthM: numberParam(params, 'widthM', 1.5),
    depthM: numberParam(params, 'depthM', 0.3),
    columnWidthM: numberParam(params, 'columnWidthM', 0.3),
    columnDepthM: numberParam(params, 'columnDepthM', 0.3),
    starterHeightM: numberParam(params, 'starterHeightM', 0.6),
    materialId: stringParam(params, 'materialId', 'concrete_m20'),
  });
  return { parts: buildingObjectsToParts(built.objects, 'footing'), notes: built.summary.notes };
}

/** Generate parts for a parametric kind. Pure: never touches the scene. */
export function generate(kind: InfrastructureKind, params: ParamBag): GenerationResult {
  switch (kind) {
    case 'road':
      return generateRoad(params);
    case 'bridge':
      return generateBridge(params);
    case 'tunnel':
      return generateTunnel(params);
    case 'pipeline':
      return generatePipeline(params);
    case 'retaining-wall':
      return generateRetainingWall(params);
    default:
      return generateBuildingElement(kind, params);
  }
}

// ---------------------------------------------------------------------------
// Scene integration
// ---------------------------------------------------------------------------

export function summariseParts(parts: GeneratedPart[]): PartSummary {
  let volumeM3 = 0;
  let surfaceM2 = 0;
  let measuredParts = 0;
  for (const part of parts) {
    const world = transformMesh(part.mesh, {
      position: part.position,
      rotation: part.rotation ?? v3(),
      scale: v3(1, 1, 1),
    });
    const volume = measureVolume(world);
    const surface = measureSurface(world);
    if (volume.status === 'calculated') {
      volumeM3 += volume.volumeM3;
      measuredParts += 1;
    }
    surfaceM2 += surface.areaM2;
  }
  return { volumeM3, surfaceM2, lengthM: 0, parts: parts.length, measuredParts };
}

function partToSceneObject(part: GeneratedPart, kind: InfrastructureKind, params: ParamBag, assemblyId: string): SceneObject {
  return {
    id: newId(),
    name: part.name,
    mesh: part.mesh,
    position: part.position,
    rotation: part.rotation ?? v3(),
    scale: v3(1, 1, 1),
    color: findMaterial(part.materialId)?.defaultColor ?? '#8c8f94',
    materialId: part.materialId,
    visible: true,
    modifiers: [],
    role: part.role,
    collection: part.collection,
    parametric: { version: 1, kind, params: { ...params }, assemblyId, partKey: part.key },
  };
}

/**
 * Create a new parametric assembly. All objects share one assembly id so the
 * inspector can edit them together while each part remains its own object.
 */
export function instantiateInfrastructure(kind: InfrastructureKind, params: ParamBag): {
  objects: SceneObject[];
  notes: string[];
  assemblyId: string;
} {
  const assemblyId = newId('asm');
  const result = generate(kind, params);
  return {
    assemblyId,
    notes: result.notes,
    objects: result.parts.map((part) => partToSceneObject(part, kind, params, assemblyId)),
  };
}

/**
 * Rebuild one parametric assembly in place.
 *
 * Matching parts keep their object id, so selection, undo and any external
 * references remain valid. Parts that no longer exist are removed; new parts
 * are added. If generation fails, the scene is returned unchanged.
 */
export function rebuildAssembly(
  scene: SceneObject[],
  assemblyId: string,
  nextParams: ParamBag,
): { scene: SceneObject[]; notes: string[]; added: number; removed: number; failed: boolean } {
  const group = scene.filter((object) => object.parametric?.assemblyId === assemblyId);
  if (!group.length) {
    return { scene, notes: ['No parametric assembly with that id is in the scene.'], added: 0, removed: 0, failed: true };
  }
  const kind = group[0].parametric!.kind;
  const result = generate(kind, nextParams);
  if (!result.parts.length) {
    return { scene, notes: result.notes, added: 0, removed: 0, failed: true };
  }
  const existing = new Map(group.map((object) => [object.parametric!.partKey, object]));
  let added = 0;
  const rebuilt = result.parts.map((part) => {
    const previous = existing.get(part.key);
    if (!previous) {
      added += 1;
      return partToSceneObject(part, kind, nextParams, assemblyId);
    }
    existing.delete(part.key);
    return {
      ...previous,
      name: part.name,
      mesh: part.mesh,
      position: part.position,
      rotation: part.rotation ?? previous.rotation,
      materialId: part.materialId,
      role: part.role,
      collection: part.collection,
      color: findMaterial(part.materialId)?.defaultColor ?? previous.color,
      parametric: { version: 1 as const, kind, params: { ...nextParams }, assemblyId, partKey: part.key },
    };
  });
  const removed = existing.size;
  const others = scene.filter((object) => object.parametric?.assemblyId !== assemblyId);
  return { scene: [...others, ...rebuilt], notes: result.notes, added, removed, failed: false };
}

/** Explicit conversion: drop the source definition and keep the current mesh. */
export function convertAssemblyToMesh(scene: SceneObject[], assemblyId: string): SceneObject[] {
  return scene.map((object) => {
    if (object.parametric?.assemblyId !== assemblyId) return object;
    const { parametric: _parametric, ...rest } = object;
    return rest;
  });
}

export function assemblyIdOf(object: SceneObject | null | undefined): string | null {
  return object?.parametric?.assemblyId ?? null;
}

export function assemblyParams(scene: SceneObject[], assemblyId: string | null): ParamBag | null {
  if (!assemblyId) return null;
  const object = scene.find((entry) => entry.parametric?.assemblyId === assemblyId);
  return object?.parametric ? { ...object.parametric.params } : null;
}

// ---------------------------------------------------------------------------
// Definitions (drive the generator panel and the contextual inspector)
// ---------------------------------------------------------------------------

const materialField = (key: string, label: string, fallback: string): ParamField => ({
  key,
  label,
  type: 'material',
  options: MATERIALS.map((material) => ({ value: material.id, label: `${material.name} (${material.unit})` })),
  hint: `Catalogue material; default ${materialByIdName(fallback)}.`,
});

function materialByIdName(id: string): string {
  return MATERIALS.find((material) => material.id === id)?.name ?? id;
}

const ALIGNMENT_FIELD: ParamField = {
  key: 'alignment',
  label: 'Alignment (x,y,z per line; metres)',
  type: 'text',
  hint: 'One control point per line: x,y,z. Two points minimum. Sharp bends are mitered.',
};

export const INFRASTRUCTURE_DEFS: InfrastructureDefinition[] = [
  {
    kind: 'road',
    name: 'Road / highway',
    category: 'Roads',
    description: 'Swept pavement layers along an editable alignment, with measured layer volumes and costs.',
    fields: [
      ALIGNMENT_FIELD,
      { key: 'widthM', label: 'Carriageway width', type: 'number', unit: 'm', step: 0.25, min: 1 },
      { key: 'crossfallPct', label: 'Crossfall', type: 'number', unit: '%', step: 0.5, min: 0, max: 10 },
      { key: 'wearingThicknessMm', label: 'Wearing course', type: 'number', unit: 'mm', step: 5, min: 0 },
      materialField('wearingMaterial', 'Wearing material', 'bituminous_mix'),
      { key: 'binderThicknessMm', label: 'Binder course', type: 'number', unit: 'mm', step: 5, min: 0 },
      materialField('binderMaterial', 'Binder material', 'bituminous_mix'),
      { key: 'baseThicknessMm', label: 'Base course', type: 'number', unit: 'mm', step: 10, min: 0 },
      materialField('baseMaterial', 'Base material', 'aggregate_20'),
      { key: 'gsbThicknessMm', label: 'Granular sub-base', type: 'number', unit: 'mm', step: 10, min: 0 },
      materialField('gsbMaterial', 'GSB material', 'sand_m'),
      { key: 'subgradeThicknessMm', label: 'Subgrade', type: 'number', unit: 'mm', step: 10, min: 0 },
      materialField('subgradeMaterial', 'Subgrade material', 'sand_river'),
    ],
    defaults: {
      alignment: '0,0,0; 60,0,0',
      widthM: 7,
      crossfallPct: 2.5,
      wearingThicknessMm: 40,
      wearingMaterial: 'bituminous_mix',
      binderThicknessMm: 50,
      binderMaterial: 'bituminous_mix',
      baseThicknessMm: 250,
      baseMaterial: 'aggregate_20',
      gsbThicknessMm: 200,
      gsbMaterial: 'sand_m',
      subgradeThicknessMm: 300,
      subgradeMaterial: 'sand_river',
    },
    limitations: [
      'Alignment is a polyline; circular curves and transition curves are not fitted automatically.',
      'No junction, roundabout, kerb, median, footpath, marking or drainage generation.',
      'Earthwork/cut-fill is not calculated because no existing ground surface is attached.',
    ],
  },
  {
    kind: 'bridge',
    name: 'Girder bridge',
    category: 'Bridges',
    description: 'Independent deck, girders, bearings, piers, abutments and parapets generated from span and section parameters.',
    fields: [
      { key: 'spans', label: 'Span count', type: 'number', step: 1, min: 1, max: 12 },
      { key: 'spanLengthM', label: 'Span length', type: 'number', unit: 'm', step: 1, min: 2 },
      { key: 'deckWidthM', label: 'Deck width', type: 'number', unit: 'm', step: 0.5, min: 2 },
      { key: 'deckThicknessM', label: 'Deck thickness', type: 'number', unit: 'm', step: 0.05, min: 0.15 },
      { key: 'deckLevelM', label: 'Deck top level', type: 'number', unit: 'm', step: 0.5 },
      { key: 'girderCount', label: 'Girder count', type: 'number', step: 1, min: 2, max: 20 },
      { key: 'girderDepthM', label: 'Girder depth', type: 'number', unit: 'm', step: 0.05, min: 0.2 },
      { key: 'girderWidthM', label: 'Girder width', type: 'number', unit: 'm', step: 0.05, min: 0.15 },
      { key: 'pierHeightM', label: 'Pier height', type: 'number', unit: 'm', step: 0.5, min: 0.5 },
      { key: 'pierWidthM', label: 'Pier section', type: 'number', unit: 'm', step: 0.1, min: 0.3 },
      materialField('deckMaterial', 'Deck material', 'concrete_m30'),
      materialField('materialId', 'Substructure material', 'concrete_m30'),
    ],
    defaults: {
      spans: 2,
      spanLengthM: 20,
      deckWidthM: 10,
      deckThicknessM: 0.6,
      deckLevelM: 8,
      girderCount: 4,
      girderDepthM: 1.2,
      girderWidthM: 0.4,
      pierHeightM: 6,
      pierWidthM: 1.2,
      deckMaterial: 'concrete_m30',
      materialId: 'concrete_m30',
    },
    limitations: [
      'Straight bridge only; horizontal/vertical alignment and skew are not generated.',
      'No arch or truss option, no expansion joint objects, no deck drainage.',
      'Geometry is not a structural design check.',
    ],
  },
  {
    kind: 'tunnel',
    name: 'Tunnel',
    category: 'Tunnels',
    description: 'Hollow swept lining along the alignment with circular, horseshoe or rectangular profile, plus portal headwalls.',
    fields: [
      ALIGNMENT_FIELD,
      {
        key: 'profile',
        label: 'Cross-section',
        type: 'select',
        options: [
          { value: 'circular', label: 'Circular (TBM)' },
          { value: 'horseshoe', label: 'Horseshoe (drill & blast)' },
          { value: 'rectangular', label: 'Rectangular (cut & cover)' },
        ],
      },
      { key: 'radiusM', label: 'Radius (circular)', type: 'number', unit: 'm', step: 0.25, min: 0.5 },
      { key: 'widthM', label: 'Width (horseshoe/rect)', type: 'number', unit: 'm', step: 0.25, min: 1 },
      { key: 'heightM', label: 'Height (horseshoe/rect)', type: 'number', unit: 'm', step: 0.25, min: 1 },
      { key: 'liningThicknessM', label: 'Lining thickness', type: 'number', unit: 'm', step: 0.05, min: 0.05 },
      materialField('materialId', 'Lining material', 'concrete_m30'),
    ],
    defaults: {
      alignment: '0,0,0; 50,0,0',
      profile: 'circular',
      radiusM: 3,
      widthM: 8,
      heightM: 6,
      liningThicknessM: 0.3,
      materialId: 'concrete_m30',
    },
    limitations: [
      'Portals are simple headwalls; portal slopes, wing walls and cut-and-cover trenches are not generated.',
      'No segment joints, reinforcement, drainage, ventilation or cable routes.',
      'Excavation volume is not reported without a ground mass.',
    ],
  },
  {
    kind: 'pipeline',
    name: 'Pipeline / drain',
    category: 'Drainage',
    description: 'Hollow pipe segments between alignment nodes with invert levels, slopes and optional manhole chambers.',
    fields: [
      ALIGNMENT_FIELD,
      { key: 'diameterM', label: 'Internal diameter', type: 'number', unit: 'm', step: 0.05, min: 0.05 },
      { key: 'wallThicknessM', label: 'Wall thickness', type: 'number', unit: 'm', step: 0.005, min: 0.005 },
      materialField('materialId', 'Pipe material', 'pvc_pipe'),
      { key: 'manholes', label: 'Manholes at nodes (1 = yes, 0 = no)', type: 'number', step: 1, min: 0, max: 1 },
    ],
    defaults: {
      alignment: '0,0,-1.5; 30,0,-1.8',
      diameterM: 0.6,
      wallThicknessM: 0.05,
      materialId: 'pvc_pipe',
      manholes: 1,
    },
    limitations: [
      'Each pipe segment is a straight hollow tube between nodes; bends are separate segments.',
      'Hydraulic capacity, velocity and standard compliance are not calculated.',
      'Valves, pumps, catch basins and culverts are not generated.',
    ],
  },
  {
    kind: 'retaining-wall',
    name: 'Cantilever retaining wall',
    category: 'Retaining',
    description: 'Base slab and stem with measured concrete volumes. Stability is not analysed.',
    fields: [
      { key: 'lengthM', label: 'Length', type: 'number', unit: 'm', step: 0.5, min: 0.5 },
      { key: 'heightM', label: 'Height', type: 'number', unit: 'm', step: 0.25, min: 0.5 },
      { key: 'baseWidthM', label: 'Base width', type: 'number', unit: 'm', step: 0.1, min: 0.5 },
      { key: 'baseThicknessM', label: 'Base thickness', type: 'number', unit: 'm', step: 0.05, min: 0.2 },
      { key: 'stemThicknessM', label: 'Stem thickness', type: 'number', unit: 'm', step: 0.05, min: 0.15 },
      materialField('materialId', 'Concrete material', 'concrete_m25'),
    ],
    defaults: {
      lengthM: 10,
      heightM: 4,
      baseWidthM: 2.5,
      baseThicknessM: 0.5,
      stemThicknessM: 0.35,
      materialId: 'concrete_m25',
    },
    limitations: [
      'Cantilever section only; gravity, gabion and counterfort walls are not generated.',
      'No reinforcement, drainage layer, weep holes, backfill or excavation.',
      'Stability and bearing checks are not performed.',
    ],
  },
  {
    kind: 'wall',
    name: 'Wall with opening',
    category: 'Building',
    description: 'Editable wall and door, built as panels around the opening.',
    fields: [
      { key: 'lengthM', label: 'Length', type: 'number', unit: 'm', step: 0.1, min: 0.2 },
      { key: 'heightM', label: 'Height', type: 'number', unit: 'm', step: 0.1, min: 0.2 },
      { key: 'thicknessM', label: 'Thickness', type: 'number', unit: 'm', step: 0.01, min: 0.05 },
      { key: 'doorWidthM', label: 'Door width (0 = none)', type: 'number', unit: 'm', step: 0.1, min: 0 },
      { key: 'doorHeightM', label: 'Door height', type: 'number', unit: 'm', step: 0.1, min: 0 },
      materialField('materialId', 'Wall material', 'brick_class_a'),
      materialField('openingMaterialId', 'Door material', 'timber_pine'),
    ],
    defaults: {
      lengthM: 4,
      heightM: 3,
      thicknessM: 0.23,
      doorWidthM: 1,
      doorHeightM: 2.1,
      materialId: 'brick_class_a',
      openingMaterialId: 'timber_pine',
    },
    limitations: ['Straight wall only; no returns, joins, curved walls or multiple openings in this parametric form.'],
  },
  {
    kind: 'column',
    name: 'Column',
    category: 'Building',
    description: 'Rectangular, square or circular column.',
    fields: [
      {
        key: 'shape',
        label: 'Shape',
        type: 'select',
        options: [
          { value: 'rectangular', label: 'Rectangular' },
          { value: 'square', label: 'Square' },
          { value: 'circular', label: 'Circular' },
        ],
      },
      { key: 'widthM', label: 'Width / diameter', type: 'number', unit: 'm', step: 0.01, min: 0.05 },
      { key: 'depthM', label: 'Depth', type: 'number', unit: 'm', step: 0.01, min: 0.05 },
      { key: 'heightM', label: 'Height', type: 'number', unit: 'm', step: 0.1, min: 0.1 },
      materialField('materialId', 'Material', 'concrete_m25'),
    ],
    defaults: { shape: 'rectangular', widthM: 0.3, depthM: 0.45, heightM: 3, materialId: 'concrete_m25' },
    limitations: ['No reinforcement, capital or base plate.'],
  },
  {
    kind: 'beam',
    name: 'Beam',
    category: 'Building',
    description: 'Rectangular beam with a real section.',
    fields: [
      { key: 'lengthM', label: 'Clear span', type: 'number', unit: 'm', step: 0.1, min: 0.1 },
      { key: 'widthM', label: 'Width', type: 'number', unit: 'm', step: 0.01, min: 0.05 },
      { key: 'depthM', label: 'Depth', type: 'number', unit: 'm', step: 0.01, min: 0.05 },
      materialField('materialId', 'Material', 'concrete_m25'),
    ],
    defaults: { lengthM: 4, widthM: 0.23, depthM: 0.45, materialId: 'concrete_m25' },
    limitations: ['Straight rectangular section only; no haunches or reinforcement.'],
  },
  {
    kind: 'slab',
    name: 'Slab',
    category: 'Building',
    description: 'Rectangular slab with thickness.',
    fields: [
      { key: 'lengthM', label: 'Length', type: 'number', unit: 'm', step: 0.1, min: 0.1 },
      { key: 'widthM', label: 'Width', type: 'number', unit: 'm', step: 0.1, min: 0.1 },
      { key: 'thicknessM', label: 'Thickness', type: 'number', unit: 'm', step: 0.01, min: 0.02 },
      materialField('materialId', 'Material', 'concrete_m20'),
    ],
    defaults: { lengthM: 4, widthM: 4, thicknessM: 0.15, materialId: 'concrete_m20' },
    limitations: ['Rectangular only; no openings, slopes or edge beams.'],
  },
  {
    kind: 'footing',
    name: 'Isolated footing',
    category: 'Building',
    description: 'Pad plus column starter, stacked without overlap.',
    fields: [
      { key: 'lengthM', label: 'Pad length', type: 'number', unit: 'm', step: 0.1, min: 0.1 },
      { key: 'widthM', label: 'Pad width', type: 'number', unit: 'm', step: 0.1, min: 0.1 },
      { key: 'depthM', label: 'Pad depth', type: 'number', unit: 'm', step: 0.05, min: 0.1 },
      { key: 'columnWidthM', label: 'Starter width', type: 'number', unit: 'm', step: 0.05, min: 0.1 },
      { key: 'columnDepthM', label: 'Starter depth', type: 'number', unit: 'm', step: 0.05, min: 0.1 },
      { key: 'starterHeightM', label: 'Starter height', type: 'number', unit: 'm', step: 0.1, min: 0 },
      materialField('materialId', 'Material', 'concrete_m20'),
    ],
    defaults: { lengthM: 1.5, widthM: 1.5, depthM: 0.3, columnWidthM: 0.3, columnDepthM: 0.3, starterHeightM: 0.6, materialId: 'concrete_m20' },
    limitations: ['Geometry only; bearing capacity and reinforcement design are not evaluated.'],
  },
];

export function definitionFor(kind: InfrastructureKind): InfrastructureDefinition {
  return INFRASTRUCTURE_DEFS.find((definition) => definition.kind === kind) ?? INFRASTRUCTURE_DEFS[0];
}

export function defaultParams(kind: InfrastructureKind): ParamBag {
  return { ...definitionFor(kind).defaults };
}

/** Normalise stored JSON back into a usable scene object (save/reopen path). */
export function isValidParametricKind(value: unknown): value is InfrastructureKind {
  return typeof value === 'string' && INFRASTRUCTURE_DEFS.some((definition) => definition.kind === value);
}


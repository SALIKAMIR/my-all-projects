/**
 * Engineering & construction intelligence data model.
 *
 * This module extends the shared ModelDocument with engineering design,
 * terrain/earthwork, 4D construction activities, 5D cost records, quality
 * inspections, asset lifecycle records, drawing links and validation issues.
 *
 * All values here are user-entered or derived by clearly stated methods.
 * Nothing is fabricated: unsupported calculations are reported as
 * `unavailable` with a reason, and earthwork is a simple grid method with
 * stated limitations.
 */

import type { SceneObject } from './scene-model';

export type ConstructionStatus = 'not_started' | 'in_progress' | 'complete' | 'delayed' | 'on_hold';
export type CostStatus = 'calculated' | 'estimated' | 'manual' | 'unavailable';
export type InspectionStatus = 'open' | 'passed' | 'failed' | 'closed';
export type IssueSeverity = 'info' | 'warning' | 'error';
export type AssetStatus = 'planned' | 'installed' | 'commissioned' | 'operational' | 'maintenance' | 'retired';

export interface EngineeringDesignInfo {
  objectId: string;
  discipline: string;
  designStandard: string;
  parameters: Record<string, number | string | boolean>;
  assumptions: string[];
  limitations: string[];
  updatedAt: string;
}

export interface AlignmentPoint {
  stationM: number;
  x: number;
  y: number;
  z: number;
}

export interface Alignment {
  id: string;
  name: string;
  kind: 'horizontal' | 'vertical' | 'combined';
  widthM: number;
  lanes: number;
  points: AlignmentPoint[];
  notes: string;
}

export interface TerrainPoint {
  x: number;
  y: number;
  z: number;
}

export interface TerrainSurface {
  id: string;
  name: string;
  kind: 'existing' | 'proposed';
  points: TerrainPoint[];
  method: string;
}

export interface EarthworkResult {
  method: string;
  gridSpacingM: number;
  cutM3: number;
  fillM3: number;
  netM3: number;
  cellCount: number;
  limitations: string[];
}

export interface ConstructionActivity {
  id: string;
  name: string;
  start: string;
  end: string;
  status: ConstructionStatus;
  dependencyIds: string[];
  objectIds: string[];
  phase: string;
  notes: string;
}

export interface CostRecord {
  id: string;
  label: string;
  category: string;
  quantity: number;
  unit: string;
  rate: number | null;
  total: number | null;
  status: CostStatus;
  source: string;
  objectId: string | null;
  activityId: string | null;
}

export interface QualityInspection {
  id: string;
  title: string;
  category: string;
  status: InspectionStatus;
  objectId: string | null;
  activityId: string | null;
  notes: string;
  createdAt: string;
}

export interface AssetRecord {
  id: string;
  name: string;
  category: string;
  objectId: string | null;
  status: AssetStatus;
  installDate: string | null;
  notes: string;
}

export interface DrawingLink {
  id: string;
  title: string;
  view: string;
  objectIds: string[];
  revision: string;
  updatedAt: string;
}

export interface ValidationIssue {
  id: string;
  severity: IssueSeverity;
  message: string;
  source: string;
  objectId: string | null;
}

export interface EngineeringIntelligenceData {
  designs: EngineeringDesignInfo[];
  alignments: Alignment[];
  terrain: TerrainSurface[];
  earthwork: EarthworkResult | null;
  activities: ConstructionActivity[];
  costs: CostRecord[];
  inspections: QualityInspection[];
  assets: AssetRecord[];
  drawingLinks: DrawingLink[];
  validation: ValidationIssue[];
  lastValidatedAt: string | null;
}

export function emptyEngineeringIntelligence(): EngineeringIntelligenceData {
  return {
    designs: [],
    alignments: [],
    terrain: [],
    earthwork: null,
    activities: [],
    costs: [],
    inspections: [],
    assets: [],
    drawingLinks: [],
    validation: [],
    lastValidatedAt: null,
  };
}

// ---- Alignment helpers ------------------------------------------------------

export function chainageAt(points: AlignmentPoint[], index: number): number {
  if (points.length === 0) return 0;
  const clamped = Math.max(0, Math.min(points.length - 1, index));
  return points[clamped].stationM;
}

export function interpolateAlignment(points: AlignmentPoint[], stationM: number): { x: number; y: number; z: number } | null {
  if (points.length === 0) return null;
  if (stationM <= points[0].stationM) return { x: points[0].x, y: points[0].y, z: points[0].z };
  if (stationM >= points[points.length - 1].stationM) {
    const last = points[points.length - 1];
    return { x: last.x, y: last.y, z: last.z };
  }
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (stationM >= a.stationM && stationM <= b.stationM) {
      const span = b.stationM - a.stationM;
      const t = span > 0 ? (stationM - a.stationM) / span : 0;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
      };
    }
  }
  const last = points[points.length - 1];
  return { x: last.x, y: last.y, z: last.z };
}

// ---- Terrain / earthwork ---------------------------------------------------

/**
 * Grid-based cut/fill between an existing and a proposed surface.
 * Method: bilinear-ish nearest-neighbour elevation lookup on a regular grid
 * spanning both surfaces' bounding boxes. Volumes are prismoidal approximations
 * (cell area × elevation difference). Clearly an approximation; not a certified
 * survey result.
 */
export function computeEarthwork(
  existing: TerrainSurface | null,
  proposed: TerrainSurface | null,
  gridSpacingM: number,
): EarthworkResult {
  const limitations = [
    'Nearest-neighbour elevation lookup on a regular grid; not a TIN or prismoidal survey method.',
    'Volumes are cell-area times elevation difference; edges and slopes are approximated.',
    'No compaction, swell, bulking or shrinkage factors applied.',
    'Requires sufficiently dense survey points; sparse data produces unreliable volumes.',
  ];
  if (!existing || !proposed || existing.points.length < 3 || proposed.points.length < 3) {
    return { method: 'grid', gridSpacingM, cutM3: 0, fillM3: 0, netM3: 0, cellCount: 0, limitations: [...limitations, 'Insufficient survey points (need at least 3 on each surface).'] };
  }
  const spacing = Math.max(0.5, gridSpacingM);
  const all = [...existing.points, ...proposed.points];
  const minX = Math.min(...all.map((p) => p.x));
  const maxX = Math.max(...all.map((p) => p.x));
  const minY = Math.min(...all.map((p) => p.y));
  const maxY = Math.max(...all.map((p) => p.y));

  function nearestZ(surface: TerrainSurface, x: number, y: number): number {
    let best = surface.points[0];
    let bestD = Infinity;
    for (const p of surface.points) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestD) { bestD = d; best = p; }
    }
    return best.z;
  }

  let cut = 0;
  let fill = 0;
  let cells = 0;
  for (let x = minX; x < maxX; x += spacing) {
    for (let y = minY; y < maxY; y += spacing) {
      const ze = nearestZ(existing, x, y);
      const zp = nearestZ(proposed, x, y);
      const diff = zp - ze; // proposed - existing
      const area = spacing * spacing;
      if (diff > 0) fill += diff * area;
      else if (diff < 0) cut += -diff * area;
      cells += 1;
    }
  }
  return {
    method: 'regular-grid nearest-neighbour',
    gridSpacingM: spacing,
    cutM3: round(cut, 3),
    fillM3: round(fill, 3),
    netM3: round(fill - cut, 3),
    cellCount: cells,
    limitations,
  };
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

// ---- 4D / 5D helpers ------------------------------------------------------

export function activityDurationDays(activity: ConstructionActivity): number {
  const start = new Date(activity.start).getTime();
  const end = new Date(activity.end).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;
  return Math.round((end - start) / (1000 * 60 * 60 * 24));
}

export function activitiesForDate(activities: ConstructionActivity[], date: string): ConstructionActivity[] {
  const t = new Date(date).getTime();
  if (!Number.isFinite(t)) return [];
  return activities.filter((a) => {
    const s = new Date(a.start).getTime();
    const e = new Date(a.end).getTime();
    return Number.isFinite(s) && Number.isFinite(e) && t >= s && t <= e;
  });
}

export function costSummary(costs: CostRecord[]): { total: number; byCategory: Record<string, number>; unavailable: number } {
  const byCategory: Record<string, number> = {};
  let total = 0;
  let unavailable = 0;
  for (const c of costs) {
    if (c.total == null || !Number.isFinite(c.total)) { unavailable += 1; continue; }
    total += c.total;
    byCategory[c.category] = (byCategory[c.category] ?? 0) + c.total;
  }
  return { total: round(total, 2), byCategory, unavailable };
}

// ---- Validation ------------------------------------------------------------

export function validateEngineering(
  data: EngineeringIntelligenceData,
  objects: SceneObject[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const objectIds = new Set(objects.map((o) => o.id));
  const now = new Date().toISOString();

  // Activities
  for (const a of data.activities) {
    if (!a.name.trim()) issues.push({ id: `act-name-${a.id}`, severity: 'error', message: 'Activity has no name.', source: '4d', objectId: null });
    const s = new Date(a.start).getTime();
    const e = new Date(a.end).getTime();
    if (!Number.isFinite(s) || !Number.isFinite(e)) issues.push({ id: `act-date-${a.id}`, severity: 'error', message: `Activity "${a.name}" has invalid dates.`, source: '4d', objectId: null });
    else if (e < s) issues.push({ id: `act-order-${a.id}`, severity: 'error', message: `Activity "${a.name}" ends before it starts.`, source: '4d', objectId: null });
    for (const oid of a.objectIds) {
      if (!objectIds.has(oid)) issues.push({ id: `act-ref-${a.id}-${oid}`, severity: 'warning', message: `Activity "${a.name}" references missing object ${oid}.`, source: '4d', objectId: oid });
    }
    for (const dep of a.dependencyIds) {
      if (!data.activities.some((x) => x.id === dep)) issues.push({ id: `act-dep-${a.id}-${dep}`, severity: 'warning', message: `Activity "${a.name}" depends on unknown activity ${dep}.`, source: '4d', objectId: null });
    }
  }

  // Costs
  for (const c of data.costs) {
    if (c.quantity < 0) issues.push({ id: `cost-qty-${c.id}`, severity: 'error', message: `Cost record "${c.label}" has negative quantity.`, source: '5d', objectId: c.objectId });
    if (c.rate != null && c.rate < 0) issues.push({ id: `cost-rate-${c.id}`, severity: 'error', message: `Cost record "${c.label}" has negative rate.`, source: '5d', objectId: c.objectId });
    if (c.total == null && c.status !== 'unavailable') issues.push({ id: `cost-total-${c.id}`, severity: 'info', message: `Cost record "${c.label}" has no total (status ${c.status}).`, source: '5d', objectId: c.objectId });
    if (c.objectId && !objectIds.has(c.objectId)) issues.push({ id: `cost-ref-${c.id}`, severity: 'warning', message: `Cost record "${c.label}" references missing object.`, source: '5d', objectId: c.objectId });
  }

  // Inspections
  for (const i of data.inspections) {
    if (i.objectId && !objectIds.has(i.objectId)) issues.push({ id: `insp-ref-${i.id}`, severity: 'warning', message: `Inspection "${i.title}" references missing object.`, source: 'quality', objectId: i.objectId });
    if (i.activityId && !data.activities.some((a) => a.id === i.activityId)) issues.push({ id: `insp-act-${i.id}`, severity: 'warning', message: `Inspection "${i.title}" references unknown activity.`, source: 'quality', objectId: i.objectId });
  }

  // Assets
  for (const a of data.assets) {
    if (a.objectId && !objectIds.has(a.objectId)) issues.push({ id: `asset-ref-${a.id}`, severity: 'warning', message: `Asset "${a.name}" references missing object.`, source: 'asset', objectId: a.objectId });
  }

  // Drawing links
  for (const d of data.drawingLinks) {
    for (const oid of d.objectIds) {
      if (!objectIds.has(oid)) issues.push({ id: `draw-ref-${d.id}-${oid}`, severity: 'warning', message: `Drawing link "${d.title}" references missing object.`, source: 'drawing', objectId: oid });
    }
  }

  // Designs
  for (const d of data.designs) {
    if (!objectIds.has(d.objectId)) issues.push({ id: `design-ref-${d.objectId}`, severity: 'warning', message: `Engineering design references missing object ${d.objectId}.`, source: 'design', objectId: d.objectId });
  }

  // Terrain
  for (const t of data.terrain) {
    if (t.points.length < 3) issues.push({ id: `terrain-${t.id}`, severity: 'warning', message: `Terrain surface "${t.name}" has fewer than 3 points.`, source: 'terrain', objectId: null });
  }
  if (data.earthwork) {
    // nothing extra
  }

  // Stale drawing links: none tracked here beyond refs.

  return issues.map((i) => ({ ...i, id: `${i.id}` })).map((i) => i);
}

// ---- Report generation ------------------------------------------------------

export function buildProjectReport(data: EngineeringIntelligenceData, objects: SceneObject[]): string {
  const lines: string[] = [];
  lines.push('ESSENZIAT Engineering Intelligence Report');
  lines.push(`Generated: ${new Date().toISOString()}`);
  lines.push(`Objects in model: ${objects.length}`);
  lines.push('');
  lines.push('== Engineering designs ==');
  lines.push(`Count: ${data.designs.length}`);
  for (const d of data.designs) lines.push(`- ${d.objectId} [${d.discipline}] standard=${d.designStandard || 'unspecified'}`);
  lines.push('');
  lines.push('== Alignments ==');
  lines.push(`Count: ${data.alignments.length}`);
  for (const a of data.alignments) lines.push(`- ${a.name} (${a.kind}) width=${a.widthM}m lanes=${a.lanes} points=${a.points.length}`);
  lines.push('');
  lines.push('== Terrain ==');
  lines.push(`Surfaces: ${data.terrain.length}`);
  for (const t of data.terrain) lines.push(`- ${t.name} (${t.kind}) points=${t.points.length} method=${t.method}`);
  if (data.earthwork) {
    lines.push(`Earthwork: method=${data.earthwork.method} grid=${data.earthwork.gridSpacingM}m cut=${data.earthwork.cutM3}m3 fill=${data.earthwork.fillM3}m3 net=${data.earthwork.netM3}m3 cells=${data.earthwork.cellCount}`);
  }
  lines.push('');
  lines.push('== 4D Construction ==');
  lines.push(`Activities: ${data.activities.length}`);
  for (const a of data.activities) lines.push(`- ${a.name} [${a.status}] ${a.start} -> ${a.end} objects=${a.objectIds.length}`);
  lines.push('');
  const cs = costSummary(data.costs);
  lines.push('== 5D Cost ==');
  lines.push(`Records: ${data.costs.length} total=₹${cs.total} unavailable=${cs.unavailable}`);
  for (const [cat, v] of Object.entries(cs.byCategory)) lines.push(`  ${cat}: ₹${v}`);
  lines.push('');
  lines.push('== Quality ==');
  lines.push(`Inspections: ${data.inspections.length}`);
  for (const i of data.inspections) lines.push(`- ${i.title} [${i.status}] ${i.category}`);
  lines.push('');
  lines.push('== Assets ==');
  lines.push(`Assets: ${data.assets.length}`);
  for (const a of data.assets) lines.push(`- ${a.name} [${a.status}] ${a.category}`);
  lines.push('');
  lines.push('== Drawings ==');
  lines.push(`Links: ${data.drawingLinks.length}`);
  for (const d of data.drawingLinks) lines.push(`- ${d.title} (${d.view}) rev=${d.revision} objects=${d.objectIds.length}`);
  lines.push('');
  lines.push('== Validation ==');
  lines.push(`Issues: ${data.validation.length}`);
  for (const v of data.validation) lines.push(`- [${v.severity}] ${v.message} (${v.source})`);
  lines.push('');
  lines.push('Assumptions/limitations: engineering calculations are user-provided or simple approximations; no certified analysis performed.');
  return lines.join('\n');
}


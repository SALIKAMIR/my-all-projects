/**
 * Preliminary structural review for the 2D drawing studio.
 *
 * This module is deliberately conservative: it reviews geometry relationships and
 * missing information only. It does not calculate code-compliant member sizes,
 * does not approve construction, and does not certify structural safety.
 */

import type { GeometryObject, GeometryUnits, NormalizedGeometry } from './geometry-core';
import { objectAreaMm2, objectLengthMm, polygonArea } from './geometry-core';

export type StructuralStatus = 'green' | 'yellow' | 'orange' | 'red' | 'grey';

export interface StructuralElementReview {
  id: string;
  type: string;
  category: 'column' | 'beam' | 'slab' | 'wall' | 'stair' | 'foundation' | 'other';
  geometry: string;
  connected: string[];
  status: StructuralStatus;
  warnings: string[];
  missing: string[];
  assumptions: string[];
  calculationReferences: string[];
  spanMm?: number;
  areaMm2?: number;
}

export interface StructuralAnalysisReport {
  generatedAt: string;
  disclaimer: string;
  summary: {
    elementCount: number;
    warningCount: number;
    criticalCount: number;
    reviewRequiredCount: number;
    insufficientCount: number;
  };
  elements: StructuralElementReview[];
  globalWarnings: string[];
  assumptions: string[];
  equations: string[];
  limitations: string[];
}

const STRUCTURAL_TYPES = new Set(['column', 'beam', 'slab', 'stair', 'wall']);
const LONG_SPAN_MM = 6000;
const LARGE_SLAB_MM2 = 40_000_000;
const SUPPORT_TOLERANCE_MM = 150;

function centre(object: GeometryObject): { x: number; y: number } {
  if (object.points && object.points.length > 0) {
    const x = object.points.reduce((sum, point) => sum + point.x, 0) / object.points.length;
    const y = object.points.reduce((sum, point) => sum + point.y, 0) / object.points.length;
    return { x, y };
  }
  return {
    x: (object.x ?? 0) + (object.width ?? 0) / 2,
    y: (object.y ?? 0) + (object.height ?? 0) / 2,
  };
}

function isFoundation(object: GeometryObject): boolean {
  return object.props?.componentKind === 'foundation';
}

function isStructural(object: GeometryObject): boolean {
  if (isFoundation(object)) return true;
  if (object.category === 'structural') return true;
  if (STRUCTURAL_TYPES.has(object.type)) {
    if (object.type === 'wall') {
      const loadBearing = object.props?.loadBearing === true || object.props?.wallType === 'load-bearing';
      return loadBearing === true;
    }
    return true;
  }
  return false;
}

function structuralCategory(object: GeometryObject): StructuralElementReview['category'] {
  if (isFoundation(object)) return 'foundation';
  if (object.type === 'column') return 'column';
  if (object.type === 'beam') return 'beam';
  if (object.type === 'slab') return 'slab';
  if (object.type === 'wall') return 'wall';
  if (object.type === 'stair') return 'stair';
  return 'other';
}

function distanceBetween(a: GeometryObject, b: GeometryObject): number {
  const ca = centre(a);
  const cb = centre(b);
  return Math.hypot(ca.x - cb.x, ca.y - cb.y);
}

function hasMaterial(object: GeometryObject): boolean {
  return typeof object.props?.materialId === 'string' && object.props.materialId.trim().length > 0;
}

function connectedIds(element: GeometryObject, candidates: GeometryObject[]): string[] {
  const ids: string[] = [];
  for (const candidate of candidates) {
    if (candidate.id === element.id) continue;
    if (distanceBetween(element, candidate) <= SUPPORT_TOLERANCE_MM) ids.push(candidate.id);
  }
  return ids;
}

function supportBox(support: GeometryObject): { x: number; y: number; width: number; height: number } {
  if (support.points?.length) {
    const xs = support.points.map((point) => point.x);
    const ys = support.points.map((point) => point.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  }
  return { x: support.x ?? 0, y: support.y ?? 0, width: support.width ?? 0, height: support.height ?? 0 };
}

function beamSupports(element: GeometryObject, supports: GeometryObject[]): string[] {
  const ids: string[] = [];
  const points = element.points ?? [];
  const endpoints = points.length >= 2 ? [points[0], points[points.length - 1]] : [centre(element)];
  for (const support of supports) {
    const sc = centre(support);
    const box = supportBox(support);
    for (const endpoint of endpoints) {
      const insideBox =
        endpoint.x >= box.x - SUPPORT_TOLERANCE_MM &&
        endpoint.x <= box.x + box.width + SUPPORT_TOLERANCE_MM &&
        endpoint.y >= box.y - SUPPORT_TOLERANCE_MM &&
        endpoint.y <= box.y + box.height + SUPPORT_TOLERANCE_MM;
      if (insideBox || Math.hypot(endpoint.x - sc.x, endpoint.y - sc.y) <= SUPPORT_TOLERANCE_MM) {
        ids.push(support.id);
        break;
      }
    }
  }
  return ids;
}

function slabSupports(element: GeometryObject, supports: GeometryObject[]): string[] {
  const points = element.points ?? [];
  if (points.length < 3) return [];
  const ids: string[] = [];
  for (const support of supports) {
    const sc = centre(support);
    // A point-in-polygon test keeps support detection tied to real slab geometry.
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const xi = points[i].x;
      const yi = points[i].y;
      const xj = points[j].x;
      const yj = points[j].y;
      const crosses = yi > sc.y !== yj > sc.y && sc.x < ((xj - xi) * (sc.y - yi)) / (yj - yi) + xi;
      if (crosses) inside = !inside;
    }
    if (inside) ids.push(support.id);
  }
  return ids;
}

function geometrySummary(object: GeometryObject): string {
  if (object.points && object.points.length >= 3) {
    return `${object.points.length} vertices, area ${Math.round(polygonArea(object.points))} mm²`;
  }
  if (object.points && object.points.length >= 2) {
    return `${Math.round(objectLengthMm(object))} mm long`;
  }
  if (object.width && object.height) {
    return `${Math.round(object.width)} × ${Math.round(object.height)} mm`;
  }
  return 'geometry available';
}

export function analyzeStructure(geometry: NormalizedGeometry): StructuralAnalysisReport {
  const all = geometry.objects;
  const structural = all.filter(isStructural);
  const supports = all.filter((object) => object.type === 'column' || object.type === 'wall');
  const elements: StructuralElementReview[] = [];
  let warningCount = 0;
  let criticalCount = 0;
  let reviewRequiredCount = 0;
  let insufficientCount = 0;

  for (const object of structural) {
    const category = structuralCategory(object);
    const warnings: string[] = [];
    const missing: string[] = [];
    const assumptions: string[] = [];
    const calculationReferences: string[] = [];
    let connected: string[] = [];

    if (category === 'beam') {
      connected = beamSupports(object, supports);
      if (connected.length === 0) warnings.push('No connected support detected at the beam ends.');
      const span = objectLengthMm(object);
      if (span > LONG_SPAN_MM) warnings.push(`Span ${Math.round(span)} mm exceeds the preliminary review threshold of ${LONG_SPAN_MM} mm.`);
      calculationReferences.push('Span = distance between beam endpoints');
    } else if (category === 'slab') {
      connected = slabSupports(object, supports);
      if (connected.length === 0) warnings.push('No connected supporting wall or column detected inside the slab boundary.');
      const area = objectAreaMm2(object);
      if (area > LARGE_SLAB_MM2) warnings.push(`Slab area ${Math.round(area)} mm² exceeds the preliminary review threshold.`);
      calculationReferences.push('Area = shoelace formula for the slab polygon');
    } else if (category === 'column') {
      connected = connectedIds(object, all.filter((candidate) => isFoundation(candidate) || candidate.type === 'slab' || candidate.type === 'beam'));
      if (connected.length === 0) warnings.push('No connected beam, slab or foundation relationship detected.');
      missing.push('Foundation and soil data are not represented in this drawing.');
    } else if (category === 'wall') {
      connected = connectedIds(object, supports.filter((candidate) => candidate.id !== object.id));
      const span = objectLengthMm(object);
      if (span > LONG_SPAN_MM) warnings.push(`Wall length ${Math.round(span)} mm is long and should be reviewed for lateral stability.`);
      calculationReferences.push('Length = distance between wall endpoints');
    } else if (category === 'stair') {
      connected = connectedIds(object, supports);
      if (connected.length === 0) warnings.push('No connected supporting structure detected for the stair.');
    } else if (category === 'foundation') {
      const above = all.filter((candidate) => candidate.type === 'column' || candidate.type === 'wall');
      connected = connectedIds(object, above);
      if (connected.length === 0) warnings.push('No column or load-bearing wall is connected to this foundation representation.');
      missing.push('Soil bearing capacity and geotechnical data are not available.');
      calculationReferences.push('Bearing pressure = axial load / footing area (requires loads, which are not present).');
    }

    if (!hasMaterial(object) && (category === 'column' || category === 'beam' || category === 'slab')) {
      missing.push('Material property is not assigned.');
    }
    if (object.props?.heightMm === undefined && category !== 'slab') {
      missing.push('Element height is not specified.');
    }
    if (category === 'beam' && object.props?.depthMm === undefined) missing.push('Beam depth is not specified.');
    if (category === 'slab' && object.props?.thicknessMm === undefined) missing.push('Slab thickness is not specified.');
    if (category === 'wall' && object.props?.thicknessMm === undefined) missing.push('Wall thickness is not specified.');

    assumptions.push('Geometry is interpreted in the drawing coordinate system; floor/elevation relationships are not independently verified here.');
    if (missing.length > 0) assumptions.push('Missing properties are treated as unknown rather than zero.');

    let status: StructuralStatus = 'green';
    if (warnings.some((warning) => /no connected|unsupported/i.test(warning))) {
      status = 'red';
      criticalCount += 1;
    } else if (warnings.length > 0) {
      status = 'orange';
      reviewRequiredCount += 1;
    } else if (missing.length > 0) {
      status = 'yellow';
      reviewRequiredCount += 1;
    } else if (structural.length === 0) {
      status = 'grey';
    }
    if (status === 'grey') insufficientCount += 1;

    warningCount += warnings.length + missing.length;

    elements.push({
      id: object.id,
      type: object.type,
      category,
      geometry: geometrySummary(object),
      connected: [...new Set(connected)],
      status,
      warnings,
      missing,
      assumptions: [...new Set(assumptions)],
      calculationReferences,
      spanMm: object.points && object.points.length >= 2 ? objectLengthMm(object) : undefined,
      areaMm2: object.points && object.points.length >= 3 ? objectAreaMm2(object) : undefined,
    });
  }

  const globalWarnings: string[] = [];
  if (structural.length === 0) globalWarnings.push('No structural elements were found in this drawing.');
  if (!structural.some((object) => object.type === 'column' || object.type === 'wall')) globalWarnings.push('No vertical support elements (columns or load-bearing walls) were found.');
  if (!all.some(isFoundation)) globalWarnings.push('No foundation representation was found; support-to-ground transfer cannot be verified.');
  if (structural.some((object) => object.type === 'beam' && connectedIds(object, supports).length === 0)) {
    globalWarnings.push('At least one beam has no detected support relationship.');
  }

  const assumptions = [
    'No applied loads, load combinations, wind, seismic or soil data are available in this drawing.',
    'Relationships are inferred from geometry proximity and containment only.',
    'Material identifiers are treated as labels unless linked to verified material properties.',
    'Thresholds are preliminary review triggers, not code limits.',
  ];
  const equations = [
    'Weight = mass × gravitational acceleration (9.80665 m/s²)',
    'Average normal stress = force / area',
    'Moment = force × perpendicular distance',
    'Deflection and buckling are reviewed conceptually; no certified calculation is performed without loads and material strengths.',
  ];
  const limitations = [
    'This is a preliminary design-review and educational analysis tool.',
    'It does not certify that any building is safe.',
    'It does not generate construction-ready member sizes or reinforcement.',
    'Indian standards must be configured and verified separately before any code claim.',
    'A qualified structural engineer must review all construction decisions.',
  ];

  return {
    generatedAt: new Date().toISOString(),
    disclaimer: 'Preliminary design review only. This analysis is not a structural safety certification and must not be used to approve construction.',
    summary: {
      elementCount: elements.length,
      warningCount,
      criticalCount,
      reviewRequiredCount,
      insufficientCount,
    },
    elements,
    globalWarnings,
    assumptions,
    equations,
    limitations,
  };
}

export function statusColor(status: StructuralStatus): string {
  switch (status) {
    case 'green':
      return '#4ade80';
    case 'yellow':
      return '#facc15';
    case 'orange':
      return '#fb923c';
    case 'red':
      return '#f87171';
    case 'grey':
    default:
      return '#94a3b8';
  }
}

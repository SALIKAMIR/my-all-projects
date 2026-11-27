/**
 * Structured CAD command, creation and editing model.
 *
 * Creation and editing are pure functions over the canonical geometry array.
 * The studio owns history/undo policy, so every operation returns a new object
 * array plus the IDs that should stay selected.
 */

import type { GeometryLayer, GeometryObject, GeometryType, GeometryUnits, ObjectBounds, Point } from './geometry-core';
import {
  boundsOf,
  geometryBounds,
  makeObjectId,
  paddedBounds,
  polygonArea,
} from './geometry-core';
import { angleDeg, distance, rotatePoint, snapToOrtho } from './units';
import { rayHit, segmentIntersection } from './snapping';

export type CadTool =
  | 'select'
  | 'wall'
  | 'line'
  | 'polyline'
  | 'polygon'
  | 'rectangle'
  | 'circle'
  | 'arc'
  | 'ellipse'
  | 'spline'
  | 'text'
  | 'note'
  | 'hatch'
  | 'linear-dimension'
  | 'aligned-dimension'
  | 'angular-dimension'
  | 'radial-dimension'
  | 'diameter-dimension'
  | 'measurement'
  | 'door'
  | 'window'
  | 'column'
  | 'beam'
  | 'slab'
  | 'stair'
  | 'room';

export type EditTool =
  | 'move'
  | 'copy'
  | 'rotate'
  | 'scale'
  | 'mirror'
  | 'offset'
  | 'trim'
  | 'extend'
  | 'fillet'
  | 'chamfer'
  | 'break'
  | 'join'
  | 'array'
  | 'align'
  | 'delete';

export interface ToolDefinition<T extends string> {
  id: T;
  label: string;
  group: string;
  hint: string;
  shortcut?: string;
  /** Tools that need at least one selected object. */
  needsSelection?: boolean;
  /** Tools that end after a single click at the last step. */
  clickCount?: 1 | 2 | 3 | 4;
}

export const CAD_TOOLS: ToolDefinition<CadTool>[] = [
  { id: 'select', label: 'Select', group: 'Navigate', hint: 'Click to select · drag left→right for window, right→left for crossing', shortcut: 'Esc' },
  { id: 'wall', label: 'Wall', group: 'Draw', hint: 'Click start, then end point', shortcut: 'W', clickCount: 2 },
  { id: 'line', label: 'Line', group: 'Draw', hint: 'Click start, then end point', shortcut: 'L', clickCount: 2 },
  { id: 'polyline', label: 'Polyline', group: 'Draw', hint: 'Click each vertex, Enter to finish', shortcut: 'PL' },
  { id: 'polygon', label: 'Polygon', group: 'Draw', hint: 'Click each vertex, Enter or double-click to close' },
  { id: 'rectangle', label: 'Rectangle', group: 'Draw', hint: 'Click two opposite corners', shortcut: 'REC', clickCount: 2 },
  { id: 'circle', label: 'Circle', group: 'Draw', hint: 'Click centre, then a point on the radius', clickCount: 2 },
  { id: 'arc', label: 'Arc', group: 'Draw', hint: 'Click start, a point on the arc, then the end', clickCount: 3 },
  { id: 'ellipse', label: 'Ellipse', group: 'Draw', hint: 'Click centre, then the major radius', clickCount: 2 },
  { id: 'spline', label: 'Spline', group: 'Draw', hint: 'Click control points, Enter to finish' },
  { id: 'hatch', label: 'Hatch', group: 'Draw', hint: 'Click the boundary vertices, Enter or double-click to finish' },
  { id: 'door', label: 'Door', group: 'Openings', hint: 'Click a wall to host a 900 mm door', clickCount: 1 },
  { id: 'window', label: 'Window', group: 'Openings', hint: 'Click a wall to host a 1500 mm window', clickCount: 1 },
  { id: 'column', label: 'Column', group: 'Structural', hint: 'Click two opposite corners of the column', clickCount: 2 },
  { id: 'beam', label: 'Beam', group: 'Structural', hint: 'Click start and end of the beam', clickCount: 2 },
  { id: 'slab', label: 'Slab', group: 'Structural', hint: 'Click boundary vertices, Enter or double-click to close' },
  { id: 'stair', label: 'Stair', group: 'Architectural', hint: 'Click two corners of the stair run', clickCount: 2 },
  { id: 'room', label: 'Room', group: 'Architectural', hint: 'Click boundary vertices, Enter or double-click to close' },
  { id: 'text', label: 'Text', group: 'Annotate', hint: 'Click to place a text annotation', shortcut: 'T', clickCount: 1 },
  { id: 'note', label: 'Note', group: 'Annotate', hint: 'Click to place a revision note', clickCount: 1 },
  { id: 'linear-dimension', label: 'Linear dim', group: 'Annotate', hint: 'Two points — horizontal or vertical measurement' },
  { id: 'aligned-dimension', label: 'Aligned dim', group: 'Annotate', hint: 'Two points — measured along the slope' },
  { id: 'angular-dimension', label: 'Angular dim', group: 'Annotate', hint: 'Vertex, then two legs' },
  { id: 'radial-dimension', label: 'Radius dim', group: 'Annotate', hint: 'Centre, then a point on the circle' },
  { id: 'diameter-dimension', label: 'Diameter dim', group: 'Annotate', hint: 'Centre, then a point on the circle' },
  { id: 'measurement', label: 'Measure', group: 'Measure', hint: 'Click two points to measure a distance', clickCount: 2 },
];

export const EDIT_TOOLS: ToolDefinition<EditTool>[] = [
  { id: 'move', label: 'Move', group: 'Modify', hint: 'Select objects, click base point, click destination', shortcut: 'M', needsSelection: true },
  { id: 'copy', label: 'Copy', group: 'Modify', hint: 'Select objects, click base point, click destination', shortcut: 'CO', needsSelection: true },
  { id: 'rotate', label: 'Rotate', group: 'Modify', hint: 'Select objects, click base point, click a reference direction', shortcut: 'RO', needsSelection: true },
  { id: 'scale', label: 'Scale', group: 'Modify', hint: 'Select objects, click base point, click a reference distance', shortcut: 'SC', needsSelection: true },
  { id: 'mirror', label: 'Mirror', group: 'Modify', hint: 'Select objects, click two points of the mirror axis', shortcut: 'MI', needsSelection: true },
  { id: 'offset', label: 'Offset', group: 'Modify', hint: 'Select objects, click the side to offset toward', shortcut: 'O', needsSelection: true },
  { id: 'trim', label: 'Trim', group: 'Modify', hint: 'Select the cutting edges, then click the part to trim away', shortcut: 'TR', needsSelection: true },
  { id: 'extend', label: 'Extend', group: 'Modify', hint: 'Select boundary edges, then click the end to extend', shortcut: 'EX', needsSelection: true },
  { id: 'fillet', label: 'Fillet', group: 'Modify', hint: 'Select two lines — the current radius is applied', shortcut: 'F', needsSelection: true },
  { id: 'chamfer', label: 'Chamfer', group: 'Modify', hint: 'Select two lines — the current distance is applied', shortcut: 'CHA', needsSelection: true },
  { id: 'break', label: 'Break', group: 'Modify', hint: 'Select an object, then click the break point', needsSelection: true },
  { id: 'join', label: 'Join', group: 'Modify', hint: 'Select two or more connected lines or polylines', shortcut: 'J', needsSelection: true },
  { id: 'array', label: 'Array', group: 'Modify', hint: 'Select objects — rectangular or polar array with the panel values', shortcut: 'AR', needsSelection: true },
  { id: 'align', label: 'Align', group: 'Modify', hint: 'Select objects, then click the alignment target', needsSelection: true },
  { id: 'delete', label: 'Delete', group: 'Modify', hint: 'Delete the selected objects', shortcut: 'Del', needsSelection: true },
];

export interface CreateObjectOptions {
  type: GeometryType;
  layer: GeometryLayer;
  /** Primary points collected by the active tool. */
  points: Point[];
  units: GeometryUnits;
  /** Wall / column height in millimetres. */
  heightMm?: number;
  label?: string;
  props?: Record<string, unknown>;
}

/** Build a real geometry object from collected tool points. */
export function createObjectFromPoints(options: CreateObjectOptions): GeometryObject | null {
  const { type, layer, points, units } = options;
  if (!points.length) return null;
  const [a, b, c] = points;
  const base: GeometryObject = {
    id: makeObjectId(),
    type,
    layerId: layer.id,
    color: layer.color,
    strokeWidth: lineWeightMm(layer.lineWeight),
    lineType: layer.lineType,
    discipline: layer.discipline,
    opacity: 1 - layer.transparency,
    sortOrder: Date.now(),
    createdAt: new Date().toISOString(),
    props: { ...(options.props ?? {}) },
  };

  const box = (from: Point, to: Point) => {
    const x = Math.min(from.x, to.x);
    const y = Math.min(from.y, to.y);
    return { x, y, width: Math.max(1, Math.abs(to.x - from.x)), height: Math.max(1, Math.abs(to.y - from.y)) };
  };

  switch (type) {
    case 'wall': {
      if (points.length < 2) return null;
      return {
        ...base,
        category: 'wall',
        points: dedupe(points),
        strokeWidth: (options.props?.thicknessMm as number) || 200,
        props: {
          heightMm: options.heightMm ?? 3000,
          thicknessMm: (options.props?.thicknessMm as number) || 200,
          baseElevationMm: 0,
          wallType: 'partition',
          ...(options.props ?? {}),
        },
      };
    }
    case 'line':
    case 'beam': {
      if (points.length < 2) return null;
      return {
        ...base,
        category: type === 'beam' ? 'structural' : 'linework',
        points: dedupe(points),
        props: type === 'beam' ? { depthMm: 300, baseElevationMm: 2400, ...(options.props ?? {}) } : base.props,
      };
    }
    case 'polyline':
    case 'spline':
    case 'hatch': {
      if (points.length < 2) return null;
      return { ...base, category: type === 'hatch' ? 'hatch' : 'linework', points: dedupe(points) };
    }
    case 'polygon':
    case 'room':
    case 'slab': {
      if (points.length < 3) return null;
      const object: GeometryObject = {
        ...base,
        category: type === 'room' ? 'room' : type === 'slab' ? 'structural' : 'shape',
        points: dedupe(points),
      };
      if (type === 'room') {
        object.label = options.label ?? 'Room';
        object.props = { name: options.label ?? 'Room', heightMm: 3000, ...(options.props ?? {}) };
      }
      if (type === 'slab') object.props = { thicknessMm: 200, ...(options.props ?? {}) };
      return object;
    }
    case 'rectangle':
    case 'column':
    case 'stair': {
      if (!b) return null;
      const rectangle = box(a, b);
      return {
        ...base,
        category: type === 'column' ? 'structural' : type === 'stair' ? 'linework' : 'shape',
        ...rectangle,
        label: type === 'column' ? 'C' : type === 'stair' ? 'Stair' : options.label,
        props:
          type === 'column'
            ? { heightMm: options.heightMm ?? 3000, materialId: 'mat-reinforced-concrete', ...(options.props ?? {}) }
            : type === 'stair'
              ? { flights: 2, risers: 16, ...(options.props ?? {}) }
              : base.props,
      };
    }
    case 'circle': {
      if (!b) return null;
      return { ...base, category: 'shape', points: [a, b] };
    }
    case 'ellipse': {
      if (!b) return null;
      const rx = Math.abs(b.x - a.x) || 100;
      return { ...base, category: 'shape', points: [a, b, { x: a.x, y: a.y + rx * 0.6 }] };
    }
    case 'arc': {
      if (points.length < 3) return null;
      const arc = arcFromThreePoints(a, b, c ?? b);
      if (!arc) return null;
      return { ...base, category: 'linework', points: [arc.center, a, c ?? b], props: { ...arc.meta, ...(options.props ?? {}) } };
    }
    case 'text':
    case 'note': {
      return {
        ...base,
        category: type === 'note' ? 'annotation' : 'annotation',
        x: a.x,
        y: a.y,
        width: Math.max(1200, (options.label?.length ?? 4) * 220),
        height: 350,
        label: options.label ?? (type === 'note' ? 'Note' : 'Text'),
      };
    }
    case 'linear-dimension':
    case 'aligned-dimension':
    case 'measurement': {
      if (points.length < 2) return null;
      const object: GeometryObject = {
        ...base,
        category: type === 'measurement' ? 'measure' : 'dimension',
        points: [a, b],
        strokeWidth: 18,
      };
      object.label = formatLengthMm(distance(a, b), units);
      return object;
    }
    case 'radial-dimension':
    case 'diameter-dimension': {
      if (points.length < 2) return null;
      const radius = distance(a, b);
      return {
        ...base,
        category: 'dimension',
        points: [a, b],
        strokeWidth: 18,
        label: formatLengthMm(type === 'diameter-dimension' ? radius * 2 : radius, units),
      };
    }
    case 'angular-dimension': {
      if (points.length < 3) return null;
      const startAngle = angleDeg(b, a);
      const endAngle = angleDeg(b, c ?? a);
      const sweep = Math.abs(((endAngle - startAngle + 540) % 360) - 180);
      return {
        ...base,
        category: 'dimension',
        points: [b, a, c ?? a],
        strokeWidth: 18,
        label: `${sweep.toFixed(1)}°`,
        props: { startAngle, endAngle },
      };
    }
    case 'door':
    case 'window': {
      if (points.length < 2) return null;
      const openingWidth = Math.max(300, distance(a, b));
      const angle = angleDeg(a, b);
      const heightMm = type === 'door' ? 2100 : 1500;
      const sillHeightMm = type === 'door' ? 0 : 900;
      return {
        ...base,
        category: 'opening',
        points: [a, b],
        x: Math.min(a.x, b.x),
        y: Math.min(a.y, b.y),
        width: openingWidth,
        height: 200,
        rotation: angle,
        label: type === 'door' ? 'D' : 'W',
        props: {
          kind: type,
          widthMm: openingWidth,
          heightMm,
          sillHeightMm,
          positionMm: (options.props?.positionMm as number) ?? 0,
          hostWallId: options.props?.hostWallId as string | undefined,
          hostWallPoint: a,
          openingAngle: angle,
          thicknessMm: 200,
          ...(options.props ?? {}),
        },
      };
    }
    default:
      return null;
  }
}

export function lineWeightMm(lineWeight: number): number {
  return Math.max(6, Math.round(lineWeight * 120));
}

export function formatLengthMm(mm: number, units: GeometryUnits, precision = 0): string {
  const value = units.fromMm(mm);
  return `${value.toFixed(precision)} ${units.label}`;
}

/** Circle through three points, stored as centre + start + end arc points. */
export function arcFromThreePoints(a: Point, b: Point, c: Point): { center: Point; radius: number; meta: Record<string, unknown> } | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-9) return null;
  const ux =
    ((a.x * a.x + a.y * a.y) * (b.y - c.y) + (b.x * b.x + b.y * b.y) * (c.y - a.y) + (c.x * c.x + c.y * c.y) * (a.y - b.y)) / d;
  const uy =
    ((a.x * a.x + a.y * a.y) * (c.x - b.x) + (b.x * b.x + b.y * b.y) * (a.x - c.x) + (c.x * c.x + c.y * c.y) * (b.x - a.x)) / d;
  const center = { x: ux, y: uy };
  const radius = distance(center, a);
  return {
    center,
    radius,
    meta: { startAngle: angleDeg(center, a), endAngle: angleDeg(center, c), throughMid: angleDeg(center, b) },
  };
}

function dedupe(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - point.x) < 1e-6 && Math.abs(last.y - point.y) < 1e-6) continue;
    out.push({ x: point.x, y: point.y });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Transform helpers
// ---------------------------------------------------------------------------

export function transformObject(object: GeometryObject, transform: (point: Point) => Point, rotationDelta = 0): GeometryObject {
  const next: GeometryObject = { ...object, updatedAt: new Date().toISOString() };
  if (object.points?.length) {
    next.points = object.points.map(transform);
  }
  if (object.x !== undefined || object.y !== undefined || object.width !== undefined || object.height !== undefined) {
    const bounds = boundsOf(object);
    const topLeft = transform({ x: bounds.x, y: bounds.y });
    const bottomRight = transform({ x: bounds.x + bounds.width, y: bounds.y + bounds.height });
    next.x = Math.min(topLeft.x, bottomRight.x);
    next.y = Math.min(topLeft.y, bottomRight.y);
    next.width = Math.abs(bottomRight.x - topLeft.x) || object.width;
    next.height = Math.abs(bottomRight.y - topLeft.y) || object.height;
  }
  if (rotationDelta) next.rotation = (object.rotation ?? 0) + rotationDelta;
  return next;
}

export function moveObject(object: GeometryObject, dx: number, dy: number): GeometryObject {
  return transformObject(object, (p) => ({ x: p.x + dx, y: p.y + dy }));
}

export function rotateObject(object: GeometryObject, base: Point, degrees: number): GeometryObject {
  return transformObject(object, (p) => rotatePoint(p, base, degrees), degrees);
}

export function scaleObject(object: GeometryObject, base: Point, factor: number): GeometryObject {
  const scaled = transformObject(object, (p) => ({ x: base.x + (p.x - base.x) * factor, y: base.y + (p.y - base.y) * factor }));
  if (scaled.strokeWidth) scaled.strokeWidth = scaled.strokeWidth * factor;
  return scaled;
}

export function mirrorObject(object: GeometryObject, a: Point, b: Point): GeometryObject {
  const reflect = mirrorPoint(a, b);
  const mirrored = transformObject(object, reflect);
  if (mirrored.points) mirrored.points = [...mirrored.points].reverse();
  return mirrored;
}

export function mirrorPoint(a: Point, b: Point): (point: Point) => Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return (point) => point;
  return (point: Point) => {
    const t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2;
    const projection = { x: a.x + t * dx, y: a.y + t * dy };
    return { x: 2 * projection.x - point.x, y: 2 * projection.y - point.y };
  };
}

// ---------------------------------------------------------------------------
// Editing operations
// ---------------------------------------------------------------------------

export interface EditResult {
  objects: GeometryObject[];
  selection: string[];
  warning?: string;
  created?: number;
  removed?: number;
}

const EMPTY = (objects: readonly GeometryObject[], warning?: string): EditResult => ({
  objects: [...objects],
  selection: [],
  warning,
});

export function applyToSelection(
  objects: readonly GeometryObject[],
  ids: readonly string[],
  transform: (object: GeometryObject) => GeometryObject,
): EditResult {
  const selection = new Set(ids);
  if (!selection.size) return EMPTY(objects, 'Select at least one object first');
  return {
    objects: objects.map((object) => (selection.has(object.id) ? transform(object) : object)),
    selection: [...selection],
  };
}

export function moveObjects(objects: readonly GeometryObject[], ids: readonly string[], dx: number, dy: number): EditResult {
  return applyToSelection(objects, ids, (object) => moveObject(object, dx, dy));
}

export function copyObjects(objects: readonly GeometryObject[], ids: readonly string[], dx: number, dy: number): EditResult {
  const selection = new Set(ids);
  if (!selection.size) return EMPTY(objects, 'Select at least one object first');
  const copies = objects.filter((object) => selection.has(object.id)).map((object) => ({
    ...moveObject(jsonSafe(object), dx, dy),
    id: makeObjectId(),
    createdAt: new Date().toISOString(),
  }));
  return { objects: [...objects, ...copies], selection: copies.map((copy) => copy.id), created: copies.length };
}

export function rotateObjects(objects: readonly GeometryObject[], ids: readonly string[], base: Point, degrees: number): EditResult {
  return applyToSelection(objects, ids, (object) => rotateObject(object, base, degrees));
}

export function scaleObjectsByBase(objects: readonly GeometryObject[], ids: readonly string[], base: Point, factor: number): EditResult {
  if (!(factor > 0)) return { objects: [...objects], selection: [...ids], warning: 'Scale factor must be greater than zero' };
  return applyToSelection(objects, ids, (object) => scaleObject(object, base, factor));
}

export function mirrorObjects(
  objects: readonly GeometryObject[],
  ids: readonly string[],
  a: Point,
  b: Point,
  keepOriginal = false,
): EditResult {
  if (distance(a, b) < 1e-6) return { objects: [...objects], selection: [...ids], warning: 'Mirror axis is too short' };
  const selection = new Set(ids);
  if (!selection.size) return EMPTY(objects, 'Select at least one object first');
  if (keepOriginal) {
    const copies = objects
      .filter((object) => selection.has(object.id))
      .map((object) => ({ ...mirrorObject(jsonSafe(object), a, b), id: makeObjectId(), createdAt: new Date().toISOString() }));
    return { objects: [...objects, ...copies], selection: copies.map((copy) => copy.id), created: copies.length };
  }
  return {
    objects: objects.map((object) => (selection.has(object.id) ? mirrorObject(object, a, b) : object)),
    selection: [...selection],
  };
}

/** Miter-offset a polyline; closed shapes keep their direction. */
export function offsetPolyline(points: readonly Point[], distanceMm: number, closed: boolean): Point[] {
  if (points.length < 2) return [...points];
  const mitered: Point[] = [];
  const count = points.length;
  for (let i = 0; i < count; i += 1) {
    const prev = closed ? points[(i - 1 + count) % count] : points[Math.max(0, i - 1)];
    const current = points[i];
    const next = closed ? points[(i + 1) % count] : points[Math.min(count - 1, i + 1)];

    const inDir = normalize({ x: current.x - prev.x, y: current.y - prev.y });
    const outDir = normalize({ x: next.x - current.x, y: next.y - current.y });
    // Open polyline ends have no miter: offset straight along their single
    // adjacent segment instead of dividing by a near-zero half-angle cosine.
    if (!closed && (i === 0 || i === count - 1)) {
      const dir = i === 0 ? outDir : inDir;
      mitered.push({ x: current.x + dir.y * distanceMm, y: current.y - dir.x * distanceMm });
      continue;
    }
    const inNormal = { x: inDir.y, y: -inDir.x };
    const outNormal = { x: outDir.y, y: -outDir.x };
    let normal = normalize({ x: inNormal.x + outNormal.x, y: inNormal.y + outNormal.y });
    if (!Number.isFinite(normal.x) || (!normal.x && !normal.y)) normal = inNormal;
    const cosHalf = Math.max(0.2, normal.x * inNormal.x + normal.y * inNormal.y);
    mitered.push({
      x: current.x + (normal.x * distanceMm) / cosHalf,
      y: current.y + (normal.y * distanceMm) / cosHalf,
    });
  }
  return mitered;
}

export function offsetObjects(
  objects: readonly GeometryObject[],
  ids: readonly string[],
  distanceMm: number,
  side?: Point,
): EditResult {
  const selection = new Set(ids);
  if (!selection.size) return EMPTY(objects, 'Select at least one object to offset');
  if (!distanceMm) return { objects: [...objects], selection: [...ids], warning: 'Offset distance must not be zero' };
  const created: GeometryObject[] = [];
  for (const object of objects) {
    if (!selection.has(object.id)) continue;
    if (!object.points || object.points.length < 2) continue;
    const closed = object.type === 'polygon' || object.type === 'room' || object.type === 'slab';
    let signed = Math.abs(distanceMm);
    if (side && object.points.length >= 2) {
      const [a, b] = object.points;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const dir = normalize({ x: b.x - a.x, y: b.y - a.y });
      const normal = { x: dir.y, y: -dir.x };
      const towards = { x: side.x - mid.x, y: side.y - mid.y };
      signed = normal.x * towards.x + normal.y * towards.y >= 0 ? Math.abs(distanceMm) : -Math.abs(distanceMm);
    }
    created.push({
      ...jsonSafe(object),
      id: makeObjectId(),
      points: offsetPolyline(object.points, signed, closed),
      createdAt: new Date().toISOString(),
    });
  }
  if (!created.length) {
    return { objects: [...objects], selection: [...ids], warning: 'Offset works on lines, walls, polylines and polygons' };
  }
  return { objects: [...objects, ...created], selection: created.map((object) => object.id), created: created.length };
}

/**
 * Trim a straight segment at the nearest cutting edges around a pick point.
 * Returns the remaining portions; the piece containing the pick point is
 * removed, matching standard CAD trim behaviour.
 */
export function trimObjects(
  objects: readonly GeometryObject[],
  ids: readonly string[],
  pick: Point,
): EditResult {
  const selection = new Set(ids);
  let trimmed = 0;
  const out: GeometryObject[] = [];
  const selectionAfter: string[] = [];

  for (const object of objects) {
    const straight = isStraight(object);
    if (!selection.has(object.id) || !straight) {
      out.push(object);
      if (selection.has(object.id)) selectionAfter.push(object.id);
      continue;
    }
    const [a, b] = object.points as [Point, Point];
    const length = distance(a, b);
    if (length < 1e-6) {
      out.push(object);
      continue;
    }
    const cuts: number[] = [0, 1];
    for (const other of objects) {
      if (other.id === object.id || !other.points || other.points.length < 2) continue;
      const closed = other.type === 'polygon' || other.type === 'room' || other.type === 'slab';
      const count = closed ? other.points.length : other.points.length - 1;
      for (let i = 0; i < count; i += 1) {
        const hit = segmentIntersection(a, b, other.points[i], other.points[(i + 1) % other.points.length]);
        if (!hit) continue;
        cuts.push(distance(a, hit) / length);
      }
    }
    const unique = [...new Set(cuts.map((t) => Math.round(t * 1e6) / 1e6))].sort((x, y) => x - y);
    if (unique.length <= 2) {
      out.push(object);
      selectionAfter.push(object.id);
      continue;
    }
    const pickT = closestParam(a, b, pick);
    let start = 0;
    let end = 1;
    for (let i = 0; i < unique.length - 1; i += 1) {
      if (pickT >= unique[i] && pickT <= unique[i + 1]) {
        start = unique[i];
        end = unique[i + 1];
        break;
      }
    }
    const pieces: Point[][] = [];
    if (start > 1e-6) pieces.push([a, lerpPoint(a, b, start)]);
    if (end < 1 - 1e-6) pieces.push([lerpPoint(a, b, end), b]);
    if (!pieces.length) {
      out.push(object);
      selectionAfter.push(object.id);
      continue;
    }
    trimmed += 1;
    pieces.forEach((points, index) => {
      const piece: GeometryObject = {
        ...jsonSafe(object),
        id: index === 0 ? object.id : makeObjectId(),
        points,
        updatedAt: new Date().toISOString(),
      };
      out.push(piece);
      selectionAfter.push(piece.id);
    });
  }

  if (!trimmed) {
    return { objects: [...objects], selection: [...ids], warning: 'No cutting edge crossed that object — trim needs a boundary to cut against' };
  }
  return { objects: out, selection: selectionAfter, removed: trimmed };
}

/** Extend the nearest end of a straight segment to the next boundary it meets. */
export function extendObjects(
  objects: readonly GeometryObject[],
  ids: readonly string[],
  pick: Point,
): EditResult {
  const selection = new Set(ids);
  const selectionSet = new Set(selection);
  let extended = 0;
  const out = objects.map((object) => {
    if (!selectionSet.has(object.id) || !isStraight(object)) return object;
    const [a, b] = object.points as [Point, Point];
    const extendEnd = distance(pick, b) <= distance(pick, a);
    const origin = extendEnd ? b : a;
    const other = extendEnd ? a : b;
    const direction = normalize({ x: origin.x - other.x, y: origin.y - other.y });
    const hit = rayHit(origin, direction, objects, selectionSet);
    if (!hit) return object;
    extended += 1;
    const points = extendEnd ? [a, hit.point] : [hit.point, b];
    return { ...object, points, updatedAt: new Date().toISOString() };
  });
  if (!extended) return { objects: [...objects], selection: [...ids], warning: 'Nothing to extend into — select a boundary edge near that end' };
  return { objects: out, selection: [...ids] };
}

/** Fillet two straight segments with a radius, producing a real arc. */
export function filletObjects(
  objects: readonly GeometryObject[],
  ids: readonly string[],
  radiusMm: number,
): EditResult {
  const pair = selectionPair(objects, ids);
  if (!pair) return EMPTY(objects, 'Fillet needs exactly two selected lines');
  const [first, second] = pair;
  const [a1, a2] = first.points as [Point, Point];
  const [b1, b2] = second.points as [Point, Point];
  const corner = infiniteIntersection(a1, a2, b1, b2);
  if (!corner) return { objects: [...objects], selection: [...ids], warning: 'Selected lines are parallel — no corner to fillet' };

  const u1 = unitTowards(corner, [a1, a2]);
  const u2 = unitTowards(corner, [b1, b2]);
  const theta = Math.acos(Math.max(-0.999999, Math.min(0.999999, u1.x * u2.x + u1.y * u2.y)));
  if (!Number.isFinite(theta) || theta < 1e-3) {
    return { objects: [...objects], selection: [...ids], warning: 'Lines are collinear — nothing to fillet' };
  }
  const radius = Math.max(1, radiusMm);
  const tangentDistance = radius / Math.tan(theta / 2);
  if (tangentDistance > Math.min(distance(corner, a1), distance(corner, a2), distance(corner, b1), distance(corner, b2))) {
    return { objects: [...objects], selection: [...ids], warning: 'Fillet radius is too large for these segments' };
  }
  const tan1 = { x: corner.x + u1.x * tangentDistance, y: corner.y + u1.y * tangentDistance };
  const tan2 = { x: corner.x + u2.x * tangentDistance, y: corner.y + u2.y * tangentDistance };
  const bisector = normalize({ x: u1.x + u2.x, y: u1.y + u2.y });
  const centreDistance = radius / Math.sin(theta / 2);
  const centre = { x: corner.x + bisector.x * centreDistance, y: corner.y + bisector.y * centreDistance };

  const arc: GeometryObject = {
    id: makeObjectId(),
    type: 'arc',
    layerId: first.layerId,
    color: first.color,
    strokeWidth: first.strokeWidth,
    lineType: first.lineType,
    category: 'linework',
    points: [centre, tan1, tan2],
    createdAt: new Date().toISOString(),
    engineering: { radiusMm: radius },
  };

  const trimmedFirst = trimAtCorner(first, corner, tan1);
  const trimmedSecond = trimAtCorner(second, corner, tan2);
  if (!trimmedFirst || !trimmedSecond) {
    return { objects: [...objects], selection: [...ids], warning: 'Fillet would leave a zero-length segment' };
  }
  return {
    objects: objects.map((object) => {
      if (object.id === first.id) return trimmedFirst;
      if (object.id === second.id) return trimmedSecond;
      return object;
    }).concat(arc),
    selection: [first.id, second.id, arc.id],
    created: 1,
  };
}

/** Chamfer two straight segments with a straight cut of the given distance. */
export function chamferObjects(
  objects: readonly GeometryObject[],
  ids: readonly string[],
  distanceMm: number,
): EditResult {
  const pair = selectionPair(objects, ids);
  if (!pair) return EMPTY(objects, 'Chamfer needs exactly two selected lines');
  const [first, second] = pair;
  const [a1, a2] = first.points as [Point, Point];
  const [b1, b2] = second.points as [Point, Point];
  const corner = infiniteIntersection(a1, a2, b1, b2);
  if (!corner) return { objects: [...objects], selection: [...ids], warning: 'Selected lines are parallel — no corner to chamfer' };
  const size = Math.max(1, distanceMm);
  const u1 = unitTowards(corner, [a1, a2]);
  const u2 = unitTowards(corner, [b1, b2]);
  const p1 = { x: corner.x + u1.x * size, y: corner.y + u1.y * size };
  const p2 = { x: corner.x + u2.x * size, y: corner.y + u2.y * size };
  if (size > Math.min(distance(corner, a1), distance(corner, a2), distance(corner, b1), distance(corner, b2))) {
    return { objects: [...objects], selection: [...ids], warning: 'Chamfer distance is too large for these segments' };
  }
  const trimmedFirst = trimAtCorner(first, corner, p1);
  const trimmedSecond = trimAtCorner(second, corner, p2);
  if (!trimmedFirst || !trimmedSecond) {
    return { objects: [...objects], selection: [...ids], warning: 'Chamfer would leave a zero-length segment' };
  }
  const cut: GeometryObject = {
    id: makeObjectId(),
    type: 'line',
    layerId: first.layerId,
    color: first.color,
    strokeWidth: first.strokeWidth,
    category: 'linework',
    points: [p1, p2],
    createdAt: new Date().toISOString(),
  };
  return {
    objects: objects
      .map((object) => (object.id === first.id ? trimmedFirst : object.id === second.id ? trimmedSecond : object))
      .concat(cut),
    selection: [first.id, second.id, cut.id],
    created: 1,
  };
}

/** Break a straight object at a click point into two objects. */
export function breakObjects(objects: readonly GeometryObject[], ids: readonly string[], point: Point): EditResult {
  const selection = new Set(ids);
  const out: GeometryObject[] = [];
  const selectionAfter: string[] = [];
  let broken = 0;
  for (const object of objects) {
    if (!selection.has(object.id) || !isStraight(object)) {
      out.push(object);
      continue;
    }
    const [a, b] = object.points as [Point, Point];
    const t = closestParam(a, b, point);
    if (t <= 0.02 || t >= 0.98) {
      out.push(object);
      selectionAfter.push(object.id);
      continue;
    }
    const cutPoint = lerpPoint(a, b, t);
    const secondId = makeObjectId();
    out.push({ ...jsonSafe(object), points: [a, cutPoint], updatedAt: new Date().toISOString() });
    out.push({ ...jsonSafe(object), id: secondId, points: [cutPoint, b], updatedAt: new Date().toISOString() });
    selectionAfter.push(object.id, secondId);
    broken += 1;
  }
  if (!broken) return { objects: [...objects], selection: [...ids], warning: 'Click along the object body to break it' };
  return { objects: out, selection: selectionAfter, created: broken };
}

/** Join connected polylines / lines into a single polyline. */
export function joinObjects(objects: readonly GeometryObject[], ids: readonly string[]): EditResult {
  const selection = new Set(ids);
  const joinable = objects.filter((object) => selection.has(object.id) && object.points && object.points.length >= 2);
  if (joinable.length < 2) return EMPTY(objects, 'Join needs at least two lines or polylines');

  const chain: Point[] = [...(joinable[0].points ?? [])];
  const consumed = new Set<string>([joinable[0].id]);
  let progress = true;
  while (progress) {
    progress = false;
    for (const object of joinable) {
      if (consumed.has(object.id) || !object.points) continue;
      const points = object.points;
      const tail = chain[chain.length - 1];
      const head = chain[0];
      if (samePoint(tail, points[0])) {
        chain.push(...points.slice(1));
      } else if (samePoint(tail, points[points.length - 1])) {
        chain.push(...[...points].reverse().slice(1));
      } else if (samePoint(head, points[points.length - 1])) {
        chain.unshift(...points.slice(0, -1));
      } else if (samePoint(head, points[0])) {
        chain.unshift(...[...points].reverse().slice(0, -1));
      } else {
        continue;
      }
      consumed.add(object.id);
      progress = true;
    }
  }

  if (consumed.size < 2) return { objects: [...objects], selection: [...ids], warning: 'Those objects do not share end points' };

  const merged: GeometryObject = {
    ...jsonSafe(joinable[0]),
    type: 'polyline',
    points: dedupe(chain),
    updatedAt: new Date().toISOString(),
  };
  const out = objects.filter((object) => !consumed.has(object.id));
  out.push(merged);
  return { objects: out, selection: [merged.id], removed: consumed.size - 1 };
}

export type ArrayMode = 'rectangular' | 'polar';

export interface ArrayParams {
  mode: ArrayMode;
  count: number;
  /** Rectangular spacing in millimetres. */
  dx?: number;
  dy?: number;
  /** Polar total sweep in degrees and centre. */
  angle?: number;
  centre?: Point;
}

export function arrayObjects(objects: readonly GeometryObject[], ids: readonly string[], params: ArrayParams): EditResult {
  const selection = new Set(ids);
  const selected = objects.filter((object) => selection.has(object.id));
  if (!selected.length) return EMPTY(objects, 'Select at least one object to array');
  const count = Math.max(2, Math.min(200, Math.floor(params.count)));
  const copies: GeometryObject[] = [];
  for (let index = 1; index < count; index += 1) {
    for (const object of selected) {
      const clone = jsonSafe(object);
      let moved: GeometryObject;
      if (params.mode === 'rectangular') {
        moved = moveObject(clone, (params.dx ?? 1000) * index, (params.dy ?? 0) * index);
      } else {
        const box = boundsOf(object);
        const centre = params.centre ?? { x: box.cx, y: box.cy };
        moved = rotateObject(clone, centre, ((params.angle ?? 360) / count) * index);
      }
      copies.push({ ...moved, id: makeObjectId(), createdAt: new Date().toISOString() });
    }
  }
  return { objects: [...objects, ...copies], selection: copies.map((copy) => copy.id), created: copies.length };
}

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

/** Align selected objects to a target point. */
export function alignObjects(
  objects: readonly GeometryObject[],
  ids: readonly string[],
  mode: AlignMode,
  target: Point,
): EditResult {
  const selection = new Set(ids);
  const selected = objects.filter((object) => selection.has(object.id));
  if (selected.length < 2) return EMPTY(objects, 'Align needs at least two selected objects');
  const boxes = selected.map((object) => paddedBounds(object));
  const minX = Math.min(...boxes.map((box) => box.x));
  const maxX = Math.max(...boxes.map((box) => box.x + box.width));
  const minY = Math.min(...boxes.map((box) => box.y));
  const maxY = Math.max(...boxes.map((box) => box.y + box.height));

  return {
    objects: objects.map((object) => {
      if (!selection.has(object.id)) return object;
      const box = paddedBounds(object);
      let dx = 0;
      let dy = 0;
      if (mode === 'left') dx = minX - box.x;
      if (mode === 'right') dx = maxX - (box.x + box.width);
      if (mode === 'top') dy = minY - box.y;
      if (mode === 'bottom') dy = maxY - (box.y + box.height);
      if (mode === 'center') dx = target.x - box.cx;
      if (mode === 'middle') dy = target.y - box.cy;
      return moveObject(object, dx, dy);
    }),
    selection: [...selection],
  };
}

export function deleteObjects(objects: readonly GeometryObject[], ids: readonly string[]): EditResult {
  const selection = new Set(ids);
  if (!selection.size) return EMPTY(objects, 'Select at least one object');
  return {
    objects: objects.filter((object) => !selection.has(object.id)),
    selection: [],
    removed: selection.size,
  };
}

export function boundsForSelection(objects: readonly GeometryObject[], ids: readonly string[]): ObjectBounds | null {
  const selection = new Set(ids);
  const selected = objects.filter((object) => selection.has(object.id));
  if (!selected.length) return null;
  return geometryBounds({ objects: selected });
}

// ---------------------------------------------------------------------------
// Dimensions stay truthful
// ---------------------------------------------------------------------------

/**
 * Recompute dimension labels from actual geometry and re-anchor associative
 * dimensions to their referenced object vertices. Called after every edit so a
 * dimension never shows a stale value.
 */
export function refreshDimensions(objects: GeometryObject[], units: GeometryUnits): GeometryObject[] {
  const byId = new Map(objects.map((object) => [object.id, object]));
  return objects.map((object) => {
    if (!isDimension(object)) return object;
    const reference = object.props?.references as [DimensionRef, DimensionRef] | undefined;
    let points = object.points ?? [];
    if (reference) {
      const a = resolveReference(reference[0], byId);
      const b = resolveReference(reference[1], byId);
      if (a && b) points = object.type === 'angular-dimension' ? [a, { ...a }, b] : [a, b];
    }
    const next: GeometryObject = { ...object, points };
    if (object.type === 'linear-dimension' || object.type === 'aligned-dimension' || object.type === 'measurement') {
      if (points.length >= 2) next.label = formatLengthMm(distance(points[0], points[points.length - 1]), units);
    } else if (object.type === 'radial-dimension' || object.type === 'diameter-dimension') {
      if (points.length >= 2) {
        const radius = distance(points[0], points[1]);
        next.label = formatLengthMm(object.type === 'diameter-dimension' ? radius * 2 : radius, units);
      }
    } else if (object.type === 'angular-dimension' && points.length >= 3) {
      const start = angleDeg(points[0], points[1]);
      const end = angleDeg(points[0], points[2]);
      next.label = `${Math.abs(((end - start + 540) % 360) - 180).toFixed(1)}°`;
    }
    return next;
  });
}

export interface DimensionRef {
  objectId: string;
  pointIndex: number;
}

function resolveReference(ref: DimensionRef | undefined, byId: Map<string, GeometryObject>): Point | null {
  if (!ref) return null;
  const object = byId.get(ref.objectId);
  if (!object) return null;
  if (object.points?.length) return object.points[Math.min(ref.pointIndex, object.points.length - 1)] ?? null;
  const box = boundsOf(object);
  return { x: box.cx, y: box.cy };
}

export function isDimension(object: GeometryObject): boolean {
  return ['linear-dimension', 'aligned-dimension', 'angular-dimension', 'radial-dimension', 'diameter-dimension'].includes(object.type);
}

/** Plan area and perimeter used by rooms, slabs and quantities. */
export function footprint(object: GeometryObject): { areaMm2: number; perimeterMm: number } {
  const points = object.points ?? [];
  if (points.length >= 3) {
    return {
      areaMm2: polygonArea(points),
      perimeterMm: points.reduce((total, point, index) => total + distance(point, points[(index + 1) % points.length]), 0),
    };
  }
  const width = object.width ?? 0;
  const height = object.height ?? 0;
  return { areaMm2: Math.abs(width * height), perimeterMm: 2 * (Math.abs(width) + Math.abs(height)) };
}

/** Ortho-constrained point relative to a base point (grid is applied by callers). */
export function constrainToOrtho(base: Point, point: Point): Point {
  const delta = snapToOrtho({ x: point.x - base.x, y: point.y - base.y }, true);
  return { x: base.x + delta.x, y: base.y + delta.y };
}

function isStraight(object: GeometryObject): boolean {
  return (object.type === 'line' || object.type === 'wall' || object.type === 'beam' || object.type === 'measurement') &&
    Array.isArray(object.points) && object.points.length === 2;
}

function selectionPair(objects: readonly GeometryObject[], ids: readonly string[]): [GeometryObject, GeometryObject] | null {
  const selection = new Set(ids);
  const chosen = objects.filter((object) => selection.has(object.id) && isStraight(object));
  if (chosen.length !== 2) return null;
  return [chosen[0], chosen[1]];
}

function infiniteIntersection(a1: Point, a2: Point, b1: Point, b2: Point): Point | null {
  const d1x = a2.x - a1.x;
  const d1y = a2.y - a1.y;
  const d2x = b2.x - b1.x;
  const d2y = b2.y - b1.y;
  const denominator = d1x * d2y - d1y * d2x;
  if (Math.abs(denominator) < 1e-9) return null;
  const t = ((b1.x - a1.x) * d2y - (b1.y - a1.y) * d2x) / denominator;
  return { x: a1.x + t * d1x, y: a1.y + t * d1y };
}

function unitTowards(corner: Point, points: [Point, Point]): Point {
  const candidates = points
    .map((point) => normalize({ x: point.x - corner.x, y: point.y - corner.y }))
    .filter((point) => Number.isFinite(point.x) && (point.x !== 0 || point.y !== 0));
  return candidates[0] ?? { x: 1, y: 0 };
}

function trimAtCorner(object: GeometryObject, corner: Point, tangent: Point): GeometryObject | null {
  const [a, b] = object.points as [Point, Point];
  const aIsCorner = distance(a, corner) < distance(b, corner);
  const points: [Point, Point] = aIsCorner ? [a, tangent] : [tangent, b];
  if (distance(points[0], points[1]) < 1e-6) return null;
  return { ...object, points, updatedAt: new Date().toISOString() };
}

function closestParam(a: Point, b: Point, point: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return 0;
  return Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2));
}

function lerpPoint(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function samePoint(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5;
}

function normalize(point: Point): Point {
  const length = Math.hypot(point.x, point.y);
  if (!length) return { x: 0, y: 0 };
  return { x: point.x / length, y: point.y / length };
}

function jsonSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// ---------------------------------------------------------------------------
// Live previews (non-destructive)
// ---------------------------------------------------------------------------

export function previewTransform(
  objects: readonly GeometryObject[],
  ids: readonly string[],
  transform: (object: GeometryObject) => GeometryObject,
): GeometryObject[] {
  const selection = new Set(ids);
  return objects.filter((object) => selection.has(object.id)).map(transform);
}

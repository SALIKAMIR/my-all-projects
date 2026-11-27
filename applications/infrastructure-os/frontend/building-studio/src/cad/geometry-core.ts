/**
 * Engineering geometry core.
 *
 * Canonical in-memory shape model shared by the 2D CAD studio and the 3D model
 * studio. It is deliberately tolerant of the previously persisted
 * `native_data` records (objects with only `type`/`points`/`x`/`y`), so seeded
 * and historical drawings keep loading exactly as before.
 *
 * All internal coordinates are millimetres. Display units are applied only when
 * formatting or parsing user input — never when storing geometry.
 */

export type Point = { x: number; y: number };

export type Discipline =
  | 'architectural'
  | 'structural'
  | 'mep'
  | 'electrical'
  | 'plumbing'
  | 'hvac'
  | 'civil'
  | 'landscape'
  | 'interior'
  | 'dimensions'
  | 'annotations'
  | 'site';

export type LineCap = 'round' | 'square' | 'butt';
export type LineJoin = 'round' | 'miter' | 'bevel';
export type LineType =
  | 'solid'
  | 'dashed'
  | 'dot'
  | 'dash-dot'
  | 'dash-dot-dot'
  | 'center'
  | 'hidden';

export type GeometryCategory =
  | 'document'
  | 'linework'
  | 'shape'
  | 'dimension'
  | 'annotation'
  | 'wall'
  | 'opening'
  | 'structural'
  | 'room'
  | 'hatch'
  | 'component'
  | 'measure';

export type GeometryType =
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
  | 'linear-dimension'
  | 'aligned-dimension'
  | 'angular-dimension'
  | 'radial-dimension'
  | 'diameter-dimension'
  | 'measurement'
  | 'hatch'
  | 'door'
  | 'window'
  | 'column'
  | 'beam'
  | 'slab'
  | 'stair'
  | 'room';

export interface GeometryObject {
  id: string;
  type: GeometryType;
  layerId?: string;

  /** Plot position for box-based shapes (rectangle, room, column, door…). */
  x?: number;
  y?: number;
  width?: number;
  height?: number;

  /** Rotation in degrees, counter-clockwise, around the object centre. */
  rotation?: number;

  /** Polyline / polygon / path construction, in millimetres. */
  points?: Point[];

  label?: string;
  /** CSS colour string. Engineering colours are not limited to the theme. */
  color?: string;
  /** Stroke width in millimetres. Wall thickness reuses this value. */
  strokeWidth?: number;
  opacity?: number;
  lineCap?: LineCap;
  lineJoin?: LineJoin;
  lineType?: LineType;
  discipline?: Discipline;
  category?: GeometryCategory;

  /** Type-specific construction metadata (wall height, host wall, sill…). */
  props?: Record<string, unknown>;
  /** Cached / derived engineering values (never a source of truth). */
  engineering?: Record<string, unknown>;

  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ObjectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export interface GeometryLayer {
  id: string;
  name: string;
  color: string;
  visible: boolean;
  locked: boolean;
  lineWeight: number;
  lineType: LineType;
  transparency: number;
  discipline: Discipline;
  sortOrder: number;
  isDefault: boolean;
}

export interface GeometryUnits {
  value: 'mm' | 'cm' | 'm' | 'ft' | 'in' | 'ftin';
  label: string;
  toMm: (value: number) => number;
  fromMm: (value: number) => number;
  format: (value: number, precision?: number) => string;
  /** Parse a user-entered length in this unit (or an explicit unit suffix) into millimetres. */
  parse: (raw: string) => number;
}

export const UNITS: Record<GeometryUnits['value'], GeometryUnits> = {
  mm: {
    value: 'mm',
    label: 'mm',
    toMm: (v) => v,
    fromMm: (v) => v,
    format: (v, p = 0) => `${v.toFixed(p)} mm`,
    parse: (raw) => parseLengthToMm(raw, 'mm'),
  },
  cm: {
    value: 'cm',
    label: 'cm',
    toMm: (v) => v * 10,
    fromMm: (v) => v / 10,
    format: (v, p = 1) => `${(v / 10).toFixed(p)} cm`,
    parse: (raw) => parseLengthToMm(raw, 'cm'),
  },
  m: {
    value: 'm',
    label: 'm',
    toMm: (v) => v * 1000,
    fromMm: (v) => v / 1000,
    format: (v, p = 2) => `${(v / 1000).toFixed(p)} m`,
    parse: (raw) => parseLengthToMm(raw, 'm'),
  },
  ft: {
    value: 'ft',
    label: 'ft',
    toMm: (v) => v * 304.8,
    fromMm: (v) => v / 304.8,
    format: (v, p = 2) => `${(v / 304.8).toFixed(p)} ft`,
    parse: (raw) => parseLengthToMm(raw, 'ft'),
  },
  in: {
    value: 'in',
    label: 'in',
    toMm: (v) => v * 25.4,
    fromMm: (v) => v / 25.4,
    format: (v, p = 2) => `${(v / 25.4).toFixed(p)} in`,
    parse: (raw) => parseLengthToMm(raw, 'in'),
  },
  ftin: {
    value: 'ftin',
    label: 'ft-in',
    toMm: (v) => v * 304.8,
    fromMm: (v) => v / 304.8,
    format: (v) => formatFeetInches(v),
    parse: (raw) => parseLengthToMm(raw, 'ftin'),
  },
};

/** Format millimetres as feet and inches, e.g. 8'-6" or 8'-6 1/2". */
export function formatFeetInches(mm: number): string {
  // Work in whole sixteenths of an inch so 11 15/16" carries into the next foot
  // instead of rendering as 15'-12".
  const totalSixteenths = Math.max(0, Math.round(Math.abs(mm) / 25.4 * 16));
  const feet = Math.floor(totalSixteenths / 192);
  const remainder = totalSixteenths - feet * 192;
  const wholeInches = Math.floor(remainder / 16);
  const fraction = remainder % 16;
  const sign = mm < 0 ? '-' : '';
  const fracText =
    fraction === 0 ? ''
      : fraction === 8 ? ' 1/2'
      : fraction === 4 ? ' 1/4'
      : fraction === 12 ? ' 3/4'
      : fraction === 2 ? ' 1/8'
      : fraction === 6 ? ' 3/8'
      : fraction === 10 ? ' 5/8'
      : fraction === 14 ? ' 7/8'
      : ` ${fraction}/16`;
  return `${sign}${feet}'-${wholeInches}${fracText}\"`;
}

/** Parse a length string into millimetres. Supports ft, in, mm, cm, m and mixed ft-in. */
export function parseLengthToMm(raw: string, defaultUnit: GeometryUnits['value'] = 'mm'): number {
  const text = raw.trim();
  if (!text) return 0;
  // Mixed feet and inches: 8'-6" or 8' 6 1/2"
  const mixed = text.match(/(\d+(?:\.\d+)?)\s*'\s*[-\s]*\s*(\d+(?:\.\d+)?(?:\s+\d+\/\d+)?)\s*"?/);
  if (mixed) {
    const feet = parseFloat(mixed[1]) || 0;
    const inchPart = mixed[2];
    let inches = 0;
    const fracMatch = inchPart.match(/^(\d+(?:\.\d+)?)\s*(\d+\/\d+)?$/);
    if (fracMatch) {
      inches = parseFloat(fracMatch[1]) || 0;
      if (fracMatch[2]) {
        const [num, den] = fracMatch[2].split('/').map(Number);
        if (den) inches += num / den;
      }
    }
    return (feet * 12 + inches) * 25.4;
  }
  // Explicit unit suffix
  const explicit = text.match(/^([\d./\s-]+)\s*(mm|cm|m|ft|in|'|\")$/i);
  if (explicit) {
    const num = parseFloat(evalFraction(explicit[1]));
    const suffix = explicit[2].toLowerCase();
    if (suffix === 'mm' || suffix === "'") return num * (suffix === "'" ? 304.8 : 1);
    if (suffix === 'cm') return num * 10;
    if (suffix === 'm') return num * 1000;
    if (suffix === 'ft' || suffix === "'") return num * 304.8;
    if (suffix === 'in' || suffix === '"') return num * 25.4;
  }
  // Inches-only quoted
  const inchesOnly = text.match(/^([\d./\s]+)\s*"$/);
  if (inchesOnly) return parseFloat(evalFraction(inchesOnly[1])) * 25.4;
  // Feet-only primed
  const feetOnly = text.match(/^([\d./\s]+)\s*'$/);
  if (feetOnly) return parseFloat(evalFraction(feetOnly[1])) * 304.8;
  // Plain number in default unit
  const num = parseFloat(evalFraction(text));
  if (!Number.isFinite(num)) return 0;
  switch (defaultUnit) {
    case 'mm': return num;
    case 'cm': return num * 10;
    case 'm': return num * 1000;
    case 'ft':
    case 'ftin': return num * 304.8;
    case 'in': return num * 25.4;
    default: return num;
  }
}

function evalFraction(input: string): string {
  const trimmed = input.trim();
  const frac = trimmed.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (frac) return String(Number(frac[1]) + Number(frac[2]) / Number(frac[3]));
  const simple = trimmed.match(/^(\d+)\/(\d+)$/);
  if (simple) return String(Number(simple[1]) / Number(simple[2]));
  return trimmed;
}

export interface Geometry {
  objects: GeometryObject[];
  layers: GeometryLayer[];
  units: GeometryUnits['value'];
}

export interface NormalizedGeometry extends Geometry {
  meta: Record<string, unknown>;
}

export interface DisciplineLayerPreset {
  name: string;
  discipline: Discipline;
  color: string;
  lineWeight: number;
  lineType: LineType;
}

/** Default discipline layer presets for new and legacy drawings. */
export const DEFAULT_DISCIPLINE_LAYERS: DisciplineLayerPreset[] = [
  { name: 'Walls', discipline: 'architectural', color: '#E4E9F0', lineWeight: 0.35, lineType: 'solid' },
  { name: 'Openings', discipline: 'architectural', color: '#F3B24A', lineWeight: 0.25, lineType: 'solid' },
  { name: 'Rooms', discipline: 'architectural', color: '#7FB2F0', lineWeight: 0.2, lineType: 'solid' },
  { name: 'Columns', discipline: 'structural', color: '#C3CBD8', lineWeight: 0.35, lineType: 'solid' },
  { name: 'Beams', discipline: 'structural', color: '#9FB4CC', lineWeight: 0.3, lineType: 'dashed' },
  { name: 'Slabs', discipline: 'structural', color: '#8FA6C0', lineWeight: 0.25, lineType: 'solid' },
  { name: 'Stairs', discipline: 'architectural', color: '#B9C7DA', lineWeight: 0.25, lineType: 'solid' },
  { name: 'Electrical', discipline: 'electrical', color: '#F2C94C', lineWeight: 0.2, lineType: 'dash-dot' },
  { name: 'Plumbing', discipline: 'plumbing', color: '#5AC8FA', lineWeight: 0.2, lineType: 'dash-dot' },
  { name: 'HVAC', discipline: 'hvac', color: '#7ED3A6', lineWeight: 0.2, lineType: 'dashed' },
  { name: 'Dimensions', discipline: 'dimensions', color: '#8FA3B8', lineWeight: 0.18, lineType: 'solid' },
  { name: 'Annotations', discipline: 'annotations', color: '#9AE6B4', lineWeight: 0.18, lineType: 'solid' },
  { name: 'Site', discipline: 'site', color: '#9AA9B6', lineWeight: 0.25, lineType: 'solid' },
];

export function layerSlug(name: string): string {
  return `layer-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
}

export function defaultLayers(): GeometryLayer[] {
  return DEFAULT_DISCIPLINE_LAYERS.map((definition, index) => ({
    id: index < 3 ? `layer-${['walls', 'openings', 'rooms'][index]}` : layerSlug(definition.name),
    name: definition.name,
    color: definition.color,
    visible: true,
    locked: false,
    lineWeight: definition.lineWeight,
    lineType: definition.lineType,
    transparency: 0,
    discipline: definition.discipline,
    sortOrder: index,
    isDefault: true,
  }));
}

/** Legacy layer IDs used by earlier template-created drawings. */
const LEGACY_LAYER_ALIASES: Record<string, string> = {
  'layer-walls': 'Walls',
  'layer-openings': 'Openings',
  'layer-rooms': 'Rooms',
  'layer-annotations': 'Annotations',
};

function normalizeLayerId(id: string | undefined, layers: GeometryLayer[]): string | undefined {
  if (!id) return undefined;
  if (layers.some((layer) => layer.id === id)) return id;
  const alias = LEGACY_LAYER_ALIASES[id];
  if (alias) {
    const match = layers.find((layer) => layer.name === alias);
    if (match) return match.id;
  }
  return id;
}

function num(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  return fallback;
}

/**
 * Normalize persisted `native_data` (or any legacy shape) into the canonical
 * model without dropping information: unknown extra keys are preserved on the
 * object so a round trip is lossless for forward-compatible fields.
 */
export function normalizeGeometry(raw: unknown): NormalizedGeometry {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const layers = normalizeLayers(value.layers);
  const rawObjects = Array.isArray(value.objects)
    ? value.objects
    : typeof value.objects === 'object' && value.objects !== null
      ? Object.values(value.objects as Record<string, unknown>)
      : [];

  const objects: GeometryObject[] = [];
  for (const entry of rawObjects) {
    const object = normalizeObject(entry, layers);
    if (object) objects.push(object);
  }

  const unitsValue = typeof value.units === 'string' ? value.units : 'mm';
  const units = (['mm', 'cm', 'm', 'ft', 'in', 'ftin'].includes(unitsValue) ? unitsValue : 'mm') as GeometryUnits['value'];

  const meta =
    typeof value.meta === 'object' && value.meta !== null
      ? ({ ...(value.meta as Record<string, unknown>) } as Record<string, unknown>)
      : {};

  return { objects, layers, units, meta };
}

export function normalizeObject(raw: unknown, layers: GeometryLayer[]): GeometryObject | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.type !== 'string') return null;
  const type = normalizeType(o.type);
  if (!type) return null;

  const points = Array.isArray(o.points)
    ? o.points
        .filter((p): p is Point => Boolean(p) && typeof p === 'object' && Number.isFinite(num((p as Point).x, NaN)) && Number.isFinite(num((p as Point).y, NaN)))
        .map((p) => ({ x: num(p.x), y: num(p.y) }))
    : [];

  const known = new Set([
    'id', 'type', 'layerId', 'x', 'y', 'width', 'height', 'rotation', 'points', 'label', 'color',
    'strokeWidth', 'opacity', 'lineCap', 'lineJoin', 'lineType', 'discipline', 'category', 'props',
    'engineering', 'sortOrder', 'createdAt', 'updatedAt',
  ]);
  const extras: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(o)) {
    if (!known.has(key)) extras[key] = value;
  }

  const object: GeometryObject = {
    id: typeof o.id === 'string' && o.id ? o.id : makeObjectId(),
    type,
    layerId: normalizeLayerId(typeof o.layerId === 'string' ? o.layerId : undefined, layers),
    points,
    props: typeof o.props === 'object' && o.props !== null ? { ...(o.props as Record<string, unknown>) } : {},
    engineering:
      typeof o.engineering === 'object' && o.engineering !== null
        ? { ...(o.engineering as Record<string, unknown>) }
        : {},
  };

  if (typeof o.x === 'number') object.x = o.x;
  if (typeof o.y === 'number') object.y = o.y;
  if (typeof o.width === 'number') object.width = o.width;
  if (typeof o.height === 'number') object.height = o.height;
  if (typeof o.rotation === 'number') object.rotation = o.rotation;
  if (typeof o.label === 'string') object.label = o.label;
  if (typeof o.color === 'string') object.color = o.color;
  if (typeof o.strokeWidth === 'number') object.strokeWidth = o.strokeWidth;
  if (typeof o.opacity === 'number') object.opacity = o.opacity;
  if (typeof o.lineType === 'string') object.lineType = o.lineType as LineType;
  if (typeof o.discipline === 'string') object.discipline = o.discipline as Discipline;
  if (typeof o.category === 'string') object.category = o.category as GeometryCategory;
  if (typeof o.sortOrder === 'number') object.sortOrder = o.sortOrder;
  if (typeof o.createdAt === 'string') object.createdAt = o.createdAt;
  if (typeof o.updatedAt === 'string') object.updatedAt = o.updatedAt;

  if (Object.keys(extras).length) {
    object.props = { ...(object.props ?? {}), legacy: extras };
  }

  // Legacy wall/room records kept their size in strokeWidth / width+height.
  if (object.type === 'wall' && !object.points?.length && (object.x || object.y)) {
    const b = boundsOf(object);
    object.points = [
      { x: b.x, y: b.y },
      { x: b.x + b.width, y: b.y + b.height },
    ];
  }
  if (object.type === 'room' && !object.label) {
    object.label = 'Room';
  }
  return object;
}

function normalizeType(value: string): GeometryType | null {
  if (value === 'dimension') return 'linear-dimension';
  if (value === 'polygon' || value === 'room') return value;
  const allowed: GeometryType[] = [
    'wall', 'line', 'polyline', 'polygon', 'rectangle', 'circle', 'arc', 'ellipse', 'spline',
    'text', 'note', 'linear-dimension', 'aligned-dimension', 'angular-dimension',
    'radial-dimension', 'diameter-dimension', 'measurement', 'hatch', 'door', 'window',
    'column', 'beam', 'slab', 'stair', 'room',
  ];
  return allowed.includes(value as GeometryType) ? (value as GeometryType) : null;
}

export function normalizeLayers(raw: unknown): GeometryLayer[] {
  const presets = defaultLayers();
  const entries = Array.isArray(raw) ? raw : [];
  if (!entries.length) return presets;

  const out: GeometryLayer[] = [];
  const seen = new Set<string>();
  entries.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const v = entry as Record<string, unknown>;
    const name = typeof v.name === 'string' && v.name ? v.name : `Layer ${index + 1}`;
    const id = typeof v.id === 'string' && v.id ? v.id : layerSlug(name);
    if (seen.has(id)) return;
    seen.add(id);
    const preset = presets.find((p) => p.name.toLowerCase() === name.toLowerCase());
    out.push({
      id,
      name,
      color: typeof v.color === 'string' && v.color ? v.color : preset?.color ?? '#9AA3AE',
      visible: bool(v.visible, true),
      locked: bool(v.locked, false),
      lineWeight: num(v.lineWeight, preset?.lineWeight ?? 0.25),
      lineType: (typeof v.lineType === 'string' ? (v.lineType as LineType) : preset?.lineType) ?? 'solid',
      transparency: Math.max(0, Math.min(1, num(v.transparency, 0))),
      discipline: (typeof v.discipline === 'string' ? (v.discipline as Discipline) : preset?.discipline) ?? 'architectural',
      sortOrder: num(v.sortOrder, index),
      isDefault: bool(v.isDefault, Boolean(preset)),
    });
  });

  return out.length ? out.sort((a, b) => a.sortOrder - b.sortOrder) : presets;
}

/** Strip runtime-only helper fields before persisting. */
export function serializeGeometry(geometry: Geometry): Geometry {
  return {
    objects: geometry.objects.map((object) => ({
      ...object,
      points: object.points?.length ? object.points : undefined,
      props: object.props && Object.keys(object.props).length ? object.props : undefined,
      engineering: object.engineering && Object.keys(object.engineering).length ? object.engineering : undefined,
    })),
    layers: geometry.layers,
    units: geometry.units,
  };
}

export function makeObjectId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `obj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function boundsOf(object: GeometryObject): ObjectBounds {
  if (object.points && object.points.length) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const point of object.points) {
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
    }
    return {
      x: minX,
      y: minY,
      width: Math.max(0, maxX - minX),
      height: Math.max(0, maxY - minY),
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
    };
  }
  const x = object.x ?? 0;
  const y = object.y ?? 0;
  const width = object.width ?? 0;
  const height = object.height ?? 0;
  return { x, y, width, height, cx: x + width / 2, cy: y + height / 2 };
}

/** Bounds padded by stroke width so thin geometry is still selectable. */
export function paddedBounds(object: GeometryObject): ObjectBounds {
  const b = boundsOf(object);
  const pad = (object.strokeWidth ?? 20) / 2;
  return { ...b, x: b.x - pad, y: b.y - pad, width: b.width + pad * 2, height: b.height + pad * 2 };
}

export function geometryBounds(geometry: Pick<Geometry, 'objects'>): ObjectBounds {
  if (!geometry.objects.length) {
    return { x: 0, y: 0, width: 12000, height: 9000, cx: 6000, cy: 4500 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const object of geometry.objects) {
    const b = boundsOf(object);
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  const width = Math.max(1000, maxX - minX);
  const height = Math.max(1000, maxY - minY);
  return { x: minX, y: minY, width, height, cx: minX + width / 2, cy: minY + height / 2 };
}

export function polygonArea(points: readonly Point[]): number {
  if (points.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const current = points[i];
    const next = points[(i + 1) % points.length];
    area += current.x * next.y - next.x * current.y;
  }
  return Math.abs(area / 2);
}

export function perimeter(points: readonly Point[], close = true): number {
  if (points.length < 2) return 0;
  let total = 0;
  const last = close ? points.length : points.length - 1;
  for (let i = 0; i < last; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

/** Plan area of a shape in square millimetres. */
export function objectAreaMm2(object: GeometryObject): number {
  if (object.type === 'circle') {
    const radius = circleRadius(object);
    return Math.PI * radius * radius;
  }
  if (object.type === 'ellipse') {
    const { rx, ry } = ellipseRadii(object);
    return Math.PI * rx * ry;
  }
  if (object.points && object.points.length >= 3) return polygonArea(object.points);
  return Math.abs((object.width ?? 0) * (object.height ?? 0));
}

export function objectLengthMm(object: GeometryObject): number {
  if (object.points && object.points.length >= 2) {
    const closed = object.type === 'polygon' || object.type === 'room';
    return perimeter(object.points, closed);
  }
  return Math.hypot(object.width ?? 0, object.height ?? 0);
}

export function circleRadius(object: GeometryObject): number {
  if (object.points && object.points.length >= 2) {
    const [c, p] = object.points;
    return Math.hypot(p.x - c.x, p.y - c.y);
  }
  return Math.max(object.width ?? 0, object.height ?? 0) / 2;
}

export function ellipseRadii(object: GeometryObject): { rx: number; ry: number } {
  if (object.points && object.points.length >= 2) {
    const [c, p] = object.points;
    return { rx: Math.abs(p.x - c.x), ry: Math.abs(p.y - c.y) };
  }
  return { rx: (object.width ?? 0) / 2, ry: (object.height ?? 0) / 2 };
}

/** Convert an area in mm² to the active display unit's area value. */
export function areaInSquareMetres(areaMm2: number, units: GeometryUnits['value'] = 'mm'): number {
  const factor =
    units === 'm' ? 1 : units === 'cm' ? 1e4 : units === 'mm' ? 1e6 : units === 'ft' ? 1 / 0.092903 : 1 / 0.00064516;
  return areaMm2 / factor;
}

export function distanceToSegment(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(point.x - a.x, point.y - a.y);
  let t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

/**
 * Geometry hit test used by selection. Uses real segments and circle outlines
 * rather than a bounding box so multi-selection stays precise.
 */
export function hitTest(object: GeometryObject, point: Point, toleranceMm: number): boolean {
  const tolerance = Math.max(toleranceMm, (object.strokeWidth ?? 20) / 2);

  if (object.type === 'text' || object.type === 'note') {
    const b = paddedBounds(object);
    return point.x >= b.x && point.x <= b.x + b.width && point.y >= b.y && point.y <= b.y + b.height;
  }

  if (object.type === 'circle') {
    const [c] = object.points ?? [{ x: (object.x ?? 0) + (object.width ?? 0) / 2, y: (object.y ?? 0) + (object.height ?? 0) / 2 }];
    const radius = circleRadius(object);
    const d = Math.hypot(point.x - c.x, point.y - c.y);
    return Math.abs(d - radius) <= tolerance;
  }

  if (object.points && object.points.length >= 2) {
    const closed = object.type === 'polygon' || object.type === 'room' || object.type === 'slab';
    for (let i = 0; i < object.points.length - (closed ? 0 : 1); i += 1) {
      const a = object.points[i];
      const b = object.points[(i + 1) % object.points.length];
      if (distanceToSegment(point, a, b) <= tolerance) return true;
    }
    if (closed && polygonArea(object.points) > 0) return pointInPolygon(point, object.points);
    return false;
  }

  if (object.type === 'rectangle' || object.type === 'column' || object.type === 'beam' || object.type === 'door' || object.type === 'window' || object.type === 'room') {
    const b = paddedBounds(object);
    return point.x >= b.x - tolerance && point.x <= b.x + b.width + tolerance && point.y >= b.y - tolerance && point.y <= b.y + b.height + tolerance;
  }

  const b = paddedBounds(object);
  return point.x >= b.x && point.x <= b.x + b.width && point.y >= b.y && point.y <= b.y + b.height;
}

export function pointInPolygon(point: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersects = yi > point.y !== yj > point.y && point.x < ((xj - xi) * (point.y - yi)) / (yj - yi || 1e-9) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/** Objects fully inside a window selection rectangle. */
export function isInsideWindow(object: GeometryObject, a: Point, b: Point): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  const bounds = boundsOf(object);
  return bounds.x >= minX && bounds.y >= minY && bounds.x + bounds.width <= maxX && bounds.y + bounds.height <= maxY;
}

/** Objects touching a crossing selection rectangle. */
export function crossesWindow(object: GeometryObject, a: Point, b: Point): boolean {
  const corners: Point[] = [
    { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) },
    { x: Math.max(a.x, b.x), y: Math.min(a.y, b.y) },
    { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) },
    { x: Math.min(a.x, b.x), y: Math.max(a.y, b.y) },
  ];
  const tolerance = Math.max(1, (object.strokeWidth ?? 20) / 2);
  for (const corner of corners) {
    if (hitTest(object, corner, tolerance)) return true;
  }
  const segs: [Point, Point][] = [
    [corners[0], corners[1]],
    [corners[1], corners[2]],
    [corners[2], corners[3]],
    [corners[3], corners[0]],
  ];
  for (const [s, e] of segs) {
    const mid = { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 };
    if (hitTest(object, mid, tolerance)) return true;
  }
  return false;
}

export function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const orient = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const onSegment = (p: Point, q: Point, r: Point) =>
    Math.min(p.x, q.x) - 1e-9 <= r.x && r.x <= Math.max(p.x, q.x) + 1e-9 &&
    Math.min(p.y, q.y) - 1e-9 <= r.y && r.y <= Math.max(p.y, q.y) + 1e-9;
  const d1 = orient(c, d, a);
  const d2 = orient(c, d, b);
  const d3 = orient(a, b, c);
  const d4 = orient(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  if (d1 === 0 && onSegment(c, d, a)) return true;
  if (d2 === 0 && onSegment(c, d, b)) return true;
  if (d3 === 0 && onSegment(a, b, c)) return true;
  if (d4 === 0 && onSegment(a, b, d)) return true;
  return false;
}

export function polygonIsValid(points: readonly Point[]): boolean {
  if (points.length < 3) return false;
  if (points.some((point, index) => !Number.isFinite(point.x) || !Number.isFinite(point.y))) return false;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (Math.hypot(b.x - a.x, b.y - a.y) < 1) return false;
  }
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    for (let j = i + 1; j < points.length; j += 1) {
      const c = points[j];
      const d = points[(j + 1) % points.length];
      const adjacent = j === i + 1 || (i === 0 && j === points.length - 1);
      if (adjacent) continue;
      if (segmentsIntersect(a, b, c, d)) return false;
    }
  }
  return polygonArea(points) > 100;
}

/** True when four points form a right-angled, axis-aligned rectangle. */
export function isAxisAlignedRectangle(points: readonly Point[]): boolean {
  if (points.length !== 4) return false;
  const straight = points.every((point, index) => {
    const next = points[(index + 1) % 4];
    return Math.abs(point.x - next.x) < 1 || Math.abs(point.y - next.y) < 1;
  });
  if (!straight) return false;
  return Math.abs(points[0].x - points[2].x) > 1 || Math.abs(points[0].y - points[2].y) > 1;
}

/**
 * Rebuild an axis-aligned rectangle from one dragged corner and its opposite,
 * preserving the original winding order so corner grips stay predictable.
 * Used by room and slab corner editing so rectangular spaces cannot be skewed
 * into arbitrary quadrilaterals by ordinary edits.
 */
export function resizeRectangleCorner(points: readonly Point[], index: number, corner: Point): Point[] {
  const opposite = points[(index + 2) % 4];
  const x0 = Math.min(opposite.x, corner.x);
  const x1 = Math.max(opposite.x, corner.x);
  const y0 = Math.min(opposite.y, corner.y);
  const y1 = Math.max(opposite.y, corner.y);
  const clockwise: Point[] = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  const counterClockwise: Point[] = [clockwise[0], clockwise[3], clockwise[2], clockwise[1]];
  let best: Point[] = clockwise;
  let bestScore = Infinity;
  for (const sequence of [clockwise, counterClockwise]) {
    for (let offset = 0; offset < 4; offset += 1) {
      const candidate = sequence.map((_, position) => sequence[(position + offset) % 4]);
      const score = candidate.reduce((total, point, position) => {
        if (position === index) return total;
        const original = points[position];
        return total + Math.hypot(point.x - original.x, point.y - original.y);
      }, 0);
      if (score < bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
  }
  return best;
}

export function jsonClone<T>(value: T): T {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

export type Point = { x: number; y: number };

export type ObjectType =
  | 'wall'
  | 'line'
  | 'rectangle'
  | 'polygon'
  | 'door'
  | 'window'
  | 'room'
  | 'column'
  | 'dimension'
  | 'text'
  | 'measurement';

export interface DrawingObject {
  id: string;
  type: ObjectType;
  layerId?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  points?: Point[];
  label?: string;
  color?: string;
  strokeWidth?: number;
  props?: Record<string, unknown>;
}

export interface DrawingLayer {
  id: string;
  name: string;
  color?: string;
  visible?: boolean;
  locked?: boolean;
}

export interface Geometry {
  objects: DrawingObject[];
  layers: DrawingLayer[];
  units: 'mm' | 'cm' | 'm' | 'ft' | 'in';
}

export const DEFAULT_LAYERS: DrawingLayer[] = [
  { id: 'layer-walls', name: 'Walls', color: '#e5e7eb', visible: true, locked: false },
  { id: 'layer-openings', name: 'Doors & Windows', color: '#fbbf24', visible: true, locked: false },
  { id: 'layer-rooms', name: 'Rooms', color: '#93c5fd', visible: true, locked: false },
  { id: 'layer-annotations', name: 'Annotations', color: '#34d399', visible: true, locked: false },
];

export function normalizeGeometry(raw: unknown): Geometry {
  const value = (raw ?? {}) as Partial<Geometry>;
  const objects = Array.isArray(value.objects) ? value.objects : [];
  const layers = Array.isArray(value.layers) && value.layers.length ? value.layers : DEFAULT_LAYERS;
  return {
    objects: objects as DrawingObject[],
    layers,
    units: (value.units as Geometry['units']) ?? 'mm',
  };
}

export function objectBounds(object: DrawingObject): { x: number; y: number; width: number; height: number } {
  if (object.points?.length) {
    const xs = object.points.map((point) => point.x);
    const ys = object.points.map((point) => point.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return { x: minX, y: minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY };
  }
  return {
    x: object.x ?? 0,
    y: object.y ?? 0,
    width: object.width ?? 0,
    height: object.height ?? 0,
  };
}

export function geometryBounds(geometry: Geometry) {
  if (!geometry.objects.length) return { x: 0, y: 0, width: 12000, height: 9000 };
  const boxes = geometry.objects.map(objectBounds);
  const minX = Math.min(...boxes.map((box) => box.x));
  const minY = Math.min(...boxes.map((box) => box.y));
  const maxX = Math.max(...boxes.map((box) => box.x + box.width));
  const maxY = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: minX, y: minY, width: Math.max(1000, maxX - minX), height: Math.max(1000, maxY - minY) };
}

export function hitTest(object: DrawingObject, point: Point, tolerance: number): boolean {
  const box = objectBounds(object);
  const pad = tolerance;
  if (
    point.x >= box.x - pad &&
    point.x <= box.x + box.width + pad &&
    point.y >= box.y - pad &&
    point.y <= box.y + box.height + pad
  ) {
    return true;
  }
  // walls/lines have zero height or width: use segment distance
  if (object.type === 'wall' || object.type === 'line' || object.type === 'dimension') {
    const points = object.points ?? [];
    for (let index = 0; index < points.length - 1; index += 1) {
      if (segmentDistance(point, points[index], points[index + 1]) <= pad) return true;
    }
  }
  return false;
}

function segmentDistance(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(point.x - a.x, point.y - a.y);
  let t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

export interface Viewport {
  zoom: number;
  pan: Point;
}

export function toScreen(point: Point, viewport: Viewport): Point {
  return { x: point.x * viewport.zoom + viewport.pan.x, y: point.y * viewport.zoom + viewport.pan.y };
}

export function toWorld(point: Point, viewport: Viewport): Point {
  return { x: (point.x - viewport.pan.x) / viewport.zoom, y: (point.y - viewport.pan.y) / viewport.zoom };
}

export function polygonArea(points: Point[]): number {
  let area = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    area += current.x * next.y - next.x * current.y;
  }
  return Math.abs(area / 2);
}

export function roomArea(object: DrawingObject): number {
  if (object.points?.length) return polygonArea(object.points);
  return Math.abs((object.width ?? 0) * (object.height ?? 0));
}

export function areaInSquareMetres(areaMm2: number, units: Geometry['units'] = 'mm'): number {
  const factor = units === 'mm' ? 1_000_000 : units === 'cm' ? 10_000 : units === 'm' ? 1 : units === 'ft' ? 10.7639 : 1550.003;
  return areaMm2 / factor;
}

export interface RenderOptions {
  layers: DrawingLayer[];
  selectedId: string | null;
  hoverId?: string | null;
  showGrid: boolean;
  showDimensions: boolean;
  gridSize: number;
  /** Canvas background from the engineering appearance settings. */
  background?: string;
  /** Selection accent, normally the workspace accent colour. */
  accent?: string;
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  geometry: Geometry,
  viewport: Viewport,
  width: number,
  height: number,
  options: RenderOptions,
) {
  ctx.save();
  ctx.fillStyle = options.background ?? '#101318';
  ctx.fillRect(0, 0, width, height);

  if (options.showGrid) {
    const step = options.gridSize * viewport.zoom;
    if (step > 4) {
      ctx.strokeStyle = 'rgba(120,132,148,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const startX = ((viewport.pan.x % step) + step) % step;
      const startY = ((viewport.pan.y % step) + step) % step;
      for (let x = startX; x < width; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = startY; y < height; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      const major = step * 5;
      if (major > 20) {
        ctx.strokeStyle = 'rgba(120,132,148,0.24)';
        ctx.beginPath();
        const majorX = ((viewport.pan.x % major) + major) % major;
        const majorY = ((viewport.pan.y % major) + major) % major;
        for (let x = majorX; x < width; x += major) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
        }
        for (let y = majorY; y < height; y += major) {
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
        }
        ctx.stroke();
      }
    }
  }

  const layerMap = new Map(options.layers.map((layer) => [layer.id, layer]));

  geometry.objects.forEach((object) => {
    const layer = object.layerId ? layerMap.get(object.layerId) : undefined;
    if (layer && layer.visible === false) return;
    const color = object.color ?? (object.type === 'wall' ? '#e5e7eb' : '#93c5fd');
    const selected = options.selectedId === object.id;
    const hovered = options.hoverId === object.id;
    const strokeWidth = Math.max(1, (object.strokeWidth ?? (object.type === 'wall' ? 200 : 30)) * viewport.zoom);

    ctx.strokeStyle = selected ? (options.accent ?? '#f0a029') : hovered ? '#ffffff' : color;
    ctx.fillStyle = color;
    ctx.lineWidth = selected ? strokeWidth + 1.5 : strokeWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (object.points?.length) {
      const screen = object.points.map((point) => toScreen(point, viewport));
      ctx.beginPath();
      screen.forEach((point, index) => (index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
      if (object.type === 'polygon' || object.type === 'room') {
        ctx.closePath();
        ctx.fillStyle = `${color}22`;
        ctx.fill();
      }
      ctx.stroke();

      if (object.type === 'dimension' && screen.length >= 2 && options.showDimensions) {
        const [a, b] = [screen[0], screen[screen.length - 1]];
        const length = Math.hypot(b.x - a.x, b.y - a.y) / viewport.zoom;
        ctx.fillStyle = '#9aa3ae';
        ctx.font = '11px ui-sans-serif, system-ui';
        ctx.fillText(`${Math.round(length)} ${geometry.units}`, (a.x + b.x) / 2 + 4, (a.y + b.y) / 2 - 6);
      }
      if (object.type === 'text' && object.label) {
        const anchor = screen[0];
        ctx.fillStyle = selected ? (options.accent ?? '#f0a029') : '#e5e7eb';
        ctx.font = '13px ui-sans-serif, system-ui';
        ctx.fillText(object.label, anchor.x, anchor.y);
      }
    } else if (object.type === 'door' || object.type === 'window' || object.type === 'column' || object.type === 'rectangle' || object.type === 'room') {
      const origin = toScreen({ x: object.x ?? 0, y: object.y ?? 0 }, viewport);
      const w = (object.width ?? 0) * viewport.zoom;
      const h = (object.height ?? 0) * viewport.zoom;
      ctx.beginPath();
      if (object.type === 'door') {
        ctx.moveTo(origin.x, origin.y + h);
        ctx.lineTo(origin.x, origin.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(origin.x, origin.y, Math.max(w, h), 0, Math.PI / 2);
        ctx.strokeStyle = selected ? '#f0a029' : '#fbbf24';
        ctx.stroke();
      } else if (object.type === 'window') {
        ctx.rect(origin.x, origin.y, w, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y + h / 2);
        ctx.lineTo(origin.x + w, origin.y + h / 2);
        ctx.stroke();
      } else {
        ctx.rect(origin.x, origin.y, w, h);
        if (object.type === 'room' || object.type === 'rectangle') {
          ctx.fillStyle = `${color}18`;
          ctx.fill();
        }
        ctx.stroke();
      }

      if (object.label && (object.type === 'room' || object.type === 'column')) {
        ctx.fillStyle = '#dbe1e8';
        ctx.font = '11px ui-sans-serif, system-ui';
        const area = areaInSquareMetres(roomArea(object), geometry.units);
        ctx.fillText(
          object.type === 'room' ? `${object.label} · ${area.toFixed(1)} m²` : object.label,
          origin.x + 6,
          origin.y + 16,
        );
      }
    }

    if (selected) {
      const box = objectBounds(object);
      const topLeft = toScreen({ x: box.x, y: box.y }, viewport);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#f0a029';
      ctx.lineWidth = 1;
      ctx.strokeRect(topLeft.x - 3, topLeft.y - 3, box.width * viewport.zoom + 6, box.height * viewport.zoom + 6);
      ctx.setLineDash([]);
    }
  });

  ctx.restore();
}

export function snap(value: number, gridSize: number, enabled: boolean): number {
  return enabled ? Math.round(value / gridSize) * gridSize : Math.round(value);
}

export function makeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `obj-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

import type { GeometryObject, Geometry, GeometryLayer, Point } from '../cad/geometry-core';
import { boundsOf, circleRadius, ellipseRadii, polygonArea, objectLengthMm } from '../cad/geometry-core';
import { ELEMENT_COLORS, elementColor } from '../cad/drawing-style';

export interface CanvasView {
  zoom: number;
  pan: Point;
}

export interface RenderOptions {
  geometry: Pick<Geometry, 'objects' | 'layers'>;
  view: CanvasView;
  width: number;
  height: number;
  gridMm: number;
  showGrid: boolean;
  selection: ReadonlySet<string>;
  hoverId?: string | null;
  preview?: readonly GeometryObject[];
  marquee?: { a: Point; b: Point; crossing: boolean } | null;
  snap?: { point: Point; label: string; mark: string } | null;
  cursor?: Point | null;
  showLayerColors?: boolean;
  /** Element id → status colour for structural review highlighting. */
  structuralHighlights?: ReadonlyMap<string, string>;
}

const DASH: Record<string, number[]> = {
  solid: [],
  dashed: [9, 6],
  dot: [1.5, 6],
  'dash-dot': [12, 5, 2, 5],
  'dash-dot-dot': [12, 4, 2, 4, 2, 4],
  center: [18, 5, 4, 5],
  hidden: [6, 5],
};

const BACKGROUND = '#0d1116';
const GRID_MINOR = 'rgba(120,138,158,0.10)';
const GRID_MAJOR = 'rgba(126,146,168,0.20)';
const ACCENT = '#5AA9F7';
const ACCENT_WARM = '#F3B24A';

function toScreen(point: Point, view: CanvasView): Point {
  return { x: point.x * view.zoom + view.pan.x, y: point.y * view.zoom + view.pan.y };
}

function strokeMm(mm: number, zoom: number, min = 0.9): number {
  return Math.max(min, Math.min(90, mm * zoom));
}

function layerMap(layers: readonly GeometryLayer[]): Map<string, GeometryLayer> {
  return new Map(layers.map((layer) => [layer.id, layer]));
}

function styleFor(object: GeometryObject, layer: GeometryLayer | undefined, zoom: number): {
  color: string;
  width: number;
  opacity: number;
} {
  return {
    color: elementColor(object, layer?.color ?? ELEMENT_COLORS.linework),
    width: strokeMm(object.strokeWidth ?? 120, zoom),
    opacity: object.opacity ?? (layer ? 1 - layer.transparency : 1),
  };
}

function withAlpha(color: string, alpha: number): string {
  const hex = color.match(/^#([0-9a-f]{6})$/i);
  if (!hex) return color;
  const value = parseInt(hex[1], 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

/** Offset a centreline into a closed wall band, mitring at each vertex. */
function wallBand(points: readonly Point[], thicknessMm: number): Point[] | null {
  if (points.length < 2) return null;
  const half = Math.max(20, thicknessMm) / 2;
  const left: Point[] = [];
  const right: Point[] = [];
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const prev = points[Math.max(0, index - 1)];
    const next = points[Math.min(points.length - 1, index + 1)];
    const normals = [prev, next]
      .filter((candidate) => candidate !== current)
      .map((candidate) => {
        const dx = candidate.x - current.x;
        const dy = candidate.y - current.y;
        const length = Math.hypot(dx, dy) || 1;
        return { x: -dy / length, y: dx / length };
      });
    let normal = normals[0];
    if (normals.length === 2) {
      const sum = { x: normals[0].x + normals[1].x, y: normals[0].y + normals[1].y };
      const length = Math.hypot(sum.x, sum.y);
      if (length > 0.01) normal = { x: sum.x / length, y: sum.y / length };
    }
    const cosHalf = Math.max(0.4, normal.x * normals[0].x + normal.y * normals[0].y);
    const distance = half / cosHalf;
    left.push({ x: current.x + normal.x * distance, y: current.y + normal.y * distance });
    right.push({ x: current.x - normal.x * distance, y: current.y - normal.y * distance });
  }
  return [...left, ...right.reverse()];
}

function applyStroke(
  ctx: CanvasRenderingContext2D,
  object: GeometryObject,
  layer: GeometryLayer | undefined,
  zoom: number,
): void {
  const style = styleFor(object, layer, zoom);
  ctx.strokeStyle = style.color;
  ctx.globalAlpha = Math.max(0.08, Math.min(1, style.opacity));
  ctx.lineWidth = style.width;
  ctx.lineCap = object.lineCap ?? 'round';
  ctx.lineJoin = object.lineJoin ?? 'round';
  ctx.setLineDash(DASH[object.lineType ?? layer?.lineType ?? 'solid'] ?? []);
}

function drawGrid(ctx: CanvasRenderingContext2D, options: RenderOptions): void {
  const { view, width, height, gridMm } = options;
  const step = gridMm * view.zoom;
  if (step < 4) return;
  const origin = toScreen({ x: 0, y: 0 }, view);

  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  const drawLines = (spacing: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    const startX = ((origin.x % spacing) + spacing) % spacing;
    const startY = ((origin.y % spacing) + spacing) % spacing;
    for (let x = startX; x <= width; x += spacing) {
      ctx.moveTo(Math.round(x) + 0.5, 0);
      ctx.lineTo(Math.round(x) + 0.5, height);
    }
    for (let y = startY; y <= height; y += spacing) {
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(width, Math.round(y) + 0.5);
    }
    ctx.stroke();
  };
  drawLines(step, GRID_MINOR);
  if (step * 5 > 30) drawLines(step * 5, GRID_MAJOR);

  // Plan axes through the world origin.
  ctx.strokeStyle = 'rgba(90,169,247,0.35)';
  ctx.beginPath();
  ctx.moveTo(0, origin.y);
  ctx.lineTo(width, origin.y);
  ctx.moveTo(origin.x, 0);
  ctx.lineTo(origin.x, height);
  ctx.stroke();
}

function arrow(ctx: CanvasRenderingContext2D, at: Point, angle: number, size: number): void {
  ctx.beginPath();
  ctx.moveTo(at.x, at.y);
  ctx.lineTo(at.x - Math.cos(angle - 0.32) * size, at.y - Math.sin(angle - 0.32) * size);
  ctx.lineTo(at.x - Math.cos(angle + 0.32) * size, at.y - Math.sin(angle + 0.32) * size);
  ctx.closePath();
  ctx.fill();
}

function drawLinearDimension(
  ctx: CanvasRenderingContext2D,
  object: GeometryObject,
  layer: GeometryLayer | undefined,
  view: CanvasView,
): void {
  const points = object.points ?? [];
  if (points.length < 2) return;
  const [a, b] = points;
  const horizontal = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
  const offsetMm = Number(object.props?.offsetMm ?? 420);
  const offset = offsetMm * view.zoom;
  const sa = toScreen(a, view);
  const sb = toScreen(b, view);
  const dimA = horizontal ? { x: sa.x, y: sa.y + offset } : { x: sa.x + offset, y: sa.y };
  const dimB = horizontal ? { x: sb.x, y: sb.y + offset } : { x: sb.x + offset, y: sb.y };

  applyStroke(ctx, object, layer, view.zoom);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(sa.x, sa.y);
  ctx.lineTo(dimA.x, dimA.y);
  ctx.moveTo(sb.x, sb.y);
  ctx.lineTo(dimB.x, dimB.y);
  ctx.moveTo(dimA.x, dimA.y);
  ctx.lineTo(dimB.x, dimB.y);
  ctx.stroke();

  const angle = Math.atan2(dimB.y - dimA.y, dimB.x - dimA.x);
  ctx.fillStyle = ctx.strokeStyle as string;
  arrow(ctx, dimA, angle, 7);
  arrow(ctx, dimB, angle + Math.PI, 7);

  const label = object.label ?? '';
  if (label) {
    const mid = { x: (dimA.x + dimB.x) / 2, y: (dimA.y + dimB.y) / 2 };
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    const textWidth = ctx.measureText(label).width;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(mid.x - textWidth / 2 - 3, mid.y - 8, textWidth + 6, 15);
    ctx.fillStyle = ACCENT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, mid.x, mid.y);
    ctx.restore();
  }
}

function drawRoom(
  ctx: CanvasRenderingContext2D,
  object: GeometryObject,
  layer: GeometryLayer | undefined,
  view: CanvasView,
): void {
  let points = object.points ?? [];
  if (points.length < 3) {
    const x = Number(object.x ?? 0);
    const y = Number(object.y ?? 0);
    const width = Number(object.width ?? 0);
    const height = Number(object.height ?? 0);
    if (!(width > 0 && height > 0)) return;
    points = [
      { x, y },
      { x: x + width, y },
      { x: x + width, y: y + height },
      { x, y: y + height },
    ];
  }
  const screen = points.map((point) => toScreen(point, view));
  ctx.beginPath();
  screen.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)));
  ctx.closePath();
  const style = styleFor(object, layer, view.zoom);
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = style.color;
  ctx.fill();
  applyStroke(ctx, object, layer, view.zoom);
  ctx.stroke();

  const area = polygonArea(points) / 1_000_000;
  const centre = {
    x: screen.reduce((total, point) => total + point.x, 0) / screen.length,
    y: screen.reduce((total, point) => total + point.y, 0) / screen.length,
  };
  const box = boundsOf(object);
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = '#dbe6f2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 11px ui-sans-serif, system-ui';
  ctx.fillText(String(object.props?.name ?? object.label ?? 'Room'), centre.x, centre.y - 14);
  ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#8FA6BF';
  ctx.fillText(`${area.toFixed(2)} m²`, centre.x, centre.y);
  if (box.width > 200 && box.height > 200) {
    ctx.fillStyle = '#6E8298';
    ctx.fillText(
      `${(box.width / 1000).toFixed(2)} × ${(box.height / 1000).toFixed(2)} m`,
      centre.x,
      centre.y + 13,
    );
  }
}

function drawHatch(
  ctx: CanvasRenderingContext2D,
  object: GeometryObject,
  layer: GeometryLayer | undefined,
  view: CanvasView,
): void {
  const bounds = boundsOf(object);
  const topLeft = toScreen({ x: bounds.x, y: bounds.y }, view);
  const bottomRight = toScreen({ x: bounds.x + bounds.width, y: bounds.y + bounds.height }, view);
  ctx.save();
  applyStroke(ctx, object, layer, view.zoom);
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1;
  ctx.beginPath();
  const size = 12;
  for (let x = topLeft.x - (bottomRight.y - topLeft.y); x < bottomRight.x; x += size) {
    ctx.moveTo(x, bottomRight.y);
    ctx.lineTo(x + (bottomRight.y - topLeft.y), topLeft.y);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(topLeft.x, topLeft.y, bottomRight.x - topLeft.x, bottomRight.y - topLeft.y);
  ctx.clip();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawPath(
  ctx: CanvasRenderingContext2D,
  object: GeometryObject,
  layer: GeometryLayer | undefined,
  view: CanvasView,
): void {
  const points = object.points ?? [];
  if (points.length < 2) return;
  const screen = points.map((point) => toScreen(point, view));
  applyStroke(ctx, object, layer, view.zoom);
  ctx.beginPath();
  if (object.type === 'spline') {
    ctx.moveTo(screen[0].x, screen[0].y);
    for (let index = 1; index < screen.length - 1; index += 1) {
      const mid = { x: (screen[index].x + screen[index + 1].x) / 2, y: (screen[index].y + screen[index + 1].y) / 2 };
      ctx.quadraticCurveTo(screen[index].x, screen[index].y, mid.x, mid.y);
    }
    ctx.lineTo(screen[screen.length - 1].x, screen[screen.length - 1].y);
  } else if (object.type === 'arc' && points.length >= 3) {
    const centre = toScreen(points[0], view);
    const radius = Math.hypot(screen[1].x - centre.x, screen[1].y - centre.y);
    const start = Math.atan2(screen[1].y - centre.y, screen[1].x - centre.x);
    const end = Math.atan2(screen[2].y - centre.y, screen[2].x - centre.x);
    const through = Number(object.props?.throughMid);
    let sweep = end - start;
    if (Number.isFinite(through)) {
      const throughRad = (through * Math.PI) / 180;
      const midRelative = ((throughRad - start + Math.PI * 2) % (Math.PI * 2));
      if (midRelative > ((sweep + Math.PI * 2) % (Math.PI * 2))) sweep = sweep > 0 ? sweep - Math.PI * 2 : sweep;
    }
    ctx.arc(centre.x, centre.y, Math.max(1, radius), start, start + sweep, sweep < 0);
  } else {
    screen.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)));
    if (object.type === 'polygon' || object.type === 'slab' || object.type === 'hatch') ctx.closePath();
  }
  if (object.type === 'slab' || object.type === 'polygon' || object.type === 'hatch') {
    const style = styleFor(object, layer, view.zoom);
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = style.color;
    ctx.fill();
    applyStroke(ctx, object, layer, view.zoom);
  }
  ctx.stroke();
}

function drawBoxShape(
  ctx: CanvasRenderingContext2D,
  object: GeometryObject,
  layer: GeometryLayer | undefined,
  view: CanvasView,
): void {
  const bounds = boundsOf(object);
  const topLeft = toScreen({ x: bounds.x, y: bounds.y }, view);
  const width = Math.max(1, bounds.width * view.zoom);
  const height = Math.max(1, bounds.height * view.zoom);
  const style = styleFor(object, layer, view.zoom);
  ctx.save();
  applyStroke(ctx, object, layer, view.zoom);
  ctx.setLineDash([]);

  if (object.type === 'stair') {
    const treads = Math.max(3, Math.min(36, Math.round((object.props?.risers as number) ?? 16)));
    ctx.fillStyle = withAlpha(style.color, 0.14);
    ctx.fillRect(topLeft.x, topLeft.y, width, height);
    ctx.lineWidth = 1.4;
    ctx.strokeRect(topLeft.x, topLeft.y, width, height);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    const runIsHorizontal = width >= height;
    for (let index = 1; index < treads; index += 1) {
      if (runIsHorizontal) {
        const x = topLeft.x + (width / treads) * index;
        ctx.moveTo(x, topLeft.y);
        ctx.lineTo(x, topLeft.y + height);
      } else {
        const y = topLeft.y + (height / treads) * index;
        ctx.moveTo(topLeft.x, y);
        ctx.lineTo(topLeft.x + width, y);
      }
    }
    ctx.stroke();
    // Direction arrow and UP label — a staircase must read immediately.
    ctx.strokeStyle = style.color;
    ctx.fillStyle = style.color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (runIsHorizontal) {
      const y = topLeft.y + height * 0.62;
      ctx.moveTo(topLeft.x + width * 0.16, y);
      ctx.lineTo(topLeft.x + width * 0.84, y);
      ctx.stroke();
      arrow(ctx, { x: topLeft.x + width * 0.86, y }, 0, 6);
      ctx.font = '600 9px ui-sans-serif, system-ui';
      ctx.fillText('UP', topLeft.x + width * 0.16, y - 6);
    } else {
      const x = topLeft.x + width * 0.62;
      ctx.moveTo(x, topLeft.y + height * 0.84);
      ctx.lineTo(x, topLeft.y + height * 0.16);
      ctx.stroke();
      arrow(ctx, { x, y: topLeft.y + height * 0.14 }, -Math.PI / 2, 6);
      ctx.font = '600 9px ui-sans-serif, system-ui';
      ctx.fillText('UP', x + 5, topLeft.y + height * 0.82);
    }
    if (width > 54) {
      ctx.font = '9px ui-monospace, monospace';
      ctx.fillStyle = '#9DB0C6';
      ctx.fillText(`${treads} risers`, topLeft.x + 4, topLeft.y + height - 5);
    }
    ctx.restore();
    return;
  }

  if (object.type === 'column') {
    ctx.fillStyle = withAlpha(style.color, 0.34);
    ctx.fillRect(topLeft.x, topLeft.y, width, height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(topLeft.x, topLeft.y, width, height);
    ctx.clip();
    ctx.strokeStyle = withAlpha(style.color, 0.5);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let offset = -height; offset < width; offset += 9) {
      ctx.moveTo(topLeft.x + offset, topLeft.y + height);
      ctx.lineTo(topLeft.x + offset + height, topLeft.y);
    }
    ctx.stroke();
    ctx.restore();
    applyStroke(ctx, object, layer, view.zoom);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(topLeft.x, topLeft.y, width, height);
    ctx.fillStyle = '#E9D9A8';
    ctx.font = '600 9px ui-sans-serif, system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (width > 18 && height > 16) ctx.fillText('C', topLeft.x + width / 2, topLeft.y + height / 2);
    ctx.restore();
    return;
  }

  ctx.fillStyle = withAlpha(style.color, 0.12);
  ctx.fillRect(topLeft.x, topLeft.y, width, height);
  ctx.strokeRect(topLeft.x, topLeft.y, width, height);
  if (width > 40 && height > 24) {
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(topLeft.x + 4, topLeft.y + 4);
    ctx.lineTo(topLeft.x + width - 4, topLeft.y + height - 4);
    ctx.moveTo(topLeft.x + width - 4, topLeft.y + 4);
    ctx.lineTo(topLeft.x + 4, topLeft.y + height - 4);
    ctx.stroke();
  }
  ctx.restore();
  void layer;
}

function drawCircleShape(
  ctx: CanvasRenderingContext2D,
  object: GeometryObject,
  layer: GeometryLayer | undefined,
  view: CanvasView,
): void {
  const points = object.points ?? [];
  const centre = toScreen(points[0] ?? { x: 0, y: 0 }, view);
  applyStroke(ctx, object, layer, view.zoom);
  ctx.beginPath();
  if (object.type === 'circle') {
    const radius = (circleRadius(object) || 1) * view.zoom;
    ctx.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
  } else {
    const { rx, ry } = ellipseRadii(object);
    ctx.ellipse(centre.x, centre.y, Math.max(1, rx * view.zoom), Math.max(1, ry * view.zoom), 0, 0, Math.PI * 2);
  }
  ctx.stroke();
}

function drawWall(
  ctx: CanvasRenderingContext2D,
  object: GeometryObject,
  layer: GeometryLayer | undefined,
  view: CanvasView,
): void {
  const points = object.points ?? [];
  if (points.length < 2) return;
  const props = object.props ?? {};
  const thickness = Math.max(40, Number(props.thicknessMm ?? object.strokeWidth ?? 200));
  const band = wallBand(points, thickness);
  const style = styleFor(object, layer, view.zoom);
  const wallType = String(props.wallType ?? 'partition').toLowerCase();
  const external = wallType.includes('external');
  const structural = wallType.includes('structural');
  const existing = wallType.includes('existing');

  applyStroke(ctx, object, layer, view.zoom);
  ctx.setLineDash(existing ? [7, 4] : []);
  if (band) {
    const screen = band.map((point) => toScreen(point, view));
    ctx.beginPath();
    screen.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)));
    ctx.closePath();
    ctx.globalAlpha = structural ? 0.3 : external ? 0.28 : 0.2;
    ctx.fillStyle = style.color;
    ctx.fill();
    applyStroke(ctx, object, layer, view.zoom);
    ctx.globalAlpha = 1;
    ctx.lineWidth = external || structural ? 1.8 : 1.25;
    ctx.stroke();
  }

  // Light centreline keeps thin walls readable at overview zoom.
  const screenLine = points.map((point) => toScreen(point, view));
  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.strokeStyle = style.color;
  ctx.lineWidth = 0.8;
  ctx.setLineDash([12, 6]);
  ctx.beginPath();
  screenLine.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)));
  ctx.stroke();
  ctx.restore();

  const mid = screenLine[Math.floor(screenLine.length / 2)];
  if (view.zoom > 0.035) {
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = structural ? '#E9C68A' : '#9FB4CC';
    ctx.font = '9px ui-monospace, monospace';
    ctx.fillText(`${Math.round(thickness)} mm`, mid.x + 5, mid.y - 5);
    if (external) {
      ctx.globalAlpha = 0.5;
      ctx.fillText(`EXT · ${(objectLengthMm(object) / 1000).toFixed(2)} m`, mid.x + 5, mid.y + 8);
    }
    ctx.restore();
  }
}

function drawOpening(
  ctx: CanvasRenderingContext2D,
  object: GeometryObject,
  layer: GeometryLayer | undefined,
  view: CanvasView,
  allObjects: GeometryObject[] = [],
): void {
  const props = object.props ?? {};
  let points = object.points ?? [];
  if (points.length < 2) {
    // Library and register openings store an anchor plus a host wall, not a
    // polyline. Derive the opening segment from the wall direction so doors
    // and windows are drawn as real gaps instead of disappearing.
    const hostId = String(props.hostWallId ?? '');
    const host = allObjects.find((entry) => entry.id === hostId && entry.type === 'wall');
    const halfWidth = Math.max(150, Number(props.widthMm ?? object.width ?? 900)) / 2;
    const anchor = { x: Number(object.x ?? 0), y: Number(object.y ?? 0) };
    let ux = 1;
    let uy = 0;
    if (host?.points && host.points.length >= 2) {
      const start = host.points[0];
      const end = host.points[host.points.length - 1];
      const length = Math.hypot(end.x - start.x, end.y - start.y) || 1;
      ux = (end.x - start.x) / length;
      uy = (end.y - start.y) / length;
      if (object.x === undefined || object.y === undefined) {
        const position = Number(props.positionMm ?? 0);
        anchor.x = start.x + ux * position;
        anchor.y = start.y + uy * position;
      }
    } else {
      const rawRotation = Number(object.rotation ?? 0);
      const radians = Math.abs(rawRotation) > Math.PI * 2 ? (rawRotation * Math.PI) / 180 : rawRotation;
      ux = Math.cos(radians);
      uy = Math.sin(radians);
    }
    points = [
      { x: anchor.x - ux * halfWidth, y: anchor.y - uy * halfWidth },
      { x: anchor.x + ux * halfWidth, y: anchor.y + uy * halfWidth },
    ];
  }
  const a = toScreen(points[0], view);
  const b = toScreen(points[1], view);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const widthMm = Math.max(300, Number(props.widthMm ?? object.width ?? Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y)));
  const width = Math.max(10, widthMm * view.zoom);
  const thickness = Math.max(60, Number(props.thicknessMm ?? 200));
  const thicknessPx = Math.max(4, thickness * view.zoom);
  const style = styleFor(object, layer, view.zoom);
  const door = object.type === 'door';

  ctx.save();
  // Cut the wall band so the opening is a genuine gap, not a symbol on a wall.
  ctx.translate(mid.x, mid.y);
  ctx.rotate(angle);
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(-width / 2 - 0.5, -thicknessPx / 2 - 1, width + 1, thicknessPx + 2);
  ctx.strokeStyle = style.color;
  ctx.fillStyle = style.color;
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  ctx.lineWidth = 1.3;

  if (door) {
    const kind = String(props.doorType ?? props.kind ?? 'single-door');
    // Jambs always read as a frame, whatever the leaf operation.
    ctx.beginPath();
    ctx.moveTo(-width / 2, -thicknessPx / 2 - 3);
    ctx.lineTo(-width / 2, thicknessPx / 2 + 3);
    ctx.moveTo(width / 2, -thicknessPx / 2 - 3);
    ctx.lineTo(width / 2, thicknessPx / 2 + 3);
    ctx.stroke();

    const sliding = kind.includes('slide');
    const double = kind.includes('double') || Number(props.leaves) === 2;
    const swing = String(props.hand ?? '').toLowerCase() === 'right' || Number(props.swing) === 1 ? 1 : -1;

    if (sliding) {
      const leafY = thicknessPx / 2 + 4;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-width / 2, leafY);
      ctx.lineTo(width / 2, leafY);
      ctx.stroke();
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-width * 0.18, leafY + 4);
      ctx.lineTo(width * 0.18, leafY + 4);
      ctx.stroke();
      arrow(ctx, { x: width * 0.22, y: leafY + 4 }, 0, 4);
    } else if (double) {
      const leaf = width / 2;
      for (const side of [-1, 1]) {
        const hinge = { x: side * (width / 2), y: 0 };
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hinge.x, 0);
        ctx.lineTo(hinge.x, swing * leaf);
        ctx.stroke();
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 1;
        const start = side === 1 ? Math.PI : 0;
        const end = side === 1 ? Math.PI - swing * (Math.PI / 2) : swing * (Math.PI / 2);
        ctx.beginPath();
        ctx.arc(hinge.x, 0, leaf, start, end, end < start);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    } else {
      const hinge = { x: -width / 2, y: 0 };
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(hinge.x, hinge.y);
      ctx.lineTo(hinge.x, swing * width);
      ctx.stroke();
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(hinge.x, hinge.y, width, 0, swing * (Math.PI / 2), swing < 0);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(hinge.x, swing * width * 0.92, Math.max(1.6, width * 0.035), 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Window: outer frame, inner rebate and a dashed glazing line.
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-width / 2, -thicknessPx / 2, width, thicknessPx);
    const inset = Math.min(3.5, Math.max(1.2, width * 0.035));
    ctx.lineWidth = 0.9;
    ctx.strokeRect(-width / 2 + inset, -thicknessPx / 2 + inset, width - inset * 2, Math.max(1, thicknessPx - inset * 2));
    ctx.globalAlpha = 0.85;
    ctx.setLineDash([6, 3]);
    ctx.beginPath();
    ctx.moveTo(-width / 2 + inset, 0);
    ctx.lineTo(width / 2 - inset, 0);
    ctx.stroke();
    ctx.setLineDash([]);
    if (width > 70) {
      const panels = Math.max(2, Math.min(4, Number(props.panels) || 2));
      ctx.beginPath();
      for (let panel = 1; panel < panels; panel += 1) {
        const x = -width / 2 + (width / panels) * panel;
        ctx.moveTo(x, -thicknessPx / 2 + inset);
        ctx.lineTo(x, thicknessPx / 2 - inset);
      }
      ctx.stroke();
    }
  }
  ctx.restore();

  // Labels stay horizontal, outside the rotated opening frame.
  if (width > 42) {
    const label = object.label && !['D', 'W'].includes(object.label)
      ? object.label
      : `${door ? 'D' : 'W'} ${Math.round(widthMm)}`;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = style.color;
    ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, mid.x, mid.y - Math.max(9, thicknessPx / 2 + 7));
    ctx.restore();
  }
}

function drawText(
  ctx: CanvasRenderingContext2D,
  object: GeometryObject,
  layer: GeometryLayer | undefined,
  view: CanvasView,
): void {
  const at = toScreen({ x: object.x ?? 0, y: object.y ?? 0 }, view);
  const style = styleFor(object, layer, view.zoom);
  const size = Math.max(9, Math.min(32, Number(object.props?.textSizeMm ?? 320) * view.zoom));
  ctx.globalAlpha = 1;
  ctx.fillStyle = style.color;
  ctx.font = `${object.type === 'note' ? '500' : '600'} ${size}px ui-sans-serif, system-ui`;
  ctx.textBaseline = 'alphabetic';
  const label = object.label ?? '';
  if (object.type === 'note') {
    const padding = 5;
    const metrics = ctx.measureText(label);
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = ACCENT_WARM;
    ctx.fillRect(at.x - padding, at.y - size - padding, metrics.width + padding * 2, size + padding * 2);
    ctx.restore();
  }
  ctx.fillText(label, at.x, at.y);
}

function drawObject(
  ctx: CanvasRenderingContext2D,
  object: GeometryObject,
  layer: GeometryLayer | undefined,
  view: CanvasView,
  allObjects: GeometryObject[] = [],
): void {
  switch (object.type) {
    case 'wall':
      drawWall(ctx, object, layer, view);
      return;
    case 'door':
    case 'window':
      drawOpening(ctx, object, layer, view, allObjects);
      return;
    case 'room':
      drawRoom(ctx, object, layer, view);
      return;
    case 'hatch':
      drawHatch(ctx, object, layer, view);
      return;
    case 'text':
    case 'note':
      drawText(ctx, object, layer, view);
      return;
    case 'linear-dimension':
    case 'aligned-dimension':
    case 'measurement':
      drawLinearDimension(ctx, object, layer, view);
      return;
    case 'radial-dimension':
    case 'diameter-dimension': {
      const points = object.points ?? [];
      if (points.length < 2) return;
      const a = toScreen(points[0], view);
      const b = toScreen(points[1], view);
      applyStroke(ctx, object, layer, view.zoom);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle as string;
      arrow(ctx, b, Math.atan2(b.y - a.y, b.x - a.x), 7);
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillText(object.label ?? '', (a.x + b.x) / 2 + 4, (a.y + b.y) / 2 - 4);
      return;
    }
    case 'angular-dimension': {
      const points = object.points ?? [];
      if (points.length < 3) return;
      const centre = toScreen(points[0], view);
      const a = toScreen(points[1], view);
      const b = toScreen(points[2], view);
      applyStroke(ctx, object, layer, view.zoom);
      ctx.lineWidth = 1;
      const radius = Math.min(Math.hypot(a.x - centre.x, a.y - centre.y), Math.hypot(b.x - centre.x, b.y - centre.y));
      const start = Math.atan2(a.y - centre.y, a.x - centre.x);
      const end = Math.atan2(b.y - centre.y, b.x - centre.x);
      ctx.beginPath();
      ctx.arc(centre.x, centre.y, Math.max(12, radius * 0.6), start, end);
      ctx.stroke();
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillStyle = ctx.strokeStyle as string;
      ctx.fillText(object.label ?? '', centre.x + 8, centre.y - 8);
      return;
    }
    case 'rectangle':
    case 'column':
    case 'stair':
      drawBoxShape(ctx, object, layer, view);
      return;
    case 'circle':
    case 'ellipse':
      drawCircleShape(ctx, object, layer, view);
      return;
    case 'beam': {
      const points = object.points ?? [];
      if (points.length < 2) return;
      const props = object.props ?? {};
      const widthMm = Math.max(80, Number(props.widthMm ?? object.strokeWidth ?? 250));
      const band = wallBand(points, widthMm);
      const style = styleFor(object, layer, view.zoom);
      if (!band) return;
      const screen = band.map((point) => toScreen(point, view));
      ctx.beginPath();
      screen.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)));
      ctx.closePath();
      ctx.fillStyle = withAlpha(style.color, 0.28);
      ctx.fill();
      applyStroke(ctx, object, layer, view.zoom);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // Centroid line distinguishes a beam from a wall or slab edge.
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.setLineDash([10, 5]);
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      points.forEach((point, index) => {
        const screenPoint = toScreen(point, view);
        if (index) ctx.lineTo(screenPoint.x, screenPoint.y);
        else ctx.moveTo(screenPoint.x, screenPoint.y);
      });
      ctx.stroke();
      ctx.restore();
      const mid = toScreen(points[Math.floor(points.length / 2)], view);
      if (view.zoom > 0.04) {
        ctx.save();
        ctx.fillStyle = style.color;
        ctx.globalAlpha = 0.85;
        ctx.font = '9px ui-monospace, monospace';
        ctx.fillText(`B ${Math.round(widthMm)}×${Math.round(Number(props.depthMm ?? 450))}`, mid.x + 5, mid.y - 6);
        ctx.restore();
      }
      return;
    }
    default:
      drawPath(ctx, object, layer, view);
  }
}

function drawSelection(
  ctx: CanvasRenderingContext2D,
  object: GeometryObject,
  view: CanvasView,
): void {
  const bounds = boundsOf(object);
  const topLeft = toScreen({ x: bounds.x, y: bounds.y }, view);
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = 0.9;
  ctx.strokeRect(topLeft.x, topLeft.y, bounds.width * view.zoom, bounds.height * view.zoom);
  ctx.setLineDash([]);
  ctx.fillStyle = ACCENT;
  const grips: Point[] = object.points?.length
    ? object.points
    : [
        { x: bounds.x, y: bounds.y },
        { x: bounds.x + bounds.width, y: bounds.y },
        { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
        { x: bounds.x, y: bounds.y + bounds.height },
      ];
  grips.forEach((grip) => {
    const screen = toScreen(grip, view);
    ctx.fillRect(screen.x - 3, screen.y - 3, 6, 6);
  });
  ctx.restore();
}

/** Renders the native CAD model. Pure canvas drawing, no React dependencies. */
export function renderCanvas(ctx: CanvasRenderingContext2D, options: RenderOptions): void {
  const { view, width, height, geometry } = options;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, width, height);
  if (options.showGrid) drawGrid(ctx, options);

  const layers = layerMap(geometry.layers);
  const hidden = new Set(geometry.layers.filter((layer) => !layer.visible).map((layer) => layer.id));
  const ordered = [...geometry.objects].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  for (const object of ordered) {
    if (object.layerId && hidden.has(object.layerId)) continue;
    ctx.save();
    drawObject(ctx, object, object.layerId ? layers.get(object.layerId) : undefined, view, geometry.objects);
    ctx.restore();
  }

  if (options.preview?.length) {
    for (const object of options.preview) {
      ctx.save();
      ctx.globalAlpha = 0.7;
      drawObject(ctx, { ...object, lineType: 'dashed' }, object.layerId ? layers.get(object.layerId) : undefined, view, geometry.objects);
      ctx.restore();
    }
  }

  if (options.structuralHighlights?.size) {
    options.structuralHighlights.forEach((color, id) => {
      const object = geometry.objects.find((entry) => entry.id === id);
      if (!object) return;
      const bounds = boundsOf(object);
      const topLeft = toScreen({ x: bounds.x, y: bounds.y }, view);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(topLeft.x - 2, topLeft.y - 2, bounds.width * view.zoom + 4, bounds.height * view.zoom + 4);
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(topLeft.x - 2, topLeft.y - 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  if (options.hoverId) {
    const hovered = geometry.objects.find((object) => object.id === options.hoverId);
    if (hovered) {
      const bounds = boundsOf(hovered);
      const topLeft = toScreen({ x: bounds.x, y: bounds.y }, view);
      ctx.save();
      ctx.strokeStyle = 'rgba(90,169,247,0.55)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(topLeft.x, topLeft.y, bounds.width * view.zoom, bounds.height * view.zoom);
      ctx.restore();
    }
  }

  options.selection.forEach((id) => {
    const object = geometry.objects.find((entry) => entry.id === id);
    if (object) drawSelection(ctx, object, view);
  });

  if (options.marquee) {
    const { a, b, crossing } = options.marquee;
    const sa = toScreen(a, view);
    const sb = toScreen(b, view);
    const x = Math.min(sa.x, sb.x);
    const y = Math.min(sa.y, sb.y);
    const w = Math.abs(sb.x - sa.x);
    const h = Math.abs(sb.y - sa.y);
    ctx.save();
    ctx.fillStyle = crossing ? 'rgba(243,178,74,0.12)' : 'rgba(90,169,247,0.12)';
    ctx.strokeStyle = crossing ? ACCENT_WARM : ACCENT;
    ctx.setLineDash(crossing ? [6, 4] : []);
    ctx.lineWidth = 1.2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  if (options.snap) {
    const point = toScreen(options.snap.point, view);
    ctx.save();
    ctx.strokeStyle = '#52E0A4';
    ctx.fillStyle = '#52E0A4';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(point.x - 6, point.y - 6, 12, 12);
    ctx.font = '600 10px ui-sans-serif, system-ui';
    ctx.fillStyle = '#0b0f13';
    const text = options.snap.label;
    const metrics = ctx.measureText(text);
    ctx.fillStyle = '#52E0A4';
    ctx.fillRect(point.x + 10, point.y - 18, metrics.width + 8, 15);
    ctx.fillStyle = '#08221a';
    ctx.fillText(text, point.x + 14, point.y - 11);
    ctx.restore();
  }

  if (options.cursor) {
    const point = toScreen(options.cursor, view);
    ctx.save();
    ctx.strokeStyle = 'rgba(219,230,242,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(point.x - 9, point.y);
    ctx.lineTo(point.x + 9, point.y);
    ctx.moveTo(point.x, point.y - 9);
    ctx.lineTo(point.x, point.y + 9);
    ctx.stroke();
    ctx.restore();
  }
}

/** Convert a screen position to plan millimetres. */
export function screenToPlan(point: Point, view: CanvasView): Point {
  return { x: (point.x - view.pan.x) / view.zoom, y: (point.y - view.pan.y) / view.zoom };
}

/** Convert plan millimetres to a screen position. */
export function planToScreen(point: Point, view: CanvasView): Point {
  return toScreen(point, view);
}

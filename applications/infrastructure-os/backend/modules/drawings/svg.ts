export interface GeometryObject {
  id: string;
  type: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  points?: { x: number; y: number }[];
  label?: string;
  layerId?: string;
  color?: string;
  strokeWidth?: number;
  props?: Record<string, unknown>;
}

export interface GeometryLayer {
  id: string;
  name: string;
  color?: string;
  visible?: boolean;
  locked?: boolean;
  lineWeight?: number;
  lineType?: string;
  transparency?: number;
  discipline?: string;
  sortOrder?: number;
  isDefault?: boolean;
}

export interface DrawingGeometry {
  objects?: GeometryObject[];
  layers?: GeometryLayer[];
  units?: string;
}

function num(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function esc(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Server-side SVG export of the native geometry model (not a screenshot). */
export function drawingToSvg(
  geometry: DrawingGeometry,
  meta: { title: string; number: string; scale: string; units: string },
): string {
  const objects = geometry.objects ?? [];
  const layers = geometry.layers ?? [];
  const hidden = new Set(layers.filter((layer) => layer.visible === false).map((layer) => layer.id));
  const xs: number[] = [];
  const ys: number[] = [];

  const track = (x: number, y: number) => {
    xs.push(x);
    ys.push(y);
  };

  objects.forEach((object) => {
    if (object.layerId && hidden.has(object.layerId)) return;
    (object.points ?? []).forEach((point) => track(point.x, point.y));
    if (object.x !== undefined && object.y !== undefined) {
      track(object.x, object.y);
      track(object.x + num(object.width), object.y + num(object.height));
    }
  });

  const pad = 500;
  const minX = xs.length ? Math.min(...xs) - pad : -1000;
  const minY = ys.length ? Math.min(...ys) - pad : -1000;
  const maxX = xs.length ? Math.max(...xs) + pad : 20000;
  const maxY = ys.length ? Math.max(...ys) + pad : 15000;
  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);

  const body: string[] = [];
  for (const object of objects) {
    if (object.layerId && hidden.has(object.layerId)) continue;
    const stroke = object.color ?? '#1f2937';
    const strokeWidth = num(object.strokeWidth, 25);
    const points = object.points ?? [];
    switch (object.type) {
      case 'wall':
      case 'line':
      case 'measurement': {
        if (points.length >= 2) {
          const d = points
            .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
            .join(' ');
          body.push(
            `<path d="${d}" fill="none" stroke="${esc(stroke)}" stroke-width="${object.type === 'wall' ? Math.max(strokeWidth, 120) : strokeWidth}" stroke-linecap="square"/>`,
          );
        }
        break;
      }
      case 'rectangle':
      case 'room': {
        body.push(
          `<rect x="${num(object.x)}" y="${num(object.y)}" width="${num(object.width)}" height="${num(object.height)}" fill="${object.type === 'room' ? 'rgba(245,158,11,0.08)' : 'none'}" stroke="${esc(stroke)}" stroke-width="${strokeWidth}" transform="rotate(${num(object.rotation)} ${num(object.x) + num(object.width) / 2} ${num(object.y) + num(object.height) / 2})"/>`,
        );
        break;
      }
      case 'polygon': {
        if (points.length >= 3) {
          body.push(
            `<polygon points="${points.map((point) => `${point.x},${point.y}`).join(' ')}" fill="rgba(245,158,11,0.06)" stroke="${esc(stroke)}" stroke-width="${strokeWidth}"/>`,
          );
        }
        break;
      }
      case 'door': {
        body.push(
          `<rect x="${num(object.x)}" y="${num(object.y)}" width="${num(object.width, 900)}" height="${num(object.strokeWidth, 60)}" fill="#ffffff" stroke="${esc(stroke)}" stroke-width="${strokeWidth}"/>`,
          `<path d="M ${num(object.x)} ${num(object.y)} A ${num(object.width, 900)} ${num(object.width, 900)} 0 0 1 ${num(object.x) + num(object.width, 900)} ${num(object.y) + num(object.width, 900)}" fill="none" stroke="${esc(stroke)}" stroke-width="${Math.max(1, strokeWidth / 3)}" stroke-dasharray="120 120"/>`,
        );
        break;
      }
      case 'window': {
        body.push(
          `<rect x="${num(object.x)}" y="${num(object.y)}" width="${num(object.width, 1500)}" height="${num(object.strokeWidth, 200)}" fill="#e5e7eb" stroke="${esc(stroke)}" stroke-width="${strokeWidth}"/>`,
        );
        break;
      }
      case 'column': {
        body.push(
          `<rect x="${num(object.x)}" y="${num(object.y)}" width="${num(object.width, 400)}" height="${num(object.height, 400)}" fill="#4b5563" stroke="${esc(stroke)}" stroke-width="${strokeWidth}"/>`,
        );
        break;
      }
      case 'dimension': {
        if (points.length >= 2) {
          const [a, b] = points;
          const length = Math.round(Math.hypot(b.x - a.x, b.y - a.y));
          body.push(
            `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#6b7280" stroke-width="${Math.max(1, strokeWidth / 4)}"/>`,
            `<text x="${(a.x + b.x) / 2}" y="${(a.y + b.y) / 2 - 60}" font-size="240" fill="#374151" text-anchor="middle" font-family="Inter, sans-serif">${length} ${esc(meta.units)}</text>`,
          );
        }
        break;
      }
      case 'text': {
        body.push(
          `<text x="${num(object.x)}" y="${num(object.y)}" font-size="${num(object.height, 300)}" fill="${esc(stroke)}" font-family="Inter, sans-serif">${esc(object.label ?? '')}</text>`,
        );
        break;
      }
      default:
        break;
    }
    if ((object.type === 'room' || object.type === 'rectangle') && object.label) {
      body.push(
        `<text x="${num(object.x) + num(object.width) / 2}" y="${num(object.y) + num(object.height) / 2}" font-size="260" fill="#374151" text-anchor="middle" font-family="Inter, sans-serif">${esc(object.label)}</text>`,
      );
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}" width="${width / 10}" height="${height / 10}">
  <rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="#ffffff"/>
  ${body.join('\n  ')}
  <g font-family="Inter, sans-serif" font-size="${Math.max(400, width / 60)}" fill="#111827">
    <text x="${minX + pad / 2}" y="${minY + pad}" font-weight="600">${esc(meta.number)} — ${esc(meta.title)}</text>
    <text x="${minX + pad / 2}" y="${minY + pad * 1.6}" font-size="${Math.max(300, width / 80)}" fill="#4b5563">Scale ${esc(meta.scale)} · Units ${esc(meta.units)} · Exported ${new Date().toISOString().slice(0, 10)}</text>
  </g>
</svg>`;
}

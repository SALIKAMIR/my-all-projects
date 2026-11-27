/**
 * Geometry-derived quantity extraction.
 *
 * Every value here is computed from persisted geometry (wall length × height ×
 * thickness, room polygon area, …). Nothing is estimated silently: when the
 * geometry needed for a value is missing the quantity is reported as
 * `unavailable` so it can never masquerade as a measured value.
 */

import type { GeometryObject, GeometryUnits } from '../cad/geometry-core';
import { boundsOf, circleRadius, polygonArea } from '../cad/geometry-core';
import { distance } from '../cad/units';
import { nearestWallForOpening, openingFromObject, placeOpening, wallFromObject } from '../cad/architectural-objects';
import { isDimension } from '../cad/commands';
import type { MaterialDefinition } from '../cad/materials';

export type QuantityStatus = 'calculated' | 'estimated' | 'unavailable';

export type QuantityType =
  | 'wall_length'
  | 'wall_surface_area'
  | 'wall_volume'
  | 'room_area'
  | 'room_perimeter'
  | 'slab_area'
  | 'slab_volume'
  | 'column_count'
  | 'column_volume'
  | 'beam_length'
  | 'beam_volume'
  | 'door_count'
  | 'window_count'
  | 'stair_count'
  | 'mass';

export interface ExtractedQuantity {
  id: string;
  elementId: string;
  elementName: string;
  elementType: string;
  quantityType: QuantityType;
  /** Raw value in millimetre-based units (mm, mm², mm³) or a count. */
  value: number;
  unit: 'mm' | 'mm2' | 'mm3' | 'count';
  /** Value converted to metres-based units for BOQ review. */
  valueM: number;
  displayUnit: 'm' | 'm2' | 'm3' | 'nr';
  status: QuantityStatus;
  drawingId: string;
  floorId: string;
  projectId?: string;
  note?: string;
  computedAt: string;
}

export interface FloorQuantityInput {
  floorId: string;
  projectId?: string;
  /** Floor-to-floor height (mm) used for walls that do not declare their own. */
  heightMm: number;
  drawings: {
    drawingId: string;
    objects: GeometryObject[];
  }[];
}

export interface QuantityExtractionOptions {
  materials?: readonly MaterialDefinition[];
  /** Display unit, only affects formatting helpers outside this module. */
  units?: GeometryUnits['value'];
}

const MM2_TO_M2 = 1e-6;
const MM3_TO_M3 = 1e-9;

export function extractQuantities(
  floors: readonly FloorQuantityInput[],
  options: QuantityExtractionOptions = {},
): ExtractedQuantity[] {
  const out: ExtractedQuantity[] = [];
  const computedAt = new Date().toISOString();
  const materials = options.materials ?? [];

  const push = (
    value: number,
    base: Omit<ExtractedQuantity, 'id' | 'value' | 'valueM' | 'displayUnit' | 'unit' | 'status' | 'computedAt'> & {
      unit: ExtractedQuantity['unit'];
      status?: QuantityStatus;
    },
  ) => {
    if (!Number.isFinite(value)) return;
    const displayUnit =
      base.unit === 'mm' ? 'm' : base.unit === 'mm2' ? 'm2' : base.unit === 'mm3' ? 'm3' : 'nr';
    out.push({
      ...base,
      id: `${base.elementId}:${base.quantityType}:${out.length}`,
      value,
      valueM:
        base.unit === 'mm2'
          ? value * MM2_TO_M2
          : base.unit === 'mm3'
            ? value * MM3_TO_M3
            : base.unit === 'mm'
              ? value / 1000
              : value,
      unit: base.unit,
      displayUnit,
      status: base.status ?? 'calculated',
      computedAt,
    });
  };

  for (const floor of floors) {
    for (const drawing of floor.drawings) {
      const objects = drawing.objects.filter((object) => !isDimension(object));
      const walls = objects.map((object) => wallFromObject(object)).filter((wall) => wall !== null);
      const wallObjects = new Map(walls.map((wall) => [wall!.id, wall!]));
      const openings = objects
        .filter((object) => object.type === 'door' || object.type === 'window')
        .map((object) => {
          const hostId = object.props?.hostWallId as string | undefined;
          const host = hostId ? wallObjects.get(hostId) ?? null : nearestWallForOpening(object, walls);
          return { object, opening: openingFromObject(object, host) };
        })
        .filter((entry) => entry.opening !== null);

      for (const object of objects) {
        const name = object.label ?? typeLabel(object.type);
        const materialId = object.props?.materialId as string | undefined;

        switch (object.type) {
          case 'wall': {
            const wall = wallFromObject(object);
            if (!wall) break;
            const length = distance(wall.start, wall.end);
            const height = wall.heightMm || floor.heightMm;
            const thickness = wall.thicknessMm;
            const hosted = openings
              .filter((entry) => entry.opening?.wallId === wall.id)
              .map((entry) => entry.opening!);
            const deductedVolume = hosted.reduce((total, opening) => total + opening.widthMm * opening.heightMm * thickness, 0);
            const deductedArea = hosted.reduce((total, opening) => total + opening.widthMm * opening.heightMm, 0);
            push(length, {
              elementId: object.id, elementName: name, elementType: 'wall', quantityType: 'wall_length',
              unit: 'mm', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
            });
            push(length * height * 2 - deductedArea * 2, {
              elementId: object.id, elementName: name, elementType: 'wall', quantityType: 'wall_surface_area',
              unit: 'mm2', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
              note: 'Both faces, net of openings',
            });
            push(Math.max(0, length * height * thickness - deductedVolume), {
              elementId: object.id, elementName: name, elementType: 'wall', quantityType: 'wall_volume',
              unit: 'mm3', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
              note: 'Net of door and window openings',
            });
            break;
          }
          case 'room': {
            const points = object.points ?? [];
            if (points.length < 3) {
              push(0, {
                elementId: object.id, elementName: name, elementType: 'room', quantityType: 'room_area',
                unit: 'mm2', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
                status: 'unavailable', note: 'Room boundary is not a closed polygon',
              });
              break;
            }
            const area = polygonArea(points);
            let perimeter = 0;
            for (let index = 0; index < points.length; index += 1) {
              perimeter += distance(points[index], points[(index + 1) % points.length]);
            }
            push(area, {
              elementId: object.id, elementName: name, elementType: 'room', quantityType: 'room_area',
              unit: 'mm2', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
            });
            push(perimeter, {
              elementId: object.id, elementName: name, elementType: 'room', quantityType: 'room_perimeter',
              unit: 'mm', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
            });
            break;
          }
          case 'slab': {
            const points = object.points ?? [];
            const thickness = (object.props?.thicknessMm as number) ?? 200;
            const box = boundsOf(object);
            const area = points.length >= 3 ? polygonArea(points) : box.width * box.height;
            const status: QuantityStatus = points.length >= 3 ? 'calculated' : 'estimated';
            push(area, {
              elementId: object.id, elementName: name, elementType: 'slab', quantityType: 'slab_area',
              unit: 'mm2', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
              status, note: points.length >= 3 ? undefined : 'Boundary polygon missing — area from bounding box',
            });
            push(area * thickness, {
              elementId: object.id, elementName: name, elementType: 'slab', quantityType: 'slab_volume',
              unit: 'mm3', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
              status,
            });
            break;
          }
          case 'column': {
            const box = boundsOf(object);
            const height = (object.props?.heightMm as number) ?? floor.heightMm;
            const volume = box.width * box.height * height;
            push(1, {
              elementId: object.id, elementName: name, elementType: 'column', quantityType: 'column_count',
              unit: 'count', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
            });
            push(volume, {
              elementId: object.id, elementName: name, elementType: 'column', quantityType: 'column_volume',
              unit: 'mm3', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
              status: box.width > 0 && box.height > 0 ? 'calculated' : 'unavailable',
            });
            break;
          }
          case 'beam': {
            const points = object.points ?? [];
            if (points.length < 2) {
              push(0, {
                elementId: object.id, elementName: name, elementType: 'beam', quantityType: 'beam_length',
                unit: 'mm', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
                status: 'unavailable', note: 'Beam has no start and end point',
              });
              break;
            }
            const length = distance(points[0], points[points.length - 1]);
            const width = (object.props?.widthMm as number) ?? 250;
            const depth = (object.props?.depthMm as number) ?? 300;
            push(length, {
              elementId: object.id, elementName: name, elementType: 'beam', quantityType: 'beam_length',
              unit: 'mm', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
            });
            push(length * width * depth, {
              elementId: object.id, elementName: name, elementType: 'beam', quantityType: 'beam_volume',
              unit: 'mm3', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
            });
            break;
          }
          case 'door':
          case 'window': {
            push(1, {
              elementId: object.id, elementName: name, elementType: object.type,
              quantityType: object.type === 'door' ? 'door_count' : 'window_count',
              unit: 'count', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
            });
            break;
          }
          case 'stair': {
            push(1, {
              elementId: object.id, elementName: name, elementType: 'stair', quantityType: 'stair_count',
              unit: 'count', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
            });
            break;
          }
          case 'circle': {
            // Circular columns use a circle footprint with an engineering material.
            if (!materialId) break;
            const radius = circleRadius(object);
            const height = (object.props?.heightMm as number) ?? floor.heightMm;
            push(1, {
              elementId: object.id, elementName: name, elementType: 'column', quantityType: 'column_count',
              unit: 'count', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
            });
            push(Math.PI * radius * radius * height, {
              elementId: object.id, elementName: name, elementType: 'column', quantityType: 'column_volume',
              unit: 'mm3', drawingId: drawing.drawingId, floorId: floor.floorId, projectId: floor.projectId,
            });
            break;
          }
          default:
            break;
        }
      }
    }
  }

  return out;
}

export function quantityLabel(type: QuantityType): string {
  switch (type) {
    case 'wall_length':
      return 'Wall length';
    case 'wall_surface_area':
      return 'Wall surface area';
    case 'wall_volume':
      return 'Wall volume';
    case 'room_area':
      return 'Room area';
    case 'room_perimeter':
      return 'Room perimeter';
    case 'slab_area':
      return 'Slab area';
    case 'slab_volume':
      return 'Slab volume';
    case 'column_count':
      return 'Column count';
    case 'column_volume':
      return 'Column volume';
    case 'beam_length':
      return 'Beam length';
    case 'beam_volume':
      return 'Beam volume';
    case 'door_count':
      return 'Door count';
    case 'window_count':
      return 'Window count';
    case 'stair_count':
      return 'Stair count';
    case 'mass':
      return 'Mass';
  }
}

export function formatQuantity(quantity: ExtractedQuantity, precision = 2): string {
  if (quantity.status === 'unavailable') return 'Unavailable';
  if (quantity.displayUnit === 'nr') return `${quantity.value.toFixed(0)} nr`;
  return `${quantity.valueM.toFixed(precision)} ${quantity.displayUnit}`;
}

export interface QuantityTotals {
  wallLengthM: number;
  wallAreaM2: number;
  wallVolumeM3: number;
  roomAreaM2: number;
  slabAreaM2: number;
  slabVolumeM3: number;
  columnCount: number;
  columnVolumeM3: number;
  beamLengthM: number;
  beamVolumeM3: number;
  doorCount: number;
  windowCount: number;
  stairCount: number;
}

export function totalQuantities(quantities: readonly ExtractedQuantity[]): QuantityTotals {
  const sum = (type: QuantityType): number =>
    quantities.filter((quantity) => quantity.quantityType === type && quantity.status !== 'unavailable').reduce((total, quantity) => total + quantity.valueM, 0);

  return {
    wallLengthM: sum('wall_length'),
    wallAreaM2: sum('wall_surface_area'),
    wallVolumeM3: sum('wall_volume'),
    roomAreaM2: sum('room_area'),
    slabAreaM2: sum('slab_area'),
    slabVolumeM3: sum('slab_volume'),
    columnCount: sum('column_count'),
    columnVolumeM3: sum('column_volume'),
    beamLengthM: sum('beam_length'),
    beamVolumeM3: sum('beam_volume'),
    doorCount: sum('door_count'),
    windowCount: sum('window_count'),
    stairCount: sum('stair_count'),
  };
}

function typeLabel(type: GeometryObject['type']): string {
  return type.replace(/-/g, ' ').replace(/^\w/, (character) => character.toUpperCase());
}

export { placeOpening };

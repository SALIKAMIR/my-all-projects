/**
 * Architectural object model: walls, hosted doors/windows, wall joints and
 * polygon rooms.
 *
 * The 3D wall geometry is generated from *real panels*: a wall is split at each
 * hosted opening into solid segments, sill panels below windows and lintel
 * panels above openings. Nothing is drawn behind an opening, so a door or window
 * is a genuine hole in the wall mesh rather than a coloured rectangle.
 */

import type { GeometryObject, Point } from './geometry-core';
import { boundsOf, makeObjectId, polygonArea } from './geometry-core';
import { angleDeg, distance } from './units';

export interface WallLike {
  id: string;
  start: Point;
  end: Point;
  thicknessMm: number;
  heightMm: number;
  baseElevationMm: number;
  materialId?: string;
  wallType?: string;
  layerId?: string;
  floorId?: string;
}

export interface HostedOpening {
  id: string;
  wallId: string;
  kind: 'door' | 'window';
  widthMm: number;
  heightMm: number;
  sillHeightMm: number;
  /** Distance of the opening start from the wall start, in millimetres. */
  offsetMm: number;
  name?: string;
  materialId?: string;
}

export type PanelKind = 'solid' | 'sill' | 'lintel';

export interface WallPanel {
  id: string;
  wallId: string;
  openingId?: string;
  kind: PanelKind;
  /** Position along the wall, measured from the wall start. */
  uStartMm: number;
  uEndMm: number;
  /** Height bounds above the wall base. */
  zStartMm: number;
  zEndMm: number;
  /** Full wall thickness, in millimetres. */
  thicknessMm: number;
}

const DOOR_DEFAULTS = { widthMm: 900, heightMm: 2100, sillHeightMm: 0 };
const WINDOW_DEFAULTS = { widthMm: 1200, heightMm: 1500, sillHeightMm: 900 };

export function wallFromObject(object: GeometryObject): WallLike | null {
  if (object.type !== 'wall') return null;
  const points = object.points ?? [];
  if (points.length < 2) {
    const box = boundsOf(object);
    return {
      id: object.id,
      start: { x: box.x, y: box.y },
      end: { x: box.x + box.width, y: box.y + box.height },
      thicknessMm: object.strokeWidth ?? 200,
      heightMm: (object.props?.heightMm as number) ?? 3000,
      baseElevationMm: (object.props?.baseElevationMm as number) ?? 0,
      materialId: object.props?.materialId as string | undefined,
      wallType: object.props?.wallType as string | undefined,
      layerId: object.layerId,
    };
  }
  const [start, end] = points;
  return {
    id: object.id,
    start,
    end,
    thicknessMm: (object.props?.thicknessMm as number) ?? object.strokeWidth ?? 200,
    heightMm: (object.props?.heightMm as number) ?? 3000,
    baseElevationMm: (object.props?.baseElevationMm as number) ?? 0,
    materialId: object.props?.materialId as string | undefined,
    wallType: object.props?.wallType as string | undefined,
    layerId: object.layerId,
  };
}

export function wallLength(wall: WallLike): number {
  return distance(wall.start, wall.end);
}

/** Convert the persisted door/window object into a hosted opening spec. */
export function openingFromObject(object: GeometryObject, wall?: WallLike | null): HostedOpening | null {
  if (object.type !== 'door' && object.type !== 'window') return null;
  const defaults = object.type === 'door' ? DOOR_DEFAULTS : WINDOW_DEFAULTS;
  const props = object.props ?? {};
  let offset = (props.positionMm as number) ?? (props.offsetMm as number) ?? 0;
  const width = (props.widthMm as number) ?? Math.max(defaults.widthMm, object.width ?? 0) ?? defaults.widthMm;

  const hostId = (props.hostWallId as string | undefined) ?? wall?.id;
  if (!hostId) return null;

  if (!Number.isFinite(offset) || offset === 0) {
    // Derive the offset from the stored position along the wall when available.
    if (wall && object.points?.length) {
      const projected = projectOntoWall(object.points[0], wall);
      offset = Math.max(0, projected.mm - width / 2);
    }
  }

  const length = wall ? wallLength(wall) : Infinity;
  const clamped = Math.max(0, Math.min(Math.max(0, length - width), offset));

  return {
    id: object.id,
    wallId: hostId,
    kind: object.type,
    widthMm: width,
    heightMm: (props.heightMm as number) ?? defaults.heightMm,
    sillHeightMm: (props.sillHeightMm as number) ?? defaults.sillHeightMm,
    offsetMm: clamped,
    name: object.label,
    materialId: props.materialId as string | undefined,
  };
}

/**
 * Split a wall into real panels around its openings.
 *
 * - horizontal: solid segments between openings, plus the full-height ends
 * - vertical: sill panel below a window opening, lintel panel above every opening
 */
export function splitWallPanels(wall: WallLike, openings: readonly HostedOpening[]): WallPanel[] {
  const length = wallLength(wall);
  if (length <= 0) return [];
  const height = Math.max(1, wall.heightMm);
  const thickness = Math.max(1, wall.thicknessMm);

  const sorted = [...openings]
    .filter((opening) => opening.wallId === wall.id && opening.widthMm > 0)
    .map((opening) => ({
      ...opening,
      offsetMm: Math.max(0, Math.min(Math.max(0, length - opening.widthMm), opening.offsetMm)),
      widthMm: Math.min(opening.widthMm, length),
      heightMm: Math.max(1, Math.min(opening.heightMm, height)),
      sillHeightMm: Math.max(0, Math.min(opening.sillHeightMm, Math.max(0, height - 100))),
    }))
    .sort((a, b) => a.offsetMm - b.offsetMm);

  const panels: WallPanel[] = [];
  let cursor = 0;
  for (const opening of sorted) {
    const start = opening.offsetMm;
    const end = Math.min(length, opening.offsetMm + opening.widthMm);
    if (start - cursor > 1) {
      panels.push({ id: `${wall.id}-solid-${panels.length}`, wallId: wall.id, kind: 'solid', uStartMm: cursor, uEndMm: start, zStartMm: 0, zEndMm: height, thicknessMm: thickness });
    }
    const top = Math.min(height, opening.sillHeightMm + opening.heightMm);
    if (opening.sillHeightMm > 1) {
      panels.push({ id: `${wall.id}-sill-${opening.id}`, wallId: wall.id, openingId: opening.id, kind: 'sill', uStartMm: start, uEndMm: end, zStartMm: 0, zEndMm: opening.sillHeightMm, thicknessMm: thickness });
    }
    if (height - top > 1) {
      panels.push({ id: `${wall.id}-lintel-${opening.id}`, wallId: wall.id, openingId: opening.id, kind: 'lintel', uStartMm: start, uEndMm: end, zStartMm: top, zEndMm: height, thicknessMm: thickness });
    }
    cursor = Math.max(cursor, end);
  }
  if (length - cursor > 1) {
    panels.push({ id: `${wall.id}-solid-${panels.length}`, wallId: wall.id, kind: 'solid', uStartMm: cursor, uEndMm: length, zStartMm: 0, zEndMm: height, thicknessMm: thickness });
  }
  return panels;
}

/** Volume of the removed opening, used by quantity extraction. */
export function openingVolumeMm3(opening: HostedOpening, thicknessMm: number): number {
  return opening.widthMm * opening.heightMm * Math.max(0, thicknessMm);
}

export function wallNetVolumeMm3(wall: WallLike, openings: readonly HostedOpening[]): number {
  const gross = wallLength(wall) * wall.heightMm * wall.thicknessMm;
  const removed = openings
    .filter((opening) => opening.wallId === wall.id)
    .reduce((total, opening) => total + openingVolumeMm3(opening, wall.thicknessMm), 0);
  return Math.max(0, gross - removed);
}

/** Surface area of both wall faces, minus opening areas. */
export function wallSurfaceAreaMm2(wall: WallLike, openings: readonly HostedOpening[]): number {
  const gross = wallLength(wall) * wall.heightMm * 2;
  const removed = openings
    .filter((opening) => opening.wallId === wall.id)
    .reduce((total, opening) => total + opening.widthMm * opening.heightMm * 2, 0);
  return Math.max(0, gross - removed);
}

/**
 * Resolve the wall that hosts an opening when the object predates `hostWallId`.
 * Returns null when no wall is close enough, so a detached opening is never
 * silently deducted from an unrelated wall.
 */
export function nearestWallForOpening(
  object: GeometryObject,
  walls: readonly WallLike[],
  maxDistanceMm = 400,
): WallLike | null {
  const point = object.points?.[0] ?? {
    x: (object.x ?? 0) + (object.width ?? 0) / 2,
    y: (object.y ?? 0) + (object.height ?? 0) / 2,
  };
  let best: WallLike | null = null;
  let bestDistance = Infinity;
  for (const wall of walls) {
    const projected = projectOntoWall(point, wall);
    if (projected.distance < bestDistance) {
      bestDistance = projected.distance;
      best = wall;
    }
  }
  return bestDistance <= maxDistanceMm ? best : null;
}

export function projectOntoWall(point: Point, wall: WallLike): { mm: number; distance: number; closest: Point } {
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const len2 = dx * dx + dy * dy || 1;
  const t = ((point.x - wall.start.x) * dx + (point.y - wall.start.y) * dy) / len2;
  const clamped = Math.max(0, Math.min(1, t));
  const closest = { x: wall.start.x + dx * clamped, y: wall.start.y + dy * clamped };
  return { mm: clamped * Math.sqrt(len2), distance: distance(point, closest), closest };
}

export interface HostedWallPlacement {
  wall: WallLike;
  opening: HostedOpening;
  start: Point;
  end: Point;
  mid: Point;
  angleDeg: number;
}

/** Resolve a hosted opening into world coordinates along its wall. */
export function placeOpening(opening: HostedOpening, wall: WallLike): HostedWallPlacement {
  const length = wallLength(wall) || 1;
  const u0 = Math.max(0, Math.min(length, opening.offsetMm));
  const u1 = Math.max(u0, Math.min(length, u0 + opening.widthMm));
  const dir = { x: (wall.end.x - wall.start.x) / length, y: (wall.end.y - wall.start.y) / length };
  const start = { x: wall.start.x + dir.x * u0, y: wall.start.y + dir.y * u0 };
  const end = { x: wall.start.x + dir.x * u1, y: wall.start.y + dir.y * u1 };
  return {
    wall,
    opening,
    start,
    end,
    mid: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
    angleDeg: angleDeg(wall.start, wall.end),
  };
}

/** Convert a wall placement back into a persisted door/window object. */
export function openingObjectFromPlacement(placement: HostedWallPlacement, source?: GeometryObject): GeometryObject {
  const { wall, opening, start, end, angleDeg: angle } = placement;
  return {
    id: source?.id ?? makeObjectId(),
    type: opening.kind,
    layerId: source?.layerId ?? wall.layerId,
    color: source?.color,
    strokeWidth: source?.strokeWidth ?? 60,
    category: 'opening',
    points: [start, end],
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: opening.widthMm,
    height: Math.max(60, wall.thicknessMm),
    rotation: angle,
    label: opening.name ?? (opening.kind === 'door' ? 'D' : 'W'),
    props: {
      ...(source?.props ?? {}),
      kind: opening.kind,
      hostWallId: wall.id,
      widthMm: opening.widthMm,
      heightMm: opening.heightMm,
      sillHeightMm: opening.sillHeightMm,
      positionMm: opening.offsetMm,
      thicknessMm: wall.thicknessMm,
      openingAngle: angle,
      materialId: opening.materialId,
    },
    createdAt: source?.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/** Create a hosted door or window on a wall at a picked point. */
export function createHostedOpening(
  wall: WallLike,
  kind: 'door' | 'window',
  atMm: number,
  options: { widthMm?: number; heightMm?: number; sillHeightMm?: number; label?: string } = {},
): { opening: HostedOpening; object: GeometryObject } {
  const defaults = kind === 'door' ? DOOR_DEFAULTS : WINDOW_DEFAULTS;
  const width = Math.max(200, options.widthMm ?? defaults.widthMm);
  const length = wallLength(wall);
  const offset = Math.max(0, Math.min(Math.max(0, length - width), atMm - width / 2));
  const opening: HostedOpening = {
    id: makeObjectId(),
    wallId: wall.id,
    kind,
    widthMm: width,
    heightMm: Math.max(200, options.heightMm ?? defaults.heightMm),
    sillHeightMm: Math.max(0, options.sillHeightMm ?? defaults.sillHeightMm),
    offsetMm: offset,
    name: options.label ?? (kind === 'door' ? 'D' : 'W'),
  };
  return { opening, object: openingObjectFromPlacement(placeOpening(opening, wall)) };
}

export interface WallJoint {
  wallId: string;
  otherWallId: string;
  point: Point;
}

/** Detect wall connections so joins can be rendered and reported. */
export function wallJoints(walls: readonly WallLike[], toleranceMm = 60): WallJoint[] {
  const joints: WallJoint[] = [];
  for (let i = 0; i < walls.length; i += 1) {
    for (let j = i + 1; j < walls.length; j += 1) {
      const a = walls[i];
      const b = walls[j];
      for (const pa of [a.start, a.end]) {
        for (const pb of [b.start, b.end]) {
          if (distance(pa, pb) <= toleranceMm) {
            joints.push({ wallId: a.id, otherWallId: b.id, point: { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 } });
          }
        }
      }
    }
  }
  return joints;
}

export interface RoomBoundary {
  id: string;
  name: string;
  points: Point[];
  areaMm2: number;
  perimeterMm: number;
  heightMm: number;
  floorId?: string;
  drawingId?: string;
}

/** Read a polygon room from a persisted object, upgrading legacy box rooms. */
export function roomFromObject(object: GeometryObject, floorId?: string, drawingId?: string): RoomBoundary | null {
  if (object.type !== 'room') return null;
  let points = object.points ?? [];
  if (points.length < 3) {
    const box = boundsOf(object);
    if (box.width < 1 || box.height < 1) return null;
    points = [
      { x: box.x, y: box.y },
      { x: box.x + box.width, y: box.y },
      { x: box.x + box.width, y: box.y + box.height },
      { x: box.x, y: box.y + box.height },
    ];
  }
  const area = polygonArea(points);
  let perimeterMm = 0;
  for (let i = 0; i < points.length; i += 1) {
    perimeterMm += distance(points[i], points[(i + 1) % points.length]);
  }
  return {
    id: object.id,
    name: object.label ?? (object.props?.name as string) ?? 'Room',
    points,
    areaMm2: area,
    perimeterMm,
    heightMm: (object.props?.heightMm as number) ?? 3000,
    floorId: (object.props?.floorId as string) ?? floorId,
    drawingId,
  };
}

/**
 * Find closed loops of walls so a room can be created from its actual boundary.
 * Returns polygons ordered by walking connected wall segments.
 */
export function detectRoomLoops(walls: readonly WallLike[], toleranceMm = 80): Point[][] {
  const nodes: Point[] = [];
  const nodeOf = (point: Point) => {
    const existing = nodes.findIndex((node) => distance(node, point) <= toleranceMm);
    if (existing >= 0) return existing;
    nodes.push({ ...point });
    return nodes.length - 1;
  };

  const edges = walls.map((wall) => ({ id: wall.id, a: nodeOf(wall.start), b: nodeOf(wall.end) }));
  const used = new Set<string>();
  const loops: Point[][] = [];

  for (const wall of walls) {
    if (used.has(wall.id)) continue;
    const startNode = nodeOf(wall.start);
    const path: number[] = [startNode];
    const pathWalls: string[] = [];
    let current = startNode;
    let guard = 0;
    let closed = false;

    while (guard < walls.length + 2) {
      guard += 1;
      const next = edges.find(
        (edge) => !pathWalls.includes(edge.id) && (edge.a === current || edge.b === current),
      );
      if (!next) break;
      pathWalls.push(next.id);
      current = next.a === current ? next.b : next.a;
      if (current === startNode) {
        closed = true;
        break;
      }
      path.push(current);
    }

    if (closed && path.length >= 3) {
      pathWalls.forEach((id) => used.add(id));
      const points = path.map((index) => nodes[index]);
      if (polygonArea(points) > 1000) loops.push(points);
    }
  }
  return loops;
}

/** Copy a wall's engineering properties into a new wall object. */
export function cloneWallProperties(wall: WallLike, layerId?: string): Record<string, unknown> {
  return {
    thicknessMm: wall.thicknessMm,
    heightMm: wall.heightMm,
    baseElevationMm: wall.baseElevationMm,
    wallType: wall.wallType ?? 'partition',
    materialId: wall.materialId ?? 'mat-concrete',
    layerId: layerId ?? wall.layerId,
  };
}

/** Opening conflict check between a door/window and a wall joint or another opening. */
export function openingConflicts(
  wall: WallLike,
  openings: readonly HostedOpening[],
  joints: readonly WallJoint[],
): { openingId: string; otherId: string; kind: string; atMm: number }[] {
  const conflicts: { openingId: string; otherId: string; kind: string; atMm: number }[] = [];
  const onWall = openings.filter((opening) => opening.wallId === wall.id);
  for (let i = 0; i < onWall.length; i += 1) {
    for (let j = i + 1; j < onWall.length; j += 1) {
      const a = onWall[i];
      const b = onWall[j];
      if (a.offsetMm < b.offsetMm + b.widthMm && b.offsetMm < a.offsetMm + a.widthMm) {
        conflicts.push({ openingId: a.id, otherId: b.id, kind: 'opening-overlap', atMm: Math.max(a.offsetMm, b.offsetMm) });
      }
    }
  }
  const length = wallLength(wall);
  for (const joint of joints.filter((entry) => entry.wallId === wall.id || entry.otherWallId === wall.id)) {
    const projected = projectOntoWall(joint.point, wall);
    // A joint at either face of the wall is fine; only a joint inside the opening is a clash.
    for (const opening of onWall) {
      if (projected.mm > opening.offsetMm + 25 && projected.mm < opening.offsetMm + opening.widthMm - 25) {
        conflicts.push({ openingId: opening.id, otherId: joint.otherWallId, kind: 'opening-conflict', atMm: projected.mm });
      }
    }
  }
  void length;
  return conflicts;
}

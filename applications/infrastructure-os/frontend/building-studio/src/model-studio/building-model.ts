/**
 * Building, floor, and level model resolution.
 *
 * The 3D scene is built from real building/floor elevations rather than
 * hardcoded vertical offsets. One millimetre in the 2D plan corresponds to one
 * millimetre in the logical 3D model coordinate system; cameras and render
 * scale handle the visual scaling only.
 */

export interface BuildingModel {
  id: string;
  name: string;
  description?: string | null;
  floors: FloorModel[];
  projectId: string;
}

export interface FloorModel {
  id: string;
  name: string;
  level: number;
  elevationMm: number;
  floorToFloorMm: number;
  levelIdentifier?: string | null;
  drawings: DrawingReference[];
  rooms: RoomReference[];
  buildingId: string;
  projectId: string;
}

export interface DrawingReference {
  id: string;
  number: string;
  title: string;
  discipline: string;
  status: string;
  revision: string;
  drawingId: string;
  floorId?: string | null;
  buildingId?: string | null;
}

export interface RoomReference {
  id: string;
  name: string;
  number?: string | null;
  roomType?: string | null;
  areaSqM?: number | null;
  floorId: string;
}

export interface LevelView {
  floor: FloorModel;
  baseElevationMm: number;
  topElevationMm: number;
}

export interface ModelWorld {
  /** 1 mm in model = 1 mm in world. */
  scale: 1;
  units: 'mm';
}

export const MODEL_WORLD: ModelWorld = { scale: 1, units: 'mm' };

/**
 * Convert a 2D plan coordinate to a 3D world position.
 * Plan X stays world X, plan Y stays world Z (up on plan = depth in 3D),
 * and the floor elevation provides the world Y.
 */
export function planToWorld(point: { x: number; y: number }, floorElevationMm: number): { x: number; y: number; z: number } {
  return { x: point.x, y: floorElevationMm, z: point.y };
}

/**
 * Convert a world position back to plan coordinates at a given floor elevation.
 */
export function worldToPlan(position: { x: number; y: number; z: number }, floorElevationMm: number): { x: number; y: number } {
  return { x: position.x, y: position.z };
}

/**
 * Build a storey stack from a building's floors, sorted by level.
 */
export function resolveStoreyStack(floors: readonly FloorModel[]): LevelView[] {
  const sorted = [...floors].sort((a, b) => a.level - b.level || a.elevationMm - b.elevationMm);
  const result: LevelView[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const floor = sorted[i];
    const base = floor.elevationMm;
    const top = i < sorted.length - 1 ? sorted[i + 1].elevationMm : base + floor.floorToFloorMm;
    result.push({ floor, baseElevationMm: base, topElevationMm: Math.max(base + 100, top) });
  }
  return result;
}

/**
 * Default floor-to-floor height used when a floor has no explicit height.
 */
export const DEFAULT_FLOOR_TO_FLOOR_MM = 3000;

/**
 * Default floor elevation when missing.
 */
export const DEFAULT_FLOOR_ELEVATION_MM = 0;

export function normalizeFloor(floor: {
  id?: string;
  elevationMm?: number | null;
  floorToFloorMm?: number | null;
  level?: number | null;
  name?: string | null;
  buildingId?: string | null;
  projectId?: string | null;
  drawings?: DrawingReference[];
  rooms?: RoomReference[];
}): FloorModel {
  const elevation = Number.isFinite(floor.elevationMm ?? NaN) ? (floor.elevationMm as number) : DEFAULT_FLOOR_ELEVATION_MM;
  const height = Number.isFinite(floor.floorToFloorMm ?? NaN) ? (floor.floorToFloorMm as number) : DEFAULT_FLOOR_TO_FLOOR_MM;
  return {
    id: floor.id ?? '',
    name: floor.name ?? 'Floor',
    level: floor.level ?? 0,
    elevationMm: Math.round(elevation),
    floorToFloorMm: Math.round(Math.max(500, height)),
    levelIdentifier: floor.name ?? null,
    drawings: floor.drawings ?? [],
    rooms: floor.rooms ?? [],
    buildingId: floor.buildingId ?? '',
    projectId: floor.projectId ?? '',
  };
}

/** Assemble a building model from API rows, preserving real elevations. */
export function buildBuildingModel(input: {
  building: { id: string; name: string | null; description?: string | null; project_id?: string | null };
  floors: Parameters<typeof toFloorFromApiRow>[0][];
  drawings?: Parameters<typeof toDrawingFromApiRow>[0][];
  rooms?: Parameters<typeof toRoomFromApiRow>[0][];
}): BuildingModel {
  const model = toBuildingFromApiRow(input.building);
  const drawings = (input.drawings ?? []).map(toDrawingFromApiRow);
  const rooms = (input.rooms ?? []).map(toRoomFromApiRow);
  model.floors = input.floors
    .map((row) => {
      const floor = toFloorFromApiRow({ ...row, building_id: row.building_id ?? model.id, project_id: row.project_id ?? model.projectId });
      floor.drawings = drawings.filter((drawing) => drawing.floorId === floor.id);
      floor.rooms = rooms.filter((room) => room.floorId === floor.id);
      return floor;
    })
    .sort((a, b) => a.level - b.level || a.elevationMm - b.elevationMm);
  return model;
}

/** Floor whose vertical band contains the given elevation. */
export function floorAtElevation(stack: readonly LevelView[], elevationMm: number): LevelView | null {
  return stack.find((level) => elevationMm >= level.baseElevationMm && elevationMm < level.topElevationMm) ?? null;
}

/** Human readable storey label, e.g. "Level 2 · +6.000 m". */
export function floorLabel(floor: FloorModel): string {
  const metres = floor.elevationMm / 1000;
  const sign = metres > 0 ? '+' : '';
  return `${floor.name} · ${sign}${metres.toFixed(3)} m`;
}

export function toFloorFromApiRow(row: {
  id: string;
  name: string | null;
  level: number | null;
  elevation_m: number | string | null;
  height_m: number | string | null;
  building_id?: string | null;
  project_id?: string | null;
  number?: string | null;
}): FloorModel {
  const elevationM = typeof row.elevation_m === 'number' ? row.elevation_m : parseFloat(String(row.elevation_m ?? 0));
  const heightM = typeof row.height_m === 'number' ? row.height_m : parseFloat(String(row.height_m ?? 3));
  return {
    id: row.id,
    name: row.name ?? 'Floor',
    level: row.level ?? 0,
    elevationMm: Math.round((elevationM ?? 0) * 1000),
    floorToFloorMm: Math.round((heightM ?? 3) * 1000),
    levelIdentifier: row.number ?? row.name,
    drawings: [],
    rooms: [],
    buildingId: row.building_id ?? '',
    projectId: row.project_id ?? '',
  };
}

export function toBuildingFromApiRow(row: {
  id: string;
  name: string | null;
  description?: string | null;
  project_id?: string | null;
}): BuildingModel {
  return {
    id: row.id,
    name: row.name ?? 'Building',
    description: row.description ?? null,
    floors: [],
    projectId: row.project_id ?? '',
  };
}

export function toDrawingFromApiRow(row: {
  id: string;
  number: string | null;
  title: string | null;
  discipline: string | null;
  status: string | null;
  revision: string | null;
  floor_id?: string | null;
  building_id?: string | null;
}): DrawingReference {
  return {
    id: row.id,
    number: row.number ?? '',
    title: row.title ?? '',
    discipline: row.discipline ?? 'architectural',
    status: row.status ?? 'draft',
    revision: row.revision ?? 'A',
    drawingId: row.id,
    floorId: row.floor_id ?? null,
    buildingId: row.building_id ?? null,
  };
}

export function toRoomFromApiRow(row: {
  id: string;
  name: string | null;
  number?: string | null;
  room_type?: string | null;
  area_sqm?: number | null;
  floor_id?: string | null;
}): RoomReference {
  return {
    id: row.id,
    name: row.name ?? 'Room',
    number: row.number ?? null,
    roomType: row.room_type ?? null,
    areaSqM: typeof row.area_sqm === 'number' ? row.area_sqm : parseFloat(String(row.area_sqm ?? 0)),
    floorId: row.floor_id ?? '',
  };
}

/**
 * Camera height hints derived from the storey stack.
 */
export function cameraHeightForLevel(stack: readonly LevelView[]): number {
  if (!stack.length) return 3000;
  const top = stack[stack.length - 1].topElevationMm;
  return Math.max(1500, top * 1.1);
}

/**
 * Suggested camera distance for an iso view of the building envelope.
 */
export function isoDistanceForBuilding(boundsMm: { width: number; depth: number; height: number }): number {
  const maxDim = Math.max(boundsMm.width, boundsMm.depth, boundsMm.height);
  return Math.max(2000, maxDim * 1.6);
}

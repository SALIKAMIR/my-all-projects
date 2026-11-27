/**
 * Showcase drawing plan generator.
 *
 * Produces real native CAD geometry in millimetres: perimeter and partition
 * walls, hosted doors and windows, rooms, columns, beams, dimensions and
 * annotations. The output is the exact `native_data` shape the drawing editor
 * and the 3D model studio already consume, so showcase drawings are editable
 * and their models are derived from the same geometry rather than invented.
 *
 * Pure functions only — no database access — so it is unit-testable.
 */

export type PlanKind =
  | 'apartment'
  | 'office'
  | 'hospital'
  | 'warehouse'
  | 'infrastructure'
  | 'fitout';

export interface Point {
  x: number;
  y: number;
}

export interface PlanLayer {
  id: string;
  name: string;
  color: string;
  visible: boolean;
  locked: boolean;
  discipline: string;
}

export interface PlanObject {
  id: string;
  type: string;
  layerId: string;
  category?: string;
  points?: Point[];
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  radius?: number;
  rotation?: number;
  strokeWidth?: number;
  color?: string;
  label?: string;
  props?: Record<string, unknown>;
}

export interface PlanSpec {
  kind: PlanKind;
  /** Overall footprint in millimetres. */
  widthMm: number;
  depthMm: number;
  /** Interior grid: number of bays in each direction (>= 1). */
  baysX?: number;
  baysY?: number;
  wallHeightMm?: number;
  wallThicknessMm?: number;
  columnSizeMm?: number;
  withColumns?: boolean;
  withBeams?: boolean;
  title: string;
  /** Optional explicit room names for the grid cells, filling row-major order. */
  roomNames?: string[];
  /** Openings along the south wall, given as absolute plan offsets in mm. */
  doorsAtMm?: number[];
  /** Openings along the north wall. */
  windowsAtMm?: number[];
  /** Extra annotation lines drawn under the title. */
  notes?: string[];
  /** Draw an alignment centreline instead of room boxes (infrastructure). */
  alignment?: boolean;
}

export const PLAN_LAYERS = {
  walls: { id: 'layer-walls', name: 'Walls', color: '#dfe6ee', visible: true, locked: false, discipline: 'architectural' },
  structure: { id: 'layer-structure', name: 'Structure', color: '#8fa6bd', visible: true, locked: false, discipline: 'structural' },
  openings: { id: 'layer-openings', name: 'Doors & Windows', color: '#f0a24a', visible: true, locked: false, discipline: 'architectural' },
  rooms: { id: 'layer-rooms', name: 'Rooms', color: '#8ec5f5', visible: true, locked: false, discipline: 'architectural' },
  annotations: { id: 'layer-annotations', name: 'Annotations', color: '#69d3a6', visible: true, locked: false, discipline: 'annotations' },
  dimensions: { id: 'layer-dimensions', name: 'Dimensions', color: '#b79cf3', visible: true, locked: false, discipline: 'dimensions' },
} satisfies Record<string, PlanLayer>;

const DEFAULT_ROOMS: Record<PlanKind, string[]> = {
  apartment: ['Living / Dining', 'Bedroom 01', 'Bedroom 02', 'Kitchen', 'Bathroom 01', 'Bathroom 02'],
  office: ['Open Office', 'Meeting Room', 'Focus Room', 'Pantry', 'Server Room', 'Reception'],
  hospital: ['Consultation', 'Treatment Bay', 'Nurse Station', 'Utility', 'Store', 'Patient Room'],
  warehouse: ['Storage Zone', 'Racking Aisle', 'Dispatch', 'Loading Dock', 'Office', 'Amenity'],
  infrastructure: ['Carriageway', 'Shoulder', 'Median', 'Drainage Reserve', 'Utility Corridor', 'Landscape'],
  fitout: ['Retail Floor', 'Stockroom', 'Staff Area', 'Back of House', 'Customer Service', 'Circulation'],
};

function rect(id: string, layerId: string, x: number, y: number, width: number, height: number, extra: Partial<PlanObject> = {}): PlanObject {
  return {
    id,
    type: 'room',
    layerId,
    x,
    y,
    width,
    height,
    strokeWidth: 40,
    color: PLAN_LAYERS.rooms.color,
    ...extra,
  };
}

/**
 * Build a complete floor plan. The perimeter is always four walls; interior
 * partitions divide the footprint into `baysX × baysY` rooms. Doors are hosted
 * on the south perimeter and windows on the north perimeter so the 3D wall
 * panel split has genuine openings to work with.
 */
export function buildFloorPlan(spec: PlanSpec): PlanObject[] {
  const width = spec.widthMm;
  const depth = spec.depthMm;
  const baysX = Math.max(1, spec.baysX ?? 2);
  const baysY = Math.max(1, spec.baysY ?? 2);
  const wallHeight = spec.wallHeightMm ?? 3000;
  const thickness = spec.wallThicknessMm ?? 200;
  const objects: PlanObject[] = [];

  const wall = (id: string, label: string, a: Point, b: Point, interior = false): PlanObject => ({
    id,
    type: 'wall',
    layerId: PLAN_LAYERS.walls.id,
    category: 'wall',
    points: [a, b],
    strokeWidth: interior ? Math.round(thickness * 0.7) : thickness,
    color: PLAN_LAYERS.walls.color,
    label,
    props: {
      heightMm: interior ? Math.round(wallHeight * 0.9) : wallHeight,
      thicknessMm: interior ? Math.round(thickness * 0.7) : thickness,
      wallType: interior ? 'partition' : 'exterior',
    },
  });

  objects.push(wall('w-south', 'South exterior wall', { x: 0, y: 0 }, { x: width, y: 0 }));
  objects.push(wall('w-east', 'East exterior wall', { x: width, y: 0 }, { x: width, y: depth }));
  objects.push(wall('w-north', 'North exterior wall', { x: width, y: depth }, { x: 0, y: depth }));
  objects.push(wall('w-west', 'West exterior wall', { x: 0, y: depth }, { x: 0, y: 0 }));

  for (let bay = 1; bay < baysX; bay += 1) {
    const x = Math.round((width / baysX) * bay);
    objects.push(wall(`w-part-x-${bay}`, `Partition ${bay}`, { x, y: 0 }, { x, y: depth }, true));
  }
  for (let bay = 1; bay < baysY; bay += 1) {
    const y = Math.round((depth / baysY) * bay);
    objects.push(wall(`w-part-y-${bay}`, `Partition ${bay}`, { x: 0, y }, { x: width, y }, true));
  }

  // Rooms: one per grid cell, row-major, named from the spec or the defaults.
  const names = spec.roomNames?.length ? spec.roomNames : DEFAULT_ROOMS[spec.kind];
  const cellWidth = Math.round(width / baysX);
  const cellDepth = Math.round(depth / baysY);
  for (let row = 0; row < baysY; row += 1) {
    for (let column = 0; column < baysX; column += 1) {
      const index = row * baysX + column;
      const label = names[index % names.length];
      objects.push(
        rect(
          `room-${index + 1}`,
          PLAN_LAYERS.rooms.id,
          column * cellWidth + thickness / 2,
          row * cellDepth + thickness / 2,
          cellWidth - thickness,
          cellDepth - thickness,
          { label, category: 'room', props: { roomName: label, areaOverride: false } },
        ),
      );
    }
  }

  // Hosted openings.
  const doors = spec.doorsAtMm ?? [Math.round(width * 0.2), Math.round(width * 0.62)];
  doors.forEach((offset, index) => {
    const doorWidth = 1000;
    objects.push({
      id: `door-${index + 1}`,
      type: 'door',
      layerId: PLAN_LAYERS.openings.id,
      category: 'opening',
      x: Math.max(thickness, Math.min(width - doorWidth, offset)),
      y: 0,
      width: doorWidth,
      strokeWidth: 60,
      color: PLAN_LAYERS.openings.color,
      label: `D-${String(index + 1).padStart(2, '0')}`,
      props: {
        hostWallId: 'w-south',
        positionMm: Math.max(0, offset),
        widthMm: doorWidth,
        heightMm: 2100,
        sillHeightMm: 0,
      },
    });
  });

  const windows = spec.windowsAtMm ?? [Math.round(width * 0.15), Math.round(width * 0.45), Math.round(width * 0.75)];
  windows.forEach((offset, index) => {
    const windowWidth = 1800;
    objects.push({
      id: `window-${index + 1}`,
      type: 'window',
      layerId: PLAN_LAYERS.openings.id,
      category: 'opening',
      x: Math.max(thickness, Math.min(width - windowWidth, offset)),
      y: depth,
      width: windowWidth,
      strokeWidth: 200,
      color: PLAN_LAYERS.openings.color,
      label: `W-${String(index + 1).padStart(2, '0')}`,
      props: {
        hostWallId: 'w-north',
        positionMm: Math.max(0, offset),
        widthMm: windowWidth,
        heightMm: 1500,
        sillHeightMm: 900,
      },
    });
  });

  if (spec.withColumns) {
    const size = spec.columnSizeMm ?? 500;
    let count = 0;
    for (let column = 0; column <= baysX; column += 1) {
      for (let row = 0; row <= baysY; row += 1) {
        const x = Math.round((width / baysX) * column);
        const y = Math.round((depth / baysY) * row);
        count += 1;
        objects.push({
          id: `column-${count}`,
          type: 'column',
          layerId: PLAN_LAYERS.structure.id,
          category: 'structural',
          x: Math.min(width - size, Math.max(0, x - size / 2)),
          y: Math.min(depth - size, Math.max(0, y - size / 2)),
          width: size,
          height: size,
          strokeWidth: 40,
          color: PLAN_LAYERS.structure.color,
          label: `C-${String(count).padStart(2, '0')}`,
          props: { widthMm: size, depthMm: size, heightMm: wallHeight, thicknessMm: size },
        });
      }
    }
  }

  if (spec.withBeams) {
    for (let bay = 1; bay < baysX; bay += 1) {
      const x = Math.round((width / baysX) * bay);
      objects.push({
        id: `beam-x-${bay}`,
        type: 'beam',
        layerId: PLAN_LAYERS.structure.id,
        category: 'structural',
        points: [{ x, y: 0 }, { x, y: depth }],
        strokeWidth: 120,
        color: PLAN_LAYERS.structure.color,
        label: `B-${bay}`,
        props: { depthMm: 600, widthMm: 300, heightMm: 600 },
      });
    }
  }

  if (spec.alignment) {
    objects.push({
      id: 'alignment',
      type: 'beam',
      layerId: PLAN_LAYERS.structure.id,
      category: 'structural',
      points: [{ x: 0, y: Math.round(depth / 2) }, { x: width, y: Math.round(depth / 2) }],
      strokeWidth: 60,
      color: PLAN_LAYERS.structure.color,
      label: 'Road centreline',
      props: { depthMm: 300, widthMm: 300 },
    });
  }

  objects.push({
    id: 'dim-overall',
    type: 'linear-dimension',
    layerId: PLAN_LAYERS.dimensions.id,
    category: 'dimension',
    points: [{ x: 0, y: -900 }, { x: width, y: -900 }],
    label: `${(width / 1000).toFixed(3)} m`,
    strokeWidth: 25,
    color: PLAN_LAYERS.dimensions.color,
    props: { textSizeMm: 240 },
  });
  objects.push({
    id: 'dim-side',
    type: 'linear-dimension',
    layerId: PLAN_LAYERS.dimensions.id,
    category: 'dimension',
    points: [{ x: -900, y: 0 }, { x: -900, y: depth }],
    label: `${(depth / 1000).toFixed(3)} m`,
    strokeWidth: 25,
    color: PLAN_LAYERS.dimensions.color,
    props: { textSizeMm: 240 },
  });

  objects.push({
    id: 'title',
    type: 'text',
    layerId: PLAN_LAYERS.annotations.id,
    category: 'annotation',
    x: 0,
    y: depth + 1400,
    label: spec.title.toUpperCase(),
    color: PLAN_LAYERS.annotations.color,
    props: { textSizeMm: 320 },
  });

  (spec.notes ?? []).forEach((note, index) => {
    objects.push({
      id: `note-${index + 1}`,
      type: 'note',
      layerId: PLAN_LAYERS.annotations.id,
      category: 'annotation',
      x: 0,
      y: depth + 1000 - index * 420,
      label: note,
      color: PLAN_LAYERS.annotations.color,
      props: { textSizeMm: 240 },
    });
  });

  return objects;
}

/**
 * Elevation / section geometry: storey outline, floor lines and labels drawn to
 * scale from the real floor elevations. Used for section and elevation sheets.
 */
export function buildElevation(input: {
  title: string;
  widthMm: number;
  floors: { name: string; elevationM: number; heightM: number }[];
  kind?: 'section' | 'elevation';
}): PlanObject[] {
  const objects: PlanObject[] = [];
  const sorted = [...input.floors].sort((a, b) => a.elevationM - b.elevationM);
  const base = sorted.length ? Math.min(...sorted.map((floor) => floor.elevationM)) : 0;

  objects.push({
    id: 'ground',
    type: 'wall',
    layerId: PLAN_LAYERS.structure.id,
    category: 'structural',
    points: [{ x: -1200, y: 0 }, { x: input.widthMm + 1200, y: 0 }],
    strokeWidth: 120,
    color: PLAN_LAYERS.structure.color,
    label: 'Ground line',
    props: { heightMm: 100, thicknessMm: 120 },
  });

  sorted.forEach((floor, index) => {
    const y = (floor.elevationM - base) * 1000;
    const height = floor.heightM * 1000;
    objects.push({
      id: `slab-${index + 1}`,
      type: 'room',
      layerId: PLAN_LAYERS.structure.id,
      category: 'structural',
      x: 0,
      y,
      width: input.widthMm,
      height: 220,
      strokeWidth: 40,
      color: PLAN_LAYERS.structure.color,
      label: `${floor.name} slab`,
      props: { slab: true },
    });
    objects.push({
      id: `col-${index + 1}-a`,
      type: 'column',
      layerId: PLAN_LAYERS.structure.id,
      category: 'structural',
      x: 0,
      y,
      width: 500,
      height,
      strokeWidth: 30,
      color: PLAN_LAYERS.structure.color,
      label: `${floor.name} column`,
      props: { heightMm: height, widthMm: 500, depthMm: 500 },
    });
    objects.push({
      id: `col-${index + 1}-b`,
      type: 'column',
      layerId: PLAN_LAYERS.structure.id,
      category: 'structural',
      x: input.widthMm - 500,
      y,
      width: 500,
      height,
      strokeWidth: 30,
      color: PLAN_LAYERS.structure.color,
      label: `${floor.name} column`,
      props: { heightMm: height, widthMm: 500, depthMm: 500 },
    });
    objects.push({
      id: `level-${index + 1}`,
      type: 'text',
      layerId: PLAN_LAYERS.annotations.id,
      category: 'annotation',
      x: input.widthMm + 1600,
      y: y + height / 2,
      label: `${floor.name} +${floor.elevationM.toFixed(2)}`,
      color: PLAN_LAYERS.annotations.color,
      props: { textSizeMm: 260 },
    });
  });

  const top = sorted.length
    ? (Math.max(...sorted.map((floor) => floor.elevationM + floor.heightM)) - base) * 1000
    : 3000;
  objects.push({
    id: 'dim-height',
    type: 'linear-dimension',
    layerId: PLAN_LAYERS.dimensions.id,
    category: 'dimension',
    points: [{ x: -600, y: 0 }, { x: -600, y: top }],
    label: `${(top / 1000).toFixed(2)} m`,
    strokeWidth: 25,
    color: PLAN_LAYERS.dimensions.color,
    props: { textSizeMm: 240 },
  });
  objects.push({
    id: 'title',
    type: 'text',
    layerId: PLAN_LAYERS.annotations.id,
    category: 'annotation',
    x: 0,
    y: top + 1200,
    label: input.title.toUpperCase(),
    color: PLAN_LAYERS.annotations.color,
    props: { textSizeMm: 320 },
  });

  return objects;
}

export function planLayers(): PlanLayer[] {
  return Object.values(PLAN_LAYERS).map((layer) => ({ ...layer }));
}

export interface DerivedQuantity {
  elementKey: string;
  kind:
    | 'wall_length'
    | 'wall_surface_area'
    | 'wall_volume'
    | 'room_area'
    | 'column_count'
    | 'column_volume'
    | 'door_count'
    | 'window_count'
    | 'beam_length';
  label: string;
  value: number;
  unit: 'mm' | 'mm2' | 'mm3' | 'count';
  displayUnit: 'm' | 'm2' | 'm3' | 'nr';
}

/**
 * Derive traceable quantities from persisted plan geometry. Values are stored in
 * the internal SI base (mm, mm², mm³); the display unit is separate metadata.
 */
export function derivePlanQuantities(objects: readonly PlanObject[]): DerivedQuantity[] {
  const quantities: DerivedQuantity[] = [];
  for (const object of objects) {
    const props = object.props ?? {};
    if (object.type === 'wall' && object.points && object.points.length >= 2) {
      const [start, end] = object.points;
      const length = Math.hypot(end.x - start.x, end.y - start.y);
      const thickness = Number(props.thicknessMm ?? object.strokeWidth ?? 200);
      const height = Number(props.heightMm ?? 3000);
      quantities.push({
        elementKey: object.id,
        kind: 'wall_length',
        label: `${object.label ?? object.id} length`,
        value: length,
        unit: 'mm',
        displayUnit: 'm',
      });
      quantities.push({
        elementKey: object.id,
        kind: 'wall_volume',
        label: `${object.label ?? object.id} volume`,
        value: length * thickness * height,
        unit: 'mm3',
        displayUnit: 'm3',
      });
      quantities.push({
        elementKey: object.id,
        kind: 'wall_surface_area',
        label: `${object.label ?? object.id} face area`,
        value: length * height * 2,
        unit: 'mm2',
        displayUnit: 'm2',
      });
    }
    if (object.type === 'room') {
      quantities.push({
        elementKey: object.id,
        kind: 'room_area',
        label: `${object.label ?? object.id} area`,
        value: Number(object.width ?? 0) * Number(object.height ?? 0),
        unit: 'mm2',
        displayUnit: 'm2',
      });
    }
    if (object.type === 'column') {
      quantities.push({
        elementKey: object.id,
        kind: 'column_count',
        label: `${object.label ?? object.id} count`,
        value: 1,
        unit: 'count',
        displayUnit: 'nr',
      });
      quantities.push({
        elementKey: object.id,
        kind: 'column_volume',
        label: `${object.label ?? object.id} volume`,
        value: Number(object.width ?? 0) * Number(object.height ?? 0) * Number(props.heightMm ?? 3000),
        unit: 'mm3',
        displayUnit: 'm3',
      });
    }
    if (object.type === 'door' || object.type === 'window') {
      quantities.push({
        elementKey: object.id,
        kind: object.type === 'door' ? 'door_count' : 'window_count',
        label: `${object.label ?? object.id} count`,
        value: 1,
        unit: 'count',
        displayUnit: 'nr',
      });
    }
    if (object.type === 'beam' && object.points && object.points.length >= 2) {
      const [start, end] = object.points;
      quantities.push({
        elementKey: object.id,
        kind: 'beam_length',
        label: `${object.label ?? object.id} length`,
        value: Math.hypot(end.x - start.x, end.y - start.y),
        unit: 'mm',
        displayUnit: 'm',
      });
    }
  }
  return quantities;
}

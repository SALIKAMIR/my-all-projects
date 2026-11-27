import { describe, expect, it } from 'vitest';
import {
  UNITS,
  defaultLayers,
  isInsideWindow,
  crossesWindow,
  normalizeGeometry,
  isAxisAlignedRectangle,
  polygonArea,
  polygonIsValid,
  resizeRectangleCorner,
  type GeometryObject,
} from '../cad/geometry-core';
import { analyzeStructure } from '../cad/structural-analysis';
import { formatLength, parseCoordinateInput, snapAngle, snapToOrtho } from '../cad/units';
import {
  createObjectFromPoints,
  moveObjects,
  copyObjects,
  rotateObjects,
  mirrorObjects,
  offsetObjects,
  extendObjects,
  scaleObjectsByBase,
  trimObjects,
  deleteObjects,
  refreshDimensions,
} from '../cad/commands';
import { DEFAULT_SNAP_SETTINGS, bestSnap } from '../cad/snapping';
import {
  createHostedOpening,
  openingFromObject,
  splitWallPanels,
  wallFromObject,
  wallNetVolumeMm3,
} from '../cad/architectural-objects';
import { buildBuildingModel, toFloorFromApiRow } from '../model-studio/building-model';
import { extractQuantities } from '../quantities/quantities';
import { detectClashes } from '../cad/clash';
import { BUILTIN_COMPONENTS, insertComponent } from '../component-library/component-library';

const layers = defaultLayers();
const wallsLayer = layers[0];

function wall(start = { x: 0, y: 0 }, end = { x: 5000, y: 0 }, thicknessMm = 200, heightMm = 3000): GeometryObject {
  const object = createObjectFromPoints({
    type: 'wall',
    layer: wallsLayer,
    points: [start, end],
    units: UNITS.mm,
    props: { thicknessMm, heightMm },
  });
  if (!object) throw new Error('wall factory failed');
  return object;
}

function column(x: number, y: number, size = 400): GeometryObject {
  return {
    id: `col-${x}-${y}`,
    type: 'column',
    layerId: 'layer-walls',
    x,
    y,
    width: size,
    height: size,
    label: 'Column',
    props: { heightMm: 3000, materialId: 'mat-reinforced-concrete' },
  };
}

describe('coordinate input and units', () => {
  it('parses absolute, relative and polar entry into millimetres', () => {
    const base = { x: 1000, y: 1000 };
    expect(parseCoordinateInput('1200,900', base, 'absolute', UNITS.mm)).toMatchObject({ x: 1200, y: 900 });
    expect(parseCoordinateInput('@500,-250', base, 'absolute', UNITS.mm)).toMatchObject({ x: 1500, y: 750 });
    const polar = parseCoordinateInput('1000<90', base, 'absolute', UNITS.mm);
    expect(polar).not.toBeNull();
    expect(polar!.x).toBeCloseTo(1000, 6);
    expect(polar!.y).toBeCloseTo(2000, 6);
  });

  it('converts display units without mutating stored millimetres', () => {
    expect(formatLength(1000, UNITS.ft)).toContain('3.3');
    expect(formatLength(1000, UNITS.m)).toContain('1.0');
    // Round-tripping through a display unit must return the same millimetres.
    expect(UNITS.ft.toMm(UNITS.ft.fromMm(1234))).toBeCloseTo(1234, 6);
    expect(UNITS.in.toMm(UNITS.in.fromMm(900))).toBeCloseTo(900, 6);
  });

  it('formats feet-and-inches without a 12-inch overflow', () => {
    expect(UNITS.ftin.format(0)).toBe(`0'-0"`);
    expect(UNITS.ftin.format(3048)).toBe(`10'-0"`);
    expect(UNITS.ftin.format(3810)).toBe(`12'-6"`);
    // 15'-11 15/16" must carry into 16'-0", never 15'-12".
    expect(UNITS.ftin.format(4876.8)).toBe(`16'-0"`);
    expect(UNITS.ftin.format(2590.8)).toBe(`8'-6"`);
  });

  it('parses every documented feet-and-inches input form', () => {
    expect(UNITS.ftin.parse(`10'`)).toBeCloseTo(3048, 3);
    expect(UNITS.ftin.parse(`10'-6"`)).toBeCloseTo(3200.4, 3);
    expect(UNITS.ftin.parse(`8'-6 1/2"`)).toBeCloseTo(2603.5, 3);
    expect(UNITS.ftin.parse('126"')).toBeCloseTo(3200.4, 3);
    expect(UNITS.ftin.parse('10.5 ft')).toBeCloseTo(3200.4, 3);
    expect(UNITS.ftin.parse('3200 mm')).toBeCloseTo(3200, 3);
  });

  it('applies ortho and polar tracking constraints', () => {
    const ortho = snapToOrtho({ x: 900, y: 120 }, true);
    expect(ortho.y).toBe(0);
    expect(snapAngle(43, [0, 45, 90])).toBe(45);
    expect(snapAngle(43, null)).toBe(43);
  });
});

describe('snapping engine', () => {
  const object = wall();
  const context = {
    objects: [object],
    layers,
    gridMm: 100,
    settings: { ...DEFAULT_SNAP_SETTINGS, grid: false },
    toleranceMm: 200,
    zoom: 1,
    pan: { x: 0, y: 0 },
  };

  it('snaps to wall end points and mid points using screen-space tolerance', () => {
    const endpoint = bestSnap({ x: 12, y: 8 }, context);
    expect(endpoint?.type).toBe('endpoint');
    expect(endpoint?.point).toEqual({ x: 0, y: 0 });

    const midpoint = bestSnap({ x: 2508, y: 6 }, context);
    expect(midpoint?.type).toBe('midpoint');
    expect(midpoint?.point).toEqual({ x: 2500, y: 0 });

    expect(bestSnap({ x: 2500, y: 5000 }, context)).toBeNull();
  });

  it('falls back to a grid point when no geometry is close', () => {
    const gridSnap = bestSnap(
      { x: 112, y: 87 },
      { ...context, objects: [], settings: { ...DEFAULT_SNAP_SETTINGS } },
    );
    expect(gridSnap?.type).toBe('grid');
    expect(gridSnap?.point).toEqual({ x: 100, y: 100 });
  });
});

describe('editing operations', () => {
  it('moves, copies, rotates and mirrors without mutating the source array', () => {
    const object = wall();
    const source = [object];
    const moved = moveObjects(source, [object.id], 1000, 500);
    expect(moved.objects[0].points).toEqual([
      { x: 1000, y: 500 },
      { x: 6000, y: 500 },
    ]);
    expect(source[0].points?.[0]).toEqual({ x: 0, y: 0 });

    const copied = copyObjects(source, [object.id], 0, 1000);
    expect(copied.objects).toHaveLength(2);
    expect(copied.objects[1].id).not.toBe(object.id);

    const rotated = rotateObjects(source, [object.id], { x: 0, y: 0 }, 90);
    expect(rotated.objects[0].points?.[1].x).toBeCloseTo(0, 6);
    expect(rotated.objects[0].points?.[1].y).toBeCloseTo(5000, 6);

    const mirrored = mirrorObjects(source, [object.id], { x: 0, y: 0 }, { x: 0, y: 1000 });
    const mirroredXs = (mirrored.objects[0].points ?? []).map((point) => point.x);
    expect(Math.min(...mirroredXs)).toBeCloseTo(-5000, 6);
  });

  it('offsets, extends and deletes real geometry', () => {
    const object = wall();
    const offset = offsetObjects([object], [object.id], 500);
    const offsetWall = wallFromObject(offset.objects[offset.objects.length - 1]);
    expect(offset.objects).toHaveLength(2);
    expect(offsetWall).not.toBeNull();
    // Offset copies the wall and displaces it perpendicular to its direction.
    expect(Math.abs(offsetWall!.start.y)).toBeCloseTo(500, 3);

    const boundary = wall({ x: 2000, y: -1000 }, { x: 2000, y: 1000 }, 50);
    const shorter = wall({ x: 0, y: 0 }, { x: 1000, y: 0 }, 100);
    const extended = extendObjects([shorter, boundary], [shorter.id], { x: 1500, y: 0 });
    const extendedWall = wallFromObject(extended.objects[0]);
    expect(extendedWall).not.toBeNull();
    expect(extendedWall!.end.x).toBeCloseTo(2000, 0);

    const removed = deleteObjects([object, boundary], [object.id]);
    expect(removed.objects).toHaveLength(1);
    expect(removed.objects[0].id).toBe(boundary.id);
  });

  it('scales from a base point and trims at a real cutting edge', () => {
    const object = wall();
    const scaled = scaleObjectsByBase([object], [object.id], { x: 0, y: 0 }, 2);
    const scaledWall = wallFromObject(scaled.objects[0]);
    expect(scaledWall).not.toBeNull();
    expect(scaledWall!.end.x).toBeCloseTo(10000, 6);

    const cutter = wall({ x: 2500, y: -1000 }, { x: 2500, y: 1000 }, 50);
    const trimmed = trimObjects([object, cutter], [object.id], { x: 1000, y: 0 });
    expect(trimmed.objects).toHaveLength(2);
    const remaining = wallFromObject(trimmed.objects.find((entry) => entry.id === object.id)!);
    expect(remaining).not.toBeNull();
    expect(remaining!.start.x).toBeCloseTo(2500, 6);
    expect(remaining!.end.x).toBeCloseTo(5000, 6);
  });

  it('refreshes dimension labels from referenced geometry', () => {
    const object = wall();
    const dimension = createObjectFromPoints({
      type: 'linear-dimension',
      layer: wallsLayer,
      points: [object.points![0], object.points![1]],
      units: UNITS.mm,
      props: {
        references: [
          { objectId: object.id, pointIndex: 0 },
          { objectId: object.id, pointIndex: 1 },
        ],
      },
    });
    expect(dimension?.label).toContain('5000');

    const stretched = moveObjects([object, dimension!], [object.id], 0, 0).objects.map((entry) =>
      entry.id === object.id ? { ...entry, points: [{ x: 0, y: 0 }, { x: 6000, y: 0 }] } : entry,
    );
    const refreshed = refreshDimensions(stretched, UNITS.mm);
    expect(refreshed.find((entry) => entry.type === 'linear-dimension')?.label).toContain('6000');
  });

  it('distinguishes window and crossing selection', () => {
    const first = wall();
    const inside = isInsideWindow(first, { x: -100, y: -100 }, { x: 5100, y: 100 });
    expect(inside).toBe(true);
    const crossing = crossesWindow(first, { x: 1000, y: -100 }, { x: 1200, y: 100 });
    expect(crossing).toBe(true);
    expect(isInsideWindow(first, { x: 1000, y: -100 }, { x: 1200, y: 100 })).toBe(false);
  });
});

describe('hosted openings and wall panels', () => {
  it('creates a real door opening in the wall volume', () => {
    const object = wall();
    const wallLike = wallFromObject(object)!;
    const { opening, object: door } = createHostedOpening(wallLike, 'door', 2500, { widthMm: 900 });
    expect(door.type).toBe('door');
    expect(door.props?.hostWallId).toBe(wallLike.id);

    const hosted = openingFromObject(door, wallLike);
    expect(hosted).not.toBeNull();
    expect(hosted!.wallId).toBe(wallLike.id);

    const panels = splitWallPanels(wallLike, [hosted!]);
    const solidArea = panels
      .filter((panel) => panel.kind === 'solid')
      .reduce((total, panel) => total + (panel.uEndMm - panel.uStartMm) * (panel.zEndMm - panel.zStartMm), 0);
    const gross = 5000 * 3000;
    // The full wall height is missing across the 900 mm door width…
    expect(gross - solidArea).toBe(900 * 3000);
    // …and only the 900 mm lintel band is filled above it.
    const lintelArea = panels
      .filter((panel) => panel.kind === 'lintel')
      .reduce((total, panel) => total + (panel.uEndMm - panel.uStartMm) * (panel.zEndMm - panel.zStartMm), 0);
    expect(lintelArea).toBe(900 * 900);
    // The door region contains no solid panel.
    const overlapping = panels.filter((panel) => panel.kind === 'solid' && panel.uStartMm < opening.offsetMm + 900 && panel.uEndMm > opening.offsetMm);
    expect(overlapping).toHaveLength(0);

    expect(wallNetVolumeMm3(wallLike, [hosted!])).toBeCloseTo(5000 * 3000 * 200 - 900 * 2100 * 200, 0);
  });

  it('creates sill and lintel panels for a window', () => {
    const object = wall();
    const wallLike = wallFromObject(object)!;
    const { object: window } = createHostedOpening(wallLike, 'window', 2500, { widthMm: 1200, heightMm: 1500, sillHeightMm: 900 });
    const hosted = openingFromObject(window, wallLike)!;
    const panels = splitWallPanels(wallLike, [hosted]);
    const sill = panels.find((panel) => panel.kind === 'sill');
    const lintel = panels.find((panel) => panel.kind === 'lintel');
    expect(sill?.zStartMm).toBe(0);
    expect(sill?.zEndMm).toBe(900);
    expect(lintel?.zStartMm).toBe(2400);
    expect(lintel?.zEndMm).toBe(3000);
  });

  it('inserts a door component as a hosted, editable drawing object', () => {
    const object = wall();
    const wallLike = wallFromObject(object)!;
    const door = BUILTIN_COMPONENTS.find((component) => component.kind === 'single-door')!;
    const result = insertComponent({
      component: door,
      layer: wallsLayer,
      base: { x: 2500, y: 0 },
      hostWall: wallLike,
      offsetAlongWallMm: 2000,
    });
    expect(result.objects).toHaveLength(1);
    const inserted = result.objects[0];
    expect(inserted.type).toBe('door');
    expect(inserted.props?.hostWallId).toBe(wallLike.id);
    expect(inserted.props?.widthMm).toBe(900);
    expect(openingFromObject(inserted, wallLike)).not.toBeNull();
  });
});

describe('floors and building model', () => {
  it('maps recorded floor elevations to millimetres', () => {
    const floor = toFloorFromApiRow({
      id: 'floor-1',
      name: 'Level 2',
      level: 2,
      elevation_m: 3.2,
      height_m: 3.6,
      building_id: 'b1',
      project_id: 'p1',
    });
    expect(floor.elevationMm).toBe(3200);
    expect(floor.floorToFloorMm).toBe(3600);

    const model = buildBuildingModel({
      building: { id: 'b1', name: 'Block A', project_id: 'p1' },
      floors: [
        { id: 'f1', name: 'Ground', level: 0, elevation_m: 0, height_m: 3.5, building_id: 'b1', project_id: 'p1' },
        { id: 'f2', name: 'Level 1', level: 1, elevation_m: 3.5, height_m: 3.2, building_id: 'b1', project_id: 'p1' },
      ],
    });
    expect(model.floors.map((entry) => entry.elevationMm)).toEqual([0, 3500]);
  });
});

describe('quantity extraction', () => {
  it('derives wall, opening and room quantities from geometry', () => {
    const object = wall();
    const wallLike = wallFromObject(object)!;
    const { object: door } = createHostedOpening(wallLike, 'door', 2500, { widthMm: 900 });
    const room: GeometryObject = {
      id: 'room-1',
      type: 'room',
      layerId: 'layer-rooms',
      points: [
        { x: 0, y: 0 },
        { x: 5000, y: 0 },
        { x: 5000, y: 4000 },
        { x: 0, y: 4000 },
      ],
      label: 'Office',
      props: { name: 'Office', number: 'O-01' },
    };

    const quantities = extractQuantities([
      {
        floorId: 'floor-1',
        projectId: 'project-1',
        heightMm: 3000,
        drawings: [{ drawingId: 'drawing-1', objects: [object, door, room] }],
      },
    ]);

    const wallVolume = quantities.find((entry) => entry.quantityType === 'wall_volume');
    expect(wallVolume?.valueM).toBeCloseTo((5000 * 3000 * 200 - 900 * 2100 * 200) / 1e9, 6);

    const wallLength = quantities.find((entry) => entry.quantityType === 'wall_length');
    expect(wallLength?.valueM).toBeCloseTo(5, 6);

    expect(quantities.find((entry) => entry.quantityType === 'door_count')?.valueM).toBe(1);
    expect(quantities.find((entry) => entry.quantityType === 'window_count')?.valueM ?? 0).toBe(0);

    const roomArea = quantities.find((entry) => entry.quantityType === 'room_area');
    expect(roomArea?.valueM).toBeCloseTo(20, 3);
    expect(quantities.every((entry) => entry.status !== 'unavailable')).toBe(true);
  });

  it('nets legacy openings that only have a position, but not detached ones', () => {
    const object = wall();
    const legacyDoor: GeometryObject = {
      id: 'legacy-door',
      type: 'door',
      layerId: 'layer-openings',
      points: [{ x: 2500, y: 100 }],
      props: { widthMm: 900, heightMm: 2100 },
    };
    const detachedWindow: GeometryObject = {
      id: 'detached-window',
      type: 'window',
      layerId: 'layer-openings',
      points: [{ x: 2500, y: 5000 }],
      props: { widthMm: 1200, heightMm: 1200 },
    };

    const quantities = extractQuantities([
      {
        floorId: 'floor-1',
        projectId: 'project-1',
        heightMm: 3000,
        drawings: [{ drawingId: 'drawing-1', objects: [object, legacyDoor, detachedWindow] }],
      },
    ]);

    const wallVolume = quantities.find((entry) => entry.quantityType === 'wall_volume');
    expect(wallVolume?.valueM).toBeCloseTo((5000 * 3000 * 200 - 900 * 2100 * 200) / 1e9, 6);
    const wallArea = quantities.find((entry) => entry.quantityType === 'wall_surface_area');
    expect(wallArea?.valueM).toBeCloseTo((5000 * 3000 * 2 - 900 * 2100 * 2) / 1e6, 6);
  });
});

describe('clash detection', () => {
  it('reports a genuine wall/column intersection', () => {
    const object = wall();
    const clashes = detectClashes([
      {
        floorId: 'floor-1',
        heightMm: 3000,
        elevationMm: 0,
        drawings: [{ drawingId: 'drawing-1', objects: [object, column(900, -200)] }],
      },
    ]);
    const hard = clashes.find((entry) => entry.elementA === object.id || entry.elementB === object.id);
    expect(hard).toBeDefined();
    expect(hard?.type).toBe('hard');
    expect(hard?.overlapMm2).toBeGreaterThan(0);
  });

  it('does not report separated geometry as a clash', () => {
    const object = wall();
    const clashes = detectClashes([
      {
        floorId: 'floor-1',
        heightMm: 3000,
        elevationMm: 0,
        drawings: [{ drawingId: 'drawing-1', objects: [object, column(8000, 0)] }],
      },
    ]);
    expect(clashes).toHaveLength(0);
  });
});

describe('room polygon editing and validation', () => {
  it('rejects self-intersecting and degenerate polygons', () => {
    expect(polygonIsValid([
      { x: 0, y: 0 },
      { x: 4000, y: 4000 },
      { x: 4000, y: 0 },
      { x: 0, y: 4000 },
    ])).toBe(false);
    expect(polygonIsValid([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 0 }])).toBe(false);
    expect(polygonIsValid([{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }])).toBe(false);
  });

  it('accepts a rectangle and an intentional L-shaped room', () => {
    const rectangle = [
      { x: 0, y: 0 },
      { x: 4000, y: 0 },
      { x: 4000, y: 3000 },
      { x: 0, y: 3000 },
    ];
    expect(polygonIsValid(rectangle)).toBe(true);
    expect(polygonArea(rectangle)).toBeCloseTo(12_000_000, 0);
    const lShape = [
      { x: 0, y: 0 },
      { x: 6000, y: 0 },
      { x: 6000, y: 3000 },
      { x: 3000, y: 3000 },
      { x: 3000, y: 5000 },
      { x: 0, y: 5000 },
    ];
    expect(polygonIsValid(lShape)).toBe(true);
    expect(polygonArea(lShape)).toBeCloseTo(24_000_000, 0);
  });
});

describe('rectangular room corner editing', () => {
  const room = [
    { x: 0, y: 0 },
    { x: 4000, y: 0 },
    { x: 4000, y: 3000 },
    { x: 0, y: 3000 },
  ];

  it('recognises only right-angled four-sided boundaries as rectangles', () => {
    expect(isAxisAlignedRectangle(room)).toBe(true);
    expect(isAxisAlignedRectangle([...room.slice(0, 3), { x: 500, y: 2500 }])).toBe(false);
    expect(isAxisAlignedRectangle([room[0], room[1], room[2]])).toBe(false);
  });

  it('resizes a corner while keeping the opposite corner and right angles', () => {
    const resized = resizeRectangleCorner(room, 0, { x: -600, y: -400 });
    expect(resized[2]).toEqual({ x: 4000, y: 3000 });
    expect(resized[0]).toEqual({ x: -600, y: -400 });
    expect(isAxisAlignedRectangle(resized)).toBe(true);
    expect(polygonIsValid(resized)).toBe(true);
    expect(polygonArea(resized)).toBeCloseTo(4600 * 3400, 3);
  });

  it('keeps the winding order when dragging an opposite corner', () => {
    const resized = resizeRectangleCorner(room, 2, { x: 5200, y: 3900 });
    expect(isAxisAlignedRectangle(resized)).toBe(true);
    expect(resized[0]).toEqual({ x: 0, y: 0 });
    expect(polygonArea(resized)).toBeCloseTo(5200 * 3900, 3);
  });
});

describe('preliminary structural review', () => {
  it('flags an unsupported beam and traces the warning back to its element', () => {
    const beam = createObjectFromPoints({ type: 'beam', layer: wallsLayer, points: [{ x: 0, y: 0 }, { x: 5000, y: 0 }], units: UNITS.mm });
    expect(beam).not.toBeNull();
    const report = analyzeStructure({ objects: [beam!], layers, units: 'mm', meta: {} });
    const review = report.elements.find((element) => element.id === beam!.id);
    expect(review).toBeDefined();
    expect(review!.warnings.join(' ')).toMatch(/no connected support/i);
    expect(review!.status).toBe('red');
    expect(report.disclaimer).toMatch(/not a structural safety certification/i);
    expect(report.limitations.join(' ')).toMatch(/qualified structural engineer/i);
  });

  it('reports missing material and passes a supported beam as review-required', () => {
    const beam = createObjectFromPoints({ type: 'beam', layer: wallsLayer, points: [{ x: 0, y: 0 }, { x: 4000, y: 0 }], units: UNITS.mm });
    const report = analyzeStructure({
      objects: [
        beam!,
        column(0, 0),
        column(4000, 0),
      ],
      layers,
      units: 'mm',
      meta: {},
    });
    const review = report.elements.find((element) => element.id === beam!.id)!;
    expect(review.connected.length).toBe(2);
    expect(review.warnings).toHaveLength(0);
    expect(review.missing.join(' ')).toMatch(/material/i);
    expect(review.status).toBe('yellow');
  });

  it('warns when no vertical support exists in the drawing', () => {
    const report = analyzeStructure({ objects: [], layers, units: 'mm', meta: {} });
    expect(report.summary.elementCount).toBe(0);
    expect(report.globalWarnings.join(' ')).toMatch(/no structural elements/i);
    expect(report.assumptions.join(' ')).toMatch(/proximity/i);
  });
});

describe('legacy geometry compatibility', () => {
  it('loads a legacy record without the newer engineering fields', () => {
    const geometry = normalizeGeometry({
      objects: [
        {
          id: 'legacy-1',
          type: 'wall',
          x: 0,
          y: 0,
          width: 4000,
          height: 200,
        },
      ],
    });
    expect(geometry.objects).toHaveLength(1);
    expect(geometry.objects[0].id).toBe('legacy-1');
    expect(geometry.layers.length).toBeGreaterThan(0);
    expect(geometry.units).toBe('mm');
  });
});

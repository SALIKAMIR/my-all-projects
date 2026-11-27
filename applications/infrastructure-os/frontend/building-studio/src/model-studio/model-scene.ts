/**
 * Three.js model scene builder and camera controller for the Model Studio.
 *
 * Responsibilities are kept apart inside this module:
 *   - scene construction from real floors / drawings / model elements
 *   - wall panels with genuine door and window openings
 *   - material application
 *   - camera modes: orbit, free-fly, first-person
 *   - view presets, visual modes, section clipping, selection raycasting
 *
 * World scale is 1 unit = 1 millimetre. Plan X → world X, plan Y → world Z,
 * floor elevation → world Y.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GeometryLayer, GeometryObject, Point } from '../cad/geometry-core';
import { boundsOf, circleRadius, ellipseRadii } from '../cad/geometry-core';
import {
  openingFromObject,
  placeOpening,
  splitWallPanels,
  wallFromObject,
  type HostedOpening,
  type WallLike,
} from '../cad/architectural-objects';
import { MATERIAL_LIBRARY, materialById, type MaterialDefinition } from '../cad/materials';

export type VisualMode = 'shaded' | 'shaded-edges' | 'wireframe' | 'xray' | 'transparent';
export type CameraMode = 'orbit' | 'fly' | 'firstperson';
export type ViewPreset = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom' | 'iso';
export type Projection = 'perspective' | 'orthographic';

export interface SceneDrawing {
  drawingId: string;
  title: string;
  objects: GeometryObject[];
  layers: GeometryLayer[];
}

export interface FloorSceneInput {
  floorId: string;
  name: string;
  level: number;
  elevationMm: number;
  heightMm: number;
  visible?: boolean;
  drawings: SceneDrawing[];
}

export interface SectionState {
  enabled: boolean;
  axis: 'x' | 'y' | 'z';
  offsetMm: number;
  flipped: boolean;
  showPlane: boolean;
}

export const DEFAULT_SECTION: SectionState = {
  enabled: false,
  axis: 'z',
  offsetMm: 0,
  flipped: false,
  showPlane: false,
};

export interface ElementMeta {
  elementId: string;
  floorId: string;
  drawingId: string;
  type: string;
  name: string;
}

export interface SceneBuildResult {
  group: THREE.Group;
  meshes: THREE.Mesh[];
  materials: THREE.Material[];
  floorGroups: Map<string, THREE.Group>;
  elementBoxes: Map<string, THREE.Box3>;
}

interface BuildContext {
  materials: Map<string, THREE.MeshStandardMaterial>;
  created: THREE.Material[];
  meshes: THREE.Mesh[];
  edges: THREE.LineSegments[];
  elementBoxes: Map<string, THREE.Box3>;
  visualMode: VisualMode;
  materialOverrides: Map<string, MaterialDefinition>;
}

const FLOOR_THICKNESS_MM = 60;

function meshMaterial(context: BuildContext, definition: MaterialDefinition): THREE.MeshStandardMaterial {
  const existing = context.materials.get(definition.id);
  if (existing) return existing;
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(definition.color),
    roughness: definition.roughness,
    metalness: definition.metalness,
    transparent: definition.opacity < 1,
    opacity: definition.opacity,
    side: THREE.DoubleSide,
  });
  material.name = definition.id;
  material.userData.baseOpacity = definition.opacity;
  context.materials.set(definition.id, material);
  context.created.push(material);
  return material;
}

export function buildModelScene(
  floors: readonly FloorSceneInput[],
  orderedMaterials: readonly MaterialDefinition[],
  materialAssignments: Record<string, string>,
  visualMode: VisualMode = 'shaded',
): SceneBuildResult {
  const context: BuildContext = {
    materials: new Map(),
    created: [],
    meshes: [],
    edges: [],
    elementBoxes: new Map(),
    visualMode,
    materialOverrides: new Map([...MATERIAL_LIBRARY, ...orderedMaterials].map((material) => [material.id, material])),
  };
  const root = new THREE.Group();
  root.name = 'model-root';
  const floorGroups = new Map<string, THREE.Group>();

  for (const floor of floors) {
    const floorGroup = new THREE.Group();
    floorGroup.name = `floor-${floor.name}`;
    floorGroup.position.y = floor.elevationMm;
    floorGroup.visible = floor.visible ?? true;
    floorGroup.userData = { floorId: floor.floorId, kind: 'floor' };
    floorGroups.set(floor.floorId, floorGroup);

    // Real floor plate so levels read as storeys, not floating slabs.
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#2A313A', roughness: 0.95, metalness: 0, transparent: true, opacity: 0.35 }),
    );
    plate.name = `plate-${floor.floorId}`;
    plate.visible = false;
    plate.userData = { floorId: floor.floorId, kind: 'plate' };
    floorGroup.add(plate);

    for (const drawing of floor.drawings) {
      const drawingGroup = new THREE.Group();
      drawingGroup.name = `drawing-${drawing.drawingId}`;
      drawingGroup.userData = { drawingId: drawing.drawingId, floorId: floor.floorId };
      floorGroup.add(drawingGroup);
      buildDrawing(drawingGroup, drawing, floor, context, materialAssignments);
    }

    root.add(floorGroup);
  }

  applyVisualMode([...context.materials.values()], context.edges, visualMode);
  return {
    group: root,
    meshes: context.meshes,
    materials: context.created,
    floorGroups,
    elementBoxes: context.elementBoxes,
  };
}

function buildDrawing(
  parent: THREE.Group,
  drawing: SceneDrawing,
  floor: FloorSceneInput,
  context: BuildContext,
  materialAssignments: Record<string, string>,
): void {
  const hiddenLayers = new Set(drawing.layers.filter((layer) => !layer.visible).map((layer) => layer.id));
  const visibleObjects = drawing.objects.filter((object) => !(object.layerId && hiddenLayers.has(object.layerId)));
  const walls = visibleObjects.map((object) => wallFromObject(object)).filter((wall): wall is WallLike => Boolean(wall));
  const wallById = new Map(walls.map((wall) => [wall.id, wall]));

  const openings: HostedOpening[] = [];
  for (const object of visibleObjects) {
    if (object.type !== 'door' && object.type !== 'window') continue;
    const hostId = object.props?.hostWallId as string | undefined;
    const hostWall = hostId ? wallById.get(hostId) : nearestWallForOpening(object, walls);
    const opening = openingFromObject(object, hostWall ?? null);
    if (opening) openings.push(opening);
  }

  for (const object of visibleObjects) {
    switch (object.type) {
      case 'wall': {
        const wall = wallFromObject(object);
        if (wall) buildWall(parent, wall, object, openings, floor, drawing, context, materialAssignments);
        break;
      }
      case 'door':
      case 'window':
        buildOpening(parent, object, walls, openings, floor, drawing, context, materialAssignments);
        break;
      case 'column':
        buildColumn(parent, object, floor, drawing, context, materialAssignments);
        break;
      case 'beam':
        buildBeam(parent, object, floor, drawing, context, materialAssignments);
        break;
      case 'slab':
        buildSlab(parent, object, floor, drawing, context, materialAssignments);
        break;
      case 'stair':
        buildStair(parent, object, floor, drawing, context, materialAssignments);
        break;
      case 'rectangle':
        // Library furniture, fixtures and equipment are stored as outlined
        // footprints; extrude them to their recorded height so insertion into
        // the 3D model is real geometry, not a flat annotation.
        if (object.props?.componentKind) {
          buildComponentBox(parent, object, floor, drawing, context, materialAssignments);
        }
        break;
      case 'room':
        buildRoomFloor(parent, object, floor, drawing, context, materialAssignments);
        break;
      case 'circle': {
        const radius = circleRadius(object);
        const centre = object.points?.[0];
        if (centre && radius > 0) {
          const cylinder = new THREE.Mesh(
            new THREE.CylinderGeometry(radius, radius, 200, 32),
            meshMaterial(context, resolveMaterial(object, context, materialAssignments)),
          );
          cylinder.position.set(centre.x, 100, centre.y);
          cylinder.rotation.x = 0;
          registerMesh(context, cylinder, parent, {
            elementId: object.id,
            floorId: floor.floorId,
            drawingId: drawing.drawingId,
            type: 'circle',
            name: object.label ?? 'Circle',
          });
        }
        break;
      }
      default:
        break;
    }
  }
}

function resolveMaterial(
  object: GeometryObject,
  context: BuildContext,
  materialAssignments: Record<string, string>,
): MaterialDefinition {
  const assignedId = materialAssignments[object.id] ?? (object.props?.materialId as string | undefined);
  const definition = materialById(assignedId, [...context.materialOverrides.values()]);
  if (object.color && !assignedId) {
    return { ...definition, id: `${definition.id}-${object.color.toUpperCase()}`, color: object.color };
  }
  return definition;
}

function registerMesh(context: BuildContext, mesh: THREE.Mesh, parent: THREE.Group, meta: ElementMeta): void {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { ...meta, kind: 'element' };
  mesh.name = `${meta.type}-${meta.elementId}`;
  parent.add(mesh);
  context.meshes.push(mesh);

  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry),
    new THREE.LineBasicMaterial({ color: '#0B1016', transparent: true, opacity: 0.55 }),
  );
  edges.userData = { attachTo: meta.elementId };
  edges.visible = context.visualMode === 'shaded-edges';
  edges.renderOrder = 1;
  mesh.add(edges);
  context.edges.push(edges);

  const box = new THREE.Box3().setFromObject(mesh);
  const existing = context.elementBoxes.get(meta.elementId);
  if (existing) existing.union(box);
  else context.elementBoxes.set(meta.elementId, box);
}

function buildWall(
  parent: THREE.Group,
  wall: WallLike,
  object: GeometryObject,
  openings: readonly HostedOpening[],
  floor: FloorSceneInput,
  drawing: SceneDrawing,
  context: BuildContext,
  materialAssignments: Record<string, string>,
): void {
  const length = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
  if (length < 1) return;
  const angle = Math.atan2(wall.end.y - wall.start.y, wall.end.x - wall.start.x);
  const material = meshMaterial(context, resolveMaterial(object, context, materialAssignments));
  const wallOpenings = openings.filter((opening) => opening.wallId === wall.id);
  const panels = splitWallPanels(wall, wallOpenings);

  for (const panel of panels) {
    const panelLength = panel.uEndMm - panel.uStartMm;
    const panelHeight = panel.zEndMm - panel.zStartMm;
    if (panelLength <= 0 || panelHeight <= 0) continue;
    const geometry = new THREE.BoxGeometry(panelLength, panelHeight, panel.thicknessMm);
    const mesh = new THREE.Mesh(geometry, material);
    const centreU = (panel.uStartMm + panel.uEndMm) / 2;
    const worldX = wall.start.x + Math.cos(angle) * centreU;
    const worldZ = wall.start.y + Math.sin(angle) * centreU;
    mesh.position.set(worldX, wall.baseElevationMm + (panel.zStartMm + panel.zEndMm) / 2, worldZ);
    mesh.rotation.y = -angle;
    registerMesh(context, mesh, parent, {
      elementId: object.id,
      floorId: floor.floorId,
      drawingId: drawing.drawingId,
      type: panel.kind === 'solid' ? 'wall' : `wall-${panel.kind}`,
      name: object.label ?? 'Wall',
    });
  }
}

function nearestWallForOpening(object: GeometryObject, walls: readonly WallLike[]): WallLike | null {
  const point = object.points?.[0] ?? { x: (object.x ?? 0) + (object.width ?? 0) / 2, y: (object.y ?? 0) + (object.height ?? 0) / 2 };
  let best: WallLike | null = null;
  let bestDistance = Infinity;
  for (const wall of walls) {
    const dx = wall.end.x - wall.start.x;
    const dy = wall.end.y - wall.start.y;
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((point.x - wall.start.x) * dx + (point.y - wall.start.y) * dy) / len2));
    const closest = { x: wall.start.x + t * dx, y: wall.start.y + t * dy };
    const distance = Math.hypot(point.x - closest.x, point.y - closest.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = wall;
    }
  }
  return best;
}

function buildOpening(
  parent: THREE.Group,
  object: GeometryObject,
  walls: readonly WallLike[],
  openings: readonly HostedOpening[],
  floor: FloorSceneInput,
  drawing: SceneDrawing,
  context: BuildContext,
  materialAssignments: Record<string, string>,
): void {
  const hostId = object.props?.hostWallId as string | undefined;
  const wall = hostId ? walls.find((entry) => entry.id === hostId) : nearestWallForOpening(object, walls);
  const opening = openingFromObject(object, wall ?? null);
  if (!opening || !wall) return;
  const placement = placeOpening(opening, wall);
  const width = Math.max(100, opening.widthMm);
  const height = Math.max(100, opening.heightMm);
  const thickness = Math.max(60, wall.thicknessMm);
  const angle = Math.atan2(wall.end.y - wall.start.y, wall.end.x - wall.start.x);

  if (opening.kind === 'window') {
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(width - 60, height - 80, Math.min(30, thickness / 3)),
      meshMaterial(context, materialById('mat-glass', [...context.materialOverrides.values()])),
    );
    glass.position.set(placement.mid.x, wall.baseElevationMm + opening.sillHeightMm + height / 2, placement.mid.y);
    glass.rotation.y = -angle;
    registerMesh(context, glass, parent, {
      elementId: object.id,
      floorId: floor.floorId,
      drawingId: drawing.drawingId,
      type: 'window',
      name: object.label ?? 'Window',
    });
    const sill = new THREE.Mesh(
      new THREE.BoxGeometry(width + 80, 40, thickness + 60),
      meshMaterial(context, materialById('mat-stone', [...context.materialOverrides.values()])),
    );
    sill.position.set(placement.mid.x, wall.baseElevationMm + opening.sillHeightMm - 20, placement.mid.y);
    sill.rotation.y = -angle;
    registerMesh(context, sill, parent, {
      elementId: `${object.id}-sill`,
      floorId: floor.floorId,
      drawingId: drawing.drawingId,
      type: 'window-sill',
      name: 'Window sill',
    });
    return;
  }

  const leaf = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(40, width * 0.92), Math.max(40, height - 40), Math.max(35, thickness * 0.18)),
    meshMaterial(context, resolveMaterial(object, context, materialAssignments)),
  );
  leaf.position.set(placement.mid.x, wall.baseElevationMm + height / 2, placement.mid.y);
  leaf.rotation.y = -angle;
  registerMesh(context, leaf, parent, {
    elementId: object.id,
    floorId: floor.floorId,
    drawingId: drawing.drawingId,
    type: 'door',
    name: object.label ?? 'Door',
  });

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(width + 90, 60, thickness + 40),
    meshMaterial(context, materialById('mat-aluminium', [...context.materialOverrides.values()])),
  );
  frame.position.set(placement.mid.x, wall.baseElevationMm + height, placement.mid.y);
  frame.rotation.y = -angle;
  registerMesh(context, frame, parent, {
    elementId: `${object.id}-head`,
    floorId: floor.floorId,
    drawingId: drawing.drawingId,
    type: 'door-head',
    name: 'Door head',
  });
  void openings;
}

function buildColumn(
  parent: THREE.Group,
  object: GeometryObject,
  floor: FloorSceneInput,
  drawing: SceneDrawing,
  context: BuildContext,
  materialAssignments: Record<string, string>,
): void {
  const box = boundsOf(object);
  const height = (object.props?.heightMm as number) ?? floor.heightMm;
  const base = (object.props?.baseElevationMm as number) ?? 0;
  if (box.width < 1 || box.height < 1) return;
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(box.width, height, box.height),
    meshMaterial(context, resolveMaterial(object, context, materialAssignments)),
  );
  mesh.position.set(box.cx, base + height / 2, box.cy);
  registerMesh(context, mesh, parent, {
    elementId: object.id,
    floorId: floor.floorId,
    drawingId: drawing.drawingId,
    type: 'column',
    name: object.label ?? 'Column',
  });
}

function buildBeam(
  parent: THREE.Group,
  object: GeometryObject,
  floor: FloorSceneInput,
  drawing: SceneDrawing,
  context: BuildContext,
  materialAssignments: Record<string, string>,
): void {
  const points = object.points ?? [];
  if (points.length < 2) return;
  const [a, b] = points;
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < 1) return;
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const depth = (object.props?.depthMm as number) ?? 300;
  const width = (object.props?.widthMm as number) ?? 250;
  const base = (object.props?.baseElevationMm as number) ?? Math.max(0, floor.heightMm - depth - 300);
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(length, depth, width),
    meshMaterial(context, resolveMaterial(object, context, materialAssignments)),
  );
  mesh.position.set((a.x + b.x) / 2, base + depth / 2, (a.y + b.y) / 2);
  mesh.rotation.y = -angle;
  registerMesh(context, mesh, parent, {
    elementId: object.id,
    floorId: floor.floorId,
    drawingId: drawing.drawingId,
    type: 'beam',
    name: object.label ?? 'Beam',
  });
}

function buildSlab(
  parent: THREE.Group,
  object: GeometryObject,
  floor: FloorSceneInput,
  drawing: SceneDrawing,
  context: BuildContext,
  materialAssignments: Record<string, string>,
): void {
  const points = object.points ?? [];
  if (points.length < 3) return;
  const thickness = (object.props?.thicknessMm as number) ?? 200;
  const base = (object.props?.baseElevationMm as number) ?? -thickness;
  const shape = new THREE.Shape(points.map((point) => new THREE.Vector2(point.x, point.y)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geometry.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, meshMaterial(context, resolveMaterial(object, context, materialAssignments)));
  mesh.position.y = base + thickness;
  registerMesh(context, mesh, parent, {
    elementId: object.id,
    floorId: floor.floorId,
    drawingId: drawing.drawingId,
    type: 'slab',
    name: object.label ?? 'Slab',
  });
}

function buildStair(
  parent: THREE.Group,
  object: GeometryObject,
  floor: FloorSceneInput,
  drawing: SceneDrawing,
  context: BuildContext,
  materialAssignments: Record<string, string>,
): void {
  const box = boundsOf(object);
  if (box.width < 100 || box.height < 100) return;
  const risers = Math.max(4, Math.min(30, (object.props?.risers as number) ?? 16));
  const riserHeight = floor.heightMm / risers;
  const treadDepth = box.height / risers;
  const material = meshMaterial(context, resolveMaterial(object, context, materialAssignments));
  for (let index = 0; index < risers; index += 1) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(box.width, riserHeight * (index + 1), treadDepth), material);
    step.position.set(box.cx, (riserHeight * (index + 1)) / 2, box.y + treadDepth * (index + 0.5));
    registerMesh(context, step, parent, {
      elementId: `${object.id}-step-${index}`,
      floorId: floor.floorId,
      drawingId: drawing.drawingId,
      type: 'stair-step',
      name: `Stair step ${index + 1}`,
    });
  }
}

function buildComponentBox(
  parent: THREE.Group,
  object: GeometryObject,
  floor: FloorSceneInput,
  drawing: SceneDrawing,
  context: BuildContext,
  materialAssignments: Record<string, string>,
): void {
  const box = boundsOf(object);
  const height = Math.max(40, Number(object.props?.heightMm ?? 750));
  const base = Number(object.props?.baseElevationMm ?? 0);
  if (box.width < 10 || box.height < 10) return;
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(box.width, height, box.height),
    meshMaterial(context, resolveMaterial(object, context, materialAssignments)),
  );
  mesh.position.set(box.cx, base + height / 2, box.cy);
  registerMesh(context, mesh, parent, {
    elementId: object.id,
    floorId: floor.floorId,
    drawingId: drawing.drawingId,
    type: 'component',
    name: object.label ?? String(object.props?.componentName ?? 'Component'),
  });
}

function buildRoomFloor(
  parent: THREE.Group,
  object: GeometryObject,
  floor: FloorSceneInput,
  drawing: SceneDrawing,
  context: BuildContext,
  materialAssignments: Record<string, string>,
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
  const shape = new THREE.Shape(points.map((point) => new THREE.Vector2(point.x, point.y)));
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateX(Math.PI / 2);
  const material = meshMaterial(context, {
    ...resolveMaterial(object, context, materialAssignments),
    id: `room-floor-${object.id}`,
    opacity: 0.24,
  }).clone();
  material.transparent = true;
  material.opacity = 0.24;
  material.userData.baseOpacity = 0.24;
  context.created.push(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = 4;
  registerMesh(context, mesh, parent, {
    elementId: object.id,
    floorId: floor.floorId,
    drawingId: drawing.drawingId,
    type: 'room',
    name: object.label ?? 'Room',
  });
}

export function applyVisualMode(
  materials: readonly THREE.Material[],
  edges: readonly THREE.LineSegments[],
  mode: VisualMode,
): void {
  edges.forEach((edge) => {
    edge.visible = mode === 'shaded-edges' || mode === 'wireframe';
  });
  materials.forEach((material) => {
    (material as THREE.MeshStandardMaterial).wireframe = mode === 'wireframe';
    material.transparent = mode === 'xray' || mode === 'transparent' || material.opacity < 1;
    if (mode === 'xray') {
      material.opacity = 0.22;
      material.depthWrite = false;
    } else if (mode === 'transparent') {
      material.opacity = 0.55;
      material.depthWrite = false;
    } else {
      const base = Number(material.userData?.baseOpacity);
      material.opacity = Number.isFinite(base) ? base : 1;
      material.transparent = material.opacity < 1;
      material.depthWrite = true;
    }
    material.needsUpdate = true;
  });
}

export function sectionPlane(state: SectionState): THREE.Plane {
  const normal =
    state.axis === 'x' ? new THREE.Vector3(-1, 0, 0) : state.axis === 'y' ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(0, 0, -1);
  if (state.flipped) normal.negate();
  const plane = new THREE.Plane(normal, state.flipped ? -state.offsetMm : state.offsetMm);
  return plane;
}

export interface ViewportOptions {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
  onSelectionChange?: (ids: string[]) => void;
  onCameraModeChange?: (mode: CameraMode) => void;
  onReady?: () => void;
}

export interface DisposableScene {
  group: THREE.Group;
  meshes: THREE.Mesh[];
  materials: THREE.Material[];
  floorGroups: Map<string, THREE.Group>;
  elementBoxes: Map<string, THREE.Box3>;
  dispose: () => void;
}

/**
 * Owns the renderer, scene, both cameras and the interaction modes. All scene
 * content is rebuilt from data, never mutated in place, so visibility and
 * selection state stay predictable.
 */
export class ModelViewport {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  perspectiveCamera: THREE.PerspectiveCamera;
  orthographicCamera: THREE.OrthographicCamera;
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  controls: OrbitControls;
  projection: Projection = 'perspective';
  cameraMode: CameraMode = 'orbit';
  visualMode: VisualMode = 'shaded-edges';
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private content: DisposableScene | null = null;
  private sectionState: SectionState = { ...DEFAULT_SECTION };
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private selection: string[] = [];
  private selectionHelper: THREE.Box3Helper | null = null;
  private sectionHelper: THREE.Mesh | null = null;
  private keys = new Set<string>();
  private dragging = false;
  private lastPointer = { x: 0, y: 0 };
  private moveSpeed = 6000;
  private clock = new THREE.Clock();
  private frame = 0;
  private resizeObserver: ResizeObserver | null = null;
  private disposed = false;
  private onSelectionChange?: (ids: string[]) => void;
  private onCameraModeChange?: (mode: CameraMode) => void;
  private grid: THREE.GridHelper;

  constructor(options: ViewportOptions) {
    this.canvas = options.canvas;
    this.container = options.container;
    this.onSelectionChange = options.onSelectionChange;
    this.onCameraModeChange = options.onCameraModeChange;

    this.renderer = new THREE.WebGLRenderer({ canvas: options.canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setClearColor(new THREE.Color('#0E141B'), 1);
    this.renderer.localClippingEnabled = true;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#0E141B', 120000, 400000);

    this.perspectiveCamera = new THREE.PerspectiveCamera(50, 1, 10, 4_000_000);
    this.perspectiveCamera.position.set(22000, 16000, 26000);
    this.orthographicCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 4_000_000);
    this.camera = this.perspectiveCamera;

    this.controls = new OrbitControls(this.perspectiveCamera, options.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.screenSpacePanning = false;
    this.controls.maxDistance = 500_000;
    this.controls.minDistance = 200;
    this.controls.target.set(0, 2000, 0);

    this.scene.add(new THREE.HemisphereLight('#ffffff', '#2a3340', 1.6));
    const sun = new THREE.DirectionalLight('#ffffff', 2.2);
    sun.position.set(30000, 60000, 20000);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight('#9BC4FF', 0.7);
    fill.position.set(-30000, 20000, -20000);
    this.scene.add(fill);

    this.grid = new THREE.GridHelper(120000, 60, '#22405A', '#1A2733');
    this.grid.position.y = -1;
    this.scene.add(this.grid);

    this.attachInteractions();
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(options.container);
    this.animate();
    options.onReady?.();
  }

  private attachInteractions(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', this.preventDefault);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  private preventDefault = (event: Event) => event.preventDefault();

  private handlePointerDown = (event: PointerEvent) => {
    this.canvas.focus();
    if (this.cameraMode !== 'orbit') {
      this.dragging = true;
      this.lastPointer = { x: event.clientX, y: event.clientY };
      if (this.cameraMode === 'firstperson') {
        this.canvas.requestPointerLock?.();
      }
      return;
    }
    this.lastPointer = { x: event.clientX, y: event.clientY };
  };

  private handlePointerMove = (event: PointerEvent) => {
    if (this.cameraMode !== 'orbit' && (this.dragging || document.pointerLockElement === this.canvas)) {
      const dx = event.clientX - this.lastPointer.x;
      const dy = event.clientY - this.lastPointer.y;
      this.lastPointer = { x: event.clientX, y: event.clientY };
      if (Math.abs(dx) + Math.abs(dy) === 0) return;
      const euler = new THREE.Euler(0, 0, 0, 'YXZ');
      euler.setFromQuaternion(this.camera.quaternion);
      euler.y -= dx * 0.0025;
      euler.x -= dy * 0.0025;
      euler.x = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, euler.x));
      this.camera.quaternion.setFromEuler(euler);
    }
  };

  private handlePointerUp = (event: PointerEvent) => {
    const moved = Math.hypot(event.clientX - this.lastPointer.x, event.clientY - this.lastPointer.y);
    if (this.cameraMode !== 'orbit') {
      this.dragging = false;
      return;
    }
    if (moved < 4) this.pick(event);
  };

  private handleWheel = (event: WheelEvent) => {
    if (this.cameraMode === 'orbit') return; // OrbitControls handles it
    event.preventDefault();
    const direction = new THREE.Vector3();
    this.camera.getWorldDirection(direction);
    this.camera.position.addScaledVector(direction, event.deltaY * 6);
  };

  private handleKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
    this.keys.add(event.code);
    if (event.code === 'Escape') this.setCameraMode('orbit');
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  };

  private handleKeyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.code);
  };

  private pick(event: PointerEvent): void {
    if (!this.content) return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const visibleMeshes = this.content.meshes.filter((mesh) => {
      let node: THREE.Object3D | null = mesh;
      while (node) {
        if (!node.visible) return false;
        node = node.parent;
      }
      return true;
    });
    const hits = this.raycaster.intersectObjects(visibleMeshes, false);
    const meta = hits[0]?.object.userData as ElementMeta | undefined;
    if (!meta?.elementId) {
      this.setSelection([]);
      return;
    }
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    this.setSelection(additive ? [...new Set([...this.selection, meta.elementId])] : [meta.elementId]);
  }

  setSelection(ids: string[]): void {
    this.selection = ids;
    if (this.selectionHelper) {
      this.scene.remove(this.selectionHelper);
      this.selectionHelper.geometry.dispose();
      (this.selectionHelper.material as THREE.Material).dispose();
      this.selectionHelper = null;
    }
    if (ids.length && this.content) {
      const box = new THREE.Box3();
      let hasBox = false;
      for (const id of ids) {
        const elementBox = this.content.elementBoxes.get(id);
        if (!elementBox) continue;
        box.union(elementBox);
        hasBox = true;
      }
      if (hasBox && !box.isEmpty()) {
        this.selectionHelper = new THREE.Box3Helper(box, new THREE.Color('#F2B24A'));
        this.scene.add(this.selectionHelper);
      }
    }
    this.onSelectionChange?.(ids);
  }

  getSelection(): string[] {
    return [...this.selection];
  }

  setContent(build: (visualMode: VisualMode) => DisposableScene): void {
    if (this.content) {
      this.scene.remove(this.content.group);
      this.content.dispose();
    }
    const content = build(this.visualMode);
    this.scene.add(content.group);
    this.content = content;
    this.applySection();
    this.frameModel();
    this.setSelection(this.selection.filter((id) => content.elementBoxes.has(id)));
  }

  setVisualMode(mode: VisualMode): void {
    this.visualMode = mode;
    if (!this.content) return;
    applyVisualMode(this.content.materials, this.collectEdges(), mode);
  }

  setOpacityScale(scale: number): void {
    if (!this.content) return;
    const factor = Math.max(0.05, Math.min(1, scale));
    this.content.materials.forEach((material) => {
      const standard = material as THREE.MeshStandardMaterial;
      const base = Number(standard.userData.baseOpacity ?? 1);
      standard.opacity = Math.max(0.05, Math.min(1, base * factor));
      standard.transparent = standard.opacity < 0.999;
      standard.needsUpdate = true;
    });
  }

  private collectEdges(): THREE.LineSegments[] {
    const edges: THREE.LineSegments[] = [];
    this.content?.group.traverse((object) => {
      if (object instanceof THREE.LineSegments) edges.push(object);
    });
    return edges;
  }

  setSection(state: SectionState): void {
    this.sectionState = state;
    this.applySection();
  }

  getSection(): SectionState {
    return { ...this.sectionState };
  }

  private applySection(): void {
    const plane = sectionPlane(this.sectionState);
    const planes = this.sectionState.enabled ? [plane] : [];
    this.content?.materials.forEach((material) => {
      const standard = material as THREE.MeshStandardMaterial;
      standard.clippingPlanes = planes;
      standard.clipShadows = true;
      standard.needsUpdate = true;
    });
    if (this.sectionHelper) {
      this.scene.remove(this.sectionHelper);
      this.sectionHelper.geometry.dispose();
      (this.sectionHelper.material as THREE.Material).dispose();
      this.sectionHelper = null;
    }
    if (this.sectionState.showPlane && this.content) {
      const box = new THREE.Box3().setFromObject(this.content.group);
      const size = box.getSize(new THREE.Vector3());
      const geometry = new THREE.PlaneGeometry(
        this.sectionState.axis === 'y' ? Math.max(size.x, 2000) : Math.max(size.z, 2000),
        Math.max(size.y, 2000),
      );
      const helper = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({ color: '#F2B24A', transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }),
      );
      if (this.sectionState.axis === 'x') helper.rotation.y = Math.PI / 2;
      if (this.sectionState.axis === 'y') helper.rotation.x = Math.PI / 2;
      helper.position.copy(box.getCenter(new THREE.Vector3()));
      if (this.sectionState.axis === 'x') helper.position.x = this.sectionState.offsetMm;
      if (this.sectionState.axis === 'y') helper.position.y = this.sectionState.offsetMm;
      if (this.sectionState.axis === 'z') helper.position.z = this.sectionState.offsetMm;
      this.sectionHelper = helper;
      this.scene.add(helper);
    }
  }

  setFloorVisibility(floorId: string, visible: boolean): void {
    if (!this.content) return;
    const group = this.content.floorGroups.get(floorId);
    if (group) group.visible = visible;
  }

  isolateFloor(floorId: string | null): void {
    if (!this.content) return;
    this.content.floorGroups.forEach((group, id) => {
      group.visible = floorId === null ? group.userData.floorId === id : id === floorId;
    });
  }

  isolateElement(elementId: string): void {
    if (!this.content) return;
    this.content.meshes.forEach((mesh) => {
      mesh.visible = mesh.userData.elementId === elementId || String(mesh.userData.elementId ?? '').startsWith(`${elementId}-`);
    });
  }

  showAll(): void {
    if (!this.content) return;
    this.content.floorGroups.forEach((group) => {
      group.visible = true;
      group.traverse((child) => {
        child.visible = true;
      });
    });
  }

  focusElement(elementId: string): void {
    if (!this.content) return;
    const box = this.content.elementBoxes.get(elementId);
    if (!box) return;
    const centre = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const distance = Math.max(1500, Math.max(size.x, size.y, size.z) * 2.4);
    this.controls.target.copy(centre);
    this.camera.position.set(centre.x + distance, centre.y + distance * 0.8, centre.z + distance);
    this.controls.update();
  }

  frameModel(): void {
    if (!this.content) return;
    const box = new THREE.Box3().setFromObject(this.content.group);
    if (box.isEmpty()) return;
    const centre = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(3000, size.length() * 0.9);
    this.controls.target.copy(centre);
    this.camera.position.set(centre.x + radius * 0.9, centre.y + radius * 0.6, centre.z + radius * 0.9);
    this.camera.lookAt(centre);
    this.controls.update();
    if (this.projection === 'orthographic') this.updateOrthoFrustum();
  }

  setProjection(projection: Projection): void {
    if (projection === this.projection) return;
    const target = this.controls.target.clone();
    const position = new THREE.Vector3().copy(this.camera.position);
    const up = this.camera.up.clone();
    this.projection = projection;
    this.controls.dispose();
    if (projection === 'orthographic') {
      this.orthographicCamera.position.copy(position);
      this.orthographicCamera.up.copy(up);
      this.camera = this.orthographicCamera;
      this.updateOrthoFrustum();
    } else {
      this.perspectiveCamera.position.copy(position);
      this.perspectiveCamera.up.copy(up);
      this.camera = this.perspectiveCamera;
    }
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.copy(target);
    this.controls.update();
    this.camera.lookAt(target);
  }

  private updateOrthoFrustum(): void {
    const box = this.content ? new THREE.Box3().setFromObject(this.content.group) : new THREE.Box3(new THREE.Vector3(-10000, 0, -10000), new THREE.Vector3(10000, 10000, 10000));
    const size = box.isEmpty() ? new THREE.Vector3(20000, 20000, 20000) : box.getSize(new THREE.Vector3());
    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    const halfHeight = Math.max(2000, Math.max(size.y, size.x / aspect, size.z / aspect) * 0.9);
    this.orthographicCamera.left = -halfHeight * aspect;
    this.orthographicCamera.right = halfHeight * aspect;
    this.orthographicCamera.top = halfHeight;
    this.orthographicCamera.bottom = -halfHeight;
    this.orthographicCamera.updateProjectionMatrix();
  }

  setPreset(preset: ViewPreset | 'orthographic'): void {
    if (preset === 'orthographic') {
      this.setProjection(this.projection === 'orthographic' ? 'perspective' : 'orthographic');
      return;
    }
    const box = this.content ? new THREE.Box3().setFromObject(this.content.group) : null;
    const centre = box && !box.isEmpty() ? box.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, 2000, 0);
    const size = box && !box.isEmpty() ? box.getSize(new THREE.Vector3()) : new THREE.Vector3(20000, 8000, 20000);
    const distance = Math.max(6000, Math.max(size.x, size.y, size.z) * 1.9);
    this.controls.target.copy(centre);
    switch (preset) {
      case 'front':
        this.camera.position.set(centre.x, centre.y, centre.z + distance);
        break;
      case 'back':
        this.camera.position.set(centre.x, centre.y, centre.z - distance);
        break;
      case 'left':
        this.camera.position.set(centre.x - distance, centre.y, centre.z);
        break;
      case 'right':
        this.camera.position.set(centre.x + distance, centre.y, centre.z);
        break;
      case 'top':
        this.camera.position.set(centre.x, centre.y + distance, centre.z + 1);
        break;
      case 'bottom':
        this.camera.position.set(centre.x, centre.y - distance, centre.z + 1);
        break;
      case 'iso':
      default:
        this.camera.position.set(centre.x + distance * 0.7, centre.y + distance * 0.55, centre.z + distance * 0.7);
        break;
    }
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(centre);
    this.controls.update();
  }

  setCameraMode(mode: CameraMode): void {
    if (mode === this.cameraMode) return;
    this.cameraMode = mode;
    this.keys.clear();
    this.dragging = false;
    if (mode === 'orbit') {
      if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
      this.controls.enabled = true;
    } else {
      this.controls.enabled = false;
      if (mode === 'firstperson') this.setEyeLevel();
    }
    this.onCameraModeChange?.(mode);
  }

  setMovementSpeed(speed: number): void {
    this.moveSpeed = Math.max(200, speed);
  }

  setEyeLevel(): void {
    const target = this.controls.target.clone();
    this.camera.position.set(target.x, target.y + 1700, target.z);
    const direction = new THREE.Vector3(target.x, target.y + 1700, target.z - 5000);
    this.camera.lookAt(direction);
  }

  private updateMovement(dt: number): void {
    if (this.cameraMode === 'orbit') return;
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = this.cameraMode === 'firstperson' ? 0 : forward.y;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), forward).normalize().negate();
    const move = new THREE.Vector3();
    const multiplier = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 3 : 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(forward);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(forward);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(right);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(right);
    if (this.cameraMode === 'fly') {
      if (this.keys.has('KeyE') || this.keys.has('Space')) move.y += 1;
      if (this.keys.has('KeyQ') || this.keys.has('ControlLeft')) move.y -= 1;
    }
    if (move.lengthSq() === 0) return;
    move.normalize().multiplyScalar(this.moveSpeed * multiplier * dt);
    this.camera.position.add(move);
    if (this.camera instanceof THREE.OrthographicCamera) {
      this.orthographicCamera.updateProjectionMatrix();
    }
  }

  resize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.perspectiveCamera.aspect = width / height;
    this.perspectiveCamera.updateProjectionMatrix();
    if (this.projection === 'orthographic') this.updateOrthoFrustum();
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.animate);
    const dt = Math.min(0.1, this.clock.getDelta());
    this.updateMovement(dt);
    if (this.cameraMode === 'orbit') this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.canvas.removeEventListener('contextmenu', this.preventDefault);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.controls.dispose();
    if (this.content) {
      this.scene.remove(this.content.group);
      this.content.dispose();
    }
    this.renderer.dispose();
  }
}

/** Build the disposable scene payload expected by ModelViewport.setContent. */
export function createScene(
  floors: readonly FloorSceneInput[],
  materials: readonly MaterialDefinition[],
  assignments: Record<string, string>,
  visualMode: VisualMode,
): DisposableScene {
  const result = buildModelScene(floors, materials, assignments, visualMode);
  return {
    ...result,
    dispose: () => {
      result.group.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
        }
      });
      result.materials.forEach((material) => material.dispose());
    },
  };
}

/** Plan point → world vector helper shared by the studio panels. */
export function planToWorld(plan: Point, elevationMm: number): THREE.Vector3 {
  return new THREE.Vector3(plan.x, elevationMm, plan.y);
}

export function worldToPlan(world: THREE.Vector3): { x: number; y: number; elevationMm: number } {
  return { x: world.x, y: world.z, elevationMm: world.y };
}

export { ellipseRadii, FLOOR_THICKNESS_MM };

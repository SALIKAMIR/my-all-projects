/**
 * Blender-style 3D viewport controller.
 *
 * Owns the three.js scene, orbit camera, transform gizmo and the edit-mode
 * overlays. React only feeds it a render specification and receives picks and
 * commits back, so toolbar work never re-creates the renderer.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { triangulate, v3, type Mesh, type Vec3 } from './mesh-core';

export type GizmoMode = 'translate' | 'rotate' | 'scale' | 'none';
export type SelectMode = 'vertex' | 'face';
export type ViewPreset = 'iso' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export interface ViewportObject {
  id: string;
  mesh: Mesh;
  baseMesh: Mesh;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  color: string;
  textureId?: string;
  textureScale?: number;
  visible: boolean;
}

export interface ViewportState {
  contentKey: string;
  objects: ViewportObject[];
  activeId: string | null;
  /** All selected objects (activeId included). */
  selectedIds?: string[];
  editMode: boolean;
  selectMode: SelectMode;
  selectedFaces: number[];
  selectedVertices: number[];
  gizmoMode: GizmoMode;
  orthographic: boolean;
  grid: boolean;
  wireframe: boolean;
  /** 0 = assembled, 1 = parts pushed apart along their own direction. */
  explode?: number;
  /** Objects the structural check wants to call out (red glow). */
  issueIds?: string[];
  /** Ghost preview for cursor placement; null when no tool is armed. */
  placement?: { mesh: Mesh; position: Vec3; valid: boolean } | null;
  /** Ground plane height used by the placement ray, m. */
  placementPlaneZ?: number;
}

export interface ViewportCallbacks {
  onPickObject: (id: string | null, additive: boolean) => void;
  onPickFace: (faceIndex: number, additive: boolean) => void;
  onPickVertex: (vertexIndex: number, additive: boolean) => void;
  onTransform: (id: string, transform: { position: Vec3; rotation: Vec3; scale: Vec3 }) => void;
  onMeshEdit: (id: string, mesh: Mesh) => void;
  onStatus: (message: string) => void;
  /** Pointer moved while a placement tool is armed (world point on the plane). */
  onPlacementMove?: (point: Vec3) => void;
  /** Click confirmed the placement at the world point. */
  onPlacementCommit?: (point: Vec3) => void;
}

interface ObjectRecord {
  group: THREE.Group;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  edges: THREE.LineSegments;
  triangleFaces: number[];
}

const GRID_MINOR = 0x2a2f36;
const GRID_MAJOR = 0x3b434d;
const SELECT = 0xf2a25a;

const textureCache = new Map<string, THREE.Texture>();

function paintTexture(id: string, size: number, ctx: CanvasRenderingContext2D) {
  const half = size / 2;
  switch (id) {
    case 'wood_plank':
      ctx.fillStyle = '#d8c4a6';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 9; i++) {
        const x = (i / 9) * size + (Math.random() - 0.5) * 12;
        ctx.strokeStyle = `rgba(95, 62, 32, ${0.18 + Math.random() * 0.22})`;
        ctx.lineWidth = 2 + Math.random() * 4;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        for (let y = 0; y <= size; y += 16) {
          ctx.lineTo(x + Math.sin(y / 30 + i) * 6, y);
        }
        ctx.stroke();
      }
      for (let i = 0; i < 4; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        ctx.fillStyle = 'rgba(70, 45, 22, 0.35)';
        ctx.beginPath();
        ctx.ellipse(x, y, 6 + Math.random() * 8, 3 + Math.random() * 5, Math.random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'parquet':
      ctx.fillStyle = '#a87954';
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 32) {
        for (let x = 0; x < size; x += 32) {
          ctx.strokeStyle = 'rgba(60, 38, 20, 0.35)';
          ctx.strokeRect(x + 2, y + 2, 28, 28);
          ctx.fillStyle = `rgba(255, 255, 255, ${Math.random() * 0.06})`;
          ctx.fillRect(x + 2, y + 2, 28, 28);
        }
      }
      break;
    case 'brick':
      ctx.fillStyle = '#c9b7a8';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#b86b4a';
      for (let row = 0; row < 8; row++) {
        const offset = row % 2 === 0 ? 0 : 32;
        for (let col = -1; col < 9; col++) {
          const x = col * 64 + offset;
          const y = row * 32;
          ctx.fillStyle = `rgb(${170 + Math.random() * 30}, ${95 + Math.random() * 25}, ${65 + Math.random() * 20})`;
          ctx.fillRect(x + 2, y + 2, 60, 28);
        }
      }
      break;
    case 'marble':
      ctx.fillStyle = '#e8e3da';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 7; i++) {
        ctx.strokeStyle = `rgba(${120 + Math.random() * 40}, ${110 + Math.random() * 40}, ${100 + Math.random() * 40}, 0.45)`;
        ctx.lineWidth = 1.5 + Math.random() * 3;
        ctx.beginPath();
        let x = Math.random() * size;
        let y = Math.random() * size;
        ctx.moveTo(x, y);
        for (let s = 0; s < 6; s++) {
          x += (Math.random() - 0.5) * 80;
          y += (Math.random() - 0.5) * 80;
          ctx.quadraticCurveTo(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 40, x, y);
        }
        ctx.stroke();
      }
      break;
    case 'ceramic_tile':
      ctx.fillStyle = '#e3e0d8';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(180, 175, 165, 0.9)';
      ctx.lineWidth = 3;
      for (let i = 0; i <= size; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
      }
      break;
    case 'fabric':
      ctx.fillStyle = '#c9b7a3';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(120, 95, 70, 0.18)';
      ctx.lineWidth = 1;
      for (let i = -size; i < size * 2; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + size, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i, size);
        ctx.lineTo(i + size, 0);
        ctx.stroke();
      }
      break;
    case 'brushed_metal':
      ctx.fillStyle = '#c8ccd1';
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y++) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${Math.random() * 0.08})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y + (Math.random() - 0.5) * 2);
        ctx.stroke();
      }
      break;
    case 'plaster':
    case 'concrete':
    default:
      ctx.fillStyle = id === 'concrete' ? '#a8a9ad' : '#f0ece2';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 1800; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        const r = Math.random() * 1.6;
        ctx.fillStyle = `rgba(${120 + Math.random() * 60}, ${120 + Math.random() * 60}, ${120 + Math.random() * 60}, ${0.08 + Math.random() * 0.12})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
  }
}

function proceduralTexture(id: string, scale: number): THREE.Texture | null {
  const key = `${id}:${scale}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  paintTexture(id, size, ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(Math.max(0.1, scale), Math.max(0.1, scale));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

export class ModelerViewport {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private orthoCamera: THREE.OrthographicCamera;
  private controls: OrbitControls;
  private transform: TransformControls;
  private transformHelper: THREE.Object3D;
  private objectGroup = new THREE.Group();
  private overlayGroup = new THREE.Group();
  private pivot = new THREE.Object3D();
  private gridGroup = new THREE.Group();
  private records = new Map<string, ObjectRecord>();
  private state: ViewportState | null = null;
  private editedMesh: Mesh | null = null;
  private editDrag: {
    objectId: string;
    base: Vec3[];
    startPivotInverse: THREE.Matrix4;
    objectWorld: THREE.Matrix4;
    objectWorldInverse: THREE.Matrix4;
  } | null = null;
  private frameHandle = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private callbacks: ViewportCallbacks;
  private pointerDown: { x: number; y: number } | null = null;
  private lastOrthographic = false;
  private overlayGeometry: THREE.BufferGeometry[] = [];
  private ghost: THREE.Mesh | null = null;
  private ghostKey = '';
  private transformEvents: {
    removeEventListener: (type: string, handler: (event: unknown) => void) => void;
  } | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    container: HTMLElement,
    callbacks: ViewportCallbacks,
  ) {
    this.canvas = canvas;
    this.container = container;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(0x24272b, 1);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.01, 5000);
    this.camera.up.set(0, 0, 1);
    this.camera.position.set(4.2, -5, 3.4);

    const aspect = width / height;
    const frustum = 3.2;
    this.orthoCamera = new THREE.OrthographicCamera(
      -frustum * aspect,
      frustum * aspect,
      frustum,
      -frustum,
      0.01,
      5000,
    );
    this.orthoCamera.up.set(0, 0, 1);
    this.orthoCamera.position.copy(this.camera.position);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    // Navigation feel: the defaults (1.0) were criticised as slow. These are
    // starting values the user can re-tune, not physical constants.
    this.controls.rotateSpeed = 1.5;
    this.controls.zoomSpeed = 1.8;
    this.controls.panSpeed = 1.5;
    // Zoom towards what the pointer is over instead of the orbit centre.
    this.controls.zoomToCursor = true;
    this.controls.target.set(0, 0, 0.5);
    this.controls.minDistance = 0.2;
    this.controls.maxDistance = 400;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };

    this.transform = new TransformControls(this.camera, canvas);
    this.transform.setSize(0.9);
    this.transform.setSpace('local');
    this.transformHelper = this.transform.getHelper();
    this.transformHelper.visible = false;

    this.scene.add(this.objectGroup, this.overlayGroup, this.gridGroup, this.pivot);
    this.scene.add(this.transformHelper);

    this.buildLights();
    this.buildGrid();
    this.controls.update();

    const transformEvents = this.transform as unknown as {
      addEventListener: (type: string, handler: (event: unknown) => void) => void;
      removeEventListener: (type: string, handler: (event: unknown) => void) => void;
    };
    transformEvents.addEventListener('dragging-changed', this.onDraggingChanged);
    transformEvents.addEventListener('objectChange', this.onTransformChange);
    transformEvents.addEventListener('mouseDown', this.onGizmoDown);
    transformEvents.addEventListener('mouseUp', this.onGizmoUp);
    this.transformEvents = transformEvents;

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.renderLoop();
  }

  private onDraggingChanged = (event: unknown) => {
    this.controls.enabled = !(event as { value?: boolean }).value;
  };

  private buildLights() {
    const hemisphere = new THREE.HemisphereLight(0xd8e6ff, 0x2a2a2a, 1.15);
    const key = new THREE.DirectionalLight(0xfff2e0, 2.1);
    key.position.set(5, -6, 9);
    const fill = new THREE.DirectionalLight(0x9fc4ff, 0.85);
    fill.position.set(-6, 5, 4);
    const rim = new THREE.DirectionalLight(0xffffff, 0.45);
    rim.position.set(0, 8, -6);
    this.scene.add(hemisphere, key, fill, rim);
  }

  private buildGrid() {
    const minor = new THREE.GridHelper(40, 80, GRID_MINOR, GRID_MINOR);
    minor.rotation.x = Math.PI / 2;
    (minor.material as THREE.Material).transparent = true;
    (minor.material as THREE.Material).opacity = 0.5;
    const major = new THREE.GridHelper(40, 8, GRID_MAJOR, GRID_MAJOR);
    major.rotation.x = Math.PI / 2;
    (major.material as THREE.Material).transparent = true;
    (major.material as THREE.Material).opacity = 0.85;

    const axisGeometry = new THREE.BufferGeometry();
    axisGeometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-20, 0, 0, 20, 0, 0, 0, -20, 0, 0, 20, 0, 0, 0, 0, 0, 0, 3], 3),
    );
    axisGeometry.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(
        [0.72, 0.3, 0.3, 0.72, 0.3, 0.3, 0.34, 0.62, 0.36, 0.34, 0.62, 0.36, 0.3, 0.45, 0.72, 0.3, 0.45, 0.72],
        3,
      ),
    );
    const axes = new THREE.LineSegments(
      axisGeometry,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6 }),
    );
    this.gridGroup.add(minor, major, axes);
  }

  resize() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const aspect = width / height;
    const frustum = Math.max(0.5, this.controls.getDistance() * 0.32);
    this.orthoCamera.left = -frustum * aspect;
    this.orthoCamera.right = frustum * aspect;
    this.orthoCamera.top = frustum;
    this.orthoCamera.bottom = -frustum;
    this.orthoCamera.updateProjectionMatrix();
    this.render();
  }

  private activeCamera(): THREE.Camera {
    return this.lastOrthographic ? this.orthoCamera : this.camera;
  }

  private renderLoop = () => {
    if (this.disposed) return;
    this.frameHandle = requestAnimationFrame(this.renderLoop);
    this.controls.update();
    this.render();
  };

  private render() {
    this.renderer.render(this.scene, this.activeCamera());
  }

  // -------------------------------------------------------------------------
  // Content
  // -------------------------------------------------------------------------

  sync(state: ViewportState) {
    const previousKey = this.state?.contentKey;
    const previousActive = this.state?.activeId;
    this.state = state;

    if (previousKey !== state.contentKey || previousActive !== state.activeId) {
      this.rebuildContent(state);
    } else {
      // Cheap updates: visibility, selection tint, edit overlays.
      for (const object of state.objects) {
        const record = this.records.get(object.id);
        if (!record) continue;
        record.group.visible = object.visible;
        record.material.color.set(object.color);
      }
    }

    // Exploded view and issue glow are pure view offsets: the saved transform
    // stays untouched, so turning the toggle off restores the assembly.
    const visible = state.objects.filter((object) => object.visible);
    const centre = visible.reduce(
      (acc, object) => ({ x: acc.x + object.position.x / visible.length, y: acc.y + object.position.y / visible.length }),
      { x: 0, y: 0 },
    );
    const explode = state.editMode ? 0 : (state.explode ?? 0);
    const issueIds = new Set(state.issueIds ?? []);
    for (const object of state.objects) {
      const record = this.records.get(object.id);
      if (!record) continue;
      const offset = {
        x: (object.position.x - (visible.length > 1 ? centre.x : object.position.x)) * explode,
        y: (object.position.y - (visible.length > 1 ? centre.y : object.position.y)) * explode,
        z: explode * 0.25,
      };
      record.mesh.position.set(offset.x, offset.y, offset.z);
      record.edges.position.set(offset.x, offset.y, offset.z);
      const flagged = issueIds.has(object.id);
      record.material.emissive.setHex(flagged ? 0xc0392b : 0x000000);
      record.material.emissiveIntensity = flagged ? 0.6 : 0;
    }

    this.applySelectionVisuals(state);
    this.syncGhost(state);
    this.applyCamera(state.orthographic);
    this.gridGroup.visible = state.grid;
    this.attachGizmo(state);
    this.render();
  }

  /**
   * Ghost preview: one merged translucent mesh that follows the pointer. The
   * geometry is rebuilt only when the shape changes, not on every mouse move.
   */
  private syncGhost(state: ViewportState) {
    const placement = state.placement ?? null;
    if (!placement) {
      if (this.ghost) {
        this.scene.remove(this.ghost);
        this.ghost.geometry.dispose();
        (this.ghost.material as THREE.Material).dispose();
        this.ghost = null;
        this.ghostKey = '';
      }
      return;
    }
    const key = `${placement.mesh.vertices.length}:${placement.mesh.faces.length}:${placement.valid ? 1 : 0}`;
    if (!this.ghost || key !== this.ghostKey) {
      if (this.ghost) {
        this.ghost.geometry.dispose();
        (this.ghost.material as THREE.Material).dispose();
      }
      const material = new THREE.MeshStandardMaterial({
        color: placement.valid ? 0x6fc38a : 0xd96a5a,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        roughness: 0.7,
      });
      this.ghost = new THREE.Mesh(buildGeometry(placement.mesh), material);
      this.ghost.renderOrder = 6;
      this.scene.add(this.ghost);
      this.ghostKey = key;
    }
    this.ghost.position.set(placement.position.x, placement.position.y, placement.position.z);
  }

  private rebuildContent(state: ViewportState) {
    this.editedMesh = null;
    for (const record of this.records.values()) {
      this.objectGroup.remove(record.group);
      record.mesh.geometry.dispose();
      record.material.dispose();
      record.edges.geometry.dispose();
      (record.edges.material as THREE.Material).dispose();
    }
    this.records.clear();

    for (const object of state.objects) {
      const editActive = state.editMode && object.id === state.activeId;
      const mesh = editActive ? object.baseMesh : object.mesh;
      if (editActive) this.editedMesh = mesh;

      const geometry = buildGeometry(mesh);
      const isMetal = object.textureId === 'brushed_metal';
      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(object.color),
        roughness: isMetal ? 0.32 : 0.62,
        metalness: isMetal ? 0.72 : 0.08,
        flatShading: true,
        wireframe: state.wireframe && !editActive,
      });
      if (object.textureId) {
        const texture = proceduralTexture(object.textureId, object.textureScale ?? 1);
        if (texture) material.map = texture;
      }
      const threeMesh = new THREE.Mesh(geometry, material);
      threeMesh.castShadow = false;
      threeMesh.userData.objectId = object.id;

      const group = new THREE.Group();
      group.add(threeMesh);
      group.position.set(object.position.x, object.position.y, object.position.z);
      group.rotation.set(
        (object.rotation.x * Math.PI) / 180,
        (object.rotation.y * Math.PI) / 180,
        (object.rotation.z * Math.PI) / 180,
      );
      group.scale.set(object.scale.x, object.scale.y, object.scale.z);
      group.visible = object.visible;

      const edges = new THREE.LineSegments(
        buildWireframe(mesh),
        new THREE.LineBasicMaterial({ color: 0x1c2026, transparent: true, opacity: 0.5 }),
      );
      edges.renderOrder = 1;
      group.add(edges);
      this.objectGroup.add(group);

      this.records.set(object.id, {
        group,
        mesh: threeMesh,
        material,
        edges,
        triangleFaces: (geometry.userData.triangleFaces as number[]) ?? [],
      });
    }
  }

  private clearOverlays() {
    for (const child of [...this.overlayGroup.children]) {
      this.overlayGroup.remove(child);
      const withGeometry = child as THREE.Mesh;
      withGeometry.geometry?.dispose();
      const material = (withGeometry as THREE.Mesh).material;
      if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
      else material?.dispose();
    }
    this.overlayGeometry.forEach((geometry) => geometry.dispose());
    this.overlayGeometry = [];
  }

  private applySelectionVisuals(state: ViewportState) {
    this.clearOverlays();
    const active = state.activeId ? this.records.get(state.activeId) : null;
    const selected = new Set(state.selectedIds ?? (state.activeId ? [state.activeId] : []));

    for (const [id, record] of this.records) {
      const isSelected = selected.has(id) || id === state.activeId;
      record.edges.visible = state.editMode && id === state.activeId ? false : true;
      if (isSelected) {
        (record.edges.material as THREE.LineBasicMaterial).color.setHex(SELECT);
        (record.edges.material as THREE.LineBasicMaterial).opacity = state.editMode && id === state.activeId ? 0.35 : 0.95;
      } else {
        (record.edges.material as THREE.LineBasicMaterial).color.setHex(0x1c2026);
        (record.edges.material as THREE.LineBasicMaterial).opacity = 0.5;
      }
    }

    if (!active || !state.editMode) return;
    const object = state.objects.find((entry) => entry.id === state.activeId);
    if (!object) return;
    const mesh = this.editedMesh ?? object.baseMesh;

    const wire = new THREE.LineSegments(
      buildWireframe(mesh),
      new THREE.LineBasicMaterial({ color: 0x6f7c88, transparent: true, opacity: 0.65 }),
    );
    this.overlayGroup.add(wire);

    if (state.selectMode === 'face' && state.selectedFaces.length) {
      const geometry = buildFaceHighlight(mesh, state.selectedFaces);
      if (geometry) {
        const highlight = new THREE.Mesh(
          geometry,
          new THREE.MeshBasicMaterial({
            color: SELECT,
            transparent: true,
            opacity: 0.55,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        highlight.renderOrder = 4;
        this.overlayGroup.add(highlight);
      }
    }

    if (state.selectMode === 'vertex') {
      const points = new THREE.Points(
        buildPointGeometry(mesh, null),
        new THREE.PointsMaterial({ color: 0x9fb0bf, size: 5, sizeAttenuation: false, depthTest: false }),
      );
      points.renderOrder = 3;
      this.overlayGroup.add(points);
      if (state.selectedVertices.length) {
        const selected = new THREE.Points(
          buildPointGeometry(mesh, state.selectedVertices),
          new THREE.PointsMaterial({ color: SELECT, size: 8, sizeAttenuation: false, depthTest: false }),
        );
        selected.renderOrder = 5;
        this.overlayGroup.add(selected);
      }
    }
  }

  private applyCamera(orthographic: boolean) {
    if (orthographic === this.lastOrthographic) return;
    const from = this.lastOrthographic ? this.orthoCamera : this.camera;
    const to = orthographic ? this.orthoCamera : this.camera;
    to.position.copy(from.position);
    to.quaternion.copy(from.quaternion);
    this.lastOrthographic = orthographic;
    if (orthographic) {
      const frustum = Math.max(0.5, this.controls.getDistance() * 0.32);
      const aspect = Math.max(0.1, this.container.clientWidth / Math.max(1, this.container.clientHeight));
      this.orthoCamera.left = -frustum * aspect;
      this.orthoCamera.right = frustum * aspect;
      this.orthoCamera.top = frustum;
      this.orthoCamera.bottom = -frustum;
      this.orthoCamera.updateProjectionMatrix();
    } else {
      this.camera.aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
      this.camera.updateProjectionMatrix();
    }
    this.controls.object = to;
    this.transform.camera = to;
    this.controls.update();
  }

  private attachGizmo(state: ViewportState) {
    const activeRecord = state.activeId ? this.records.get(state.activeId) : null;
    if (!state.activeId || state.gizmoMode === 'none' || !activeRecord) {
      this.transform.detach();
      this.transformHelper.visible = false;
      this.transform.enabled = false;
      return;
    }
    this.transform.enabled = true;
    this.transform.setMode(state.gizmoMode);
    this.transformHelper.visible = true;

    if (state.editMode) {
      const object = state.objects.find((entry) => entry.id === state.activeId);
      const mesh = this.editedMesh ?? object?.baseMesh;
      if (!object || !mesh) return;
      const indices =
        state.selectMode === 'vertex'
          ? state.selectedVertices
          : [...new Set(state.selectedFaces.flatMap((faceIndex) => mesh.faces[faceIndex] ?? []))];
      if (!indices.length) {
        this.transform.detach();
        this.transformHelper.visible = false;
        return;
      }
      const centroid = indices.reduce(
        (total, index) => {
          const vertex = mesh.vertices[index];
          return { x: total.x + vertex.x / indices.length, y: total.y + vertex.y / indices.length, z: total.z + vertex.z / indices.length };
        },
        { x: 0, y: 0, z: 0 },
      );
      this.pivot.position.set(centroid.x, centroid.y, centroid.z);
      this.pivot.rotation.set(0, 0, 0);
      this.pivot.scale.set(1, 1, 1);
      this.pivot.updateMatrixWorld(true);
      activeRecord.group.add(this.pivot);
      this.transform.attach(this.pivot);
    } else {
      if (this.pivot.parent) this.pivot.parent.remove(this.pivot);
      this.transform.attach(activeRecord.group);
    }
  }

  // -------------------------------------------------------------------------
  // Gizmo callbacks
  // -------------------------------------------------------------------------

  private onGizmoDown = () => {
    const state = this.state;
    if (!state?.activeId) return;
    const object = state.objects.find((entry) => entry.id === state.activeId);
    if (!object) return;

    if (state.editMode) {
      const mesh = this.editedMesh ?? object.baseMesh;
      if (!mesh) return;
      const record = this.records.get(object.id);
      if (!record) return;
      this.pivot.updateMatrixWorld(true);
      record.group.updateMatrixWorld(true);
      const indices =
        state.selectMode === 'vertex'
          ? new Set(state.selectedVertices)
          : new Set(state.selectedFaces.flatMap((faceIndex) => mesh.faces[faceIndex] ?? []));
      this.editSelection = indices;
      this.editDrag = {
        objectId: object.id,
        base: mesh.vertices.map((vertex) => ({ ...vertex })),
        startPivotInverse: this.pivot.matrixWorld.clone().invert(),
        objectWorld: record.group.matrixWorld.clone(),
        objectWorldInverse: record.group.matrixWorld.clone().invert(),
      };
    }
  };

  private editSelection: Set<number> = new Set();

  private onTransformChange = () => {
    const state = this.state;
    if (!state?.editMode || !this.editDrag) return;
    const record = this.records.get(this.editDrag.objectId);
    const mesh = this.editedMesh;
    if (!record || !mesh) return;
    this.pivot.updateMatrixWorld(true);
    const drag = this.editDrag;
    const delta = new THREE.Matrix4().multiplyMatrices(this.pivot.matrixWorld, drag.startPivotInverse);
    const point = new THREE.Vector3();
    const next = drag.base.map((vertex, index) => {
      if (!this.editSelection.has(index)) return { ...vertex };
      point.set(vertex.x, vertex.y, vertex.z);
      point.applyMatrix4(drag.objectWorld);
      point.applyMatrix4(delta);
      point.applyMatrix4(drag.objectWorldInverse);
      return { x: point.x, y: point.y, z: point.z };
    });
    this.editedMesh = { vertices: next, faces: mesh.faces.map((face) => [...face]) };
    const geometry = buildGeometry(this.editedMesh);
    record.mesh.geometry.dispose();
    record.mesh.geometry = geometry;
    record.triangleFaces = (geometry.userData.triangleFaces as number[]) ?? [];
    record.edges.geometry.dispose();
    record.edges.geometry = buildWireframe(this.editedMesh);
    this.applySelectionVisuals(state);
  };

  private onGizmoUp = () => {
    const state = this.state;
    if (!state?.activeId) return;
    if (state.editMode) {
      if (this.editDrag && this.editedMesh) {
        this.callbacks.onMeshEdit(this.editDrag.objectId, this.editedMesh);
      }
      this.editDrag = null;
      this.editSelection = new Set();
      return;
    }
    const record = this.records.get(state.activeId);
    if (!record) return;
    this.callbacks.onTransform(state.activeId, {
      position: v3(record.group.position.x, record.group.position.y, record.group.position.z),
      rotation: v3(
        (record.group.rotation.x * 180) / Math.PI,
        (record.group.rotation.y * 180) / Math.PI,
        (record.group.rotation.z * 180) / Math.PI,
      ),
      scale: v3(record.group.scale.x, record.group.scale.y, record.group.scale.z),
    });
  };

  // -------------------------------------------------------------------------
  // Picking
  // -------------------------------------------------------------------------

  private onPointerDown = (event: PointerEvent) => {
    this.pointerDown = { x: event.clientX, y: event.clientY };
  };

  /** Ray/ground-plane intersection used by cursor-based placement. */
  groundPoint(clientX: number, clientY: number, planeZ = 0): Vec3 | null {
    const rect = this.canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, this.activeCamera());
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -planeZ);
    const hit = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(plane, hit)) return v3(hit.x, hit.y, planeZ);
    return null;
  }

  private onPointerMove = (event: PointerEvent) => {
    const state = this.state;
    if (!state?.placement) return;
    const point = this.groundPoint(event.clientX, event.clientY, state.placementPlaneZ ?? 0);
    if (point) this.callbacks.onPlacementMove?.(point);
  };

  private onPointerUp = (event: PointerEvent) => {
    const state = this.state;
    if (!state || !this.pointerDown) return;
    const moved = Math.hypot(event.clientX - this.pointerDown.x, event.clientY - this.pointerDown.y);
    this.pointerDown = null;
    if (moved > 5) return;

    if (state.placement) {
      const point = this.groundPoint(event.clientX, event.clientY, state.placementPlaneZ ?? 0);
      if (point) this.callbacks.onPlacementCommit?.(point);
      return;
    }
    const additive = event.shiftKey;

    if (state.editMode && state.activeId) {
      const record = this.records.get(state.activeId);
      if (!record) return;
      const mesh = this.editedMesh ?? state.objects.find((entry) => entry.id === state.activeId)?.baseMesh;
      if (!mesh) return;
      if (state.selectMode === 'vertex') {
        const index = this.nearestVertex(record, mesh, event.clientX, event.clientY);
        if (index !== null) this.callbacks.onPickVertex(index, additive);
        return;
      }
      const hit = this.intersect([record.mesh], event.clientX, event.clientY);
      if (hit && typeof hit.faceIndex === 'number') {
        const faceIndex = record.triangleFaces[hit.faceIndex];
        if (faceIndex !== undefined) this.callbacks.onPickFace(faceIndex, additive);
      }
      return;
    }

    const meshes = [...this.records.values()].filter((record) => record.group.visible).map((record) => record.mesh);
    const hit = this.intersect(meshes, event.clientX, event.clientY);
    this.callbacks.onPickObject(hit?.object.userData.objectId ?? null, additive);
  };

  /**
   * Raycast helper used by the knife tool. The returned point is in the object's
   * local space, because mesh operations work on the un-transformed mesh.
   */
  pickPoint(clientX: number, clientY: number): { point: Vec3; normal: Vec3; objectId: string } | null {
    const meshes = [...this.records.values()].filter((record) => record.group.visible).map((record) => record.mesh);
    const hit = this.intersect(meshes, clientX, clientY);
    if (!hit) return null;
    const objectId = hit.object.userData.objectId as string | undefined;
    const record = objectId ? this.records.get(objectId) : undefined;
    if (!record || !objectId) return null;
    record.group.updateMatrixWorld(true);
    const inverse = new THREE.Matrix4().copy(record.group.matrixWorld).invert();
    const localPoint = hit.point.clone().applyMatrix4(inverse);
    const localNormal = hit.face
      ? hit.face.normal.clone().transformDirection(inverse)
      : new THREE.Vector3(0, 0, 1);
    return {
      point: v3(localPoint.x, localPoint.y, localPoint.z),
      normal: v3(localNormal.x, localNormal.y, localNormal.z),
      objectId,
    };
  }

  /** View direction expressed in the given object's local space (knife plane). */
  cameraDirection(objectId?: string): Vec3 {
    const direction = new THREE.Vector3();
    this.activeCamera().getWorldDirection(direction);
    if (objectId) {
      const record = this.records.get(objectId);
      if (record) {
        record.group.updateMatrixWorld(true);
        const inverse = new THREE.Matrix4().copy(record.group.matrixWorld).invert();
        direction.transformDirection(inverse).normalize();
      }
    }
    return v3(direction.x, direction.y, direction.z);
  }

  private intersect(meshes: THREE.Object3D[], clientX: number, clientY: number) {
    const rect = this.canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, this.activeCamera());
    const hits = raycaster.intersectObjects(meshes, false);
    return hits[0] ?? null;
  }

  private nearestVertex(record: ObjectRecord, mesh: Mesh, clientX: number, clientY: number): number | null {
    const rect = this.canvas.getBoundingClientRect();
    const camera = this.activeCamera();
    let bestIndex = -1;
    let bestDistance = 16;
    const world = new THREE.Vector3();
    const projected = new THREE.Vector3();
    record.group.updateMatrixWorld(true);
    mesh.vertices.forEach((vertex, index) => {
      world.set(vertex.x, vertex.y, vertex.z).applyMatrix4(record.group.matrixWorld);
      projected.copy(world).project(camera);
      const x = rect.left + ((projected.x + 1) / 2) * rect.width;
      const y = rect.top + ((1 - projected.y) / 2) * rect.height;
      const distance = Math.hypot(x - clientX, y - clientY);
      if (distance <= bestDistance) {
        bestIndex = index;
        bestDistance = distance;
      }
    });
    return bestIndex >= 0 ? bestIndex : null;
  }

  // -------------------------------------------------------------------------
  // Camera commands
  // -------------------------------------------------------------------------

  setViewPreset(preset: ViewPreset) {
    const target = this.controls.target.clone();
    const distance = Math.max(1.2, this.controls.getDistance());
    const directions: Record<ViewPreset, THREE.Vector3> = {
      iso: new THREE.Vector3(1, -1.1, 0.8).normalize(),
      front: new THREE.Vector3(0, -1, 0),
      back: new THREE.Vector3(0, 1, 0),
      left: new THREE.Vector3(-1, 0, 0),
      right: new THREE.Vector3(1, 0, 0),
      top: new THREE.Vector3(0, 0, 1),
      bottom: new THREE.Vector3(0, 0, -1),
    };
    const direction = directions[preset];
    const position = target.clone().add(direction.multiplyScalar(distance));
    this.camera.position.copy(position);
    this.camera.up.set(0, 0, Math.abs(direction.z) > 0.9 ? -1 : 1);
    this.camera.lookAt(target);
    this.orthoCamera.position.copy(position);
    this.orthoCamera.up.copy(this.camera.up);
    this.orthoCamera.lookAt(target);
    this.controls.update();
    this.render();
  }

  frame(ids?: string[]) {
    const boxes: THREE.Box3[] = [];
    const wanted = ids && ids.length ? new Set(ids) : null;
    for (const [id, record] of this.records) {
      if (wanted && !wanted.has(id)) continue;
      if (!record.group.visible) continue;
      record.group.updateMatrixWorld(true);
      boxes.push(new THREE.Box3().setFromObject(record.group));
    }
    const target = new THREE.Vector3(0, 0, 0.5);
    let distance = 6;
    if (boxes.length) {
      const union = boxes.reduce((acc, box) => acc.union(box), boxes[0].clone());
      union.getCenter(target);
      const size = union.getSize(new THREE.Vector3());
      const radius = Math.max(0.4, size.length() / 2);
      distance = radius / Math.tan((this.camera.fov * Math.PI) / 360) * 2.4;
    }
    const direction = this.camera.position.clone().sub(this.controls.target).normalize();
    if (direction.lengthSq() < 0.01) direction.set(1, -1.1, 0.8).normalize();
    this.controls.target.copy(target);
    this.camera.position.copy(target.clone().add(direction.multiplyScalar(distance)));
    this.camera.up.set(0, 0, 1);
    this.orthoCamera.position.copy(this.camera.position);
    const frustum = distance * 0.32;
    const aspect = Math.max(0.1, this.container.clientWidth / Math.max(1, this.container.clientHeight));
    this.orthoCamera.left = -frustum * aspect;
    this.orthoCamera.right = frustum * aspect;
    this.orthoCamera.top = frustum;
    this.orthoCamera.bottom = -frustum;
    this.orthoCamera.updateProjectionMatrix();
    this.controls.update();
    this.render();
  }

  setStatusListener() {
    // Reserved for future hover feedback; keeps the callback surface stable.
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameHandle);
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.transformEvents?.removeEventListener('dragging-changed', this.onDraggingChanged);
    this.transformEvents?.removeEventListener('objectChange', this.onTransformChange);
    this.transformEvents?.removeEventListener('mouseDown', this.onGizmoDown);
    this.transformEvents?.removeEventListener('mouseUp', this.onGizmoUp);
    this.controls.dispose();
    this.transform.dispose();
    this.clearOverlays();
    for (const record of this.records.values()) {
      record.mesh.geometry.dispose();
      record.material.dispose();
      record.edges.geometry.dispose();
      (record.edges.material as THREE.Material).dispose();
    }
    this.renderer.dispose();
  }

  /** Adjustable navigation feel (the defaults are starting values, not limits). */
  setSensitivities(values: { rotate?: number; zoom?: number; pan?: number }) {
    if (values.rotate !== undefined) this.controls.rotateSpeed = Math.max(0.1, values.rotate);
    if (values.zoom !== undefined) this.controls.zoomSpeed = Math.max(0.1, values.zoom);
    if (values.pan !== undefined) this.controls.panSpeed = Math.max(0.1, values.pan);
  }
}

// ---------------------------------------------------------------------------
// Geometry builders
// ---------------------------------------------------------------------------

function buildGeometry(mesh: Mesh): THREE.BufferGeometry {
  const { positions, faceIndex } = triangulate(mesh);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.userData.triangleFaces = faceIndex;
  return geometry;
}

function buildWireframe(mesh: Mesh): THREE.BufferGeometry {
  const positions: number[] = [];
  const seen = new Set<string>();
  for (const face of mesh.faces) {
    for (let slot = 0; slot < face.length; slot += 1) {
      const a = face[slot];
      const b = face[(slot + 1) % face.length];
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const va = mesh.vertices[a];
      const vb = mesh.vertices[b];
      if (!va || !vb) continue;
      positions.push(va.x, va.y, va.z, vb.x, vb.y, vb.z);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function buildFaceHighlight(mesh: Mesh, faces: number[]): THREE.BufferGeometry | null {
  const positions: number[] = [];
  for (const faceIndex of faces) {
    const face = mesh.faces[faceIndex];
    if (!face || face.length < 3) continue;
    const a = mesh.vertices[face[0]];
    if (!a) continue;
    for (let i = 1; i < face.length - 1; i += 1) {
      const b = mesh.vertices[face[i]];
      const c = mesh.vertices[face[i + 1]];
      if (!b || !c) continue;
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  }
  if (!positions.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function buildPointGeometry(mesh: Mesh, indices: number[] | null): THREE.BufferGeometry {
  const positions: number[] = [];
  const list = indices ?? mesh.vertices.map((_, index) => index);
  for (const index of list) {
    const vertex = mesh.vertices[index];
    if (!vertex) continue;
    positions.push(vertex.x, vertex.y, vertex.z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

export function previewGeometry(mesh: Mesh): THREE.BufferGeometry {
  return buildGeometry(mesh);
}

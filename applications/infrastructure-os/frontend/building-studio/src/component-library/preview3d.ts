/**
 * Parametric 3D preview for library components.
 *
 * This is a real Three.js scene, not a thumbnail. Each component family is
 * generated from its dimensions, so editing width/height/depth updates the
 * object immediately. The preview intentionally uses a bright environment while
 * the surrounding studio stays dark.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type PreviewBackground = 'sky' | 'cyan' | 'mint' | 'lavender' | 'warm' | 'slate' | 'custom';
export type PreviewLighting = 'studio' | 'daylight' | 'soft' | 'contrast';
export type PreviewView = 'iso' | 'front' | 'side' | 'top' | 'back';
export type PreviewProjection = 'perspective' | 'orthographic';

export interface PreviewSettings {
  background: PreviewBackground;
  customColor: string;
  gradient: boolean;
  grid: boolean;
  ground: boolean;
  lighting: PreviewLighting;
  wireframe: boolean;
  projection: PreviewProjection;
}

export const DEFAULT_PREVIEW_SETTINGS: PreviewSettings = {
  background: 'sky',
  customColor: '#DCEEF7',
  gradient: true,
  grid: true,
  ground: true,
  lighting: 'studio',
  wireframe: false,
  projection: 'perspective',
};

export const BACKGROUND_PRESETS: { value: PreviewBackground; label: string; color: string }[] = [
  { value: 'sky', label: 'Sky blue', color: '#D9EBF7' },
  { value: 'cyan', label: 'Light cyan', color: '#D5F2F4' },
  { value: 'mint', label: 'Soft mint', color: '#DCF2E4' },
  { value: 'lavender', label: 'Lavender', color: '#E4E0F4' },
  { value: 'warm', label: 'Warm grey', color: '#F0EAE1' },
  { value: 'slate', label: 'Blue grey', color: '#DCE3EC' },
];

export interface PreviewComponentInput {
  kind: string;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  color: string;
  props?: Record<string, unknown>;
}

interface BuildResult {
  group: THREE.Group;
  height: number;
  radius: number;
}

const MAX_MM = 1 / 1000;

function material(color: string, options: { opacity?: number; roughness?: number; metalness?: number } = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: options.roughness ?? 0.58,
    metalness: options.metalness ?? 0.06,
    transparent: (options.opacity ?? 1) < 1,
    opacity: options.opacity ?? 1,
    side: THREE.DoubleSide,
  });
}

function box(
  parent: THREE.Group,
  size: [number, number, number],
  position: [number, number, number],
  mat: THREE.Material,
  edges = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
  mesh.position.set(position[0], position[1], position[2]);
  parent.add(mesh);
  if (edges) {
    const line = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: '#334155', transparent: true, opacity: 0.4 }));
    mesh.add(line);
  }
  return mesh;
}

/** Build one component in metres, centred on X/Z with its base at Y=0. */
function buildComponent(input: PreviewComponentInput): BuildResult {
  const width = Math.max(0.05, input.widthMm * MAX_MM);
  const depth = Math.max(0.05, input.depthMm * MAX_MM);
  const height = Math.max(0.05, input.heightMm * MAX_MM);
  const group = new THREE.Group();
  const main = material(input.color, { roughness: 0.62 });
  const dark = material('#475569', { roughness: 0.5, metalness: 0.2 });
  const light = material('#CBD5E1', { roughness: 0.7 });
  const glass = material('#9BD8EA', { opacity: 0.34, roughness: 0.08, metalness: 0.05 });
  const metal = material('#94A3B8', { roughness: 0.35, metalness: 0.55 });
  const risers = Math.max(3, Math.min(40, Number(input.props?.risers) || 16));
  const panels = Math.max(1, Math.min(4, Number(input.props?.panels) || 2));
  const kind = input.kind;

  switch (kind) {
    case 'single-door':
    case 'double-door':
    case 'slide-door': {
      const frame = 0.06;
      const leaf = Math.max(0.05, width / (kind === 'double-door' ? 2 : 1) - frame - 0.02);
      box(group, [frame, height, depth], [-width / 2 + frame / 2, height / 2, 0], dark);
      box(group, [frame, height, depth], [width / 2 - frame / 2, height / 2, 0], dark);
      box(group, [width, frame, depth], [0, height - frame / 2, 0], dark);
      box(group, [width, 0.03, depth + 0.03], [0, 0.015, 0], metal);
      if (kind === 'slide-door') {
        box(group, [leaf, height - frame * 2 - 0.02, 0.04], [0, (height - frame) / 2, -depth / 2 + 0.08], main);
        box(group, [leaf * 0.7, height - frame * 2 - 0.1, 0.025], [0.06, (height - frame) / 2, -depth / 2 + 0.12], glass, false);
        box(group, [0.025, 0.14, 0.04], [leaf / 2 - 0.08, height / 2, -depth / 2 + 0.11], metal);
      } else if (kind === 'double-door') {
        for (const side of [-1, 1]) {
          const pivot = new THREE.Group();
          pivot.position.set((side * width) / 2 - side * frame, 0, 0);
          pivot.rotation.y = side * 0.42;
          group.add(pivot);
          box(pivot, [leaf, height - frame * 2 - 0.02, 0.045], [(-side * leaf) / 2, (height - frame) / 2, 0], main);
          box(pivot, [0.03, 0.14, 0.06], [-side * (leaf - 0.1), height / 2, 0.05], metal);
        }
      } else {
        const pivot = new THREE.Group();
        pivot.position.set(-width / 2 + frame, 0, 0);
        pivot.rotation.y = -0.55;
        group.add(pivot);
        box(pivot, [leaf, height - frame * 2 - 0.02, 0.045], [leaf / 2, (height - frame) / 2, 0], main);
        box(pivot, [leaf * 0.62, height * 0.32, 0.02], [leaf / 2, height * 0.62, 0.035], glass, false);
        box(pivot, [0.035, 0.14, 0.06], [leaf - 0.09, height / 2, 0.06], metal);
      }
      break;
    }
    case 'window-fixed':
    case 'window-openable': {
      const frame = 0.055;
      box(group, [width, frame, depth], [0, height - frame / 2, 0], metal);
      box(group, [width, frame, depth], [0, frame / 2, 0], metal);
      box(group, [frame, height, depth], [-width / 2 + frame / 2, height / 2, 0], metal);
      box(group, [frame, height, depth], [width / 2 - frame / 2, height / 2, 0], metal);
      box(group, [width - frame * 2, height - frame * 2, 0.012], [0, height / 2, 0], glass, false);
      for (let panel = 1; panel < panels; panel += 1) {
        const x = -width / 2 + (width / panels) * panel;
        box(group, [0.035, height - frame * 2, depth * 0.7], [x, height / 2, 0], metal);
      }
      box(group, [width + 0.08, 0.05, depth + 0.09], [0, -0.025, 0], light);
      if (kind === 'window-openable') {
        const sash = new THREE.Group();
        sash.position.set(-width / 2 + frame, 0, 0);
        sash.rotation.y = -0.32;
        group.add(sash);
        box(sash, [width / 2 - frame, height - frame * 2, 0.035], [width / 4, height / 2, 0], metal);
      }
      break;
    }
    case 'wall-partition':
    case 'wall-external':
    case 'tile-finish':
    case 'foundation': {
      box(group, [width, height, depth], [0, height / 2, 0], main);
      if (kind === 'wall-external') {
        box(group, [width + 0.01, 0.06, depth + 0.02], [0, height - 0.03, 0], light);
        box(group, [width + 0.01, 0.1, depth + 0.02], [0, 0.05, 0], light);
      }
      break;
    }
    case 'column-rect':
      box(group, [width, height, depth], [0, height / 2, 0], main);
      box(group, [width * 0.72, 0.05, depth * 0.72], [0, height, 0], light);
      break;
    case 'column-round': {
      const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(width / 2, width / 2, height, 36), main);
      cylinder.position.y = height / 2;
      group.add(cylinder);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.42, width * 0.42, 0.05, 36), light);
      cap.position.y = height;
      group.add(cap);
      break;
    }
    case 'beam':
      box(group, [depth, height, width], [0, height / 2, 0], main);
      box(group, [depth + 0.04, 0.05, width + 0.04], [0, height + 0.025, 0], light);
      break;
    case 'slab':
    case 'roof':
      box(group, [width, height, depth], [0, height / 2, 0], main);
      if (kind === 'roof') {
        box(group, [width + 0.08, 0.05, depth + 0.08], [0, height + 0.025, 0], light);
      }
      break;
    case 'stair': {
      const rise = height / risers;
      const run = depth / risers;
      for (let index = 0; index < risers; index += 1) {
        box(
          group,
          [width, rise * (index + 1), run],
          [0, (rise * (index + 1)) / 2, -depth / 2 + run * (index + 0.5)],
          index % 2 === 0 ? main : light,
        );
      }
      for (const side of [-1, 1]) {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, Math.hypot(depth, height)), dark);
        stringer.position.set((side * width) / 2 - side * 0.03, height / 2, 0);
        stringer.rotation.x = -Math.atan2(height, depth);
        group.add(stringer);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, Math.hypot(depth, height)), metal);
      rail.position.set(-width / 2 + 0.05, height / 2 + 0.95, 0);
      rail.rotation.x = -Math.atan2(height, depth);
      group.add(rail);
      break;
    }
    case 'railing': {
      const posts = Math.max(2, Math.min(12, Math.round(depth / 0.6) + 1));
      const railHeight = Math.min(height, 1.1);
      for (let index = 0; index < posts; index += 1) {
        box(group, [0.04, railHeight, 0.04], [-width / 2 + (width / Math.max(1, posts - 1)) * index, railHeight / 2, 0], metal, false);
      }
      box(group, [width, 0.05, 0.05], [0, railHeight, 0], metal);
      box(group, [width, 0.035, 0.035], [0, railHeight * 0.55, 0], metal);
      box(group, [width, 0.04, depth], [0, 0.02, 0], light, false);
      break;
    }
    case 'desk':
    case 'workbench': {
      const topThickness = kind === 'workbench' ? 0.06 : 0.04;
      box(group, [width, topThickness, depth], [0, height - topThickness / 2, 0], main);
      const leg = kind === 'workbench' ? 0.05 : 0.04;
      for (const x of [-width / 2 + 0.06, width / 2 - 0.06]) {
        for (const z of [-depth / 2 + 0.06, depth / 2 - 0.06]) {
          box(group, [leg, height - topThickness, leg], [x, (height - topThickness) / 2, z], kind === 'workbench' ? metal : dark, false);
        }
      }
      if (kind === 'workbench') {
        box(group, [width - 0.1, 0.035, depth - 0.1], [0, height * 0.28, 0], light);
      }
      break;
    }
    case 'chair': {
      box(group, [width, 0.06, depth], [0, height * 0.52, 0], main);
      box(group, [width, height * 0.42, 0.06], [0, height * 0.76, -depth / 2 + 0.04], main);
      for (const x of [-width / 2 + 0.04, width / 2 - 0.04]) {
        for (const z of [-depth / 2 + 0.04, depth / 2 - 0.04]) {
          box(group, [0.035, height * 0.52, 0.035], [x, height * 0.26, z], metal, false);
        }
      }
      break;
    }
    case 'toilet': {
      box(group, [width * 0.78, height * 0.42, depth * 0.7], [0, height * 0.21, 0.04], light);
      box(group, [width, height * 0.5, depth * 0.32], [0, height * 0.55, -depth / 2 + depth * 0.16], main);
      box(group, [width * 0.6, 0.04, depth * 0.45], [0, height * 0.44, 0.08], light);
      break;
    }
    case 'sink': {
      box(group, [width, 0.16, depth], [0, height - 0.08, 0], main);
      box(group, [width * 0.7, 0.03, depth * 0.6], [0, height + 0.001, 0], light, false);
      box(group, [0.1, height - 0.16, 0.1], [0, (height - 0.16) / 2, -depth * 0.18], dark, false);
      box(group, [0.03, 0.2, 0.03], [0, height + 0.1, -depth * 0.3], metal, false);
      break;
    }
    case 'kitchen-counter': {
      box(group, [width, height * 0.86, depth], [0, height * 0.43, 0], main);
      box(group, [width + 0.02, 0.05, depth + 0.03], [0, height * 0.88, 0], light);
      box(group, [width * 0.45, 0.25, 0.02], [0, height * 0.55, depth / 2 + 0.012], metal, false);
      break;
    }
    case 'wardrobe': {
      box(group, [width, height, depth], [0, height / 2, 0], main);
      box(group, [width / 2 - 0.01, height - 0.05, 0.02], [-width / 4, height / 2, depth / 2 + 0.012], light, false);
      box(group, [0.025, 0.2, 0.03], [-0.04, height / 2, depth / 2 + 0.04], metal, false);
      box(group, [0.025, 0.2, 0.03], [0.04, height / 2, depth / 2 + 0.04], metal, false);
      break;
    }
    case 'bathtub': {
      box(group, [width, height, depth], [0, height / 2, 0], main);
      box(group, [width - 0.12, height * 0.72, depth - 0.12], [0, height * 0.58, 0], light, false);
      box(group, [0.04, 0.22, 0.04], [width / 2 - 0.15, height + 0.11, -depth / 2 + 0.15], metal, false);
      break;
    }
    case 'socket':
    case 'switch': {
      box(group, [width, height, Math.max(0.012, depth)], [0, height / 2, 0], light);
      box(group, [width * 0.55, height * 0.35, 0.008], [0, height * 0.55, Math.max(0.008, depth) / 2 + 0.004], main, false);
      break;
    }
    case 'light': {
      const shade = new THREE.Mesh(new THREE.ConeGeometry(width / 2, height * 0.7, 24, 1, true), main);
      shade.position.y = height * 0.65;
      group.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(width * 0.22, 18, 12), material('#FFF3C4', { roughness: 0.4 }));
      bulb.position.y = height * 0.32;
      group.add(bulb);
      box(group, [0.012, height * 0.25, 0.012], [0, height * 0.9, 0], metal, false);
      break;
    }
    case 'pipe': {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(width / 2, width / 2, height, 20), metal);
      pipe.position.y = height / 2;
      group.add(pipe);
      for (const y of [height * 0.2, height * 0.8]) {
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.62, width * 0.62, 0.04, 20), dark);
        collar.position.y = y;
        group.add(collar);
      }
      break;
    }
    case 'planter': {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(width / 2, width * 0.38, height * 0.55, 24), main);
      pot.position.y = height * 0.275;
      group.add(pot);
      const foliage = new THREE.Mesh(new THREE.SphereGeometry(width * 0.55, 18, 14), material('#6FA97E', { roughness: 0.9 }));
      foliage.position.y = height * 0.78;
      foliage.scale.y = 0.8;
      group.add(foliage);
      break;
    }
    default: {
      box(group, [width, height, depth], [0, height / 2, 0], main);
      break;
    }
  }

  const bounds = new THREE.Box3().setFromObject(group);
  const size = bounds.getSize(new THREE.Vector3());
  return { group, height: Math.max(size.y, height), radius: Math.max(size.x, size.y, size.z) * 0.8 };
}

export class ComponentPreview {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  private perspective: THREE.PerspectiveCamera;
  private orthographic: THREE.OrthographicCamera;
  private controls: OrbitControls;
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private content: THREE.Group | null = null;
  private settings: PreviewSettings = { ...DEFAULT_PREVIEW_SETTINGS };
  private projection: PreviewProjection = 'perspective';
  private radius = 2;
  private height = 1;
  private frameId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private backgroundTexture: THREE.Texture | null = null;
  private grid: THREE.GridHelper;
  private ground: THREE.Mesh;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;

  constructor(options: { canvas: HTMLCanvasElement; container: HTMLElement }) {
    this.canvas = options.canvas;
    this.container = options.container;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.perspective = new THREE.PerspectiveCamera(42, 1, 0.01, 500);
    this.perspective.position.set(4, 3, 5);
    this.orthographic = new THREE.OrthographicCamera(-3, 3, 2, -2, 0.01, 500);
    this.orthographic.position.copy(this.perspective.position);
    this.camera = this.perspective;

    this.controls = new OrbitControls(this.perspective, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.minDistance = 0.4;
    this.controls.maxDistance = 60;

    this.hemi = new THREE.HemisphereLight('#ffffff', '#9AA7B5', 1.5);
    this.keyLight = new THREE.DirectionalLight('#ffffff', 2.4);
    this.keyLight.position.set(3.5, 6, 4);
    this.fillLight = new THREE.DirectionalLight('#CFE6FF', 0.9);
    this.fillLight.position.set(-4, 3, -3);
    this.scene.add(this.hemi, this.keyLight, this.fillLight);

    this.grid = new THREE.GridHelper(14, 28, '#8BA3B8', '#C3D1DD');
    this.grid.position.y = 0.001;
    this.scene.add(this.grid);

    this.ground = new THREE.Mesh(
      new THREE.CircleGeometry(8, 64),
      new THREE.MeshStandardMaterial({ color: '#C9D5DF', roughness: 0.95, metalness: 0 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -0.002;
    this.scene.add(this.ground);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();
    this.applySettings(this.settings);
    this.animate();
  }

  setComponent(input: PreviewComponentInput): void {
    if (this.content) {
      this.scene.remove(this.content);
      this.disposeGroup(this.content);
      this.content = null;
    }
    const result = buildComponent(input);
    this.content = result.group;
    this.scene.add(result.group);
    this.height = result.height;
    this.radius = result.radius;
    this.content.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        const mat = object.material as THREE.MeshStandardMaterial;
        if (mat && 'wireframe' in mat) mat.wireframe = this.settings.wireframe;
      }
    });
    this.frame('iso');
    this.resize();
  }

  setSettings(settings: PreviewSettings): void {
    this.settings = settings;
    this.applySettings(settings);
  }

  private applySettings(settings: PreviewSettings): void {
    const preset = BACKGROUND_PRESETS.find((entry) => entry.value === settings.background);
    const color = preset?.color ?? settings.customColor;
    if (settings.gradient) {
      if (this.backgroundTexture) this.backgroundTexture.dispose();
      const canvas = document.createElement('canvas');
      canvas.width = 8;
      canvas.height = 256;
      const context = canvas.getContext('2d');
      if (context) {
        const gradient = context.createLinearGradient(0, 0, 0, 256);
        gradient.addColorStop(0, '#FFFFFF');
        gradient.addColorStop(0.45, color);
        gradient.addColorStop(1, new THREE.Color(color).multiplyScalar(0.82).getStyle());
        context.fillStyle = gradient;
        context.fillRect(0, 0, 8, 256);
      }
      this.backgroundTexture = new THREE.CanvasTexture(canvas);
      this.backgroundTexture.colorSpace = THREE.SRGBColorSpace;
      this.scene.background = this.backgroundTexture;
    } else {
      if (this.backgroundTexture) {
        this.backgroundTexture.dispose();
        this.backgroundTexture = null;
      }
      this.scene.background = new THREE.Color(color);
    }

    this.grid.visible = settings.grid;
    this.ground.visible = settings.ground;
    (this.ground.material as THREE.MeshStandardMaterial).color = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.25);

    const lighting = {
      studio: { hemi: 1.5, key: 2.4, fill: 0.9, keyColor: '#ffffff', fillColor: '#CFE6FF' },
      daylight: { hemi: 2.2, key: 3.2, fill: 0.6, keyColor: '#FFF6E4', fillColor: '#A9D8FF' },
      soft: { hemi: 1.8, key: 1.7, fill: 1.2, keyColor: '#ffffff', fillColor: '#E7E2F5' },
      contrast: { hemi: 0.8, key: 3.6, fill: 0.45, keyColor: '#ffffff', fillColor: '#7E9CBF' },
    }[settings.lighting];
    this.hemi.intensity = lighting.hemi;
    this.keyLight.intensity = lighting.key;
    this.fillLight.intensity = lighting.fill;
    this.keyLight.color.set(lighting.keyColor);
    this.fillLight.color.set(lighting.fillColor);

    this.content?.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        const mat = object.material as THREE.MeshStandardMaterial;
        if (mat && 'wireframe' in mat) {
          mat.wireframe = settings.wireframe;
          mat.needsUpdate = true;
        }
      }
    });
  }

  setProjection(projection: PreviewProjection): void {
    if (projection === this.projection) return;
    const target = this.controls.target.clone();
    const position = this.camera.position.clone();
    this.projection = projection;
    this.controls.dispose();
    if (projection === 'orthographic') {
      this.orthographic.position.copy(position);
      this.orthographic.zoom = 1;
      this.camera = this.orthographic;
      this.updateOrtho();
    } else {
      this.perspective.position.copy(position);
      this.camera = this.perspective;
    }
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.target.copy(target);
    this.controls.minDistance = 0.3;
    this.controls.maxDistance = 80;
    this.controls.update();
    this.resize();
  }

  private updateOrtho(): void {
    const aspect = Math.max(0.2, this.container.clientWidth / Math.max(1, this.container.clientHeight));
    const half = Math.max(0.8, this.radius * 1.25);
    this.orthographic.left = -half * aspect;
    this.orthographic.right = half * aspect;
    this.orthographic.top = half;
    this.orthographic.bottom = -half;
    this.orthographic.updateProjectionMatrix();
  }

  frame(view: PreviewView): void {
    const target = new THREE.Vector3(0, this.height / 2, 0);
    const distance = Math.max(1.2, this.radius * 2.6);
    const positions: Record<PreviewView, THREE.Vector3> = {
      iso: new THREE.Vector3(distance * 0.72, distance * 0.55, distance * 0.72),
      front: new THREE.Vector3(0, this.height / 2, distance),
      back: new THREE.Vector3(0, this.height / 2, -distance),
      side: new THREE.Vector3(distance, this.height / 2, 0),
      top: new THREE.Vector3(0, distance * 1.2, 0.001),
    };
    this.camera.position.copy(positions[view]);
    this.camera.up.set(0, 1, 0);
    this.controls.target.copy(target);
    this.camera.lookAt(target);
    this.controls.update();
    if (this.projection === 'orthographic') this.updateOrtho();
  }

  reset(): void {
    this.frame('iso');
  }

  resize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.perspective.aspect = width / height;
    this.perspective.updateProjectionMatrix();
    if (this.projection === 'orthographic') this.updateOrtho();
  }

  private disposeGroup(group: THREE.Group): void {
    group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((mat) => mat.dispose());
      }
    });
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.frameId = requestAnimationFrame(this.animate);
    if (this.projection === 'perspective') this.controls.update();
    else this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    if (this.content) {
      this.scene.remove(this.content);
      this.disposeGroup(this.content);
    }
    this.backgroundTexture?.dispose();
    this.grid.geometry.dispose();
    (this.grid.material as THREE.Material).dispose();
    this.ground.geometry.dispose();
    (this.ground.material as THREE.Material).dispose();
    this.renderer.dispose();
  }
}

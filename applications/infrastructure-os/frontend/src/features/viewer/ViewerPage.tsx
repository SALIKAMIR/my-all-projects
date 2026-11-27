import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box, Camera, Layers3, Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { normalizeGeometry, type Geometry } from '@studio/drawing-studio/geometry';
import { Button, EmptyState, Field, PageHeader, Select, Spinner } from '@/components/ui/primitives';
import { ColorField } from '@/components/ui/ColorField';
import { ProjectPicker } from '@/components/ProjectPicker';

interface DrawingOption {
  id: string;
  number: string;
  title: string;
  status: string;
}

const DEFAULT_MATERIALS = {
  wall: '#d8dde4',
  floor: '#5b6472',
  column: '#b7bfc9',
};

export function ViewerPage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const [drawingId, setDrawingId] = useState('');
  const [height, setHeight] = useState(3000);
  const [showGrid, setShowGrid] = useState(true);
  const [materials, setMaterials] = useState(DEFAULT_MATERIALS);
  const [fullscreen, setFullscreen] = useState(false);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
  } | null>(null);

  const drawings = useQuery({
    queryKey: ['drawings', projectId],
    queryFn: () => api.get<{ drawings: DrawingOption[] }>(`/api/drawings?projectId=${projectId}`),
    enabled: Boolean(projectId),
  });

  const activeId = drawingId || drawings.data?.drawings[0]?.id || '';

  const detail = useQuery({
    queryKey: ['drawing', activeId],
    queryFn: () =>
      api.get<{ drawing: { native_data: unknown; number: string; title: string } }>(`/api/drawings/${activeId}`),
    enabled: Boolean(activeId),
  });

  const geometry: Geometry | null = useMemo(
    () => (detail.data ? normalizeGeometry(detail.data.drawing.native_data) : null),
    [detail.data],
  );

  const hierarchy = useMemo(() => {
    const counts = { wall: 0, room: 0, column: 0, opening: 0, other: 0 };
    geometry?.objects.forEach((object) => {
      if (object.type === 'wall') counts.wall += 1;
      else if (object.type === 'room') counts.room += 1;
      else if (object.type === 'column') counts.column += 1;
      else if (object.type === 'door' || object.type === 'window') counts.opening += 1;
      else counts.other += 1;
    });
    return counts;
  }, [geometry]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b131c');
    scene.fog = new THREE.Fog('#0b131c', 40_000, 120_000);
    const camera = new THREE.PerspectiveCamera(50, mount.clientWidth / Math.max(1, mount.clientHeight), 10, 500_000);
    camera.position.set(9000, 8000, 12000);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(6000, 0, 4500);
    scene.add(new THREE.HemisphereLight('#dfe9f5', '#151f2a', 1.15));
    const sun = new THREE.DirectionalLight('#ffffff', 1.4);
    sun.position.set(8000, 14000, 6000);
    scene.add(sun);
    const fill = new THREE.DirectionalLight('#4B98FF', 0.35);
    fill.position.set(-8000, 6000, -9000);
    scene.add(fill);

    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!mount.clientWidth || !mount.clientHeight) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    window.addEventListener('resize', onResize);
    sceneRef.current = { renderer, scene, camera, controls };

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === mount) mount.removeChild(renderer.domElement);
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx || !detail.data) return;
    const { scene } = ctx;

    const toRemove: THREE.Object3D[] = [];
    scene.children.forEach((child) => {
      if (child.userData.generated) toRemove.push(child);
    });
    toRemove.forEach((child) => scene.remove(child));

    const geometryData: Geometry = normalizeGeometry(detail.data.drawing.native_data);
    const group = new THREE.Group();
    group.userData.generated = true;

    const wallMaterial = new THREE.MeshStandardMaterial({
      color: materials.wall,
      roughness: 0.82,
      metalness: 0.06,
    });
    const floorMaterial = new THREE.MeshStandardMaterial({
      color: materials.floor,
      roughness: 0.95,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const columnMaterial = new THREE.MeshStandardMaterial({
      color: materials.column,
      roughness: 0.65,
      metalness: 0.12,
    });

    let wallCount = 0;
    geometryData.objects.forEach((object) => {
      if (object.type === 'wall' && object.points && object.points.length >= 2) {
        const thickness = Math.max(50, object.strokeWidth ?? 200);
        for (let index = 0; index < object.points.length - 1; index += 1) {
          const a = object.points[index];
          const b = object.points[index + 1];
          const dx = b.x - a.x;
          const dz = b.y - a.y;
          const length = Math.hypot(dx, dz);
          if (!length) continue;
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(length, height, thickness), wallMaterial);
          mesh.position.set(a.x + dx / 2, height / 2, a.y + dz / 2);
          mesh.rotation.y = -Math.atan2(dz, dx);
          group.add(mesh);
          wallCount += 1;
        }
      }
      if ((object.type === 'room' || object.type === 'rectangle') && object.width && object.height) {
        const floor = new THREE.Mesh(new THREE.BoxGeometry(object.width, 40, object.height), floorMaterial);
        floor.position.set((object.x ?? 0) + object.width / 2, 20, (object.y ?? 0) + object.height / 2);
        group.add(floor);
      }
      if (object.type === 'column' && object.width && object.height) {
        const column = new THREE.Mesh(new THREE.BoxGeometry(object.width, height, object.height), columnMaterial);
        column.position.set((object.x ?? 0) + object.width / 2, height / 2, (object.y ?? 0) + object.height / 2);
        group.add(column);
      }
      if (object.type === 'polygon' && object.points?.length) {
        const shape = new THREE.Shape();
        object.points.forEach((point, index) => {
          if (index === 0) shape.moveTo(point.x, point.y);
          else shape.lineTo(point.x, point.y);
        });
        const floor = new THREE.Mesh(new THREE.ShapeGeometry(shape), floorMaterial);
        floor.rotation.x = Math.PI / 2;
        floor.position.y = 25;
        group.add(floor);
      }
    });

    if (showGrid) {
      const grid = new THREE.GridHelper(60_000, 60, '#3d566e', '#1d2a37');
      grid.position.y = -1;
      grid.userData.generated = true;
      scene.add(grid);
    }

    scene.add(group);

    const box = new THREE.Box3().setFromObject(group);
    if (!box.isEmpty() && wallCount >= 0) {
      const centre = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const distance = Math.max(size.x, size.z, height) * 0.9;
      ctx.camera.position.set(centre.x + distance, height * 2.2, centre.z + distance);
      ctx.controls.target.set(centre.x, height / 2, centre.z);
      ctx.camera.far = distance * 10;
      ctx.camera.updateProjectionMatrix();
      ctx.controls.update();
    }

    return () => {
      scene.children
        .filter((child) => child.userData.generated && child !== group)
        .forEach((child) => scene.remove(child));
    };
  }, [detail.data, height, showGrid, materials]);

  const applyView = (view: 'iso' | 'front' | 'top') => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    const target = ctx.controls.target;
    if (view === 'iso') {
      ctx.camera.position.set(target.x + 14_000, target.y + 12_000, target.z + 18_000);
    } else if (view === 'front') {
      ctx.camera.position.set(target.x, target.y + 2_400, target.z + 26_000);
    } else {
      ctx.camera.position.set(target.x + 0.01, target.y + 32_000, target.z + 0.01);
    }
    ctx.controls.update();
  };

  const resetView = () => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    ctx.controls.target.set(6000, 1000, 4500);
    ctx.camera.position.set(14000, 12000, 18000);
    ctx.controls.update();
  };

  return (
    <div className={fullscreen ? 'fixed inset-0 z-[70] flex flex-col gap-2.5 bg-[#080f17] p-3' : 'space-y-3'}>
      <PageHeader
        eyebrow="Engineering Studio · Model workspace"
        title="3D Building Viewer"
        description="Walls are extruded from stored drawing geometry. Material colours below are applied live to the rendered model."
        actions={
          <>
            <ProjectPicker value={projectId} onChange={(next) => setParams(next ? { projectId: next } : {})} />
            <Select
              value={activeId}
              onChange={(event) => setDrawingId(event.target.value)}
              className="w-auto min-w-[200px]"
              aria-label="Select drawing"
            >
              {(drawings.data?.drawings ?? []).map((drawing) => (
                <option key={drawing.id} value={drawing.id}>
                  {drawing.number} · {drawing.title}
                </option>
              ))}
            </Select>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setFullscreen((value) => !value)}
              aria-label={fullscreen ? 'Exit fullscreen viewer' : 'Fullscreen viewer'}
            >
              {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </Button>
          </>
        }
      />

      {!projectId ? (
        <EmptyState title="Select a project" description="The viewer loads geometry from a drawing in the selected project." />
      ) : drawings.isLoading ? (
        <Spinner label="Loading drawings" />
      ) : drawings.error ? (
        <EmptyState title="Could not load drawings" description={errorMessage(drawings.error)} />
      ) : !drawings.data?.drawings.length ? (
        <EmptyState title="No drawings" description="Create a drawing in the design studio to view it in 3D." />
      ) : detail.error ? (
        <EmptyState title="Could not load geometry" description={errorMessage(detail.error)} />
      ) : null}

      {!detail.error ? (
        <div className={`grid gap-2.5 ${fullscreen ? 'min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_268px]' : 'lg:grid-cols-[minmax(0,1fr)_268px]'}`}>
          <div
            className={`relative overflow-hidden rounded-xl border border-hairline-strong/80 studio-surface ${
              fullscreen ? 'h-full min-h-[300px]' : 'h-[62vh] min-h-[420px]'
            }`}
          >
            <div ref={mountRef} className="h-full w-full" aria-label="3D building viewer" />

            <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#0a121b]/80 px-2 py-1 text-[10px] text-ink-soft backdrop-blur">
                <Box className="h-3 w-3 accent-text" />
                {detail.data ? `${detail.data.drawing.number} · ${detail.data.drawing.title}` : 'No model loaded'}
              </span>
              <span className="w-fit rounded-md border border-white/10 bg-[#0a121b]/70 px-2 py-1 text-[9px] uppercase tracking-[0.14em] text-ink-faint backdrop-blur">
                BIM visual foundation
              </span>
            </div>

            <div className="absolute right-3 top-3 flex flex-col gap-1">
              {(['iso', 'front', 'top'] as const).map((view) => (
                <button
                  key={view}
                  type="button"
                  onClick={() => applyView(view)}
                  className="rounded-md border border-white/10 bg-[#0a121b]/75 px-2 py-1 text-[10px] uppercase tracking-[0.1em] text-ink-muted backdrop-blur transition-colors hover:text-ink"
                >
                  {view}
                </button>
              ))}
            </div>

            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#0a121b]/85 px-3 py-1.5 font-mono text-[10px] text-ink-faint backdrop-blur">
              <span className="flex items-center gap-3">
                <span>WALLS {hierarchy.wall}</span>
                <span>ROOMS {hierarchy.room}</span>
                <span className="hidden sm:inline">COLUMNS {hierarchy.column}</span>
                <span className="hidden md:inline">OPENINGS {hierarchy.opening}</span>
              </span>
              <span className="flex items-center gap-3">
                <span>HEIGHT {height} mm</span>
                <span className="text-ink-muted">ORBIT · SCROLL TO ZOOM</span>
              </span>
            </div>
          </div>

          <aside className="flex max-h-full flex-col gap-2 overflow-y-auto scroll-thin">
            <section className="panel p-3">
              <h2 className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
                <Layers3 className="h-3.5 w-3.5 accent-text" /> Model hierarchy
              </h2>
              <ul className="mt-2 space-y-1 text-[11px]">
                {[
                  { label: 'Walls (extruded)', count: hierarchy.wall, color: materials.wall },
                  { label: 'Floor plates / rooms', count: hierarchy.room, color: materials.floor },
                  { label: 'Columns', count: hierarchy.column, color: materials.column },
                  { label: 'Openings (not subtracted)', count: hierarchy.opening, color: '#8EA2B7' },
                  { label: 'Other objects', count: hierarchy.other, color: '#657B90' },
                ].map((entry) => (
                  <li key={entry.label} className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-[2px] border border-black/30" style={{ background: entry.color }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-ink-muted">{entry.label}</span>
                    <span className="numeric text-ink-soft">{entry.count}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="panel p-3">
              <h2 className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
                <Camera className="h-3.5 w-3.5 accent-text" /> View controls
              </h2>
              <div className="mt-2 grid grid-cols-3 gap-1">
                {(['iso', 'front', 'top'] as const).map((view) => (
                  <button
                    key={view}
                    type="button"
                    onClick={() => applyView(view)}
                    className="rounded-md border border-hairline/70 bg-surface/60 px-2 py-1.5 text-[10px] uppercase tracking-[0.08em] text-ink-muted transition-colors hover:text-ink"
                  >
                    {view}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Button size="sm" variant="ghost" className="w-full" onClick={resetView}>
                  <RotateCcw className="h-3 w-3" /> Reset camera
                </Button>
              </div>
              <div className="mt-2">
                <Field label="Wall height (mm)">
                  <Select value={String(height)} onChange={(event) => setHeight(Number(event.target.value))}>
                    {[2400, 2700, 3000, 3300, 3600, 4200].map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <label className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-muted">
                <input
                  type="checkbox"
                  checked={showGrid}
                  onChange={(event) => setShowGrid(event.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--accent)]"
                />
                Show ground grid
              </label>
            </section>

            <section className="panel p-3">
              <h2 className="text-[11px] font-semibold text-ink">Material appearance</h2>
              <p className="mt-0.5 text-[10px] leading-relaxed text-ink-faint">
                Applied to the rendered meshes immediately.
              </p>
              <div className="mt-2 space-y-3">
                <ColorField label="Concrete walls" value={materials.wall} onChange={(value) => setMaterials((current) => ({ ...current, wall: value }))} compact />
                <ColorField label="Floor slabs" value={materials.floor} onChange={(value) => setMaterials((current) => ({ ...current, floor: value }))} compact />
                <ColorField label="Columns" value={materials.column} onChange={(value) => setMaterials((current) => ({ ...current, column: value }))} compact />
              </div>
            </section>

            <p className="px-1 text-[10px] leading-relaxed text-ink-faint">
              three.js renders rooms as slabs and walls as boxes. Openings are visual only — booleans, IFC import and
              full material libraries are scheduled for the engineering phase.
            </p>
          </aside>
        </div>
      ) : null}
    </div>
  );
}

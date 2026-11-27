/**
 * Model Studio — building and floor based 3D workspace.
 *
 * The scene is assembled from the drawings that are attached to real building
 * floors, so every storey sits at its recorded elevation and every hosted
 * door/window is cut out of the wall it belongs to. Nothing here is extruded
 * from a single flat plan.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Boxes,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  Focus,
  Layers,
  Maximize2,
  Minimize2,
  MousePointer2,
  RefreshCw,
  Ruler,
  ScanLine,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Select,
  Spinner,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { ProjectPicker } from '@/components/ProjectPicker';
import { normalizeGeometry, UNITS, type GeometryObject, type GeometryUnits } from '../cad/geometry-core';
import { MATERIAL_LIBRARY, type MaterialDefinition } from '../cad/materials';
import {
  createScene,
  DEFAULT_SECTION,
  ModelViewport,
  type CameraMode,
  type FloorSceneInput,
  type Projection,
  type SectionState,
  type ViewPreset,
  type VisualMode,
} from './model-scene';

interface DrawingRow {
  id: string;
  number: string;
  title: string;
  floor_id: string | null;
  building_id: string | null;
  native_data: unknown;
}

interface FloorRow {
  id: string;
  name: string | null;
  level: number | null;
  elevation_m: number | string | null;
  height_m: number | string | null;
  building_id?: string | null;
}

interface ElementRow {
  id: string;
  source_element_id: string | null;
  type: string;
  name: string;
  floor_id: string | null;
  material_id: string | null;
  in_source: boolean;
  inSource?: boolean;
  length_mm?: number | null;
  width_mm?: number | null;
  height_mm?: number | null;
  depth_mm?: number | null;
  thickness_mm?: number | null;
  volume_mm3?: number | null;
  area_mm2?: number | null;
}

interface DrawingContext {
  drawing: {
    id: string;
    number: string;
    title: string;
    projectId: string;
    buildingId: string | null;
    floorId: string | null;
    revision: string;
    objectCount: number;
    elementCount: number;
  };
  building: { id: string; name: string; description?: string | null } | null;
  floors: FloorRow[];
  elements: ElementRow[];
  sync: { synced: boolean; syncedAt: string | null };
}

interface SavedMaterialRow {
  id: string;
  name: string;
  category: string;
  color: string;
  opacity: number | string;
  roughness: number | string;
  metalness: number | string;
}

const VISUAL_MODES: { value: VisualMode; label: string }[] = [
  { value: 'shaded', label: 'Shaded' },
  { value: 'shaded-edges', label: 'Shaded + edges' },
  { value: 'wireframe', label: 'Wireframe' },
  { value: 'xray', label: 'X-ray' },
  { value: 'transparent', label: 'Transparent' },
];

const PRESETS: { value: ViewPreset; label: string }[] = [
  { value: 'iso', label: 'Iso' },
  { value: 'front', label: 'Front' },
  { value: 'back', label: 'Back' },
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
];

const CAMERA_MODES: { value: CameraMode; label: string }[] = [
  { value: 'orbit', label: 'Orbit' },
  { value: 'fly', label: 'Free-fly' },
  { value: 'firstperson', label: 'First person' },
];

function elevationMm(value: number | string | null): number {
  const parsed = typeof value === 'number' ? value : parseFloat(String(value ?? '0'));
  return Math.round((Number.isFinite(parsed) ? parsed : 0) * 1000);
}

function heightMm(value: number | string | null): number {
  const parsed = typeof value === 'number' ? value : parseFloat(String(value ?? '0'));
  return Math.round((Number.isFinite(parsed) && parsed > 0 ? parsed : 3) * 1000);
}

function toMaterialDefinition(row: SavedMaterialRow): MaterialDefinition {
  return {
    id: row.id,
    name: row.name,
    category: 'generic',
    color: row.color,
    opacity: Number(row.opacity) || 1,
    roughness: Number(row.roughness) || 0.6,
    metalness: Number(row.metalness) || 0.1,
    densityKgM3: 1000,
    isCustom: true,
  };
}

export function ModelStudioPage({ drawingId = '', projectId: projectIdProp = '' }: { drawingId?: string; projectId?: string }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const queryProjectId = params.get('projectId') ?? projectIdProp;
  const [buildingChoice, setBuildingChoice] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<ModelViewport | null>(null);

  const [visualMode, setVisualMode] = useState<VisualMode>('shaded-edges');
  const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');
  const [projection, setProjection] = useState<Projection>('perspective');
  const [section, setSection] = useState<SectionState>({ ...DEFAULT_SECTION });
  const [selected, setSelected] = useState<string[]>([]);
  const [hiddenFloors, setHiddenFloors] = useState<Record<string, boolean>>({});
  const [fullscreen, setFullscreen] = useState(false);
  const [speed, setSpeed] = useState(6000);
  const [units, setUnits] = useState<GeometryUnits['value']>('mm');
  const [materialOverrides, setMaterialOverrides] = useState<Record<string, string>>({});
  const [expandedFloors, setExpandedFloors] = useState<Record<string, boolean>>({});
  const [exploded, setExploded] = useState(false);
  const [explodeGapMm, setExplodeGapMm] = useState(1500);
  const [opacityScale, setOpacityScaleState] = useState(1);

  const context = useQuery({
    queryKey: ['engineering-drawing', drawingId],
    queryFn: () => api.get<DrawingContext>(`engineering/drawing/${drawingId}`),
    enabled: Boolean(drawingId),
  });

  const projectId = context.data?.drawing.projectId ?? queryProjectId;

  // Project-level context makes the 3D workspace independent of any drawing.
  const projectContext = useQuery({
    queryKey: ['engineering-project', queryProjectId],
    queryFn: () =>
      api.get<{
        project: { id: string; code: string; name: string; project_type: string; city: string | null; country: string | null };
        buildings: { id: string; name: string; description: string | null; floors_count: number }[];
        floors: FloorRow[];
        drawings: DrawingRow[];
        counts: { drawings: number; elements: number };
      }>(`engineering/project/${queryProjectId}`),
    enabled: Boolean(queryProjectId) && !drawingId,
  });

  const drawings = useQuery({
    queryKey: ['drawings', projectId],
    queryFn: () => api.get<{ drawings: DrawingRow[] }>(`drawings?projectId=${projectId}`),
    enabled: Boolean(context.data?.drawing.projectId),
  });

  const projectElements = useQuery({
    queryKey: ['engineering-project-elements', queryProjectId],
    queryFn: () => api.get<{ elements: ElementRow[] }>(`engineering/elements?projectId=${queryProjectId}`),
    enabled: Boolean(queryProjectId) && !drawingId,
  });

  const savedMaterials = useQuery({
    queryKey: ['engineering-materials'],
    queryFn: () => api.get<{ materials: SavedMaterialRow[] }>('engineering/materials'),
    enabled: Boolean(drawingId || queryProjectId),
  });

  const sync = useMutation({
    mutationFn: () => api.post<{ created: number; updated: number }>('engineering/sync', { drawingId }),
    onSuccess: (result) => {
      toast.success('Model synchronized', `${result.created} created · ${result.updated} updated from the drawing.`);
      void queryClient.invalidateQueries({ queryKey: ['engineering-drawing', drawingId] });
    },
    onError: (error) => toast.error('Synchronization failed', errorMessage(error)),
  });

  const assignMaterial = useMutation({
    mutationFn: (input: { element: ElementRow; materialId: string }) =>
      api.patch(`engineering/elements/${input.element.id}`, { materialId: input.materialId }),
    onSuccess: (_result, input) => {
      const key = input.element.source_element_id ?? input.element.id;
      setMaterialOverrides((current) => ({ ...current, [key]: input.materialId }));
      toast.success('Material assigned');
    },
    onError: (error) => toast.error('Could not assign material', errorMessage(error)),
  });

  // ---------------------------------------------------------------------------
  // Scene data
  // ---------------------------------------------------------------------------

  const materials = useMemo<MaterialDefinition[]>(() => {
    const saved = (savedMaterials.data?.materials ?? []).map(toMaterialDefinition);
    return [...MATERIAL_LIBRARY, ...saved];
  }, [savedMaterials.data]);

  const assignments = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const element of context.data?.elements ?? []) {
      if (!element.source_element_id || !element.material_id) continue;
      map[element.source_element_id] = element.material_id;
    }
    // Local assignments survive a scene rebuild until the next server fetch.
    return { ...map, ...materialOverrides };
  }, [context.data, materialOverrides]);

  const floors = useMemo<FloorSceneInput[] | null>(() => {
    const data = context.data;
    const rows = data ? drawings.data?.drawings : projectContext.data?.drawings;
    const floorRows = data ? data.floors : projectContext.data?.floors;
    if (!rows || !floorRows) return null;

    const buildingId = data?.drawing.buildingId ?? buildingChoice ?? projectContext.data?.buildings[0]?.id ?? '';
    const relevant = rows.filter((row) => {
      if (!buildingId) return true;
      return !row.building_id || row.building_id === buildingId;
    });

    const inputs: FloorSceneInput[] = floorRows
      .filter((floor) => !buildingId || !floor.building_id || floor.building_id === buildingId)
      .map((floor, index) => ({
      floorId: floor.id,
      name: floor.name ?? 'Floor',
      level: floor.level ?? 0,
      elevationMm: exploded ? elevationMm(floor.elevation_m) + index * explodeGapMm : elevationMm(floor.elevation_m),
      heightMm: heightMm(floor.height_m),
      visible: !hiddenFloors[floor.id],
      drawings: relevant
        .filter((row) => row.floor_id === floor.id)
        .map((row) => {
          const geometry = normalizeGeometry(row.native_data);
          return {
            drawingId: row.id,
            title: `${row.number} · ${row.title}`,
            objects: geometry.objects as GeometryObject[],
            layers: geometry.layers,
          };
        }),
    }));

    const unassigned = relevant.filter((row) => !row.floor_id || !floorRows.some((floor) => floor.id === row.floor_id));
    if (unassigned.length) {
      inputs.push({
        floorId: 'unassigned',
        name: 'Unassigned drawings',
        level: -1,
        elevationMm: 0,
        heightMm: 3000,
        visible: !hiddenFloors['unassigned'],
        drawings: unassigned.map((row) => {
          const geometry = normalizeGeometry(row.native_data);
          return {
            drawingId: row.id,
            title: `${row.number} · ${row.title}`,
            objects: geometry.objects as GeometryObject[],
            layers: geometry.layers,
          };
        }),
      });
    }

    return inputs;
  }, [context.data, drawings.data, hiddenFloors, projectContext.data, buildingChoice, exploded, explodeGapMm]);

  // ---------------------------------------------------------------------------
  // Viewport lifecycle
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (!canvasRef.current || !containerRef.current) return;
    const viewport = new ModelViewport({
      canvas: canvasRef.current,
      container: containerRef.current,
      onSelectionChange: setSelected,
      onCameraModeChange: setCameraMode,
    });
    viewportRef.current = viewport;
    return () => {
      viewport.dispose();
      viewportRef.current = null;
    };
    // Re-run once the loading placeholder is replaced by the real canvas.
    // Project mode uses projectContext rather than the drawing query, so its
    // loading state must also release the canvas lifecycle.
  }, [drawingId, context.isLoading, projectContext.isLoading]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !floors) return;
    viewport.setContent((mode) => createScene(floors, materials, assignments, mode));
    viewport.setVisualMode(visualMode);
    // visualMode is applied below so changes do not rebuild the scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floors, materials, assignments]);

  useEffect(() => {
    viewportRef.current?.setVisualMode(visualMode);
  }, [visualMode]);

  useEffect(() => {
    viewportRef.current?.setOpacityScale(opacityScale);
  }, [opacityScale]);

  useEffect(() => {
    viewportRef.current?.setSection(section);
  }, [section]);

  useEffect(() => {
    viewportRef.current?.setSelection(selected);
    const first = selected[0];
    if (first) viewportRef.current?.focusElement(first);
  }, [selected]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    if (fullscreen) viewport.resize();
  }, [fullscreen]);

  useEffect(() => {
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => document.removeEventListener('fullscreenchange', onFullscreen);
  }, []);

  const elements = context.data?.elements ?? projectElements.data?.elements ?? [];
  const floorsInHierarchy = floors ?? [];
  const selectedId = selected[0] ?? '';
  const selectedElement = elements.find((element) => (element.source_element_id ?? element.id) === selectedId) ?? null;
  const elementCount = elements.filter((element) => element.inSource ?? element.in_source).length;
  const projectBuildings = projectContext.data?.buildings ?? [];
  const activeBuildingId = context.data?.drawing.buildingId ?? buildingChoice ?? projectBuildings[0]?.id ?? '';
  const activeBuilding = projectBuildings.find((building) => building.id === activeBuildingId) ?? context.data?.building ?? null;

  if (!drawingId && !queryProjectId) {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="Building Studio"
          title="3D Models"
          description="Pick a project to open every building and floor in 3D. No drawing is required."
          actions={<ProjectPicker value="" onChange={(next) => setParams(next ? { projectId: next } : {})} />}
        />
        <EmptyState
          title="Select a project"
          description="A project can be modelled before any drawings exist. Choose one above, or create a project first."
          action={
            <Link
              to="/projects"
              className="inline-flex h-9 items-center rounded-[9px] border border-hairline-strong/70 px-3.5 text-[13px] text-ink-muted hover:text-ink"
            >
              Open projects
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-3 ${fullscreen ? 'fixed inset-0 z-50 overflow-hidden bg-canvas p-3' : ''}`}>
      <PageHeader
        eyebrow="Building Studio · 3D Models"
        title={context.data ? `3D Models — ${context.data.drawing.number}` : `3D Models — ${projectContext.data?.project.name ?? 'Project'}`}
        description="Buildings and floors with real elevations, hosted openings, section clipping and element properties."
        actions={
          <>
            <Link
              to={`/drawings?projectId=${projectId}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-hairline-strong/70 px-3 text-[12px] text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> All Drawings
            </Link>
            {context.data ? (
              <Badge tone={context.data.sync.synced ? 'positive' : 'warning'}>
                {context.data.sync.synced ? 'Model in sync' : 'Drawing changed since sync'}
              </Badge>
            ) : null}
            <Button variant="primary" onClick={() => sync.mutate()} loading={sync.isPending} disabled={!drawingId}>
              <RefreshCw className="h-3.5 w-3.5" /> Sync from drawing
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                if (fullscreen) void document.exitFullscreen().catch(() => setFullscreen(false));
                else void document.documentElement.requestFullscreen().catch(() => setFullscreen(true));
              }}
            >
              {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </Button>
          </>
        }
      />

      {context.isLoading || (!drawingId && projectContext.isLoading) ? (
        <Spinner label="Loading building model" />
      ) : context.error || (!drawingId && projectContext.error) ? (
        <EmptyState title="Could not load the model" description={errorMessage(context.error ?? projectContext.error)} />
      ) : (
        <div
          className={`grid min-h-0 gap-3 ${fullscreen ? 'flex-1 lg:grid-cols-[240px_minmax(0,1fr)_300px]' : 'lg:grid-cols-[240px_minmax(0,1fr)_300px]'}`}
        >
          {/* Hierarchy ------------------------------------------------------ */}
          <aside className={`panel flex min-h-0 flex-col gap-2 overflow-y-auto scroll-thin p-3 ${fullscreen ? 'h-full' : 'max-h-[70vh]'}`}>
            <div className="flex items-center justify-between">
              <p className="text-[10px] uppercase tracking-wider text-ink-muted">Hierarchy</p>
              <Badge>{floorsInHierarchy.length} floors</Badge>
            </div>
            <div className="rounded-lg border border-hairline/70 bg-surface-raised/30 px-2.5 py-2">
              <p className="truncate text-[12px] font-semibold text-ink">{activeBuilding?.name ?? 'No building linked'}</p>
              <p className="text-[10px] text-ink-faint">
                {context.data?.drawing.number ?? projectContext.data?.project.code} · {elementCount} synced elements
              </p>
              {!drawingId && projectBuildings.length ? (
                <Select
                  value={activeBuildingId}
                  onChange={(event) => setBuildingChoice(event.target.value)}
                  className="mt-1.5 h-7 text-[11px]"
                  aria-label="Building"
                >
                  {projectBuildings.map((building) => (
                    <option key={building.id} value={building.id}>{building.name}</option>
                  ))}
                </Select>
              ) : null}
              {!drawingId && !projectBuildings.length ? (
                <Link to={`/resources/buildings?projectId=${queryProjectId}`} className="mt-1 inline-flex text-[10px] accent-text hover:underline">
                  Add the first building
                </Link>
              ) : null}
            </div>
            <div className="flex flex-col gap-1">
              {floorsInHierarchy.map((floor) => {
                const floorElements = elements.filter((element) => element.floor_id === floor.floorId);
                const expanded = expandedFloors[floor.floorId] ?? true;
                return (
                  <div key={floor.floorId} className="rounded-lg border border-hairline/60">
                    <div className="flex items-center gap-1 px-1.5 py-1.5">
                      <button
                        type="button"
                        className="rounded p-0.5 text-ink-faint hover:text-ink"
                        onClick={() => setExpandedFloors((current) => ({ ...current, [floor.floorId]: !expanded }))}
                        aria-label={expanded ? 'Collapse floor' : 'Expand floor'}
                      >
                        <ChevronRight className={`h-3 w-3 transition-transform ${expanded ? 'rotate-90' : ''}`} />
                      </button>
                      <button
                        type="button"
                        className="min-w-0 flex-1 truncate text-left text-[12px] text-ink hover:accent-text"
                        onClick={() => {
                          if (floor.floorId !== 'unassigned') viewportRef.current?.focusElement(floorElements[0]?.source_element_id ?? '');
                          setExpandedFloors((current) => ({ ...current, [floor.floorId]: true }));
                        }}
                      >
                        {floor.name}
                        <span className="ml-1 text-[10px] text-ink-faint">
                          {(floor.elevationMm / 1000).toFixed(3)} m
                        </span>
                      </button>
                      <button
                        type="button"
                        className="rounded p-0.5 text-ink-faint hover:text-ink"
                        title="Isolate floor"
                        onClick={() => {
                          viewportRef.current?.isolateFloor(floor.floorId === 'unassigned' ? null : floor.floorId);
                          toast.info(`Isolated ${floor.name}`, 'Use Show all to restore every floor.');
                        }}
                      >
                        <Focus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        className="rounded p-0.5 text-ink-faint hover:text-ink"
                        title={hiddenFloors[floor.floorId] ? 'Show floor' : 'Hide floor'}
                        onClick={() => {
                          const next = !hiddenFloors[floor.floorId];
                          setHiddenFloors((current) => ({ ...current, [floor.floorId]: next }));
                          viewportRef.current?.setFloorVisibility(floor.floorId, !next);
                        }}
                      >
                        {hiddenFloors[floor.floorId] ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      </button>
                    </div>
                    {expanded ? (
                      <div className="border-t border-hairline/50 py-1">
                        {floorElements.length === 0 ? (
                          <p className="px-3 py-1 text-[10px] text-ink-faint">No synced elements</p>
                        ) : (
                          floorElements.slice(0, 60).map((element) => {
                            const key = element.source_element_id ?? element.id;
                            return (
                              <button
                                key={element.id}
                                type="button"
                                onClick={() => setSelected([key])}
                                className={`flex w-full items-center gap-1.5 px-3 py-1 text-left text-[11px] transition-colors ${
                                  selectedId === key ? 'accent-text' : 'text-ink-muted hover:text-ink'
                                }`}
                              >
                                <span className="truncate">{element.name}</span>
                                <span className="ml-auto shrink-0 text-[9px] uppercase text-ink-faint">{element.type}</span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
            <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
              <Button size="sm" variant="ghost" onClick={() => viewportRef.current?.showAll()}>
                <Layers className="h-3 w-3" /> Show all
              </Button>
              <Button size="sm" variant="ghost" onClick={() => viewportRef.current?.frameModel()}>
                <Crosshair className="h-3 w-3" /> Frame
              </Button>
            </div>
          </aside>

          {/* Viewport -------------------------------------------------------- */}
          <div className="flex min-h-0 flex-col gap-2">
            <div className="panel flex flex-wrap items-center gap-1.5 p-2">
              <Select value={visualMode} onChange={(event) => setVisualMode(event.target.value as VisualMode)} className="h-8 w-[140px] text-[11px]">
                {VISUAL_MODES.map((mode) => (
                  <option key={mode.value} value={mode.value}>{mode.label}</option>
                ))}
              </Select>
              <button
                type="button"
                className={`h-8 rounded-md border px-2 text-[11px] ${exploded ? 'border-[var(--accent)]/60 accent-text' : 'border-hairline-strong/60 text-ink-muted'}`}
                onClick={() => setExploded((value) => !value)}
                title="Separate floors vertically"
              >
                Exploded view
              </button>
              <label className="flex h-8 items-center gap-1 rounded-md border border-hairline-strong/60 px-2 text-[10px] text-ink-muted" title="Global material opacity">
                Opacity
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={opacityScale}
                  onChange={(event) => setOpacityScaleState(Number(event.target.value))}
                  className="w-20"
                />
              </label>
              <div className="flex flex-wrap items-center gap-1">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    className="h-8 rounded-md border border-hairline-strong/60 px-2 text-[11px] text-ink-muted hover:text-ink"
                    onClick={() => viewportRef.current?.setPreset(preset.value)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="ml-auto flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  className={`h-8 rounded-md border px-2 text-[11px] ${projection === 'perspective' ? 'border-[var(--accent)]/60 accent-text' : 'border-hairline-strong/60 text-ink-muted'}`}
                  onClick={() => {
                    setProjection('perspective');
                    viewportRef.current?.setProjection('perspective');
                  }}
                >
                  Perspective
                </button>
                <button
                  type="button"
                  className={`h-8 rounded-md border px-2 text-[11px] ${projection === 'orthographic' ? 'border-[var(--accent)]/60 accent-text' : 'border-hairline-strong/60 text-ink-muted'}`}
                  onClick={() => {
                    setProjection('orthographic');
                    viewportRef.current?.setProjection('orthographic');
                  }}
                >
                  Orthographic
                </button>
              </div>
            </div>

            <div
              ref={containerRef}
              className="panel relative min-h-[420px] flex-1 overflow-hidden p-0"
              style={{ minHeight: fullscreen ? 0 : 420 }}
            >
              <canvas ref={canvasRef} className="block h-full w-full touch-none" />
              <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1 text-[10px] text-ink-faint">
                <span className="rounded bg-black/30 px-1.5 py-0.5">{cameraMode === 'firstperson' ? 'Walk mode · WASD + mouse look · Esc exits' : cameraMode === 'fly' ? 'Free-fly · WASD/QE + drag · Esc exits' : 'Orbit · drag to rotate · right-drag to pan'}</span>
                <span className="rounded bg-black/30 px-1.5 py-0.5">1 unit = 1 mm</span>
              </div>
              {!floors || floorsInHierarchy.every((floor) => floor.drawings.length === 0) ? (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="pointer-events-auto max-w-sm rounded-xl border border-dashed border-hairline-strong/70 bg-surface/80 p-4 text-center">
                    <Boxes className="mx-auto h-7 w-7 text-ink-faint" />
                    <p className="mt-2 text-[12px] text-ink-muted">
                      No drawing geometry is attached to this building yet. Add a floor, then create or assign a drawing from All Drawings — or insert a component from the library.
                    </p>
                    <div className="mt-2 flex flex-wrap justify-center gap-2">
                      <Link to={`/resources/floors?projectId=${queryProjectId}`} className="text-[11px] accent-text hover:underline">Add a floor</Link>
                      <Link to={`/drawings?projectId=${queryProjectId}`} className="text-[11px] accent-text hover:underline">All Drawings</Link>
                      <Link to={`/engineering/library?projectId=${queryProjectId}`} className="text-[11px] accent-text hover:underline">Components</Link>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="panel flex flex-wrap items-center gap-2 p-2">
              <Select
                value={cameraMode}
                onChange={(event) => {
                  const mode = event.target.value as CameraMode;
                  setCameraMode(mode);
                  viewportRef.current?.setCameraMode(mode);
                }}
                className="h-8 w-[130px] text-[11px]"
              >
                {CAMERA_MODES.map((mode) => (
                  <option key={mode.value} value={mode.value}>{mode.label}</option>
                ))}
              </Select>
              <label className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-ink-muted">
                Speed
                <input
                  type="range"
                  min={500}
                  max={40000}
                  step={500}
                  value={speed}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    setSpeed(next);
                    viewportRef.current?.setMovementSpeed(next);
                  }}
                  className="w-24 accent-[var(--accent)]"
                />
              </label>
              {cameraMode !== 'orbit' ? (
                <Button size="sm" variant="ghost" onClick={() => {
                  setCameraMode('orbit');
                  viewportRef.current?.setCameraMode('orbit');
                }}>
                  <MousePointer2 className="h-3 w-3" /> Exit walk
                </Button>
              ) : null}
              <div className="ml-auto flex items-center gap-1.5">
                <Select value={units} onChange={(event) => setUnits(event.target.value as GeometryUnits['value'])} className="h-8 w-[80px] text-[11px]">
                  {(['mm', 'cm', 'm', 'in', 'ft'] as const).map((unit) => (
                    <option key={unit} value={unit}>{unit}</option>
                  ))}
                </Select>
                <span className="text-[10px] text-ink-faint">display units only</span>
              </div>
            </div>
          </div>

          {/* Inspector ------------------------------------------------------- */}
          <aside className={`panel flex min-h-0 flex-col gap-3 overflow-y-auto scroll-thin p-3 ${fullscreen ? 'h-full' : 'max-h-[70vh]'}`}>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-ink-muted">Section</p>
              <div className="mt-1.5 flex flex-col gap-1.5">
                <label className="flex items-center gap-2 text-[11px] text-ink-muted">
                  <input
                    type="checkbox"
                    checked={section.enabled}
                    onChange={(event) => setSection((current) => ({ ...current, enabled: event.target.checked }))}
                  />
                  Clip model
                </label>
                <Select
                  value={section.axis}
                  onChange={(event) => setSection((current) => ({ ...current, axis: event.target.value as SectionState['axis'] }))}
                  className="h-8 text-[11px]"
                >
                  <option value="x">Plane along X</option>
                  <option value="y">Plane along Y (horizontal)</option>
                  <option value="z">Plane along Z</option>
                </Select>
                <input
                  type="range"
                  min={-12000}
                  max={40000}
                  step={250}
                  value={section.offsetMm}
                  onChange={(event) => setSection((current) => ({ ...current, offsetMm: Number(event.target.value) }))}
                  className="w-full accent-[var(--accent)]"
                />
                <div className="flex items-center justify-between text-[10px] text-ink-faint">
                  <span>{UNITS[units].format(section.offsetMm, 2)}</span>
                  <div className="flex gap-1">
                    <button type="button" className="rounded border border-hairline-strong/60 px-1.5" onClick={() => setSection((current) => ({ ...current, flipped: !current.flipped }))}>
                      Flip
                    </button>
                    <button
                      type="button"
                      className="rounded border border-hairline-strong/60 px-1.5"
                      onClick={() => setSection({ ...DEFAULT_SECTION })}
                    >
                      Reset
                    </button>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-[11px] text-ink-muted">
                  <input
                    type="checkbox"
                    checked={section.showPlane}
                    onChange={(event) => setSection((current) => ({ ...current, showPlane: event.target.checked }))}
                  />
                  Show plane helper
                </label>
              </div>
            </div>

            <div className="border-t border-hairline/70 pt-3">
              <div className="flex items-center justify-between">
                <p className="text-[10px] uppercase tracking-wider text-ink-muted">Element</p>
                {selectedElement ? <Badge>{selectedElement.type}</Badge> : null}
              </div>
              {!selectedElement ? (
                <p className="mt-2 text-[11px] leading-relaxed text-ink-faint">
                  Click an element in the viewport or the hierarchy to inspect its properties and quantities.
                </p>
              ) : (
                <div className="mt-2 space-y-2.5">
                  <div>
                    <p className="truncate text-[13px] font-semibold text-ink">{selectedElement.name}</p>
                    <p className="text-[10px] text-ink-faint">
                      {selectedElement.inSource ?? selectedElement.in_source ? 'Linked to drawing geometry' : 'Source element removed from drawing'}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    {(
                      [
                        ['Length', selectedElement.length_mm],
                        ['Width', selectedElement.width_mm],
                        ['Height', selectedElement.height_mm],
                        ['Depth', selectedElement.depth_mm],
                        ['Thickness', selectedElement.thickness_mm],
                        ['Area', selectedElement.area_mm2],
                        ['Volume', selectedElement.volume_mm3],
                      ] as const
                    )
                      .filter(([, value]) => value !== null && value !== undefined)
                      .map(([label, value]) => (
                        <div key={label} className="rounded-md border border-hairline/60 px-2 py-1">
                          <p className="text-[9px] uppercase tracking-wider text-ink-faint">{label}</p>
                          <p className="text-[11px] text-ink">{UNITS[units].format(Number(value), 2)}</p>
                        </div>
                      ))}
                  </div>
                  <label className="flex flex-col gap-1 text-[10px] uppercase tracking-wider text-ink-muted">
                    Material
                    <Select
                      value={materialOverrides[selectedElement.source_element_id ?? selectedElement.id] ?? selectedElement.material_id ?? ''}
                      onChange={(event) => {
                        if (!event.target.value) return;
                        assignMaterial.mutate({ element: selectedElement, materialId: event.target.value });
                      }}
                      className="h-8 text-[11px]"
                    >
                      <option value="">— unassigned —</option>
                      {materials.map((material) => (
                        <option key={material.id} value={material.id}>{material.name}</option>
                      ))}
                    </Select>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="ghost" onClick={() => viewportRef.current?.focusElement(selectedElement.source_element_id ?? selectedElement.id)}>
                      <Focus className="h-3 w-3" /> Focus
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => viewportRef.current?.isolateElement(selectedElement.source_element_id ?? selectedElement.id)}>
                      <ScanLine className="h-3 w-3" /> Isolate
                    </Button>
                    <Link
                      to={`/engineering/bim/${drawingId}?projectId=${projectId}`}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-hairline-strong/60 px-2 text-[11px] text-ink-muted hover:text-ink"
                    >
                      <Ruler className="h-3 w-3" /> Building model
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-auto border-t border-hairline/70 pt-2 text-[10px] text-ink-faint">
              <p>{context.data?.drawing.title}</p>
              <p>Revision {context.data?.drawing.revision} · {context.data?.drawing.objectCount ?? 0} objects</p>
              {context.data?.sync.syncedAt ? <p>Synced {new Date(context.data.sync.syncedAt).toLocaleString()}</p> : drawingId ? <p>Never synchronized</p> : <p>Project view · all floors</p>}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

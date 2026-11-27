/**
 * Component Library — three-pane browser with a real 3D preview.
 *
 * Left: searchable component families. Centre: cards with plan thumbnails.
 * Right: a bright parametric Three.js preview, editable properties and a real
 * insertion action that writes persisted drawing geometry and optionally syncs
 * the building model.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Check, Layers3, Plus, Save, Search, Trash2 } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Badge, Button, EmptyState, Field, Input, PageHeader, Select, Spinner, Textarea } from '@/components/ui/primitives';
import { ProjectPicker } from '@/components/ProjectPicker';
import { useToast } from '@/components/ui/toast';
import {
  BUILTIN_COMPONENTS,
  categoryLabel,
  componentPreview,
  insertComponent,
  type ComponentCategory,
  type ComponentDefinition,
  type ComponentKind,
} from './component-library';
import { ComponentPreview } from './ComponentPreview';
import { normalizeGeometry, serializeGeometry, type GeometryLayer, type GeometryObject } from '../cad/geometry-core';
import { wallFromObject, type WallLike } from '../cad/architectural-objects';
import { MATERIAL_LIBRARY } from '../cad/materials';
import { ELEMENT_COLORS } from '../cad/drawing-style';

interface DrawingRow {
  id: string;
  number: string;
  title: string;
  floor_id: string | null;
  building_id: string | null;
  native_data?: unknown;
}

interface ProjectStructure {
  project: { id: string; code: string; name: string };
  buildings: { id: string; name: string; floors_count: number }[];
  floors: { id: string; name: string; level: number; elevation_m: number | string | null; height_m: number | string | null; building_id: string | null }[];
  drawings: DrawingRow[];
}

interface SavedComponentRow {
  id: string;
  category: ComponentCategory;
  name: string;
  code: string;
  description: string | null;
  geometry: { kind?: string; widthMm?: number; depthMm?: number; heightMm?: number } | null;
  properties: { materialId?: string; discipline?: string } | null;
  created_at: string;
}

interface Draft {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  materialId: string;
  kind: ComponentKind;
  props: Record<string, unknown>;
}

const GROUPS: { id: string; label: string; kinds: ComponentKind[] | null }[] = [
  { id: 'all', label: 'All components', kinds: null },
  { id: 'walls', label: 'Walls', kinds: ['wall-partition', 'wall-external'] },
  { id: 'doors', label: 'Doors', kinds: ['single-door', 'double-door', 'slide-door'] },
  { id: 'windows', label: 'Windows', kinds: ['window-fixed', 'window-openable'] },
  { id: 'stairs', label: 'Stairs', kinds: ['stair'] },
  { id: 'railings', label: 'Railings', kinds: ['railing'] },
  { id: 'structure', label: 'Columns & beams', kinds: ['column-rect', 'column-round', 'beam', 'foundation'] },
  { id: 'floors', label: 'Floors & roofs', kinds: ['slab', 'roof', 'tile-finish'] },
  { id: 'furniture', label: 'Furniture', kinds: ['desk', 'chair', 'workbench', 'wardrobe', 'kitchen-counter', 'planter'] },
  { id: 'bathroom', label: 'Bathroom', kinds: ['toilet', 'sink', 'bathtub'] },
  { id: 'electrical', label: 'Electrical', kinds: ['socket', 'switch', 'light'] },
  { id: 'plumbing', label: 'Plumbing', kinds: ['pipe'] },
  { id: 'site', label: 'Site & landscape', kinds: ['planter', 'slab', 'tile-finish'] },
  { id: 'annotation', label: 'Annotation', kinds: ['tile-finish'] },
];

const KINDS: ComponentKind[] = [
  'single-door', 'double-door', 'slide-door', 'window-fixed', 'window-openable',
  'wall-partition', 'wall-external', 'column-rect', 'column-round', 'beam', 'slab', 'stair',
  'railing', 'roof', 'foundation', 'desk', 'chair', 'workbench', 'kitchen-counter', 'wardrobe',
  'toilet', 'sink', 'bathtub', 'socket', 'switch', 'light', 'pipe', 'planter', 'tile-finish',
];

const CATEGORIES: ComponentCategory[] = ['opening', 'structure', 'furniture', 'fixture', 'annotation', 'site'];

const KIND_COLOR: Partial<Record<ComponentKind, string>> = {
  'single-door': ELEMENT_COLORS.door,
  'double-door': ELEMENT_COLORS.door,
  'slide-door': ELEMENT_COLORS.door,
  'window-fixed': ELEMENT_COLORS.window,
  'window-openable': ELEMENT_COLORS.window,
  'wall-partition': ELEMENT_COLORS.wall,
  'wall-external': ELEMENT_COLORS.wallExternal,
  'column-rect': ELEMENT_COLORS.column,
  'column-round': ELEMENT_COLORS.column,
  beam: ELEMENT_COLORS.beam,
  slab: ELEMENT_COLORS.slab,
  stair: ELEMENT_COLORS.stair,
  railing: ELEMENT_COLORS.structuralLine,
  roof: ELEMENT_COLORS.slab,
  foundation: ELEMENT_COLORS.wallStructural,
  toilet: ELEMENT_COLORS.fixture,
  sink: ELEMENT_COLORS.fixture,
  bathtub: ELEMENT_COLORS.fixture,
  socket: ELEMENT_COLORS.electrical,
  switch: ELEMENT_COLORS.electrical,
  light: ELEMENT_COLORS.electrical,
  pipe: ELEMENT_COLORS.plumbing,
  planter: ELEMENT_COLORS.furniture,
  'tile-finish': ELEMENT_COLORS.slab,
};

function savedToDefinition(row: SavedComponentRow): ComponentDefinition {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    kind: (row.geometry?.kind ?? 'column-rect') as ComponentKind,
    description: row.description ?? 'Saved component',
    discipline: 'architectural',
    widthMm: Number(row.geometry?.widthMm ?? 1000),
    depthMm: Number(row.geometry?.depthMm ?? 1000),
    heightMm: Number(row.geometry?.heightMm ?? 1000),
    materialId: row.properties?.materialId ?? 'mat-generic',
    props: {},
    builtin: false,
    createdAt: row.created_at,
  };
}

function materialColor(materialId: string): string {
  return MATERIAL_LIBRARY.find((entry) => entry.id === materialId)?.color ?? '#A8B6C4';
}

function groupFor(kind: ComponentKind): string {
  return GROUPS.find((group) => group.kinds?.includes(kind))?.id ?? 'all';
}

export function LibraryPage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const toast = useToast();
  const queryClient = useQueryClient();

  const [group, setGroup] = useState('all');
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [buildingId, setBuildingId] = useState('');
  const [floorId, setFloorId] = useState('');
  const [drawingId, setDrawingId] = useState('');
  const [target, setTarget] = useState<'drawing' | 'model'>('model');
  const [baseX, setBaseX] = useState('0');
  const [baseY, setBaseY] = useState('0');
  const [rotation, setRotation] = useState('0');
  const [useHostWall, setUseHostWall] = useState(true);

  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<ComponentCategory>('structure');
  const [newDescription, setNewDescription] = useState('');

  const saved = useQuery({
    queryKey: ['engineering-components'],
    queryFn: () => api.get<{ components: SavedComponentRow[] }>('engineering/components'),
  });

  const structure = useQuery({
    queryKey: ['engineering-project', projectId],
    queryFn: () => api.get<ProjectStructure>(`engineering/project/${projectId}`),
    enabled: Boolean(projectId),
  });

  const components = useMemo<ComponentDefinition[]>(() => {
    return [...BUILTIN_COMPONENTS, ...(saved.data?.components ?? []).map(savedToDefinition)];
  }, [saved.data]);

  const visible = useMemo(() => {
    const definition = GROUPS.find((entry) => entry.id === group);
    const term = search.trim().toLowerCase();
    return components.filter((component) => {
      if (definition?.kinds && !definition.kinds.includes(component.kind)) return false;
      if (!term) return true;
      return (
        component.name.toLowerCase().includes(term) ||
        component.kind.toLowerCase().includes(term) ||
        component.description.toLowerCase().includes(term) ||
        categoryLabel(component.category).toLowerCase().includes(term)
      );
    });
  }, [components, group, search]);

  const active = components.find((component) => component.id === activeId) ?? visible[0] ?? null;

  useEffect(() => {
    if (!active) {
      setDraft(null);
      return;
    }
    setDraft({
      widthMm: active.widthMm,
      depthMm: active.depthMm,
      heightMm: active.heightMm,
      materialId: active.materialId,
      kind: active.kind,
      props: { ...active.props },
    });
  }, [active]);

  useEffect(() => {
    setBuildingId('');
    setFloorId('');
    setDrawingId('');
  }, [projectId]);

  const buildings = structure.data?.buildings ?? [];
  const floors = (structure.data?.floors ?? []).filter((floor) => !buildingId || floor.building_id === buildingId);
  const floorDrawings = (structure.data?.drawings ?? []).filter(
    (drawing) => !floorId || drawing.floor_id === floorId,
  );
  const activeFloor = floors.find((floor) => floor.id === floorId) ?? null;

  const activeWithDraft: ComponentDefinition | null = active && draft
    ? {
        ...active,
        widthMm: draft.widthMm,
        depthMm: draft.depthMm,
        heightMm: draft.heightMm,
        materialId: draft.materialId,
        kind: draft.kind,
        props: { ...active.props, ...draft.props },
      }
    : null;

  const color = materialColor(draft?.materialId ?? active?.materialId ?? 'mat-generic');

  const insert = useMutation({
    mutationFn: async () => {
      if (!active || !activeWithDraft || !draft) throw new Error('Select a component first');
      if (!projectId) throw new Error('Select a project before inserting a component');
      if (target === 'model' && !floorId) throw new Error('Select a building and floor for the 3D model');

      let targetDrawingId = drawingId;
      if (!targetDrawingId) {
        if (!floorId) throw new Error('Select a floor, or choose an existing drawing');
        const created = await api.post<{ drawing: { id: string } }>('drawings', {
          projectId,
          number: `CMP-${Date.now().toString().slice(-6)}`,
          title: `Component placement — ${activeFloor?.name ?? 'floor'}`,
          discipline: active.discipline,
          units: 'mm',
          buildingId: buildingId || null,
          floorId,
          template: 'blank',
        });
        targetDrawingId = created.drawing.id;
      }

      const detail = await api.get<{ drawing: { id: string; native_data: unknown; units: string } }>(`drawings/${targetDrawingId}`);
      const geometry = normalizeGeometry(detail.drawing.native_data);
      const layer: GeometryLayer =
        geometry.layers.find((entry) => entry.discipline === active.discipline) ?? geometry.layers[0] ?? {
          id: 'layer-walls',
          name: 'Walls',
          color: '#E4E9F0',
          visible: true,
          locked: false,
          lineWeight: 0.35,
          lineType: 'solid',
          transparency: 0,
          discipline: 'architectural',
          sortOrder: 0,
          isDefault: true,
        };
      const base = { x: Number(baseX) || 0, y: Number(baseY) || 0 };
      const walls = geometry.objects.map((object) => wallFromObject(object)).filter((wall): wall is WallLike => Boolean(wall));
      let host: WallLike | null = null;
      if (useHostWall && active.category === 'opening') {
        host = nearestWall(walls, base);
        if (!host) throw new Error('No wall is close enough to host this opening. Place the X/Y point on a wall, or turn off hosting.');
      }
      const result = insertComponent({
        component: activeWithDraft,
        layer,
        base,
        rotation: Number(rotation) || 0,
        hostWall: host,
        offsetAlongWallMm: host ? offsetAlong(host, base) : undefined,
      });
      if (!result.objects.length) throw new Error(result.warning ?? 'This component could not be inserted');

      const objects: GeometryObject[] = [
        ...geometry.objects,
        ...result.objects.map((object) => ({ ...object, color })),
      ];
      const payload = serializeGeometry({ objects, layers: geometry.layers, units: geometry.units });
      await api.put(`drawings/${targetDrawingId}/geometry`, {
        objects: payload.objects,
        layers: payload.layers,
        units: geometry.units,
      });
      if (target === 'model') {
        await api.post('engineering/sync', { drawingId: targetDrawingId });
      }
      return { drawingId: targetDrawingId, inserted: result.objects.length, synced: target === 'model', warning: result.warning };
    },
    onSuccess: (result) => {
      setDrawingId(result.drawingId);
      toast.success(
        result.synced ? 'Added to the building model' : 'Added to the drawing',
        `${result.inserted} editable object${result.inserted === 1 ? '' : 's'} saved${result.synced ? ' and synced to 3D' : ''}${result.warning ? ` · ${result.warning}` : ''}.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['drawing-detail', result.drawingId] });
      void queryClient.invalidateQueries({ queryKey: ['engineering-project', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['drawings', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['engineering-drawing', result.drawingId] });
    },
    onError: (error) => toast.error('Insertion failed', errorMessage(error)),
  });

  const saveComponent = useMutation({
    mutationFn: () => {
      if (!draft || !active) throw new Error('Select a component to save');
      return api.post('engineering/components', {
        name: newName.trim(),
        category: newCategory,
        kind: draft.kind,
        description: newDescription || undefined,
        widthMm: draft.widthMm,
        depthMm: draft.depthMm,
        heightMm: draft.heightMm,
        materialId: draft.materialId,
        discipline: active.discipline,
        props: draft.props,
      });
    },
    onSuccess: () => {
      toast.success('Component saved', 'It is now available to every project in the library.');
      setNewName('');
      setNewDescription('');
      void queryClient.invalidateQueries({ queryKey: ['engineering-components'] });
    },
    onError: (error) => toast.error('Could not save component', errorMessage(error)),
  });

  const removeComponent = useMutation({
    mutationFn: (id: string) => api.delete(`engineering/components/${id}`),
    onSuccess: () => {
      toast.success('Component removed');
      void queryClient.invalidateQueries({ queryKey: ['engineering-components'] });
    },
    onError: (error) => toast.error('Could not remove component', errorMessage(error)),
  });

  const updateDraft = (patch: Partial<Draft>) => setDraft((current) => (current ? { ...current, ...patch } : current));
  const updateProp = (key: string, value: unknown) =>
    setDraft((current) => (current ? { ...current, props: { ...current.props, [key]: value } } : current));

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Building Studio · Components"
        title="Component Library"
        description="Browse real parametric components, inspect them in 3D, edit their properties and add them to a building."
        actions={<ProjectPicker value={projectId} onChange={(next) => setParams(next ? { projectId: next } : {})} />}
      />

      {!projectId ? (
        <EmptyState
          title="Select a project"
          description="Components are company-wide, but insertion needs a project so the object lands in the right building and floor."
        />
      ) : structure.isLoading ? (
        <Spinner label="Loading project structure" />
      ) : (
        <div className="grid gap-3 xl:grid-cols-[180px_minmax(0,1fr)_minmax(360px,430px)]">
          {/* Categories ------------------------------------------------------ */}
          <aside className="panel flex max-h-[80vh] flex-col overflow-hidden">
            <div className="border-b border-hairline/70 p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search components…"
                  className="h-8 pl-7 text-[12px]"
                />
              </div>
            </div>
            <nav className="min-h-0 flex-1 overflow-y-auto scroll-thin p-1.5" aria-label="Component categories">
              {GROUPS.map((entry) => {
                const count = components.filter((component) => !entry.kinds || entry.kinds.includes(component.kind)).length;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setGroup(entry.id)}
                    className={`mb-0.5 flex w-full items-center justify-between gap-1 rounded-md px-2 py-1.5 text-left text-[11.5px] transition-colors ${
                      group === entry.id ? 'bg-[var(--accent)]/12 accent-text' : 'text-ink-muted hover:bg-surface-hover/60 hover:text-ink'
                    }`}
                  >
                    <span className="truncate">{entry.label}</span>
                    <span className="shrink-0 text-[9.5px] text-ink-faint">{count}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-hairline/70 p-2">
              <Link to={`/engineering/model?projectId=${projectId}`} className="flex items-center gap-1.5 text-[10.5px] accent-text hover:underline">
                <Layers3 className="h-3 w-3" /> Open 3D Models
              </Link>
              <p className="mt-2 text-[9.5px] leading-relaxed text-ink-faint">
                Doors and windows need a host wall. Other components become editable walls, columns, beams, slabs or outlined footprints.
              </p>
            </div>
          </aside>

          {/* Cards ----------------------------------------------------------- */}
          <section className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                {GROUPS.find((entry) => entry.id === group)?.label ?? 'Components'} · {visible.length}
              </p>
              <p className="text-[10px] text-ink-faint">Click a card to preview it in 3D</p>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
              {visible.map((component) => {
                const previewColor = KIND_COLOR[component.kind] ?? '#A8B6C4';
                const selected = active?.id === component.id;
                return (
                  <button
                    key={component.id}
                    type="button"
                    onClick={() => setActiveId(component.id)}
                    className={`panel group flex flex-col gap-2 p-2.5 text-left transition-colors ${
                      selected ? 'border-[var(--accent)]/70' : 'hover:border-hairline-strong'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-semibold text-ink">{component.name}</p>
                        <p className="truncate text-[9.5px] text-ink-faint">
                          {categoryLabel(component.category)} · {groupFor(component.kind).replace(/^\w/, (letter) => letter.toUpperCase())}
                        </p>
                      </div>
                      {selected ? <Check className="h-3.5 w-3.5 shrink-0 accent-text" /> : null}
                    </div>
                    <div className="rounded-md border border-hairline/60 bg-[#101820] p-1.5">
                      <svg viewBox="0 0 100 100" className="h-[78px] w-full" role="img" aria-label={`${component.name} plan symbol`}>
                        <defs>
                          <pattern id={`grid-${component.id}`} width="10" height="10" patternUnits="userSpaceOnUse">
                            <path d="M10 0 L0 0 0 10" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="0.5" />
                          </pattern>
                        </defs>
                        <rect width="100" height="100" fill={`url(#grid-${component.id})`} />
                        {componentPreview(component).map((path, index) => (
                          <path
                            key={index}
                            d={path}
                            fill={path.includes('Z') ? `${previewColor}22` : 'none'}
                            stroke={previewColor}
                            strokeWidth={index === 0 ? 2.4 : 1.4}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ))}
                      </svg>
                    </div>
                    <div className="grid grid-cols-3 gap-1 text-center text-[9.5px] text-ink-faint">
                      <span>{component.widthMm} W</span>
                      <span>{component.depthMm} D</span>
                      <span>{component.heightMm} H</span>
                    </div>
                    <p className="line-clamp-2 text-[10.5px] leading-relaxed text-ink-muted">{component.description}</p>
                    <div className="mt-auto flex items-center justify-between">
                      <Badge tone={component.builtin ? 'neutral' : 'info'}>{component.builtin ? 'built-in' : 'saved'}</Badge>
                      {!component.builtin ? (
                        <span
                          role="button"
                          tabIndex={0}
                          className="rounded p-1 text-ink-faint hover:text-danger"
                          onClick={(event) => {
                            event.stopPropagation();
                            removeComponent.mutate(component.id);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') removeComponent.mutate(component.id);
                          }}
                          aria-label={`Delete ${component.name}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
            {!visible.length ? (
              <EmptyState title="No components match" description="Clear the search or choose another category." />
            ) : null}
          </section>

          {/* Preview + properties -------------------------------------------- */}
          <aside className="min-w-0 space-y-2 xl:sticky xl:top-2 xl:max-h-[calc(100vh-130px)] xl:overflow-y-auto xl:pr-1 scroll-thin">
            {!active || !draft || !activeWithDraft ? (
              <EmptyState title="Select a component" description="Pick a card to see its 3D preview and properties." />
            ) : (
              <>
                <div className="h-[380px]">
                  <ComponentPreview
                    name={active.name}
                    kind={draft.kind}
                    widthMm={draft.widthMm}
                    depthMm={draft.depthMm}
                    heightMm={draft.heightMm}
                    color={color}
                    props={draft.props}
                  />
                </div>

                <div className="panel space-y-2 p-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">Properties</p>
                    <button
                      type="button"
                      onClick={() => setDraft({
                        widthMm: active.widthMm,
                        depthMm: active.depthMm,
                        heightMm: active.heightMm,
                        materialId: active.materialId,
                        kind: active.kind,
                        props: { ...active.props },
                      })}
                      className="text-[10px] text-ink-faint hover:accent-text"
                    >
                      Reset
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <Field label="Width mm">
                      <Input
                        type="number"
                        min={10}
                        value={draft.widthMm}
                        onChange={(event) => updateDraft({ widthMm: Math.max(10, Number(event.target.value) || 10) })}
                        className="h-8 text-[12px]"
                      />
                    </Field>
                    <Field label="Depth mm">
                      <Input
                        type="number"
                        min={10}
                        value={draft.depthMm}
                        onChange={(event) => updateDraft({ depthMm: Math.max(10, Number(event.target.value) || 10) })}
                        className="h-8 text-[12px]"
                      />
                    </Field>
                    <Field label="Height mm">
                      <Input
                        type="number"
                        min={10}
                        value={draft.heightMm}
                        onChange={(event) => updateDraft({ heightMm: Math.max(10, Number(event.target.value) || 10) })}
                        className="h-8 text-[12px]"
                      />
                    </Field>
                  </div>

                  <Field label="Material">
                    <Select
                      value={draft.materialId}
                      onChange={(event) => updateDraft({ materialId: event.target.value })}
                      className="h-8 text-[12px]"
                    >
                      {MATERIAL_LIBRARY.map((entry) => (
                        <option key={entry.id} value={entry.id}>{entry.name}</option>
                      ))}
                    </Select>
                  </Field>

                  {active.category === 'opening' ? (
                    <>
                      <Field label="Opening type">
                        <Select
                          value={draft.kind}
                          onChange={(event) => updateDraft({ kind: event.target.value as ComponentKind })}
                          className="h-8 text-[12px]"
                        >
                          {(active.kind.includes('window')
                            ? ['window-fixed', 'window-openable']
                            : ['single-door', 'double-door', 'slide-door']
                          ).map((kind) => (
                            <option key={kind} value={kind}>{kind.replace(/-/g, ' ')}</option>
                          ))}
                        </Select>
                      </Field>
                      {draft.kind.includes('window') ? (
                        <div className="grid grid-cols-2 gap-1.5">
                          <Field label="Panels">
                            <Input
                              type="number"
                              min={1}
                              max={4}
                              value={Number(draft.props.panels ?? 2)}
                              onChange={(event) => updateProp('panels', Math.max(1, Math.min(4, Number(event.target.value) || 1)))}
                              className="h-8 text-[12px]"
                            />
                          </Field>
                          <Field label="Sill height mm">
                            <Input
                              type="number"
                              min={0}
                              value={Number(draft.props.sillHeightMm ?? 900)}
                              onChange={(event) => updateProp('sillHeightMm', Math.max(0, Number(event.target.value) || 0))}
                              className="h-8 text-[12px]"
                            />
                          </Field>
                        </div>
                      ) : (
                        <Field label="Hinge side">
                          <Select
                            value={String(draft.props.hand ?? 'left')}
                            onChange={(event) => updateProp('hand', event.target.value)}
                            className="h-8 text-[12px]"
                          >
                            <option value="left">Left</option>
                            <option value="right">Right</option>
                          </Select>
                        </Field>
                      )}
                    </>
                  ) : null}

                  {draft.kind === 'stair' ? (
                    <Field label="Number of risers">
                      <Input
                        type="number"
                        min={3}
                        max={40}
                        value={Number(draft.props.risers ?? 16)}
                        onChange={(event) => updateProp('risers', Math.max(3, Math.min(40, Number(event.target.value) || 16)))}
                        className="h-8 text-[12px]"
                      />
                    </Field>
                  ) : null}

                  {active.kind.startsWith('wall') ? (
                    <Field label="Wall type">
                      <Select
                        value={String(draft.props.wallType ?? 'partition')}
                        onChange={(event) => updateProp('wallType', event.target.value)}
                        className="h-8 text-[12px]"
                      >
                        <option value="external">External</option>
                        <option value="internal">Internal</option>
                        <option value="partition">Partition</option>
                        <option value="structural">Structural</option>
                        <option value="existing">Existing</option>
                      </Select>
                    </Field>
                  ) : null}

                  {active.kind.startsWith('column') ? (
                    <Field label="Column shape">
                      <Select
                        value={draft.kind}
                        onChange={(event) => updateDraft({ kind: event.target.value as ComponentKind })}
                        className="h-8 text-[12px]"
                      >
                        <option value="column-rect">Rectangular</option>
                        <option value="column-round">Circular</option>
                      </Select>
                    </Field>
                  ) : null}
                </div>

                <div className="panel space-y-2 p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">Add to building</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Field label="Building">
                      <Select
                        value={buildingId}
                        onChange={(event) => {
                          setBuildingId(event.target.value);
                          setFloorId('');
                          setDrawingId('');
                        }}
                        className="h-8 text-[12px]"
                      >
                        <option value="">— none —</option>
                        {buildings.map((building) => (
                          <option key={building.id} value={building.id}>{building.name}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Floor">
                      <Select
                        value={floorId}
                        onChange={(event) => {
                          setFloorId(event.target.value);
                          const match = (structure.data?.drawings ?? []).find((drawing) => drawing.floor_id === event.target.value);
                          setDrawingId(match?.id ?? '');
                        }}
                        className="h-8 text-[12px]"
                      >
                        <option value="">— none —</option>
                        {floors.map((floor) => (
                          <option key={floor.id} value={floor.id}>{floor.name}</option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                  {!buildings.length ? (
                    <p className="text-[10px] text-ink-faint">
                      This project has no buildings yet.{' '}
                      <Link to={`/resources/buildings?projectId=${projectId}`} className="accent-text hover:underline">Add a building</Link>
                      {' '}and a floor to insert into 3D.
                    </p>
                  ) : null}

                  <Field label="Drawing">
                    <Select
                      value={drawingId}
                      onChange={(event) => setDrawingId(event.target.value)}
                      className="h-8 text-[12px]"
                    >
                      <option value="">— create a placement drawing —</option>
                      {floorDrawings.map((drawing) => (
                        <option key={drawing.id} value={drawing.id}>{drawing.number} · {drawing.title}</option>
                      ))}
                    </Select>
                  </Field>

                  <div className="grid grid-cols-3 gap-1.5">
                    <Field label="X mm">
                      <Input value={baseX} onChange={(event) => setBaseX(event.target.value)} inputMode="decimal" className="h-8 text-[12px]" />
                    </Field>
                    <Field label="Y mm">
                      <Input value={baseY} onChange={(event) => setBaseY(event.target.value)} inputMode="decimal" className="h-8 text-[12px]" />
                    </Field>
                    <Field label="Rotation°">
                      <Input value={rotation} onChange={(event) => setRotation(event.target.value)} inputMode="decimal" className="h-8 text-[12px]" />
                    </Field>
                  </div>

                  {active.category === 'opening' ? (
                    <label className="flex items-center gap-2 text-[11px] text-ink-muted">
                      <input type="checkbox" checked={useHostWall} onChange={(event) => setUseHostWall(event.target.checked)} />
                      Host inside the nearest wall
                    </label>
                  ) : null}

                  <div className="flex rounded-md border border-hairline-strong/50 p-0.5">
                    {(['model', 'drawing'] as const).map((value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setTarget(value)}
                        className={`flex-1 rounded px-2 py-1 text-[10.5px] ${
                          target === value ? 'bg-[var(--accent)]/12 accent-text' : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {value === 'model' ? 'Add to 3D model' : 'Add to drawing only'}
                      </button>
                    ))}
                  </div>

                  <Button
                    variant="primary"
                    className="w-full"
                    loading={insert.isPending}
                    onClick={() => insert.mutate()}
                    disabled={!projectId || (target === 'model' && !floorId)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {target === 'model' ? 'Add to building model' : 'Add to drawing'}
                  </Button>
                  <p className="text-[9.5px] leading-relaxed text-ink-faint">
                    The object is saved to drawing geometry first, then synchronized into the building model. It remains after refresh.
                  </p>
                </div>

                <details className="panel p-2.5">
                  <summary className="cursor-pointer text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Save as company component
                  </summary>
                  <div className="mt-2 space-y-2">
                    <Field label="Name">
                      <Input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="e.g. 1200 mm teak door" className="h-8 text-[12px]" />
                    </Field>
                    <Field label="Category">
                      <Select value={newCategory} onChange={(event) => setNewCategory(event.target.value as ComponentCategory)} className="h-8 text-[12px]">
                        {CATEGORIES.map((value) => (
                          <option key={value} value={value}>{categoryLabel(value)}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Description">
                      <Textarea value={newDescription} onChange={(event) => setNewDescription(event.target.value)} rows={2} className="text-[12px]" />
                    </Field>
                    <Button
                      variant="secondary"
                      className="w-full"
                      loading={saveComponent.isPending}
                      onClick={() => saveComponent.mutate()}
                      disabled={newName.trim().length < 2}
                    >
                      <Save className="h-3.5 w-3.5" /> Save to library
                    </Button>
                  </div>
                </details>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function nearestWall(walls: WallLike[], point: { x: number; y: number }): WallLike | null {
  let best: WallLike | null = null;
  let bestDistance = Infinity;
  for (const wall of walls) {
    const distance = distanceToSegment(point, wall.start, wall.end);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = wall;
    }
  }
  return bestDistance <= 2000 ? best : null;
}

function offsetAlong(wall: WallLike, point: { x: number; y: number }): number {
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const lengthSquared = dx * dx + dy * dy || 1;
  return Math.max(0, ((point.x - wall.start.x) * dx + (point.y - wall.start.y) * dy) / lengthSquared * Math.sqrt(lengthSquared));
}

function distanceToSegment(
  point: { x: number; y: number },
  start: { x: number; y: number },
  end: { x: number; y: number },
): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared) return Math.hypot(point.x - start.x, point.y - start.y);
  const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

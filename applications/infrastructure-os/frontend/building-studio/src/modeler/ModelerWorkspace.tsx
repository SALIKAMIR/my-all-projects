import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpFromLine,
  Box,
  Boxes,
  Lock,
  Unlock,
  Search,
  ChevronDown,
  ChevronRight,
  Columns3,
  CornerDownRight,
  Crosshair,
  Eye,
  EyeOff,
  FolderOpen,
  GitMerge,
  Grid3x3,
  Layers,
  Activity,
  ArrowLeft,
  Link2,
  Maximize2,
  MousePointer2,
  Move3D,
  PanelLeft,
  PanelRight,
  Plus,
  RefreshCw,
  Redo2,
  Rotate3D,
  Save,
  Scaling,
  Scissors,
  Slice,
  SquareDashed,
  Trash2,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { useProjects } from '@/components/ProjectPicker';
import type { ProjectSummary } from '@/lib/types';
import {
  add,
  boxMesh,
  cloneMesh,
  cross,
  len,
  meshArea,
  meshBounds,
  meshVolume,
  norm,
  sub,
  v3,
  type Mesh,
  type Vec3,
} from './mesh-core';
import {
  bevelMesh,
  bridgeFaces,
  deleteFaces,
  dissolveFaces,
  extrudeAlongNormals,
  extrudeFaces,
  extrudeIndividual,
  insetFaces,
  knifePlane,
  loopCut,
  mergeVertices,
  smoothMesh,
  spinFaces,
  subdivideMesh,
} from './mesh-ops';
import { rotateAround, transformMesh } from './mesh-ops';
import {
  OBJECT_COLORS,
  PRIMITIVE_LABELS,
  applyModifiersToObject,
  createObject,
  documentStats,
  emptyDocument,
  evaluateMesh,
  newId,
  objectFromMesh,
  type BooleanModifier,
  type ModelDocument,
  type CoordinationNote,
  type ModelRevision,
  type Modifier,
  type PrimitiveKind,
  type SceneObject,
} from './scene-model';
import { MATERIALS, findMaterial, materialById, materialCategories, estimateBom } from './materials';
import { changedPrices, loadMaterialPrices, saveMaterialPrices } from './materials-store';
import { boundsOfObjects, collidingObjects, freeSpotFor, ghostBoundsAt, placeObjects, placementGhost, rotateObjectsAround, snapToGrid } from './placement';
import { BuildingElementsPanel } from './BuildingElementsPanel';
import { InfrastructurePanel } from './InfrastructurePanel';
import { CommandPalette, type PaletteCommand } from './CommandPalette';
import { RevisionsPanel } from './RevisionsPanel';
import { CoordinationPanel } from './CoordinationPanel';
import { EngineeringIntelligencePanel } from './EngineeringIntelligencePanel';
import { filterObjects, invertSelection, selectByRole, selectLinked, selectSimilar } from './selection';
import { createRevision } from './revisions';
import {
  defaultParams,
  definitionFor,
  instantiateInfrastructure,
  rebuildAssembly,
  convertAssemblyToMesh,
  assemblyIdOf,
  isValidParametricKind,
  type InfrastructureKind,
  type ParamBag,
} from './infrastructure';
import { TEXTURES, textureById } from './textures';
import { TEMPLATES, instantiateTemplate, type StudioTemplate } from './templates';
import { ParametricAssemblyPanel } from './ParametricAssemblyPanel';
import { ASSEMBLIES } from './assemblies';
import { analyseStructure } from './structural-check';
import { analyseCompliance, complianceSummary, type ComplianceCheck } from './compliance';
import {
  isClosedProfile,
  profilesToMeshes,
  projectMeshToSketchLines,
  type SketchDocument,
  type SketchEntity,
} from './cad2d';
import { Viewport3D } from './Viewport3D';
import { Cad2DWorkspace } from './Cad2DWorkspace';
import type { GizmoMode, ModelerViewport, ViewPreset, ViewportObject, ViewportState } from './viewport-3d';
import './modeler.css';

type ModelerTool =
  | 'select'
  | 'move'
  | 'rotate'
  | 'scale'
  | 'extrude'
  | 'inset'
  | 'bevel'
  | 'loopcut'
  | 'knife'
  | 'bridge'
  | 'merge'
  | 'dissolve'
  | 'spin';

type WorkspaceMode = '3d' | '2d';

interface PlacementSession {
  objects: SceneObject[];
  ghost: Mesh;
  label: string;
  point: Vec3;
  rotationYDeg: number;
  valid: boolean;
  collisions: string[];
  numericX: number;
  numericY: number;
}

interface StudioModelSummary {
  id: string;
  name: string;
  projectId: string | null;
  projectName?: string | null;
  updatedAt: string;
}

interface StudioModelDetail extends StudioModelSummary {
  document: ModelDocument;
}

const TOOL_RAIL: { id: ModelerTool; label: string; shortcut: string; hint: string; icon: LucideIcon }[] = [
  { id: 'select', label: 'Select / box select', shortcut: 'V', hint: 'Click a part or drag a box to select it.', icon: MousePointer2 },
  { id: 'move', label: 'Move', shortcut: 'G', hint: 'Drag the gizmo arrows to move the selected part.', icon: Move3D },
  { id: 'rotate', label: 'Rotate', shortcut: 'R', hint: 'Drag the gizmo rings to rotate the selected part.', icon: Rotate3D },
  { id: 'scale', label: 'Scale', shortcut: 'S', hint: 'Drag the gizmo boxes to stretch or shrink the part.', icon: Scaling },
  { id: 'extrude', label: 'Extrude region', shortcut: 'E', hint: 'Edit mode: pull selected faces out to add volume.', icon: ArrowUpFromLine },
  { id: 'inset', label: 'Inset faces', shortcut: 'I', hint: 'Edit mode: create a smaller face inside the selection.', icon: SquareDashed },
  { id: 'bevel', label: 'Bevel', shortcut: 'Ctrl+B', hint: 'Edit mode: round or chamfer the selected edges.', icon: CornerDownRight },
  { id: 'loopcut', label: 'Loop cut & slide', shortcut: 'Ctrl+R', hint: 'Add an edge loop across the mesh, then slide it.', icon: Scissors },
  { id: 'knife', label: 'Knife', shortcut: 'K', hint: 'Cut a new edge through the mesh by clicking points.', icon: Slice },
  { id: 'bridge', label: 'Bridge edge loops', shortcut: 'B', hint: 'Join two open edge loops with new faces.', icon: Link2 },
  { id: 'merge', label: 'Merge vertices', shortcut: 'M', hint: 'Weld selected vertices into one point.', icon: GitMerge },
  { id: 'dissolve', label: 'Dissolve faces', shortcut: 'X', hint: 'Remove selected faces and merge the surrounding surface.', icon: Layers },
  { id: 'spin', label: 'Spin', shortcut: 'Alt+S', hint: 'Revolve selected faces around an axis to make round parts.', icon: RefreshCw },
];

const SHORTCUTS: { group: string; entries: [string, string][] }[] = [
  {
    group: 'Navigation',
    entries: [
      ['Mouse drag (left)', 'Orbit'],
      ['Middle drag', 'Zoom (dolly)'],
      ['Right drag / Shift+left drag', 'Pan'],
      ['Wheel', 'Zoom'],
      ['Home', 'Frame all'],
      ['F', 'Frame selection'],
      ['Num 1 / 3 / 7', 'Front / Right / Top view'],
      ['O', 'Toggle orthographic'],
    ],
  },
  {
    group: 'Object mode',
    entries: [
      ['Shift+A', 'Add mesh'],
      ['G / R / S', 'Move / rotate / scale gizmo'],
      ['Shift+D', 'Duplicate object'],
      ['X or Delete', 'Delete object'],
      ['Ctrl+1 / 2 / 3', 'Add subdivision level 1 / 2 / 3'],
      ['Ctrl+A', 'Apply all modifiers'],
      ['Ctrl+S', 'Save to project'],
      ['Tab', 'Enter edit mode'],
    ],
  },
  {
    group: 'Edit mode',
    entries: [
      ['1 / 2 / 3', 'Vertex / face / face select'],
      ['E', 'Extrude region'],
      ['Alt+E', 'Extrude along normals'],
      ['I', 'Inset faces'],
      ['Ctrl+B', 'Bevel'],
      ['Ctrl+R', 'Loop cut & slide'],
      ['K', 'Knife — click two points'],
      ['B', 'Bridge two selected faces'],
      ['M', 'Merge by distance'],
      ['X', 'Dissolve faces'],
      ['Alt+A', 'Deselect all'],
      ['Tab', 'Back to object mode'],
    ],
  },
  {
    group: 'General',
    entries: [
      ['Ctrl+Z / Ctrl+Y', 'Undo / redo'],
      ['T / N', 'Toggle left / right panel'],
      ['Z', 'Wireframe'],
      ['F1', 'This shortcut sheet'],
    ],
  },
];

const DEFAULT_SETTINGS = {
  extrude: 0.5,
  extrudeMode: 'region' as 'region' | 'normals' | 'individual',
  inset: 0.1,
  bevel: 0.04,
  cuts: 2,
  slide: 0.5,
  spinSteps: 12,
  spinAngle: 360,
  merge: 0.02,
  smooth: 1,
};

type Settings = typeof DEFAULT_SETTINGS;

const DRAFT_STORAGE_KEY = 'essenziat.modelDraft.v1';

export interface ModelerWorkspaceProps {
  onExit?: () => void;
}

export function ModelerWorkspace({ onExit }: ModelerWorkspaceProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedProject = searchParams.get('project') ?? '';
  const requestedModel = searchParams.get('model') ?? '';
  const requestedMode = searchParams.get('mode') ?? '';
  const { data: projectsData } = useProjects();
  const projects: ProjectSummary[] = projectsData?.projects ?? [];

  const [document, setDocument] = useState<ModelDocument>(() => emptyDocument());
  const [past, setPast] = useState<ModelDocument[]>([]);
  const [future, setFuture] = useState<ModelDocument[]>([]);
  const [revision, setRevision] = useState(0);
  const [projectId, setProjectId] = useState('');
  const [modelId, setModelId] = useState<string | null>(null);
  const [models, setModels] = useState<StudioModelSummary[]>([]);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [status, setStatus] = useState('Empty scene — add a mesh or open a model.');
  const [dirty, setDirty] = useState(false);
  const [draftAvailable, setDraftAvailable] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [outlinerQuery, setOutlinerQuery] = useState('');

  const [workspace, setWorkspace] = useState<WorkspaceMode>('3d');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [placement, setPlacement] = useState<PlacementSession | null>(null);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [snapSize, setSnapSize] = useState(0.25);
  const [editMode, setEditMode] = useState(false);
  const [selectMode, setSelectMode] = useState<'vertex' | 'face'>('face');
  const [selectedFaces, setSelectedFaces] = useState<number[]>([]);
  const [selectedVertices, setSelectedVertices] = useState<number[]>([]);
  const [gizmo, setGizmo] = useState<GizmoMode>('translate');
  const [tool, setTool] = useState<ModelerTool>('select');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [orthographic, setOrthographic] = useState(false);
  const [gridVisible, setGridVisible] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [knifePoint, setKnifePoint] = useState<Vec3 | null>(null);
  const [exploded, setExploded] = useState(false);
  const [physics, setPhysics] = useState(false);
  // Edited rates live on the device instead of in this component's state.
  const [materialPrices, setMaterialPrices] = useState<Record<string, number>>(() => loadMaterialPrices());

  const viewportRef = useRef<ModelerViewport | null>(null);
  const documentRef = useRef(document);
  documentRef.current = document;

  useEffect(() => {
    if (!requestedProject) return;
    setProjectId((current) => {
      if (current !== requestedProject) setModelId(null);
      return requestedProject;
    });
    setDocument((current) => ({ ...current, projectId: requestedProject }));
  }, [requestedProject]);

  const structure = useMemo(() => analyseStructure(document.objects), [document.objects]);
  const bom = useMemo(() => estimateBom(document.objects, materialPrices), [document.objects, materialPrices]);

  useEffect(() => {
    saveMaterialPrices(changedPrices(materialPrices));
  }, [materialPrices]);

  // ---------------------------------------------------------------------
  // Local draft + unsaved-change safety
  // ---------------------------------------------------------------------

  useEffect(() => {
    if (!dirty) return;
    // Coalesce rapid edits; a failed write (quota/private mode) must not break
    // editing, so it is swallowed and the manual save path remains available.
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({ savedAt: Date.now(), name: document.name, document }),
        );
      } catch {
        /* storage unavailable */
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [dirty, document, revision]);

  useEffect(() => {
    if (requestedModel) return;
    try {
      setDraftAvailable(Boolean(window.localStorage.getItem(DRAFT_STORAGE_KEY)));
    } catch {
      setDraftAvailable(false);
    }
  }, [requestedModel]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const restoreDraft = () => {
    try {
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { document?: unknown; name?: string };
      const loaded = normalizeDocument(parsed.document, parsed.name ?? 'Restored draft');
      documentRef.current = loaded;
      setPast([]);
      setFuture([]);
      setDocument(loaded);
      setRevision((value) => value + 1);
      setProjectId(loaded.projectId ?? '');
      setModelId(null);
      setDirty(true);
      setDraftAvailable(false);
      setSaveState('idle');
      setStatus('Draft restored from this device. Save it to the project when it is ready.');
    } catch {
      setStatus('The local draft could not be read; it was left untouched.');
    }
  };

  const dismissDraft = () => {
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setDraftAvailable(false);
  };
  const compliance = useMemo(() => analyseCompliance(document.objects), [document.objects]);
  const complianceTotals = useMemo(() => complianceSummary(compliance), [compliance]);

  const activeObject = document.objects.find((object) => object.id === document.activeId) ?? null;

  const commit = useCallback(
    (next: ModelDocument, label?: string) => {
      const current = documentRef.current;
      setPast((entries) => [...entries.slice(-59), current]);
      setFuture([]);
      documentRef.current = next;
      setDocument(next);
      setRevision((value) => value + 1);
      setSaveState('idle');
      setDirty(true);
      if (label) setStatus(label);
    },
    [],
  );

  const undo = useCallback(() => {
    if (!past.length) return;
    const previous = past[past.length - 1];
    setFuture((entries) => [documentRef.current, ...entries].slice(0, 60));
    setPast(past.slice(0, -1));
    documentRef.current = previous;
    setDocument(previous);
    setRevision((value) => value + 1);
    setDirty(true);
    setStatus('Undo');
  }, [past]);

  const redo = useCallback(() => {
    if (!future.length) return;
    const [next, ...rest] = future;
    setPast((entries) => [...entries, documentRef.current].slice(-60));
    setFuture(rest);
    documentRef.current = next;
    setDocument(next);
    setRevision((value) => value + 1);
    setDirty(true);
    setStatus('Redo');
  }, [future]);

  // ---------------------------------------------------------------------
  // Backend: project models
  // ---------------------------------------------------------------------

  const refreshModels = useCallback(async () => {
    try {
      const response = await api.get<{ models: StudioModelSummary[] }>(
        projectId ? `/api/studio/models?projectId=${encodeURIComponent(projectId)}` : '/api/studio/models',
      );
      setModels(response.models);
    } catch (error) {
      setStatus(`Could not list models: ${errorMessage(error)}`);
    }
  }, [projectId]);

  useEffect(() => {
    void refreshModels();
  }, [refreshModels]);

  const chooseProject = (id: string) => {
    setProjectId(id);
    setDocument((current) => ({ ...current, projectId: id || null }));
    setModelId(null);
  };

  const openSection = (path: string) => {
    const params = new URLSearchParams();
    if (projectId) params.set('projectId', projectId);
    navigate(`${path}${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const newDocument = () => {
    const next = emptyDocument('Untitled model', projectId || null);
    setPast([]);
    setFuture([]);
    documentRef.current = next;
    setDocument(next);
    setRevision((value) => value + 1);
    setModelId(null);
    setEditMode(false);
    setSelectedFaces([]);
    setSelectedVertices([]);
      setSelectedIds([]);
    setSaveState('idle');
      setDirty(false);
    setStatus('New empty scene. Press Shift+A to add a mesh.');
  };

  const saveModel = async () => {
    setSaveState('saving');
    setStatus('Saving to the project…');
    try {
      const payload = {
        projectId: projectId || null,
        name: document.name || 'Untitled model',
        document: { ...document, projectId: projectId || null },
      };
      if (modelId) {
        await api.put<{ model: StudioModelSummary }>(`/api/studio/models/${modelId}`, payload);
      } else {
        const response = await api.post<{ model: StudioModelSummary }>('/api/studio/models', payload);
        setModelId(response.model.id);
      }
      setSaveState('saved');
      setDirty(false);
      setStatus(`Saved “${payload.name}”${projectId ? '' : ' (no project selected)'}.`);
      await refreshModels();
    } catch (error) {
      setSaveState('error');
      setStatus(`Save failed: ${errorMessage(error)}`);
    }
  };

  const openModel = async (id: string) => {
    try {
      setStatus('Opening model…');
      const response = await api.get<{ model: StudioModelDetail }>(`/api/studio/models/${id}`);
      const loaded = normalizeDocument(response.model.document, response.model.name);
      setPast([]);
      setFuture([]);
      documentRef.current = loaded;
      setDocument(loaded);
      setRevision((value) => value + 1);
      setModelId(response.model.id);
      setProjectId(response.model.projectId ?? '');
      setEditMode(false);
      setSelectedFaces([]);
      setSelectedVertices([]);
      setSelectedIds([]);
      setSaveState('saved');
      setDirty(false);
      setStatus(`Opened “${response.model.name}”.`);
      requestAnimationFrame(() => viewportRef.current?.frame());
    } catch (error) {
      setStatus(`Open failed: ${errorMessage(error)}`);
    }
  };

  const openedModelRef = useRef('');
  useEffect(() => {
    if (!requestedModel || openedModelRef.current === requestedModel) return;
    openedModelRef.current = requestedModel;
    void openModel(requestedModel);
    // openModel is stable enough for this one-shot deep link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedModel]);

  useEffect(() => {
    if (requestedMode === '2d') setWorkspace('2d');
  }, [requestedMode]);

  const deleteModel = async (id: string) => {
    try {
      await api.delete(`/api/studio/models/${id}`);
      if (modelId === id) setModelId(null);
      await refreshModels();
      setStatus('Model deleted.');
    } catch (error) {
      setStatus(`Delete failed: ${errorMessage(error)}`);
    }
  };

  // ---------------------------------------------------------------------
  // Scene editing
  // ---------------------------------------------------------------------

  const placementRef = useRef<PlacementSession | null>(placement);
  placementRef.current = placement;

  const selectObject = (id: string | null, additive = false) => {
    setSelectedIds((current) => {
      if (!id) return [];
      if (!additive) return [id];
      return current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
    });
    setDocument((current) => ({ ...current, activeId: id }));
    setSelectedFaces([]);
    setSelectedVertices([]);
    setKnifePoint(null);
    if (id !== document.activeId) setEditMode(false);
  };

  // ---------------------------------------------------------------------
  // Selection, locking and model intelligence
  // ---------------------------------------------------------------------

  const applySelection = (ids: string[]) => {
    setSelectedIds(ids);
    setDocument((current) => ({ ...current, activeId: ids[0] ?? null }));
  };

  const selectInverted = () => {
    const next = invertSelection(document.objects, selectedIds);
    applySelection(next);
    setStatus(`${next.length} object(s) selected by inverting the current selection.`);
  };

  const selectSimilarToActive = () => {
    if (!activeObject) return;
    const next = [activeObject.id, ...selectSimilar(document.objects, activeObject)];
    applySelection(next);
    setStatus(`${next.length} similar object(s) selected.`);
  };

  const selectLinkedParts = () => {
    const seed = selectedIds.length ? selectedIds : activeObject ? [activeObject.id] : [];
    const next = selectLinked(document.objects, seed);
    applySelection(next);
    setStatus(
      next.length === seed.length
        ? 'No linked assembly parts found for this selection.'
        : `${next.length} part(s) of the linked assembly selected.`,
    );
  };

  const selectRoleParts = (role: SceneObject['role']) => {
    const next = selectByRole(document.objects, role);
    applySelection(next);
    setStatus(`${next.length} ${role ?? 'object'}(s) selected.`);
  };

  const setObjectsVisibility = (mode: 'hide' | 'isolate' | 'show') => {
    const ids = new Set(selectedIds.length ? selectedIds : activeObject ? [activeObject.id] : []);
    if (mode !== 'show' && ids.size === 0) {
      setStatus('Select at least one object first.');
      return;
    }
    const objects = document.objects.map((object) => {
      if (mode === 'show') return object.visible ? object : { ...object, visible: true };
      if (mode === 'hide') return ids.has(object.id) ? { ...object, visible: false } : object;
      return { ...object, visible: ids.has(object.id) };
    });
    commit(
      { ...document, objects },
      mode === 'show' ? 'All objects shown.' : mode === 'hide' ? `${ids.size} object(s) hidden.` : `Isolated ${ids.size} object(s).`,
    );
  };

  const unlockAllObjects = () => {
    if (!document.objects.some((object) => object.locked)) {
      setStatus('No locked objects in this model.');
      return;
    }
    commit(
      { ...document, objects: document.objects.map((object) => (object.locked ? { ...object, locked: false } : object)) },
      'All objects unlocked.',
    );
  };

  const currentTotals = {
    objects: document.objects.length,
    volumeM3: bom.totalVolumeM3,
    costInr: bom.totalCostInr,
  };

  const captureRevision = (name: string, note?: string) => {
    const revision = createRevision(
      name || `Revision ${(document.revisions?.length ?? 0) + 1}`,
      document.objects,
      currentTotals,
      newId('rev'),
      new Date().toISOString(),
      note,
    );
    commit(
      { ...document, revisions: [...(document.revisions ?? []), revision] },
      `Revision “${revision.name}” captured with ${revision.totals.objects} object(s).`,
    );
  };

  const restoreRevision = (revision: ModelRevision) => {
    const objects = JSON.parse(JSON.stringify(revision.objects)) as SceneObject[];
    commit(
      { ...document, objects, activeId: objects[0]?.id ?? null },
      `Restored revision “${revision.name}”. Undo returns to the previous scene.`,
    );
    setSelectedIds([]);
  };

  const deleteRevision = (id: string) => {
    commit(
      { ...document, revisions: (document.revisions ?? []).filter((revision) => revision.id !== id) },
      'Revision snapshot deleted.',
    );
  };

  const updateCoordinationNote = (key: string, patch: Partial<CoordinationNote>) => {
    const existing = document.coordination?.[key];
    commit(
      {
        ...document,
        coordination: {
          ...(document.coordination ?? {}),
          [key]: {
            status: patch.status ?? existing?.status ?? 'open',
            note: patch.note ?? existing?.note,
            updatedAt: new Date().toISOString(),
          },
        },
      },
      'Coordination issue updated.',
    );
  };

  const updateEngineering = (next: import('./engineering-intelligence').EngineeringIntelligenceData) => {
    commit({ ...document, engineering: next }, 'Engineering intelligence updated.');
  };

  // ---------------------------------------------------------------------
  // Cursor placement (one engine for primitives, templates and assemblies)
  // ---------------------------------------------------------------------

  const beginPlacement = (objects: SceneObject[], label: string) => {
    if (!objects.length) {
      setStatus('Nothing to place.');
      return;
    }
    const ghost = placementGhost(objects, objects);
    const point = freeSpotFor(objects, documentRef.current.objects);
    const collisions = collidingObjects(ghostBoundsAt(ghost, point), documentRef.current.objects, 0.05);
    setPlacement({
      objects,
      ghost,
      label,
      point,
      rotationYDeg: 0,
      valid: collisions.length === 0,
      collisions,
      numericX: point.x,
      numericY: point.y,
    });
    setStatus(`${label} Click the ground to place · Esc cancels · R rotates 90° · Enter places at the shown coordinates.`);
  };

  const previewPlacement = (raw: Vec3) => {
    const snapped = snapToGrid(raw, snapEnabled ? snapSize : 0);
    setPlacement((current) => {
      if (!current) return current;
      const collisions = collidingObjects(ghostBoundsAt(current.ghost, snapped.point), documentRef.current.objects, 0.05);
      return {
        ...current,
        point: snapped.point,
        numericX: snapped.point.x,
        numericY: snapped.point.y,
        collisions,
        valid: collisions.length === 0,
      };
    });
  };

  const rotatePlacement = () => {
    setPlacement((current) => {
      if (!current) return current;
      const bounds = boundsOfObjects(current.objects, current.objects);
      if (!bounds) return current;
      const objects = rotateObjectsAround(current.objects, bounds.center, 90);
      const ghost = placementGhost(objects, objects);
      const collisions = collidingObjects(ghostBoundsAt(ghost, current.point), documentRef.current.objects, 0.05);
      return {
        ...current,
        objects,
        ghost,
        rotationYDeg: (current.rotationYDeg + 90) % 360,
        collisions,
        valid: collisions.length === 0,
      };
    });
  };

  const cancelPlacement = () => {
    if (!placementRef.current) return;
    setPlacement(null);
    setStatus('Placement cancelled — the model was not changed.');
  };

  const confirmPlacement = (point?: Vec3) => {
    const session = placementRef.current;
    if (!session) return;
    const base = documentRef.current;
    const result = placeObjects(session.objects, base.objects, point ?? session.point, {
      gridSize: snapEnabled ? snapSize : 0,
      avoidOverlap: true,
      gapM: 0.15,
      planeZ: 0,
    });
    const inserted = result.objects;
    const summary = `${session.label.replace(/ —.*$/, '')}${result.shifted ? ' placed at the nearest free spot' : ' placed'}${
      result.collisions.length ? ` — ${result.collisions.length} existing part(s) still overlap; move it if that was not intended.` : '.'
    }`;
    commit(
      { ...base, objects: [...base.objects, ...inserted], activeId: inserted[0]?.id ?? base.activeId },
      summary,
    );
    setSelectedIds(inserted.map((object) => object.id));
    setPlacement(null);
  };

  // ---------------------------------------------------------------------
  // Parametric infrastructure
  // ---------------------------------------------------------------------

  const insertInfrastructure = (kind: InfrastructureKind) => {
    const created = instantiateInfrastructure(kind, defaultParams(kind));
    if (!created.objects.length) {
      setStatus(created.notes[0] ?? 'These parameters produce no geometry.');
      return;
    }
    beginPlacement(created.objects, `${definitionFor(kind).name} — ${created.objects.length} editable parts.`);
  };

  const rebuildParametric = (assemblyId: string, params: ParamBag) => {
    const result = rebuildAssembly(documentRef.current.objects, assemblyId, params);
    if (result.failed) {
      setStatus(result.notes[0] ?? 'Regeneration failed; the model was not changed.');
      return;
    }
    const ids = new Set(result.scene.map((object) => object.id));
    const activeId =
      documentRef.current.activeId && ids.has(documentRef.current.activeId)
        ? documentRef.current.activeId
        : result.scene[0]?.id ?? null;
    commit(
      { ...documentRef.current, objects: result.scene, activeId },
      `Parametric model updated${result.added ? ` (+${result.added} part)` : ''}${result.removed ? ` (−${result.removed} part)` : ''}.`,
    );
    setSelectedIds((current) => current.filter((id) => ids.has(id)));
    setStatus(result.notes[0] ?? 'Parameters applied to the selected assembly.');
  };

  const convertParametric = (assemblyId: string) => {
    commit(
      { ...documentRef.current, objects: convertAssemblyToMesh(documentRef.current.objects, assemblyId) },
      'Converted to a plain editable mesh — the parametric source was removed as requested.',
    );
    setStatus('Converted to a plain mesh. Undo restores the parametric source.');
  };

  const updateObject = (id: string, patch: Partial<SceneObject>, label?: string) => {
    const target = document.objects.find((object) => object.id === id);
    if (target?.locked) {
      const allowed = Object.keys(patch).every((key) => key === 'locked' || key === 'visible');
      if (!allowed) {
        setStatus(`“${target.name}” is locked. Unlock it before editing its geometry or transform.`);
        return;
      }
    }
    commit(
      {
        ...document,
        objects: document.objects.map((object) => (object.id === id ? { ...object, ...patch } : object)),
      },
      label,
    );
  };

  const addTemplate = (template: StudioTemplate) => {
    const objects = instantiateTemplate(template, { x: 0, y: 0 });
    beginPlacement(objects, `${template.name} — ${objects.length} editable parts.`);
    setOpenMenu(null);
  };

  const addPrimitive = (kind: PrimitiveKind) => {
    const object = createObject(kind, document.objects.length);
    object.materialId = 'concrete_m25';
    const lift = kind === 'plane' ? 0 : 0.5;
    object.position = v3(0, 0, lift);
    beginPlacement([object], `${PRIMITIVE_LABELS[kind]} ready.`);
    setOpenMenu(null);
  };

  const duplicateObject = () => {
    const sources = document.objects.filter((object) => selectedIds.includes(object.id));
    const list = sources.length ? sources : activeObject ? [activeObject] : [];
    if (!list.length) {
      setStatus('Select an object to duplicate.');
      return;
    }
    const bounds = boundsOfObjects(list, document.objects);
    const shiftX = (bounds?.size.x ?? 1) + 0.3;
    const copies: SceneObject[] = list.map((source, index) => ({
      ...source,
      id: newId(),
      name: `${source.name.replace(/\.\d+$/, '')}.${String(document.objects.length + index).padStart(3, '0')}`,
      mesh: cloneMesh(source.mesh),
      locked: false,
      position: { ...source.position, x: source.position.x + shiftX },
      modifiers: source.modifiers.map((modifier) => ({ ...modifier })),
    }));
    commit(
      { ...document, objects: [...document.objects, ...copies], activeId: copies[0]?.id ?? document.activeId },
      `${copies.length} object(s) duplicated beside the original.`,
    );
    setSelectedIds(copies.map((copy) => copy.id));
  };

  const removeActiveObject = () => {
    const requested = selectedIds.length ? selectedIds : activeObject ? [activeObject.id] : [];
    const locked = document.objects.filter((object) => requested.includes(object.id) && object.locked);
    const ids = requested.filter((id) => !locked.some((object) => object.id === id));
    if (!ids.length) {
      setStatus(locked.length ? 'The selection is locked; unlock it before deleting.' : 'Nothing to delete.');
      return;
    }
    const remaining = document.objects.filter((object) => !ids.includes(object.id));
    commit(
      { ...document, objects: remaining, activeId: remaining[0]?.id ?? null },
      `${ids.length} object(s) deleted${locked.length ? ` — ${locked.length} locked object(s) kept` : ''}.`,
    );
    setSelectedIds([]);
    setEditMode(false);
  };

  const applyMeshOp = (
    label: string,
    mutate: (mesh: Mesh, faces: number[], vertices: number[]) => Mesh | null,
  ) => {
    const object = document.objects.find((entry) => entry.id === document.activeId);
    if (!object) {
      setStatus('Select an object first.');
      return;
    }
    if (!editMode) {
      setStatus('Press Tab to enter Edit Mode before using mesh tools.');
      return;
    }
    const result = mutate(cloneMesh(object.mesh), selectedFaces, selectedVertices);
    if (!result) return;
    commit(
      {
        ...document,
        objects: document.objects.map((entry) =>
          entry.id === object.id ? { ...entry, mesh: result } : entry,
        ),
      },
      label,
    );
    setSelectedFaces([]);
    setSelectedVertices([]);
  };

  const requireFaces = (faces: number[]): boolean => {
    if (faces.length) return true;
    setStatus('Select one or more faces first (press 3 for face select).');
    return false;
  };

  const opExtrude = () => {
    applyMeshOp(`Extruded ${settings.extrude.toFixed(2)} m`, (mesh, faces) => {
      if (!requireFaces(faces)) return null;
      if (settings.extrudeMode === 'normals') return extrudeAlongNormals(mesh, faces, settings.extrude);
      if (settings.extrudeMode === 'individual') return extrudeIndividual(mesh, faces, settings.extrude);
      return extrudeFaces(mesh, faces, settings.extrude);
    });
  };

  const opInset = () => {
    applyMeshOp('Inset applied', (mesh, faces) => {
      if (!requireFaces(faces)) return null;
      return insetFaces(mesh, faces, settings.inset);
    });
  };

  const opBevel = () => {
    applyMeshOp(`Bevel ${settings.bevel.toFixed(3)} m`, (mesh) => bevelMesh(mesh, settings.bevel));
  };

  const opLoopCut = () => {
    applyMeshOp('Loop cut added', (mesh, faces) => {
      if (!faces.length) {
        setStatus('Select a quad face first — the loop cut follows its ring.');
        return null;
      }
      return loopCut(mesh, faces[0], 0, Math.round(settings.cuts), settings.slide);
    });
  };

  const opBridge = () => {
    applyMeshOp('Faces bridged', (mesh, faces) => {
      if (faces.length !== 2) {
        setStatus('Select exactly two faces to bridge.');
        return null;
      }
      return bridgeFaces(mesh, faces[0], faces[1]);
    });
  };

  const opMerge = () => {
    applyMeshOp('Vertices merged', (mesh, faces, vertices) => {
      const targets = vertices.length ? vertices : [...new Set(faces.flatMap((face) => mesh.faces[face] ?? []))];
      if (!targets.length) {
        setStatus('Select vertices or faces to merge.');
        return null;
      }
      return mergeVertices(mesh, targets, settings.merge);
    });
  };

  const opDissolve = () => {
    applyMeshOp('Faces dissolved', (mesh, faces) => {
      if (!requireFaces(faces)) return null;
      return dissolveFaces(mesh, faces);
    });
  };

  const opDeleteFaces = () => {
    applyMeshOp('Faces deleted', (mesh, faces) => {
      if (!requireFaces(faces)) return null;
      return deleteFaces(mesh, faces);
    });
  };

  const opSpin = () => {
    applyMeshOp('Spin applied', (mesh, faces) => {
      if (!requireFaces(faces)) return null;
      return spinFaces(mesh, faces, v3(0, 0, 1), settings.spinSteps, settings.spinAngle);
    });
  };

  const opSubdivide = () => {
    applyMeshOp('Subdivided', (mesh) => subdivideMesh(mesh));
  };

  const opSmooth = () => {
    applyMeshOp('Shading smoothed', (mesh) => smoothMesh(mesh, 0.35));
  };

  const runTool = () => {
    if (tool === 'extrude') opExtrude();
    else if (tool === 'inset') opInset();
    else if (tool === 'bevel') opBevel();
    else if (tool === 'loopcut') opLoopCut();
    else if (tool === 'bridge') opBridge();
    else if (tool === 'merge') opMerge();
    else if (tool === 'dissolve') opDissolve();
    else if (tool === 'spin') opSpin();
  };

  const selectAll = () => {
    if (!activeObject) return;
    if (!editMode) {
      setStatus('Select an object in the outliner, then press Tab to edit its mesh.');
      return;
    }
    if (selectMode === 'vertex') {
      setSelectedVertices(activeObject.mesh.vertices.map((_, index) => index));
      setSelectedFaces([]);
    } else {
      setSelectedFaces(activeObject.mesh.faces.map((_, index) => index));
      setSelectedVertices([]);
    }
  };

  const clearSelection = () => {
    setSelectedFaces([]);
    setSelectedVertices([]);
    setSelectedIds([]);
  };

  // ---------------------------------------------------------------------
  // Modifiers + automation
  // ---------------------------------------------------------------------

  const addModifier = (modifier: Modifier) => {
    if (!activeObject) {
      setStatus('Select an object first.');
      return;
    }
    updateObject(
      activeObject.id,
      { modifiers: [...activeObject.modifiers, modifier] },
      `${modifier.type} modifier added — tune it live in the panel.`,
    );
  };

  const patchModifier = (modifierId: string, patch: Partial<Modifier>) => {
    if (!activeObject) return;
    updateObject(activeObject.id, {
      modifiers: activeObject.modifiers.map((modifier) =>
        modifier.id === modifierId ? ({ ...modifier, ...patch } as Modifier) : modifier,
      ),
    });
  };

  const removeModifier = (modifierId: string) => {
    if (!activeObject) return;
    updateObject(
      activeObject.id,
      { modifiers: activeObject.modifiers.filter((modifier) => modifier.id !== modifierId) },
      'Modifier removed.',
    );
  };

  const applyAllModifiers = () => {
    if (!activeObject) {
      setStatus('Select an object first.');
      return;
    }
    const applied = applyModifiersToObject(activeObject, document.objects);
    commit(
      {
        ...document,
        objects: document.objects.map((object) => (object.id === activeObject.id ? applied : object)),
      },
      'Modifiers applied to the mesh.',
    );
  };

  const addSubsurf = (levels = 2) => {
    if (!activeObject) {
      setStatus('Select an object first.');
      return;
    }
    const existing = activeObject.modifiers.find((modifier) => modifier.type === 'subsurf');
    if (existing) {
      patchModifier(existing.id, { levels } as Partial<Modifier>);
      setStatus(`Subdivision set to level ${levels}.`);
      return;
    }
    addModifier({ id: newId('mod'), type: 'subsurf', levels });
  };

  const automateRoundEdges = () => {
    if (!activeObject) {
      setStatus('Select an object first.');
      return;
    }
    const base = activeObject.modifiers.filter((modifier) => modifier.type !== 'bevel' && modifier.type !== 'subsurf');
    commit(
      {
        ...document,
        objects: document.objects.map((object) =>
          object.id === activeObject.id
            ? {
                ...object,
                modifiers: [
                  ...base,
                  { id: newId('mod'), type: 'bevel', amount: settings.bevel },
                  { id: newId('mod'), type: 'subsurf', levels: 2 },
                ],
              }
            : object,
        ),
      },
      'Rounded every edge: bevel + subdivision in one click.',
    );
  };

  const automateMirrorSmooth = () => {
    if (!activeObject) {
      setStatus('Select an object first.');
      return;
    }
    const base = activeObject.modifiers.filter(
      (modifier) => modifier.type !== 'mirror' && modifier.type !== 'subsurf',
    );
    commit(
      {
        ...document,
        objects: document.objects.map((object) =>
          object.id === activeObject.id
            ? {
                ...object,
                modifiers: [
                  ...base,
                  { id: newId('mod'), type: 'mirror', axis: 0, merge: true },
                  { id: newId('mod'), type: 'subsurf', levels: 1 },
                ],
              }
            : object,
        ),
      },
      'Mirrored on X and smoothed.',
    );
  };

  const automateWindowCut = () => {
    if (!activeObject) {
      setStatus('Select an object first.');
      return;
    }
    const cutter = createObject('cube', document.objects.length + 1);
    cutter.name = 'Window cutter (helper — not billed)';
    // A boolean cutter is a construction helper, never a construction material.
    cutter.role = 'helper';
    cutter.collection = 'Helpers';
    cutter.mesh = boxMesh(1);
    cutter.scale = v3(0.42, 0.42, 0.42);
    cutter.position = {
      ...activeObject.position,
      x: activeObject.position.x + 0.6,
      z: activeObject.position.z + 0.35,
    };
    cutter.color = '#7f9eb8';
    const modifier: BooleanModifier = {
      id: newId('mod'),
      type: 'boolean',
      operation: 'difference',
      targetId: cutter.id,
    };
    commit(
      {
        ...document,
        objects: [
          ...document.objects.map((object) =>
            object.id === activeObject.id
              ? { ...object, modifiers: [...object.modifiers, modifier] }
              : object,
          ),
          cutter,
        ],
      },
      'Window cutter placed and subtracted — move it to position the opening.',
    );
  };

  // ---------------------------------------------------------------------
  // 2D ↔ 3D bridge
  // ---------------------------------------------------------------------

  const extrudeSketch = (entities: SketchEntity[], heightMm: number) => {
    const profiles = profilesToMeshes(entities, heightMm);
    if (!profiles.length) {
      setStatus('Draw a closed profile first (rectangle, circle or closed polyline).');
      return;
    }
    const created = profiles.map((entry, index) => {
      const object = objectFromMesh(entry.name, entry.mesh, OBJECT_COLORS[(document.objects.length + index) % OBJECT_COLORS.length]);
      return object;
    });
    commit(
      {
        ...document,
        objects: [...document.objects, ...created],
        activeId: created[0].id,
      },
      `${created.length} object(s) extruded from the sketch.`,
    );
    setWorkspace('3d');
    requestAnimationFrame(() => viewportRef.current?.frame());
  };

  const projectToSketch = () => {
    if (!document.objects.length) {
      setStatus('There is no 3D geometry to project yet.');
      return;
    }
    const additions: SketchEntity[] = [];
    for (const object of document.objects) {
      const world = evaluateMesh(object, document.objects);
      const lines = projectMeshToSketchLines(world, object);
      for (const line of lines) {
        additions.push({
          id: `sk_${newId('3d')}`,
          type: 'polyline',
          points: line,
          closed: true,
          layer: '0',
        });
      }
    }
    if (!additions.length) {
      setStatus('No upward faces found to project.');
      return;
    }
    commit(
      {
        ...document,
        sketch: {
          ...document.sketch,
          entities: [...document.sketch.entities, ...additions],
          nextNumber: document.sketch.nextNumber + additions.length,
        },
      },
      `${additions.length} outline(s) projected to the sketch.`,
    );
    setWorkspace('2d');
  };

  const extrudeModels = () => {
    const closed = document.sketch.entities.filter(isClosedProfile);
    if (!closed.length) {
      setStatus('No closed sketch profiles yet.');
      return;
    }
    extrudeSketch(closed, 3000);
  };

  // ---------------------------------------------------------------------
  // Viewport state
  // ---------------------------------------------------------------------

  const renderObjects = useMemo<ViewportObject[]>(
    () =>
      document.objects.map((object) => ({
        id: object.id,
        baseMesh: object.mesh,
        mesh: evaluateMesh(object, document.objects),
        position: object.position,
        rotation: object.rotation,
        scale: object.scale,
        color: object.color,
        textureId: object.textureId,
        textureScale: object.textureScale,
        visible: object.visible,
      })),
    // revision covers modifier/topology changes that don't alter object identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [document.objects, revision],
  );

  const viewportState = useMemo<ViewportState>(
    () => ({
      contentKey: `${revision}:${workspace}:${editMode ? 'edit' : 'object'}`,
      objects: renderObjects,
      activeId: document.activeId,
      selectedIds: selectedIds.length ? selectedIds : document.activeId ? [document.activeId] : [],
      editMode,
      selectMode,
      selectedFaces,
      selectedVertices,
      gizmoMode: gizmo,
      orthographic,
      grid: gridVisible,
      wireframe,
      explode: exploded ? 1 : 0,
      issueIds: physics ? [...structure.byObject.keys()] : [],
      placement: placement ? { mesh: placement.ghost, position: placement.point, valid: placement.valid } : null,
      placementPlaneZ: 0,
    }),
    [
      document.activeId,
      editMode,
      exploded,
      gizmo,
      gridVisible,
      orthographic,
      physics,
      placement,
      selectedIds,
      structure,
      renderObjects,
      revision,
      selectMode,
      selectedFaces,
      selectedVertices,
      workspace,
      wireframe,
    ],
  );

  const activeEvaluated = useMemo(() => {
    if (!activeObject) return null;
    return evaluateMesh(activeObject, document.objects);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeObject, document.objects, revision]);

  const stats = useMemo(() => documentStats(document), [document, revision]);
  const outlinerGroups = useMemo(() => {
    const groups = new Map<string, SceneObject[]>();
    for (const object of filterObjects(document.objects, { search: outlinerQuery })) {
      const key = object.collection ?? 'Scene Collection';
      const list = groups.get(key) ?? [];
      list.push(object);
      groups.set(key, list);
    }
    return [...groups.entries()];
  }, [document.objects, outlinerQuery]);
  const evaluatedStats = useMemo(() => {
    if (!activeEvaluated) return null;
    const bounds = meshBounds(activeEvaluated);
    return {
      vertices: activeEvaluated.vertices.length,
      faces: activeEvaluated.faces.length,
      volume: Math.abs(meshVolume(activeEvaluated)),
      area: meshArea(activeEvaluated),
      size: bounds.size,
    };
  }, [activeEvaluated]);

  // ---------------------------------------------------------------------
  // Viewport callbacks
  // ---------------------------------------------------------------------

  const handlePickObject = (id: string | null, additive: boolean) => {
    if (tool === 'knife' && editMode) return;
    // While a placement tool is armed, the viewport click confirms the insert.
    if (placementRef.current) return;
    if (!id) {
      if (!additive) selectObject(null);
      return;
    }
    const picked = document.objects.find((object) => object.id === id);
    if (picked?.locked) {
      setStatus(`“${picked.name}” is locked — unlock it in the outliner to select or move it in the viewport.`);
      return;
    }
    selectObject(id, additive);
  };

  const handlePickFace = (faceIndex: number, additive: boolean) => {
    if (tool === 'knife') return;
    setSelectedFaces((current) => {
      if (!additive) return current.length === 1 && current[0] === faceIndex ? [] : [faceIndex];
      return current.includes(faceIndex)
        ? current.filter((entry) => entry !== faceIndex)
        : [...current, faceIndex];
    });
  };

  const handlePickVertex = (vertexIndex: number, additive: boolean) => {
    setSelectedVertices((current) => {
      if (!additive) return current.length === 1 && current[0] === vertexIndex ? [] : [vertexIndex];
      return current.includes(vertexIndex)
        ? current.filter((entry) => entry !== vertexIndex)
        : [...current, vertexIndex];
    });
  };

  const handleTransform = (id: string, transform: { position: Vec3; rotation: Vec3; scale: Vec3 }) => {
    const source = document.objects.find((object) => object.id === id);
    if (!source) return;
    if (source.locked) {
      setStatus(`“${source.name}” is locked — its transform cannot be changed.`);
      return;
    }
    const group = selectedIds.includes(id) ? selectedIds.filter((entry) => entry !== id) : [];
    if (!group.length) {
      updateObject(id, transform, 'Transform applied.');
      return;
    }
    // Group transform: the active object's gizmo delta is applied to every
    // other selected object. Positions rotate about the active object's
    // original origin, so the group keeps its internal layout.
    const deltaPosition = sub(transform.position, source.position);
    const deltaRotation = sub(transform.rotation, source.rotation);
    const ratio = v3(
      transform.scale.x / (source.scale.x || 1),
      transform.scale.y / (source.scale.y || 1),
      transform.scale.z / (source.scale.z || 1),
    );
    const rotate = (point: Vec3) => {
      let next = point;
      if (deltaRotation.x) next = rotateAround(next, v3(), v3(1, 0, 0), (deltaRotation.x * Math.PI) / 180);
      if (deltaRotation.y) next = rotateAround(next, v3(), v3(0, 1, 0), (deltaRotation.y * Math.PI) / 180);
      if (deltaRotation.z) next = rotateAround(next, v3(), v3(0, 0, 1), (deltaRotation.z * Math.PI) / 180);
      return next;
    };
    commit(
      {
        ...document,
        objects: document.objects.map((object) => {
          if (object.id === id) return { ...object, ...transform };
          if (!group.includes(object.id)) return object;
          const relative = sub(object.position, source.position);
          const moved = add(rotate(relative), transform.position);
          return {
            ...object,
            position: moved,
            rotation: add(object.rotation, deltaRotation),
            scale: v3(object.scale.x * ratio.x, object.scale.y * ratio.y, object.scale.z * ratio.z),
          };
        }),
      },
      `Group transform applied to ${group.length + 1} objects.`,
    );
  };

  const handleMeshEdit = (id: string, mesh: Mesh) => {
    commit(
      {
        ...document,
        objects: document.objects.map((object) => (object.id === id ? { ...object, mesh } : object)),
      },
      'Vertices moved.',
    );
  };

  const handleViewportPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (workspace !== '3d' || !editMode || tool !== 'knife' || !activeObject) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    const hit = viewport.pickPoint(event.clientX, event.clientY);
    if (!hit) {
      setStatus('Knife: click directly on the mesh surface.');
      return;
    }
    if (hit.objectId !== activeObject.id) {
      setStatus('Knife cuts the active object — click on it, or select the other object first.');
      return;
    }
    if (!knifePoint) {
      setKnifePoint(hit.point);
      setStatus('Knife: first point set — click the second point on the surface.');
      return;
    }
    const direction = viewport.cameraDirection(hit.objectId);
    const normal = cross(sub(hit.point, knifePoint), direction);
    if (len(normal) < 1e-6) {
      setStatus('Knife: points are too close together, pick another point.');
      return;
    }
    const startPoint = knifePoint;
    setKnifePoint(null);
    applyMeshOp('Knife cut', (mesh) => knifePlane(mesh, startPoint, norm(normal)));
  };

  const setToolAndGizmo = (next: ModelerTool) => {
    setTool(next);
    if (next === 'move') setGizmo('translate');
    if (next === 'rotate') setGizmo('rotate');
    if (next === 'scale') setGizmo('scale');
    if (next === 'select') setGizmo('translate');
    if (next === 'knife') setKnifePoint(null);
  };

  // ---------------------------------------------------------------------
  // Keyboard
  // ---------------------------------------------------------------------

  const keyHandler = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      setPaletteOpen((value) => !value);
      return;
    }
    if (paletteOpen) {
      if (event.key === 'Escape') setPaletteOpen(false);
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) {
      return;
    }
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();

    if (mod && key === 's') {
      event.preventDefault();
      void saveModel();
      return;
    }
    if (mod && key === 'z') {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && key === 'y') {
      event.preventDefault();
      redo();
      return;
    }
    if (mod && key === 'n') {
      event.preventDefault();
      newDocument();
      return;
    }
    if (event.key === 'F1') {
      event.preventDefault();
      setShortcutsOpen((value) => !value);
      return;
    }
    if (event.key === 'Enter' && placementRef.current) {
      event.preventDefault();
      confirmPlacement();
      return;
    }
    if (key === 'escape') {
      if (placementRef.current) {
        event.preventDefault();
        cancelPlacement();
        return;
      }
      setOpenMenu(null);
      setShortcutsOpen(false);
      setKnifePoint(null);
      clearSelection();
      return;
    }

    if (placementRef.current) {
      if (key === 'r') {
        event.preventDefault();
        rotatePlacement();
        return;
      }
      // Other tool shortcuts must not fight an armed placement.
      if (key !== 'shift' && key !== 'control') return;
    }

    if (workspace === '2d') return;

    if (mod && key === 'b') {
      event.preventDefault();
      opBevel();
      return;
    }
    if (mod && key === 'r') {
      event.preventDefault();
      opLoopCut();
      return;
    }
    if (mod && key === 'a') {
      event.preventDefault();
      applyAllModifiers();
      return;
    }
    if (mod && (key === '1' || key === '2' || key === '3')) {
      event.preventDefault();
      addSubsurf(Number(key));
      return;
    }
    if (mod) return;

    if (key === 'tab') {
      event.preventDefault();
      if (!document.activeId) {
        setStatus('Select or add an object before entering Edit Mode.');
        return;
      }
      setEditMode((value) => !value);
      clearSelection();
      setStatus(editMode ? 'Object mode' : 'Edit mode — 1 vertex, 2/3 face select.');
      return;
    }
    if (key === 't') {
      setShowLeft((value) => !value);
      return;
    }
    if (key === 'n') {
      setShowRight((value) => !value);
      return;
    }
    if (key === 'a' && event.altKey) {
      event.preventDefault();
      clearSelection();
      return;
    }
    if (key === 'a' && event.shiftKey) {
      event.preventDefault();
      setOpenMenu('Add');
      return;
    }
    if (key === 'a') {
      selectAll();
      return;
    }
    if (key === 'd' && event.shiftKey) {
      event.preventDefault();
      duplicateObject();
      return;
    }
    if (key === 'f') {
      viewportRef.current?.frame(document.activeId ? [document.activeId] : undefined);
      return;
    }
    if (key === 'home') {
      event.preventDefault();
      viewportRef.current?.frame();
      return;
    }
    if (event.code === 'Numpad1') {
      viewportRef.current?.setViewPreset('front');
      return;
    }
    if (event.code === 'Numpad3') {
      viewportRef.current?.setViewPreset('right');
      return;
    }
    if (event.code === 'Numpad7') {
      viewportRef.current?.setViewPreset('top');
      return;
    }
    if (key === '1' && editMode) {
      setSelectMode('vertex');
      setStatus('Vertex select');
      return;
    }
    if ((key === '2' || key === '3') && editMode) {
      setSelectMode('face');
      setStatus('Face select');
      return;
    }
    if (key === 'o') {
      setOrthographic((value) => !value);
      return;
    }
    if (key === 'z' && !event.shiftKey) {
      setWireframe((value) => !value);
      return;
    }
    if (event.shiftKey && key === 'z') {
      return;
    }
    if (key === 'g') {
      setGizmo('translate');
      setTool('move');
      return;
    }
    if (event.altKey && key === 's') {
      event.preventDefault();
      opSpin();
      return;
    }
    if (key === 'r') {
      setGizmo('rotate');
      setTool('rotate');
      return;
    }
    if (key === 's') {
      setGizmo('scale');
      setTool('scale');
      return;
    }
    if (key === 'e' && event.altKey) {
      event.preventDefault();
      opExtrude();
      return;
    }
    if (key === 'e') {
      opExtrude();
      return;
    }
    if (key === 'i') {
      opInset();
      return;
    }
    if (key === 'b') {
      opBridge();
      return;
    }
    if (key === 'm') {
      opMerge();
      return;
    }
    if (key === 'x') {
      if (editMode) opDissolve();
      else removeActiveObject();
      return;
    }
    if (key === 'k') {
      setTool('knife');
      setKnifePoint(null);
      setStatus('Knife: click two points on the surface.');
      return;
    }
    if (key === 'delete' || key === 'backspace') {
      if (editMode) opDeleteFaces();
      else removeActiveObject();
      return;
    }
  };

  const keyHandlerRef = useRef(keyHandler);
  keyHandlerRef.current = keyHandler;

  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyHandlerRef.current(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  // ---------------------------------------------------------------------
  // Object list / document helpers
  // ---------------------------------------------------------------------

  const toggleVisibility = (object: SceneObject) => {
    updateObject(object.id, { visible: !object.visible });
  };

  const activeSketch: SketchDocument = document.sketch;

  const commitSketch = (sketch: SketchDocument, message?: string) => {
    commit({ ...document, sketch }, message ?? 'Sketch updated.');
  };

  const setSketch = (sketch: SketchDocument, message?: string) => commitSketch(sketch, message);

  const updateName = (name: string) => {
    setDocument((current) => ({ ...current, name }));
    setSaveState('idle');
  };

  const exportObj = () => {
    if (!document.objects.length) {
      setStatus('Nothing to export yet.');
      return;
    }
    const lines: string[] = ['# ESSENZIAT Building Studio', `# ${document.name}`, `o ${document.name}`];
    let offset = 1;
    for (const object of document.objects) {
      const evaluated = evaluateMesh(object, document.objects);
      // Full transform (X, Y and Z rotations, scale, translation). The old
      // exporter only applied the Z rotation, so tilted parts were flattened.
      const world = transformMesh(evaluated, object).vertices;
      lines.push(`o ${object.name.replace(/\s+/g, '_')}`);
      world.forEach((vertex) => lines.push(`v ${vertex.x.toFixed(4)} ${vertex.y.toFixed(4)} ${vertex.z.toFixed(4)}`));
      evaluated.faces.forEach((face) => {
        lines.push(`f ${face.map((index) => index + offset).join(' ')}`);
      });
      offset += world.length;
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement('a');
    anchor.href = url;
    anchor.download = `${document.name.replace(/\s+/g, '-').toLowerCase() || 'model'}.obj`;
    anchor.click();
    URL.revokeObjectURL(url);
    setStatus('OBJ exported.');
  };

  const exitStudio = () => {
    if (onExit) onExit();
    else navigate('/');
  };

  const menus: {
    label: string;
    items: {
      label?: string;
      shortcut?: string;
      action?: () => void;
      separator?: boolean;
      disabled?: boolean;
      checked?: boolean;
    }[];
  }[] = [
    {
      label: 'File',
      items: [
        { label: 'New empty model', shortcut: 'Ctrl+N', action: newDocument },
        { label: 'Save to project', shortcut: 'Ctrl+S', action: () => void saveModel() },
        { label: 'Export OBJ', action: exportObj },
        { separator: true },
        {
          label: 'Import from 2D sketch',
          action: extrudeModels,
          disabled: !document.sketch.entities.length,
        },
        { separator: true },
        { label: 'Exit to Building Studio', action: exitStudio },
      ],
    },
    {
      label: 'Edit',
      items: [
        { label: 'Undo', shortcut: 'Ctrl+Z', action: undo, disabled: !past.length },
        { label: 'Redo', shortcut: 'Ctrl+Y', action: redo, disabled: !future.length },
        { separator: true },
        { label: 'Select all', shortcut: 'A', action: selectAll },
        { label: 'Deselect all', shortcut: 'Alt+A', action: clearSelection },
        { label: 'Duplicate object', shortcut: 'Shift+D', action: duplicateObject, disabled: !activeObject },
        {
          label: 'Delete object',
          shortcut: 'X',
          action: removeActiveObject,
          disabled: !activeObject,
        },
      ],
    },
    {
      label: 'Add',
      items: [
        { label: 'Cube', shortcut: 'Shift+A', action: () => addPrimitive('cube') },
        { label: 'Plane', action: () => addPrimitive('plane') },
        { label: 'UV Sphere', action: () => addPrimitive('sphere') },
        { label: 'Cylinder', action: () => addPrimitive('cylinder') },
        { label: 'Cone', action: () => addPrimitive('cone') },
        { label: 'Torus', action: () => addPrimitive('torus') },
        { separator: true },
        {
          label: 'Extrude closed sketch profiles',
          action: extrudeModels,
          disabled: !document.sketch.entities.some(isClosedProfile),
        },
      ],
    },
    {
      label: 'Object',
      items: [
        {
          label: 'Apply modifiers',
          shortcut: 'Ctrl+A',
          action: applyAllModifiers,
          disabled: !activeObject?.modifiers.length,
        },
        {
          label: 'Duplicate',
          shortcut: 'Shift+D',
          action: duplicateObject,
          disabled: !activeObject,
        },
        { label: 'Shade smooth', action: opSmooth, disabled: !editMode },
        { separator: true },
        { label: 'Delete', action: removeActiveObject, disabled: !activeObject },
      ],
    },
    {
      label: 'Mesh',
      items: [
        { label: 'Extrude region', shortcut: 'E', action: opExtrude, disabled: !editMode },
        { label: 'Extrude along normals', shortcut: 'Alt+E', action: opExtrude, disabled: !editMode },
        { label: 'Inset faces', shortcut: 'I', action: opInset, disabled: !editMode },
        { label: 'Bevel', shortcut: 'Ctrl+B', action: opBevel, disabled: !editMode },
        { label: 'Loop cut & slide', shortcut: 'Ctrl+R', action: opLoopCut, disabled: !editMode },
        { label: 'Knife', shortcut: 'K', action: () => setTool('knife'), disabled: !editMode },
        { label: 'Bridge edge loops', shortcut: 'B', action: opBridge, disabled: !editMode },
        { label: 'Merge by distance', shortcut: 'M', action: opMerge, disabled: !editMode },
        { label: 'Dissolve faces', shortcut: 'X', action: opDissolve, disabled: !editMode },
        { label: 'Spin', action: opSpin, disabled: !editMode },
        { separator: true },
        { label: 'Subdivide', action: opSubdivide, disabled: !editMode },
        { label: 'Smooth vertices', action: opSmooth, disabled: !editMode },
        { label: 'Delete faces', action: opDeleteFaces, disabled: !editMode },
      ],
    },
    {
      label: 'Modifier',
      items: [
        { label: 'Subdivision Surface (level 1)', action: () => addSubsurf(1), disabled: !activeObject },
        { label: 'Subdivision Surface (level 2)', action: () => addSubsurf(2), disabled: !activeObject },
        {
          label: 'Mirror (X)',
          action: () => addModifier({ id: newId('mod'), type: 'mirror', axis: 0, merge: true }),
          disabled: !activeObject,
        },
        {
          label: 'Boolean difference',
          action: () => automateWindowCut(),
          disabled: !activeObject,
        },
        {
          label: 'Bevel modifier',
          action: () => addModifier({ id: newId('mod'), type: 'bevel', amount: settings.bevel }),
          disabled: !activeObject,
        },
        { separator: true },
        { label: 'Apply all modifiers', action: applyAllModifiers, disabled: !activeObject?.modifiers.length },
      ],
    },
    {
      label: 'View',
      items: [
        { label: 'Frame all', shortcut: 'Home', action: () => viewportRef.current?.frame() },
        {
          label: 'Frame selected',
          shortcut: 'F',
          action: () => viewportRef.current?.frame(document.activeId ? [document.activeId] : undefined),
        },
        { separator: true },
        { label: 'Front view', action: () => viewportRef.current?.setViewPreset('front') },
        { label: 'Right view', action: () => viewportRef.current?.setViewPreset('right') },
        { label: 'Top view', action: () => viewportRef.current?.setViewPreset('top') },
        { label: 'Isometric view', action: () => viewportRef.current?.setViewPreset('iso') },
        { separator: true },
        { label: 'Orthographic', shortcut: 'O', checked: orthographic, action: () => setOrthographic((v) => !v) },
        { label: 'Wireframe', shortcut: 'Z', checked: wireframe, action: () => setWireframe((v) => !v) },
        { label: 'Grid', checked: gridVisible, action: () => setGridVisible((v) => !v) },
        { separator: true },
        { label: 'Left panel', shortcut: 'T', checked: showLeft, action: () => setShowLeft((v) => !v) },
        { label: 'Right panel', shortcut: 'N', checked: showRight, action: () => setShowRight((v) => !v) },
      ],
    },
    {
      label: 'Help',
      items: [
        { label: 'Keyboard shortcuts', shortcut: 'F1', action: () => setShortcutsOpen(true) },
        { label: 'Workspace: 3D modeling', checked: workspace === '3d', action: () => setWorkspace('3d') },
        { label: 'Workspace: 2D CAD', checked: workspace === '2d', action: () => setWorkspace('2d') },
      ],
    },
  ];

  // ---------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------

  const selectionObjects = document.objects.filter(
    (object) => object.id === document.activeId || selectedIds.includes(object.id),
  );

  // Every entry here executes the same handler as its toolbar/menu equivalent.
  const paletteCommands: PaletteCommand[] = [
    { id: 'infra-road', label: 'Create road', group: 'Infrastructure', hint: 'Swept pavement layers along an alignment', run: () => insertInfrastructure('road') },
    { id: 'infra-bridge', label: 'Create bridge', group: 'Infrastructure', hint: 'Deck, girders, piers, bearings, parapets', run: () => insertInfrastructure('bridge') },
    { id: 'infra-tunnel', label: 'Create tunnel', group: 'Infrastructure', hint: 'Hollow lining along the alignment', run: () => insertInfrastructure('tunnel') },
    { id: 'infra-pipe', label: 'Create pipeline / drain', group: 'Infrastructure', hint: 'Hollow pipe segments with manholes', run: () => insertInfrastructure('pipeline') },
    { id: 'infra-retaining', label: 'Create retaining wall', group: 'Infrastructure', run: () => insertInfrastructure('retaining-wall') },
    { id: 'infra-wall', label: 'Create wall with opening', group: 'Building', run: () => insertInfrastructure('wall') },
    { id: 'infra-column', label: 'Place column', group: 'Building', run: () => insertInfrastructure('column') },
    { id: 'infra-beam', label: 'Create beam', group: 'Building', run: () => insertInfrastructure('beam') },
    { id: 'infra-slab', label: 'Create slab', group: 'Building', run: () => insertInfrastructure('slab') },
    { id: 'infra-footing', label: 'Create isolated footing', group: 'Building', run: () => insertInfrastructure('footing') },
    { id: 'add-cube', label: 'Add cube', group: 'Mesh', shortcut: 'Shift+A', run: () => addPrimitive('cube') },
    { id: 'add-cylinder', label: 'Add cylinder', group: 'Mesh', run: () => addPrimitive('cylinder') },
    { id: 'mesh-extrude', label: 'Extrude selected faces', group: 'Edit mode', shortcut: 'E', disabled: !editMode, hint: 'Select faces first', run: opExtrude },
    { id: 'mesh-inset', label: 'Inset selected faces', group: 'Edit mode', shortcut: 'I', disabled: !editMode, run: opInset },
    { id: 'mesh-bevel', label: 'Bevel mesh', group: 'Edit mode', shortcut: 'Ctrl+B', disabled: !editMode, run: opBevel },
    { id: 'mesh-loopcut', label: 'Loop cut', group: 'Edit mode', shortcut: 'Ctrl+R', disabled: !editMode, run: opLoopCut },
    { id: 'mod-subsurf', label: 'Add subdivision surface', group: 'Modifiers', disabled: !activeObject, run: () => addSubsurf(2) },
    { id: 'mod-mirror', label: 'Add mirror (X)', group: 'Modifiers', disabled: !activeObject, run: () => addModifier({ id: newId('mod'), type: 'mirror', axis: 0, merge: true }) },
    { id: 'mod-bevel', label: 'Add bevel modifier', group: 'Modifiers', disabled: !activeObject, run: () => addModifier({ id: newId('mod'), type: 'bevel', amount: settings.bevel }) },
    { id: 'mod-solidify', label: 'Add solidify (shell)', group: 'Modifiers', disabled: !activeObject, run: () => addModifier({ id: newId('mod'), type: 'solidify', thickness: 0.05 }) },
    { id: 'mod-array', label: 'Add array (3 copies)', group: 'Modifiers', disabled: !activeObject, run: () => addModifier({ id: newId('mod'), type: 'array', count: 3, offset: v3(1.5, 0, 0) }) },
    { id: 'apply-modifiers', label: 'Apply modifier stack', group: 'Modifiers', disabled: !activeObject?.modifiers.length, run: applyAllModifiers },
    { id: 'convert-mesh', label: 'Convert selected parametric model to mesh', group: 'Parametric', disabled: !activeObject?.parametric, run: () => { const id = assemblyIdOf(activeObject); if (id) convertParametric(id); } },
    { id: 'select-all-objects', label: 'Select all objects', group: 'Selection', run: () => setSelectedIds(document.objects.filter((object) => object.visible).map((object) => object.id)) },
    { id: 'select-invert', label: 'Invert selection', group: 'Selection', run: selectInverted },
    { id: 'select-similar', label: 'Select similar objects', group: 'Selection', disabled: !activeObject, run: selectSimilarToActive },
    { id: 'select-linked', label: 'Select linked assembly parts', group: 'Selection', disabled: !selectedIds.length && !activeObject, run: selectLinkedParts },
    { id: 'select-structure', label: 'Select all structural objects', group: 'Selection', run: () => selectRoleParts('structure') },
    { id: 'select-infrastructure', label: 'Select all infrastructure objects', group: 'Selection', run: () => selectRoleParts('infrastructure') },
    { id: 'hide-selection', label: 'Hide selection', group: 'Selection', disabled: !selectedIds.length && !activeObject, run: () => setObjectsVisibility('hide') },
    { id: 'isolate-selection', label: 'Isolate selection', group: 'Selection', disabled: !selectedIds.length && !activeObject, run: () => setObjectsVisibility('isolate') },
    { id: 'show-all', label: 'Show all objects', group: 'Selection', run: () => setObjectsVisibility('show') },
    { id: 'unlock-all', label: 'Unlock all objects', group: 'Selection', run: unlockAllObjects },
    { id: 'capture-revision', label: 'Capture model revision', group: 'Revisions', run: () => captureRevision(`Revision ${(document.revisions?.length ?? 0) + 1}`) },
    { id: 'delete-selection', label: 'Delete selection', group: 'Selection', disabled: !selectedIds.length && !activeObject, run: removeActiveObject },
    { id: 'frame-all', label: 'Frame model', group: 'View', shortcut: 'Home', run: () => viewportRef.current?.frame() },
    { id: 'wireframe', label: 'Toggle wireframe', group: 'View', shortcut: 'Z', run: () => setWireframe((value) => !value) },
    { id: 'ortho', label: 'Toggle orthographic', group: 'View', shortcut: 'O', run: () => setOrthographic((value) => !value) },
    { id: 'view-top', label: 'Top view', group: 'View', run: () => viewportRef.current?.setViewPreset('top') },
    { id: 'view-iso', label: 'Isometric view', group: 'View', run: () => viewportRef.current?.setViewPreset('iso') },
    { id: 'workspace-2d', label: 'Switch to 2D CAD', group: 'Workspace', run: () => setWorkspace('2d') },
    { id: 'workspace-3d', label: 'Switch to 3D modeling', group: 'Workspace', run: () => setWorkspace('3d') },
    { id: 'save', label: 'Save model to project', group: 'File', shortcut: 'Ctrl+S', run: () => void saveModel() },
    { id: 'undo', label: 'Undo', group: 'Edit', shortcut: 'Ctrl+Z', disabled: !past.length, run: undo },
    { id: 'redo', label: 'Redo', group: 'Edit', shortcut: 'Ctrl+Y', disabled: !future.length, run: redo },
    { id: 'export-obj', label: 'Export OBJ', group: 'File', run: exportObj },
  ];

  return (
    <div className="mws-root">
      {openMenu ? <div className="mws-backdrop" onClick={() => setOpenMenu(null)} /> : null}

      <header className="mws-topbar">
        <div className="mws-brand">
          <span className="mws-brand-mark" />
          <span className="mws-brand-name">ESSENZIAT</span>
          <span className="mws-brand-sub">Building Studio</span>
        </div>
        <nav className="mws-menubar">
          {menus.map((menu) => (
            <div key={menu.label} className="mws-menu-wrap">
              <button
                type="button"
                className={`mws-menu-btn${openMenu === menu.label ? ' is-open' : ''}`}
                onClick={() => setOpenMenu(openMenu === menu.label ? null : menu.label)}
                onMouseEnter={() => {
                  if (openMenu) setOpenMenu(menu.label);
                }}
              >
                {menu.label}
              </button>
              {openMenu === menu.label ? (
                <div className="mws-menu-drop">
                  {menu.items.map((item, index) =>
                    item.separator ? (
                      <div key={`sep-${index}`} className="mws-menu-sep" />
                    ) : (
                      <button
                        key={item.label}
                        type="button"
                        className="mws-menu-item"
                        disabled={item.disabled}
                        onClick={() => {
                          setOpenMenu(null);
                          item.action?.();
                        }}
                      >
                        <span className="mws-menu-check">{item.checked ? '✓' : ''}</span>
                        <span>{item.label}</span>
                        {item.shortcut ? <span className="mws-menu-shortcut">{item.shortcut}</span> : null}
                      </button>
                    ),
                  )}
                </div>
              ) : null}
            </div>
          ))}
        </nav>
        <div className="mws-topbar-right">
          <button
            type="button"
            className="mws-command-btn"
            onClick={() => setPaletteOpen(true)}
            title="Search real tools and run them (Ctrl+K)"
          >
            ⌘K Commands
          </button>
          <span className={`mws-save-state is-${saveState}`}>
            {saveState === 'saving'
              ? 'Saving…'
              : saveState === 'saved' && !dirty
                ? 'Saved'
                : saveState === 'error'
                  ? 'Save failed'
                  : dirty || document.objects.length
                    ? 'Unsaved changes'
                    : 'New scene'}
          </span>
          <button type="button" className="mws-icon-btn" onClick={() => void saveModel()} title="Save (Ctrl+S)" data-tip="Save this model to the selected project (Ctrl+S).">
            <Save size={14} />
          </button>
          <button type="button" className="mws-back-btn" onClick={exitStudio} title="Back to app" data-tip="Close the fullscreen studio and return to the main app.">
            <ArrowLeft size={13} /> Back to app
          </button>
        </div>
      </header>

      {draftAvailable ? (
        <div className="mws-draft-banner">
          <span>A local autosave of an earlier scene exists on this device.</span>
          <button type="button" className="mws-btn" onClick={restoreDraft}>
            Restore draft
          </button>
          <button type="button" className="mws-btn" onClick={dismissDraft}>
            Discard
          </button>
        </div>
      ) : null}

      <div className="mws-workspacebar">
        <div className="mws-workspace-tabs">
          <button
            type="button"
            className={`mws-workspace-tab${workspace === '3d' ? ' is-active' : ''}`}
            onClick={() => setWorkspace('3d')}
          >
            <Box size={13} /> 3D Modeling
          </button>
          <button
            type="button"
            className={`mws-workspace-tab${workspace === '2d' ? ' is-active' : ''}`}
            onClick={() => setWorkspace('2d')}
          >
            <Columns3 size={13} /> 2D CAD
          </button>
          {/* The rest of the Building Studio lives one click away and always
              carries the same project, so this is the single entry point. */}
          {[
            { label: 'Drawings', path: '/drawings' },
            { label: 'BIM', path: '/engineering/bim' },
            { label: 'Quantities', path: '/engineering/quantities' },
            { label: 'Components', path: '/engineering/library' },
            { label: 'Versions', path: '/engineering/revisions' },
          ].map((section) => (
            <button
              key={section.path}
              type="button"
              className="mws-workspace-tab mws-workspace-tab-link"
              onClick={() => openSection(section.path)}
              title={`Open ${section.label} with the same project`}
            >
              {section.label}
            </button>
          ))}
        </div>

        {workspace === '3d' ? (
          <div className="mws-mode-cluster">
            <select
              className="mws-select mws-mode-select"
              value={editMode ? 'edit' : 'object'}
              onChange={(event) => {
                setEditMode(event.target.value === 'edit');
                clearSelection();
              }}
              disabled={!document.activeId}
              aria-label="Interaction mode"
            >
              <option value="object">Object Mode</option>
              <option value="edit">Edit Mode</option>
            </select>
            {editMode ? (
              <div className="mws-segmented">
                <button
                  type="button"
                  className={selectMode === 'vertex' ? 'is-active' : ''}
                  onClick={() => setSelectMode('vertex')}
                  title="Vertex select (1)"
                >
                  1 Vertex
                </button>
                <button
                  type="button"
                  className={selectMode === 'face' ? 'is-active' : ''}
                  onClick={() => setSelectMode('face')}
                  title="Face select (2/3)"
                >
                  3 Face
                </button>
              </div>
            ) : null}
            <div className="mws-segmented">
              <button
                type="button"
                className={gizmo === 'translate' ? 'is-active' : ''}
                onClick={() => setGizmo('translate')}
                title="Move gizmo (G)"
              >
                <Move3D size={13} />
              </button>
              <button
                type="button"
                className={gizmo === 'rotate' ? 'is-active' : ''}
                onClick={() => setGizmo('rotate')}
                title="Rotate gizmo (R)"
              >
                <Rotate3D size={13} />
              </button>
              <button
                type="button"
                className={gizmo === 'scale' ? 'is-active' : ''}
                onClick={() => setGizmo('scale')}
                title="Scale gizmo (S)"
              >
                <Scaling size={13} />
              </button>
            </div>
            <button type="button" className="mws-icon-btn" onClick={undo} disabled={!past.length} title="Undo">
              <Undo2 size={14} />
            </button>
            <button type="button" className="mws-icon-btn" onClick={redo} disabled={!future.length} title="Redo">
              <Redo2 size={14} />
            </button>
          </div>
        ) : (
          <div className="mws-mode-cluster">
            <span className="mws-hint-text">AutoCAD-style drafting · millimetres · command line at the bottom</span>
            <button type="button" className="mws-icon-btn" onClick={undo} disabled={!past.length} title="Undo">
              <Undo2 size={14} />
            </button>
            <button type="button" className="mws-icon-btn" onClick={redo} disabled={!future.length} title="Redo">
              <Redo2 size={14} />
            </button>
          </div>
        )}

        <div className="mws-view-controls">
          <button
            type="button"
            className={`mws-icon-btn${orthographic ? ' is-active' : ''}`}
            onClick={() => setOrthographic((value) => !value)}
            title="Orthographic (O)"
            data-tip="Switch between perspective and true orthographic view (O)."
          >
            <Crosshair size={14} />
          </button>
          <button
            type="button"
            className={`mws-icon-btn${gridVisible ? ' is-active' : ''}`}
            onClick={() => setGridVisible((value) => !value)}
            title="Grid"
            data-tip="Show or hide the ground grid and scale."
          >
            <Grid3x3 size={14} />
          </button>
          <button
            type="button"
            className={`mws-icon-btn${wireframe ? ' is-active' : ''}`}
            onClick={() => setWireframe((value) => !value)}
            title="Wireframe (Z)"
            data-tip="Draw only edges — faster on low-end devices (Z)."
          >
            <Boxes size={14} />
          </button>
          <button
            type="button"
            className={`mws-icon-btn${snapEnabled ? ' is-active' : ''}`}
            onClick={() => setSnapEnabled((value) => !value)}
            title="Snap placement to the grid"
            data-tip="Snap the placement preview to a grid intersection. Turn off for free placement."
          >
            Snap
          </button>
          <select
            className="mws-select mws-snap-select"
            value={snapSize}
            onChange={(event) => setSnapSize(Number(event.target.value))}
            aria-label="Snap step"
            title="Snap step"
          >
            <option value={0.1}>0.10 m</option>
            <option value={0.25}>0.25 m</option>
            <option value={0.5}>0.50 m</option>
            <option value={1}>1.00 m</option>
          </select>
          <button
            type="button"
            className="mws-icon-btn"
            onClick={() => viewportRef.current?.frame()}
            title="Frame all (Home)"
            data-tip="Zoom the camera to fit every part in the scene (Home)."
          >
            <Maximize2 size={14} />
          </button>
          <button
            type="button"
            className={`mws-icon-btn${showLeft ? ' is-active' : ''}`}
            onClick={() => setShowLeft((value) => !value)}
            title="Left panel (T)"
            data-tip="Show or hide the scene, project and add-mesh panel (T)."
          >
            <PanelLeft size={14} />
          </button>
          <button
            type="button"
            className={`mws-icon-btn${showRight ? ' is-active' : ''}`}
            onClick={() => setShowRight((value) => !value)}
            title="Right panel (N)"
            data-tip="Show or hide materials, simulation, compliance and cost panels (N)."
          >
            <PanelRight size={14} />
          </button>
        </div>
      </div>

      <div className="mws-body">
        {showLeft ? (
          <aside className="mws-left">
            <div className="mws-panel-head">Project</div>
            <div className="mws-panel-block">
              <select
                className="mws-select"
                value={projectId}
                onChange={(event) => chooseProject(event.target.value)}
                aria-label="Project"
              >
                <option value="">No project loaded</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.code} — {project.name}
                  </option>
                ))}
              </select>
              <input
                className="mws-input"
                value={document.name}
                onChange={(event) => updateName(event.target.value)}
                aria-label="Model name"
              />
              <div className="mws-row">
                <button type="button" className="mws-btn mws-btn-primary" onClick={() => void saveModel()}>
                  <Save size={12} /> Save
                </button>
                <button type="button" className="mws-btn" onClick={newDocument} title="New empty scene">
                  <Plus size={12} /> New
                </button>
              </div>
            </div>

            <div className="mws-panel-head">
              <span>Models {projectId ? `in project` : '(no project)'}</span>
              <button type="button" className="mws-mini-btn" onClick={() => void refreshModels()} title="Refresh list">
                <RefreshCw size={11} />
              </button>
            </div>
            <div className="mws-model-list">
              {models.length === 0 ? (
                <p className="mws-muted">No saved models yet. Save the current scene to see it here.</p>
              ) : (
                models.map((model) => (
                  <div key={model.id} className={`mws-model-item${model.id === modelId ? ' is-active' : ''}`}>
                    <button type="button" className="mws-model-open" onClick={() => void openModel(model.id)}>
                      <span className="mws-model-name">{model.name}</span>
                      <span className="mws-model-date">{new Date(model.updatedAt).toLocaleString()}</span>
                    </button>
                    <button
                      type="button"
                      className="mws-mini-btn"
                      onClick={() => void deleteModel(model.id)}
                      title="Delete model"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="mws-panel-head">
              <span>Outliner</span>
              <span className="mws-panel-count">{document.objects.length}</span>
            </div>
            <div className="mws-outliner">
              <div className="mws-outliner-tools">
                <Search size={11} />
                <input
                  className="mws-outliner-search"
                  placeholder="Filter objects…"
                  value={outlinerQuery}
                  onChange={(event) => setOutlinerQuery(event.target.value)}
                />
                {outlinerQuery ? (
                  <button type="button" className="mws-mini-btn" onClick={() => setOutlinerQuery('')} title="Clear filter">
                    Clear
                  </button>
                ) : null}
              </div>
              {document.objects.length === 0 ? (
                <p className="mws-muted">Scene is empty.</p>
              ) : outlinerGroups.length === 0 ? (
                <p className="mws-muted">No object matches “{outlinerQuery}”.</p>
              ) : (
                outlinerGroups.map(([collection, objects]) => (
                  <div key={collection} className="mws-outliner-group">
                    <div className="mws-outliner-root">
                      <ChevronDown size={11} /> {collection}
                      <span className="mws-panel-count">{objects.length}</span>
                    </div>
                    {objects.map((object) => (
                      <div
                        key={object.id}
                        className={`mws-outliner-item${object.id === document.activeId ? ' is-active' : ''}${
                          selectedIds.includes(object.id) ? ' is-selected' : ''
                        }${object.locked ? ' is-locked' : ''}`}
                      >
                        <button
                          type="button"
                          className="mws-mini-btn"
                          onClick={() => toggleVisibility(object)}
                          title={object.visible ? 'Hide' : 'Show'}
                        >
                          {object.visible ? <Eye size={11} /> : <EyeOff size={11} />}
                        </button>
                        <button
                          type="button"
                          className="mws-mini-btn"
                          onClick={() => updateObject(object.id, { locked: !object.locked }, object.locked ? 'Object unlocked.' : 'Object locked.')}
                          title={object.locked ? 'Unlock object' : 'Lock object (blocks transform, delete and mesh edits)'}
                        >
                          {object.locked ? <Lock size={10} /> : <Unlock size={10} />}
                        </button>
                        <button
                          type="button"
                          className="mws-outliner-name"
                          onClick={(event) => selectObject(object.id, event.shiftKey)}
                          title="Click to select · Shift+click to add to the selection"
                        >
                          <Box size={11} /> {object.name}
                          {object.role === 'helper' ? <em className="mws-helper-tag">helper</em> : null}
                        </button>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>

            <div className="mws-panel-head">Add mesh</div>
            <div className="mws-add-grid">
              {(['cube', 'plane', 'sphere', 'cylinder', 'cone', 'torus'] as PrimitiveKind[]).map((kind) => (
                <button key={kind} type="button" className="mws-add-btn" onClick={() => addPrimitive(kind)}>
                  <Plus size={10} /> {PRIMITIVE_LABELS[kind]}
                </button>
              ))}
            </div>
          </aside>
        ) : null}

        <main className="mws-center">
          {workspace === '3d' ? (
            <>
              <div className="mws-tool-rail">
                {TOOL_RAIL.map((entry) => {
                  const Icon = entry.icon;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      className={`mws-tool${tool === entry.id ? ' is-active' : ''}`}
                      onClick={() => setToolAndGizmo(entry.id)}
                      title={`${entry.label} (${entry.shortcut})`}
                      data-tip={`${entry.label} (${entry.shortcut}) — ${entry.hint}`}
                    >
                      <Icon size={17} />
                      <span className="mws-tool-key">{entry.shortcut.replace('Ctrl+', '^')}</span>
                    </button>
                  );
                })}
                <div className="mws-tool-divider" />
                <button
                  type="button"
                  className="mws-tool"
                  onClick={() => setOpenMenu('Add')}
                  title="Add mesh (Shift+A)"
                  data-tip="Add a cube, plane, cylinder or other starting mesh (Shift+A)."
                >
                  <Plus size={17} />
                  <span className="mws-tool-key">⇧A</span>
                </button>
              </div>

              <div className="mws-viewport-wrap" onPointerUp={handleViewportPointerUp}>
                <Viewport3D
                  state={viewportState}
                  onReady={(viewport) => {
                    viewportRef.current = viewport;
                  }}
                  onPickObject={handlePickObject}
                  onPickFace={handlePickFace}
                  onPickVertex={handlePickVertex}
                  onTransform={handleTransform}
                  onMeshEdit={handleMeshEdit}
                />

                {document.objects.length === 0 && !models.length ? (
                  <div className="mws-empty">
                    <span className="mws-empty-kicker">Empty scene</span>
                    <h2>Start from zero</h2>
                    <p>
                      Add a primitive or draw a plan in 2D CAD and extrude it. Nothing is loaded until you pick a model
                      from the project list.
                    </p>
                    <div className="mws-empty-actions">
                      <button type="button" className="mws-btn mws-btn-primary" onClick={() => addPrimitive('cube')}>
                        <Box size={13} /> Add cube
                      </button>
                      <button type="button" className="mws-btn" onClick={() => setOpenMenu('Add')}>
                        <Plus size={13} /> Add mesh
                      </button>
                      <button type="button" className="mws-btn" onClick={() => void addTemplate(TEMPLATES[0])}>
                        <Layers size={13} /> Load footing
                      </button>
                      <button type="button" className="mws-btn" onClick={() => setWorkspace('2d')}>
                        <Columns3 size={13} /> Draw in 2D
                      </button>
                    </div>
                    <p className="mws-empty-hint">Tip: Shift+A to add, Tab to edit, E to extrude, Ctrl+R loop cut.</p>
                  </div>
                ) : null}

                {knifePoint ? (
                  <div className="mws-knife-banner">
                    Knife active — click the second point on the surface. <kbd>Esc</kbd> cancels.
                  </div>
                ) : null}

                {placement ? (
                  <div className="mws-place-banner">
                    <span className="mws-place-title">{placement.label}</span>
                    <span className={`mws-place-state${placement.valid ? '' : ' is-blocked'}`}>
                      {placement.valid
                        ? 'Clear of existing geometry'
                        : `${placement.collisions.length} overlap(s) — will move to a free spot`}
                    </span>
                    <label className="mws-place-coord">
                      X
                      <input
                        type="number"
                        step={snapSize}
                        value={Number(placement.numericX.toFixed(3))}
                        onChange={(event) => {
                          const x = Number(event.target.value) || 0;
                          setPlacement((current) => (current ? { ...current, numericX: x, point: v3(x, current.numericY, 0) } : current));
                        }}
                      />
                    </label>
                    <label className="mws-place-coord">
                      Y
                      <input
                        type="number"
                        step={snapSize}
                        value={Number(placement.numericY.toFixed(3))}
                        onChange={(event) => {
                          const y = Number(event.target.value) || 0;
                          setPlacement((current) => (current ? { ...current, numericY: y, point: v3(current.numericX, y, 0) } : current));
                        }}
                      />
                    </label>
                    <button type="button" className="mws-btn" onClick={rotatePlacement} title="Rotate 90° (R)">
                      ↻ 90°{placement.rotationYDeg ? ` · ${placement.rotationYDeg}°` : ''}
                    </button>
                    <button
                      type="button"
                      className="mws-btn mws-btn-primary"
                      onClick={() => confirmPlacement(v3(placement.numericX, placement.numericY, 0))}
                    >
                      Place
                    </button>
                    <button type="button" className="mws-btn" onClick={cancelPlacement}>
                      Cancel
                    </button>
                  </div>
                ) : null}

                <div className="mws-view-labels">
                  <span>{editMode ? 'EDIT MODE' : 'OBJECT MODE'}</span>
                  <span>{orthographic ? 'ORTHO' : 'PERSP'}</span>
                  <span>{selectMode === 'vertex' ? 'VERTEX' : 'FACE'}</span>
                </div>
              </div>
            </>
          ) : (
            <Cad2DWorkspace
              sketch={activeSketch}
              objects={document.objects}
              onChange={setSketch}
              onExtrude={extrudeSketch}
              onProject={projectToSketch}
              onUndo={undo}
              onRedo={redo}
              onStatus={setStatus}
            />
          )}
        </main>

        {showRight && workspace === '3d' ? (
          <aside className="mws-right">
            <div className="mws-panel-head">
              <span>Tool settings</span>
              <span className="mws-panel-badge">{TOOL_RAIL.find((entry) => entry.id === tool)?.label ?? 'Select'}</span>
            </div>
            <div className="mws-panel-block">
              <div className="mws-tool-head">
                <span>{TOOL_RAIL.find((entry) => entry.id === tool)?.label}</span>
                <button
                  type="button"
                  className="mws-btn mws-btn-primary"
                  onClick={runTool}
                  disabled={!editMode}
                  data-tip={editMode ? 'Apply the selected mesh tool to the current selection.' : 'Press Tab or choose Edit Mode first, then select faces.'}
                >
                  Apply
                </button>
              </div>

              {tool === 'extrude' ? (
                <>
                  <Field label="Distance (m)" value={settings.extrude} step={0.1} min={-10} onChange={(value) => setSettings({ ...settings, extrude: value })} />
                  <label className="mws-field">
                    <span>Direction</span>
                    <select
                      className="mws-select"
                      value={settings.extrudeMode}
                      onChange={(event) => setSettings({ ...settings, extrudeMode: event.target.value as Settings['extrudeMode'] })}
                    >
                      <option value="region">Along face normal</option>
                      <option value="normals">Along each normal</option>
                      <option value="individual">Individual faces</option>
                    </select>
                  </label>
                </>
              ) : null}

              {tool === 'inset' ? (
                <Field label="Inset (m)" value={settings.inset} step={0.01} min={0.001} onChange={(value) => setSettings({ ...settings, inset: value })} />
              ) : null}

              {tool === 'bevel' ? (
                <Field label="Bevel width (m)" value={settings.bevel} step={0.005} min={0.001} onChange={(value) => setSettings({ ...settings, bevel: value })} />
              ) : null}

              {tool === 'loopcut' ? (
                <>
                  <Field label="Cuts" value={settings.cuts} step={1} min={1} max={12} onChange={(value) => setSettings({ ...settings, cuts: value })} />
                  <Field label="Slide" value={settings.slide} step={0.05} min={-1} max={1} onChange={(value) => setSettings({ ...settings, slide: value })} />
                  <p className="mws-muted">Select one quad first — the cut follows that face's loop ring automatically.</p>
                </>
              ) : null}

              {tool === 'knife' ? (
                <p className="mws-muted">
                  Click two points on the surface. The cut plane is derived from the points and your view direction — no
                  gizmo fiddling.
                </p>
              ) : null}

              {tool === 'merge' ? (
                <Field label="Merge distance (m)" value={settings.merge} step={0.005} min={0} onChange={(value) => setSettings({ ...settings, merge: value })} />
              ) : null}

              {tool === 'spin' ? (
                <>
                  <Field label="Steps" value={settings.spinSteps} step={1} min={1} max={72} onChange={(value) => setSettings({ ...settings, spinSteps: value })} />
                  <Field label="Angle (°)" value={settings.spinAngle} step={15} min={1} max={360} onChange={(value) => setSettings({ ...settings, spinAngle: value })} />
                  <p className="mws-muted">Revolves the selected faces around the world Z axis.</p>
                </>
              ) : null}

              {tool === 'bridge' ? (
                <p className="mws-muted">Select exactly two faces with the same number of vertices.</p>
              ) : null}

              {!['extrude', 'inset', 'bevel', 'loopcut', 'knife', 'merge', 'spin', 'bridge'].includes(tool) ? (
                <p className="mws-muted">
                  {editMode
                    ? 'Pick faces or vertices in the viewport, choose a tool on the rail, then Apply.'
                    : 'Press Tab to enter Edit Mode, then pick a mesh tool.'}
                </p>
              ) : null}
            </div>

            <Accordion title="How to use this studio" defaultOpen hint="Four steps from an empty scene to a costed model.">
              <ol className="mws-steps">
                <li><strong>Add or load</strong> a mesh/assembly from the left panel, or use the Material library below.</li>
                <li><strong>Select</strong> a part in the viewport, then move / rotate / scale with the gizmo.</li>
                <li><strong>Press Tab</strong> for Edit Mode and pick a tool on the left rail (extrude, bevel, loop cut).</li>
                <li><strong>Check</strong> Simulation, India compliance and Materials &amp; cost, then Save.</li>
              </ol>
              <p className="mws-muted">
                Press F1 for every shortcut. Panels toggle with T (left) and N (right); Home frames the model.
              </p>
            </Accordion>

            <Accordion title="Object" defaultOpen>
              {activeObject ? (
                <>
                  <label className="mws-field">
                    <span>Name</span>
                    <input
                      className="mws-input"
                      value={activeObject.name}
                      onChange={(event) => updateObject(activeObject.id, { name: event.target.value })}
                    />
                  </label>
                  <VectorField
                    label="Location"
                    value={activeObject.position}
                    onChange={(value) => updateObject(activeObject.id, { position: value })}
                  />
                  <VectorField
                    label="Rotation"
                    value={activeObject.rotation}
                    onChange={(value) => updateObject(activeObject.id, { rotation: value })}
                  />
                  <VectorField
                    label="Scale"
                    value={activeObject.scale}
                    onChange={(value) => updateObject(activeObject.id, { scale: value })}
                  />
                  <p className="mws-muted">
                    {activeObject.parametric
                      ? `Source: parametric ${definitionFor(activeObject.parametric.kind).name} (${activeObject.parametric.partKey}) — edit it in Infrastructure & parametric.`
                      : 'Source: editable polygon mesh.'}
                  </p>
                  <div className="mws-row">
                    <button
                      type="button"
                      className={`mws-btn${activeObject.locked ? ' mws-btn-primary' : ''}`}
                      onClick={() =>
                        updateObject(
                          activeObject.id,
                          { locked: !activeObject.locked },
                          activeObject.locked ? 'Object unlocked.' : 'Object locked.',
                        )
                      }
                    >
                      {activeObject.locked ? <Lock size={12} /> : <Unlock size={12} />}
                      {activeObject.locked ? 'Unlock object' : 'Lock object'}
                    </button>
                  </div>
                  {activeObject.locked ? (
                    <p className="mws-asm-warn">
                      This object is locked: transforms, material and geometry changes are blocked until you unlock it.
                    </p>
                  ) : null}
                  <div className="mws-row">
                    <button
                      type="button"
                      className="mws-btn"
                      onClick={() =>
                        updateObject(activeObject.id, {
                          position: v3(0, 0, 0),
                          rotation: v3(0, 0, 0),
                          scale: v3(1, 1, 1),
                        })
                      }
                    >
                      Reset transform
                    </button>
                    <button type="button" className="mws-btn" onClick={removeActiveObject}>
                      <Trash2 size={12} /> Delete
                    </button>
                  </div>
                </>
              ) : (
                <p className="mws-muted">No active object. Click one in the viewport or the outliner.</p>
              )}
            </Accordion>

            <Accordion title="Modifiers" badge={String(activeObject?.modifiers.length ?? 0)} defaultOpen>
              {activeObject ? (
                <>
                  <select
                    className="mws-select"
                    value=""
                    onChange={(event) => {
                      const value = event.target.value;
                      if (value === 'subsurf') addModifier({ id: newId('mod'), type: 'subsurf', levels: 2 });
                      if (value === 'mirror') addModifier({ id: newId('mod'), type: 'mirror', axis: 0, merge: true });
                      if (value === 'bevel') addModifier({ id: newId('mod'), type: 'bevel', amount: settings.bevel });
                      if (value === 'solidify') addModifier({ id: newId('mod'), type: 'solidify', thickness: 0.05 });
                      if (value === 'array') addModifier({ id: newId('mod'), type: 'array', count: 3, offset: v3(1.5, 0, 0) });
                      if (value === 'boolean') {
                        const target = document.objects.find((object) => object.id !== activeObject.id);
                        if (!target) {
                          setStatus('Add a second object to use as the boolean target.');
                          return;
                        }
                        addModifier({
                          id: newId('mod'),
                          type: 'boolean',
                          operation: 'difference',
                          targetId: target.id,
                        });
                      }
                    }}
                  >
                    <option value="">Add modifier…</option>
                    <option value="subsurf">Subdivision Surface</option>
                    <option value="mirror">Mirror</option>
                    <option value="bevel">Bevel</option>
                    <option value="solidify">Solidify (shell)</option>
                    <option value="array">Array</option>
                    <option value="boolean">Boolean</option>
                  </select>

                  {activeObject.modifiers.length === 0 ? (
                    <p className="mws-muted">Live, non-destructive stack. Apply when you are happy with it.</p>
                  ) : (
                    activeObject.modifiers.map((modifier) => (
                      <div key={modifier.id} className="mws-modifier">
                        <div className="mws-modifier-head">
                          <span>
                            {modifier.type === 'subsurf'
                              ? 'Subdivision'
                              : modifier.type === 'boolean'
                                ? 'Boolean'
                                : modifier.type === 'mirror'
                                  ? 'Mirror'
                                  : modifier.type === 'solidify'
                                    ? 'Solidify'
                                    : modifier.type === 'array'
                                      ? 'Array'
                                      : 'Bevel'}
                          </span>
                          <button
                            type="button"
                            className="mws-mini-btn"
                            onClick={() => removeModifier(modifier.id)}
                            title="Remove modifier"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                        {modifier.type === 'subsurf' ? (
                          <div className="mws-row">
                            {[1, 2, 3].map((level) => (
                              <button
                                key={level}
                                type="button"
                                className={`mws-pill${modifier.levels === level ? ' is-active' : ''}`}
                                onClick={() => patchModifier(modifier.id, { levels: level } as Partial<Modifier>)}
                              >
                                L{level}
                              </button>
                            ))}
                          </div>
                        ) : null}
                        {modifier.type === 'mirror' ? (
                          <div className="mws-row">
                            {(['X', 'Y', 'Z'] as const).map((axis, index) => (
                              <button
                                key={axis}
                                type="button"
                                className={`mws-pill${modifier.axis === index ? ' is-active' : ''}`}
                                onClick={() => patchModifier(modifier.id, { axis: index as 0 | 1 | 2 } as Partial<Modifier>)}
                              >
                                {axis}
                              </button>
                            ))}
                            <label className="mws-check-inline">
                              <input
                                type="checkbox"
                                checked={modifier.merge}
                                onChange={(event) => patchModifier(modifier.id, { merge: event.target.checked } as Partial<Modifier>)}
                              />
                              merge
                            </label>
                          </div>
                        ) : null}
                        {modifier.type === 'bevel' ? (
                          <Field
                            label="Width"
                            value={modifier.amount}
                            step={0.005}
                            min={0.001}
                            onChange={(value) => patchModifier(modifier.id, { amount: value } as Partial<Modifier>)}
                          />
                        ) : null}
                        {modifier.type === 'solidify' ? (
                          <Field
                            label="Shell thickness (m)"
                            value={modifier.thickness}
                            step={0.01}
                            min={0.001}
                            onChange={(value) => patchModifier(modifier.id, { thickness: value } as Partial<Modifier>)}
                          />
                        ) : null}
                        {modifier.type === 'array' ? (
                          <>
                            <Field
                              label="Copies"
                              value={modifier.count}
                              step={1}
                              min={1}
                              max={200}
                              onChange={(value) => patchModifier(modifier.id, { count: Math.round(value) } as Partial<Modifier>)}
                            />
                            <VectorField
                              label="Offset"
                              value={modifier.offset}
                              onChange={(value) => patchModifier(modifier.id, { offset: value } as Partial<Modifier>)}
                            />
                          </>
                        ) : null}
                        {modifier.type === 'boolean' ? (
                          <>
                            <label className="mws-field">
                              <span>Operation</span>
                              <select
                                className="mws-select"
                                value={modifier.operation}
                                onChange={(event) =>
                                  patchModifier(modifier.id, { operation: event.target.value as BooleanModifier['operation'] } as Partial<Modifier>)
                                }
                              >
                                <option value="difference">Difference</option>
                                <option value="union">Union</option>
                                <option value="intersection">Intersection</option>
                              </select>
                            </label>
                            <label className="mws-field">
                              <span>Cutter</span>
                              <select
                                className="mws-select"
                                value={modifier.targetId ?? ''}
                                onChange={(event) => patchModifier(modifier.id, { targetId: event.target.value } as Partial<Modifier>)}
                              >
                                <option value="">Select object…</option>
                                {document.objects
                                  .filter((object) => object.id !== activeObject.id)
                                  .map((object) => (
                                    <option key={object.id} value={object.id}>
                                      {object.name}
                                    </option>
                                  ))}
                              </select>
                            </label>
                          </>
                        ) : null}
                      </div>
                    ))
                  )}
                  <button type="button" className="mws-btn" onClick={applyAllModifiers} disabled={!activeObject.modifiers.length}>
                    Apply stack to mesh
                  </button>
                </>
              ) : (
                <p className="mws-muted">Select an object to add modifiers.</p>
              )}
            </Accordion>

            <Accordion title="Automation presets" hint="One-click building operations: round edges, mirror + smooth, or cut a window opening.">
              <div className="mws-actions">
                <button type="button" className="mws-btn" onClick={automateRoundEdges} disabled={!activeObject}>
                  Round all edges
                </button>
                <button type="button" className="mws-btn" onClick={automateMirrorSmooth} disabled={!activeObject}>
                  Mirror X + smooth
                </button>
                <button type="button" className="mws-btn" onClick={automateWindowCut} disabled={!activeObject}>
                  Window cut-out
                </button>
                <button type="button" className="mws-btn" onClick={() => addSubsurf(2)} disabled={!activeObject}>
                  Subdivision L2
                </button>
                <button type="button" className="mws-btn" onClick={opSubdivide} disabled={!editMode}>
                  Subdivide selection
                </button>
                <button type="button" className="mws-btn" onClick={opSmooth} disabled={!editMode}>
                  Smooth vertices
                </button>
              </div>
              <p className="mws-muted">
                Presets stack the exact modifiers you would add by hand, so you can tune or remove them afterwards.
              </p>
            </Accordion>

            <Accordion title="Material" defaultOpen>
              {activeObject ? (
                <>
                  <label className="mws-field">
                    <span>Construction material</span>
                    <select
                      className="mws-select"
                      value={activeObject.materialId ?? ''}
                      onChange={(event) =>
                        updateObject(activeObject.id, {
                          materialId: event.target.value || undefined,
                          color: findMaterial(event.target.value)?.defaultColor ?? activeObject.color,
                        })
                      }
                    >
                      <option value="">— not set —</option>
                      {materialCategories().map((category) => (
                        <optgroup key={category} label={category}>
                          {MATERIALS.filter((material) => material.category === category).map((material) => (
                            <option key={material.id} value={material.id}>
                              {material.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  {activeObject.materialId && findMaterial(activeObject.materialId) ? (
                    <label className="mws-field">
                      <span>Rate (₹ / {findMaterial(activeObject.materialId)!.unit})</span>
                      <input
                        className="mws-input"
                        type="number"
                        min={0}
                        step={0.5}
                        value={materialPrices[findMaterial(activeObject.materialId)!.id] ?? ''}
                        onChange={(event) =>
                          setMaterialPrices((current) => ({
                            ...current,
                            [findMaterial(activeObject.materialId)!.id]: Number(event.target.value) || 0,
                          }))
                        }
                      />
                    </label>
                  ) : (
                    <p className="mws-asm-warn">
                      No catalogue material is assigned, so this part is billed as unavailable — not as concrete.
                    </p>
                  )}
                  <label className="mws-field">
                    <span>Colour</span>
                    <input
                      type="color"
                      className="mws-color"
                      value={activeObject.color}
                      onChange={(event) => updateObject(activeObject.id, { color: event.target.value })}
                    />
                  </label>
                  <div className="mws-swatches">
                    {OBJECT_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        className="mws-swatch"
                        style={{ background: color }}
                        onClick={() => updateObject(activeObject.id, { color })}
                        aria-label={`Use colour ${color}`}
                      />
                    ))}
                  </div>
                  <label className="mws-field">
                    <span>Texture (real finish)</span>
                    <select
                      className="mws-select"
                      value={activeObject.textureId ?? ''}
                      onChange={(event) => {
                        const next = event.target.value || undefined;
                        updateObject(activeObject.id, {
                          textureId: next,
                          textureScale: next ? activeObject.textureScale ?? 1 : undefined,
                          color: next ? textureById(next)?.tint ?? activeObject.color : activeObject.color,
                        });
                      }}
                    >
                      <option value="">— none (flat colour) —</option>
                      {TEXTURES.map((texture) => (
                        <option key={texture.id} value={texture.id}>
                          {texture.name} — {texture.category}
                        </option>
                      ))}
                    </select>
                  </label>
                  {activeObject.textureId ? (
                    <label className="mws-field">
                      <span>Texture scale / repeat</span>
                      <input
                        className="mws-range"
                        type="range"
                        min={0.25}
                        max={8}
                        step={0.25}
                        value={activeObject.textureScale ?? 1}
                        onChange={(event) =>
                          updateObject(activeObject.id, { textureScale: Number(event.target.value) })
                        }
                      />
                      <span className="mws-muted">{(activeObject.textureScale ?? 1).toFixed(2)}×</span>
                    </label>
                  ) : null}
                </>
              ) : (
                <p className="mws-muted">Select an object to change its colour.</p>
              )}
            </Accordion>

            <Accordion
              title="Infrastructure & parametric"
              badge={selectionObjects.some((object) => object.parametric) ? 'editing' : 'create'}
              hint="Road, bridge, tunnel, pipeline, retaining wall and parametric building elements with live take-off."
            >
              <p className="mws-muted">
                Generated objects keep their source parameters. Select any part to reload its parameters here and update
                the whole assembly without losing object identity.
              </p>
              <InfrastructurePanel
                selected={selectionObjects}
                onInsert={(objects, label) => {
                  beginPlacement(objects, label);
                  setOpenMenu(null);
                }}
                onRebuild={rebuildParametric}
                onConvert={convertParametric}
              />
            </Accordion>

            <Accordion
              title="Parametric assemblies"
              badge={String(ASSEMBLIES.length)}
              hint="Small house, multi-storey frame, urban road and drainage line — edit dimensions, materials and see the take-off before inserting."
            >
              <p className="mws-muted">
                Set the dimensions and materials; the take-off is measured from the geometry you are about to insert, using
                the same quantity engine as the bill of materials.
              </p>
              <ParametricAssemblyPanel
                onInsert={(objects, label) => {
                  beginPlacement(objects, label);
                  setOpenMenu(null);
                }}
              />
            </Accordion>

            <Accordion
              title="Building elements"
              hint="Walls with real openings, columns, beams, slabs and footings — measured from the generated geometry."
            >
              <p className="mws-muted">
                Choose an element, set its dimensions, then click the ground to place it. A wall is built as piers,
                sills and headers around its opening, so the hole is missing masonry rather than a hidden cutter.
              </p>
              <BuildingElementsPanel
                onInsert={(objects, label) => {
                  beginPlacement(objects, label);
                  setOpenMenu(null);
                }}
              />
            </Accordion>

            <Accordion title="Material library" badge={String(TEMPLATES.length)} hint="Drop ready footings, rooms, frames, stairs, roads, MEP and waterproofing assemblies.">
              <p className="mws-muted">
                Drop a ready assembly, then edit its parts. Every piece carries a real Indian material and rate.
              </p>
              <div className="mws-template-list">
                {TEMPLATES.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    className="mws-template"
                    onClick={() => addTemplate(template)}
                  >
                    <span className="mws-template-name">{template.name}</span>
                    <span className="mws-template-cat">{template.category}</span>
                    <span className="mws-template-desc">{template.description}</span>
                  </button>
                ))}
              </div>
            </Accordion>

            <Accordion title="Exploded view" hint="Push every part apart to inspect the inside without changing saved positions.">
              <label className="mws-check-inline">
                <input type="checkbox" checked={exploded} onChange={(event) => setExploded(event.target.checked)} />
                Push parts apart to inspect inside
              </label>
              <p className="mws-muted">
                Moves every part away from the assembly centre without changing saved positions. Turn it off to close the
                model again.
              </p>
            </Accordion>

            <Accordion title="Simulation & gravity" hint="Run support, slenderness, bearing and clash checks; failing parts glow red.">
              <button
                type="button"
                className={`mws-btn${physics ? ' mws-btn-primary' : ''}`}
                onClick={() => {
                  setPhysics((value) => !value);
                  setStatus(physics ? 'Simulation stopped.' : 'Gravity check on — failing parts glow red.');
                }}
              >
                <Activity size={13} /> {physics ? 'Stop simulation' : 'Run gravity & support check'}
              </button>
              {physics ? (
                <>
                  <div className="mws-sim-summary">
                    <span>{structure.total} parts</span>
                    <span className={structure.criticalCount ? 'is-critical' : ''}>
                      {structure.criticalCount} critical
                    </span>
                    <span className={structure.warningCount ? 'is-warning' : ''}>
                      {structure.warningCount} warnings
                    </span>
                    <span>{structure.grounded} on ground</span>
                  </div>
                  {structure.issues.length === 0 ? (
                    <p className="mws-muted">No support, slenderness, bearing or clash problems found.</p>
                  ) : (
                    <div className="mws-issue-list">
                      {structure.issues.slice(0, 30).map((issue) => (
                        <button
                          key={issue.id}
                          type="button"
                          className={`mws-issue is-${issue.severity}`}
                          onClick={() => selectObject(issue.objectIds[0] ?? null)}
                        >
                          <span className="mws-issue-title">{issue.title}</span>
                          <span className="mws-issue-detail">{issue.detail}</span>
                          <span className="mws-issue-fix">Fix: {issue.suggestion}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p className="mws-muted">
                  Applies gravity rules to every part: unsupported bodies, slender members, overloaded footing area and
                  clashes are listed here and highlighted in the viewport.
                </p>
              )}
            </Accordion>

            <Accordion title="Model revisions" badge={String(document.revisions?.length ?? 0)} hint="Capture immutable snapshots, compare object-level changes and restore a previous scene.">
              <RevisionsPanel
                revisions={document.revisions ?? []}
                objects={document.objects}
                totals={currentTotals}
                onCapture={captureRevision}
                onRestore={restoreRevision}
                onDelete={deleteRevision}
              />
            </Accordion>

            <Accordion
              title="Coordination review"
              badge={`${Object.values(document.coordination ?? {}).filter((note) => note.status !== 'resolved').length} open`}
              hint="Run a geometry-based intersection and clearance review; record status and notes per object pair."
            >
              <CoordinationPanel
                objects={document.objects}
                sceneKey={String(revision)}
                notes={document.coordination ?? {}}
                onSelect={(ids) => {
                  applySelection(ids);
                  setStatus(`${ids.length} coordinated object(s) selected.`);
                }}
                onNote={updateCoordinationNote}
              />
            </Accordion>

            <Accordion
              title="Engineering intelligence"
              badge={String((document.engineering?.activities.length ?? 0) + (document.engineering?.costs.length ?? 0) + (document.engineering?.inspections.length ?? 0))}
              hint="Design parameters, alignments, terrain/earthwork, 4D activities, 5D costs, quality, assets, drawings, validation and reports."
            >
              <EngineeringIntelligencePanel
                data={document.engineering}
                objects={document.objects}
                onChange={updateEngineering}
              />
            </Accordion>

            <Accordion title="Materials & cost (BOM)" badge={`₹${Math.round(bom.totalCostInr).toLocaleString('en-IN')}`} hint="Quantity, mass, cost and embodied carbon for every part using the selected rates.">
              {bom.lines.length === 0 ? (
                <p className="mws-muted">Add a mesh or assembly to see quantities and cost.</p>
              ) : (
                <>
                  <div className="mws-stats">
                    <span>Total cost</span>
                    <strong>₹{Math.round(bom.totalCostInr).toLocaleString('en-IN')}</strong>
                    <span>Mass</span>
                    <strong>{(bom.totalMassKg / 1000).toFixed(2)} t</strong>
                    <span>Volume</span>
                    <strong>{bom.totalVolumeM3.toFixed(2)} m³</strong>
                    <span>Embodied carbon</span>
                    <strong>{Math.round(bom.totalCarbonKg).toLocaleString('en-IN')} kgCO₂e</strong>
                  </div>
                  <div className="mws-bom">
                    {bom.lines.map((line) => (
                      <div className="mws-bom-row" key={line.objectId}>
                        <span className="mws-bom-name" title={line.materialName}>
                          {line.objectName}
                        </span>
                        <span className="mws-bom-qty" title={line.notes.join(' ') || line.materialName}>
                          {line.measurement === 'unavailable'
                            ? 'unavailable'
                            : `${line.quantity.toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${line.unit}`}
                        </span>
                        <span className="mws-bom-cost">₹{Math.round(line.costInr).toLocaleString('en-IN')}</span>
                      </div>
                    ))}
                  </div>
                  <p className="mws-muted">
                    Rates are Delhi retail defaults (editable above). Quantities use the material's density and unit.
                  </p>
                  {bom.missingMaterialObjects > 0 ? (
                    <p className="mws-asm-warn">
                      {bom.missingMaterialObjects} part(s) have no material and are excluded from cost and mass. Assign a
                      material instead of accepting a substitute rate.
                    </p>
                  ) : null}
                  {bom.helperObjects > 0 ? (
                    <p className="mws-muted">
                      {bom.helperObjects} helper object(s) (boolean cutters/guides) are excluded from the bill.
                    </p>
                  ) : null}
                </>
              )}
            </Accordion>

            <Accordion
              title="India compliance (NBC / IS)"
              badge={`${complianceTotals.fail} fail · ${complianceTotals.review} review`}
              hint="Screening checks from NBC 2016 and IS 456 practice limits. Not an approval."
            >
              <p className="mws-muted">
                Early-stage geometric screening only. A licensed structural / fire consultant must verify the final design
                against the latest NBC, IS codes and local Delhi bye-laws.
              </p>
              <button
                type="button"
                className="mws-btn"
                onClick={() =>
                  window.open(
                    projectId ? `/compliance?projectId=${projectId}` : '/compliance',
                    '_blank',
                    'noopener,noreferrer',
                  )
                }
              >
                Open statutory checklist
              </button>
              <div className="mws-check-list">
                {compliance.map((check: ComplianceCheck) => (
                  <button
                    key={check.id}
                    type="button"
                    className={`mws-check is-${check.severity}`}
                    onClick={() => selectObject(check.objectIds[0] ?? null)}
                    title={check.hint}
                  >
                    <span className="mws-check-code">{check.code}</span>
                    <span className="mws-check-title">{check.title}</span>
                    <span className="mws-check-detail">{check.detail}</span>
                    <span className="mws-check-hint">{check.hint}</span>
                  </button>
                ))}
              </div>
            </Accordion>

            <Accordion title="Statistics" hint="Object, vertex, face, volume and surface totals for the current scene.">
              <div className="mws-stats">
                <span>Objects</span>
                <strong>{stats.objects}</strong>
                <span>Vertices</span>
                <strong>{evaluatedStats?.vertices ?? stats.vertices}</strong>
                <span>Faces</span>
                <strong>{evaluatedStats?.faces ?? stats.faces}</strong>
                <span>Volume</span>
                <strong>{evaluatedStats ? `${evaluatedStats.volume.toFixed(3)} m³` : '—'}</strong>
                <span>Surface</span>
                <strong>{evaluatedStats ? `${evaluatedStats.area.toFixed(2)} m²` : '—'}</strong>
                <span>Sketch</span>
                <strong>{stats.sketch} entities</strong>
              </div>
              {evaluatedStats ? (
                <p className="mws-muted">
                  Bounds {evaluatedStats.size.x.toFixed(2)} × {evaluatedStats.size.y.toFixed(2)} ×{' '}
                  {evaluatedStats.size.z.toFixed(2)} m
                </p>
              ) : null}
            </Accordion>

            <Accordion title="2D ↔ 3D" hint="Project the model to a 2D plan or extrude closed sketch profiles into 3D.">
              <div className="mws-actions">
                <button type="button" className="mws-btn" onClick={() => setWorkspace('2d')}>
                  Open 2D CAD
                </button>
                <button
                  type="button"
                  className="mws-btn"
                  onClick={extrudeModels}
                  disabled={!document.sketch.entities.some(isClosedProfile)}
                >
                  Extrude sketch profiles
                </button>
                <button type="button" className="mws-btn" onClick={projectToSketch} disabled={!document.objects.length}>
                  Project 3D → sketch
                </button>
              </div>
              <p className="mws-muted">
                {document.sketch.entities.filter(isClosedProfile).length} closed profile(s) ·{' '}
                {document.sketch.entities.filter((entity) => entity.type === 'line').length} line(s) ready to extrude.
              </p>
            </Accordion>
          </aside>
        ) : null}

        {showRight && workspace === '2d' ? (
          <aside className="mws-right">
            <div className="mws-panel-head">2D CAD</div>
            <div className="mws-panel-block">
              <p className="mws-muted">
                The sketch is stored inside the same model document, so it saves and reopens with the 3D scene.
              </p>
              <div className="mws-actions">
                <button type="button" className="mws-btn mws-btn-primary" onClick={extrudeModels}>
                  Extrude profiles to 3D
                </button>
                <button type="button" className="mws-btn" onClick={projectToSketch}>
                  Project 3D to sketch
                </button>
                <button type="button" className="mws-btn" onClick={() => setWorkspace('3d')}>
                  Back to 3D
                </button>
              </div>
            </div>
            <Accordion title="Sketch entities" defaultOpen>
              <div className="mws-sketch-list">
                {document.sketch.entities.length === 0 ? (
                  <p className="mws-muted">No entities yet.</p>
                ) : (
                  document.sketch.entities.slice(-14).reverse().map((entity) => (
                    <div key={entity.id} className="mws-sketch-item">
                      <span>{entity.type}</span>
                      <span className="mws-muted">
                        {entity.points.length} pts{isClosedProfile(entity) ? ' · closed' : ''}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </Accordion>
            <Accordion title="3D objects" defaultOpen>
              <div className="mws-sketch-list">
                {document.objects.length === 0 ? (
                  <p className="mws-muted">No 3D objects yet.</p>
                ) : (
                  document.objects.map((object) => (
                    <button
                      key={object.id}
                      type="button"
                      className="mws-sketch-item mws-sketch-button"
                      onClick={() => {
                        setWorkspace('3d');
                        selectObject(object.id);
                      }}
                    >
                      <span>{object.name}</span>
                      <span className="mws-muted">{object.mesh.faces.length} faces</span>
                    </button>
                  ))
                )}
              </div>
            </Accordion>
          </aside>
        ) : null}
      </div>

      <footer className="mws-statusbar">
        <div className="mws-status-left">
          <span className="mws-status-tool">{TOOL_RAIL.find((entry) => entry.id === tool)?.label}</span>
          <span>{status}</span>
        </div>
        <div className="mws-status-right">
          {editMode ? (
            <span>
              {selectMode === 'vertex'
                ? `${selectedVertices.length} vert(s) selected`
                : `${selectedFaces.length} face(s) selected`}
            </span>
          ) : (
            <span>
              {selectedIds.length > 1
                ? `${selectedIds.length} objects selected`
                : activeObject
                  ? activeObject.name
                  : 'No active object'}
            </span>
          )}
          <span>{stats.vertices} verts</span>
          <span>{stats.faces} faces</span>
          <span>{orthographic ? 'Ortho' : 'Persp'}</span>
          <button type="button" className="mws-status-link" onClick={() => setShortcutsOpen(true)}>
            Shortcuts (F1)
          </button>
        </div>
      </footer>

      {shortcutsOpen ? (
        <div className="mws-modal-backdrop" onClick={() => setShortcutsOpen(false)}>
          <div className="mws-modal" onClick={(event) => event.stopPropagation()}>
            <div className="mws-modal-head">
              <h2>Keyboard shortcuts</h2>
              <button type="button" className="mws-btn" onClick={() => setShortcutsOpen(false)}>
                Close
              </button>
            </div>
            <div className="mws-shortcut-grid">
              {SHORTCUTS.map((group) => (
                <div key={group.group}>
                  <h3>{group.group}</h3>
                  {group.entries.map(([keys, label]) => (
                    <div key={keys} className="mws-shortcut-row">
                      <kbd>{keys}</kbd>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={paletteCommands} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small controls
// ---------------------------------------------------------------------------

function Accordion({
  title,
  children,
  defaultOpen = false,
  badge,
  hint,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  badge?: string;
  hint?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="mws-section">
      <button
        type="button"
        className="mws-section-head"
        onClick={() => setOpen((value) => !value)}
        data-tip={hint ?? title}
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <span>{title}</span>
        {badge ? <span className="mws-panel-badge">{badge}</span> : null}
      </button>
      {open ? <div className="mws-section-body">{children}</div> : null}
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  step = 0.1,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
}) {
  return (
    <label className="mws-field">
      <span>{label}</span>
      <input
        type="number"
        className="mws-input"
        value={Number.isFinite(value) ? value : 0}
        step={step}
        min={min}
        max={max}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function VectorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Vec3;
  onChange: (value: Vec3) => void;
}) {
  return (
    <div className="mws-vector">
      <span className="mws-vector-label">{label}</span>
      <div className="mws-vector-inputs">
        {(['x', 'y', 'z'] as const).map((axis) => (
          <input
            key={axis}
            type="number"
            step={0.1}
            className="mws-input"
            value={Number.isFinite(value[axis]) ? Number(value[axis].toFixed(3)) : 0}
            onChange={(event) => onChange({ ...value, [axis]: Number(event.target.value) })}
            aria-label={`${label} ${axis.toUpperCase()}`}
          />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function normalizeDocument(input: unknown, fallbackName: string): ModelDocument {
  if (!input || typeof input !== 'object') return emptyDocument(fallbackName);
  const candidate = input as Partial<ModelDocument>;
  const objects = Array.isArray(candidate.objects)
    ? candidate.objects.filter(
        (object): object is SceneObject =>
          Boolean(object) &&
          typeof object === 'object' &&
          Array.isArray((object as SceneObject).mesh?.vertices) &&
          Array.isArray((object as SceneObject).mesh?.faces),
      )
    : [];
  const name = typeof candidate.name === 'string' && candidate.name.trim() ? candidate.name : fallbackName;
  const revisions = Array.isArray(candidate.revisions)
    ? candidate.revisions.filter(
        (revision): revision is ModelRevision =>
          Boolean(revision) && typeof revision.id === 'string' && Array.isArray(revision.objects) && Boolean(revision.totals),
      )
    : undefined;
  const coordination =
    candidate.coordination && typeof candidate.coordination === 'object' ? candidate.coordination : undefined;
  const engineering =
    candidate.engineering && typeof candidate.engineering === 'object'
      ? candidate.engineering
      : undefined;
  return {
    version: 2,
    name,
    projectId: candidate.projectId ?? null,
    objects: objects.map((object) => {
      const candidateSource = object.parametric;
      const parametric =
        candidateSource &&
        typeof candidateSource === 'object' &&
        isValidParametricKind(candidateSource.kind) &&
        typeof candidateSource.assemblyId === 'string' &&
        typeof candidateSource.partKey === 'string' &&
        candidateSource.params &&
        typeof candidateSource.params === 'object'
          ? candidateSource
          : undefined;
      return {
        ...object,
        position: object.position ?? v3(),
        rotation: object.rotation ?? v3(),
        scale: object.scale ?? v3(1, 1, 1),
        color: object.color ?? OBJECT_COLORS[0],
        visible: object.visible !== false,
        modifiers: Array.isArray(object.modifiers) ? object.modifiers : [],
        parametric,
        locked: object.locked === true ? true : undefined,
      };
    }),
    activeId: candidate.activeId ?? null,
    sketch:
      candidate.sketch && Array.isArray(candidate.sketch.entities)
        ? { entities: candidate.sketch.entities, nextNumber: candidate.sketch.nextNumber ?? 1 }
        : { entities: [], nextNumber: 1 },
    revisions,
    coordination,
    engineering,
  };
}


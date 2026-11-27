import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Boxes,
  Check,
  ChevronLeft,
  Download,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  Plus,
  Printer,
  RotateCcw,
  Redo2,
  Save,
  Undo2,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { date, dateTime, number } from '@/lib/format';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  InlineError,
  Select,
  Spinner,
  StatusBadge,
  Tabs,
  Textarea,
} from '@/components/ui/primitives';
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/store/auth';
import {
  DEFAULT_DISCIPLINE_LAYERS,
  UNITS,
  boundsOf,
  defaultLayers,
  distanceToSegment,
  geometryBounds,
  hitTest,
  isAxisAlignedRectangle,
  isInsideWindow,
  crossesWindow,
  jsonClone,
  layerSlug,
  makeObjectId,
  normalizeGeometry,
  objectAreaMm2,
  objectLengthMm,
  perimeter,
  polygonArea,
  polygonIsValid,
  resizeRectangleCorner,
  serializeGeometry,
  type GeometryLayer,
  type GeometryObject,
  type GeometryType,
  type GeometryUnits,
  type LineType,
  type NormalizedGeometry,
  type Point,
} from '../cad/geometry-core';
import { analyzeStructure, statusColor } from '../cad/structural-analysis';
import {
  CAD_TOOLS,
  EDIT_TOOLS,
  alignObjects,
  arrayObjects,
  breakObjects,
  chamferObjects,
  copyObjects,
  createObjectFromPoints,
  deleteObjects,
  extendObjects,
  filletObjects,
  joinObjects,
  mirrorObjects,
  moveObjects,
  offsetObjects,
  refreshDimensions,
  rotateObjects,
  scaleObjectsByBase,
  trimObjects,
  type AlignMode,
  type ArrayMode,
  type CadTool,
  type EditTool,
  type EditResult,
} from '../cad/commands';
import {
  DEFAULT_SNAP_SETTINGS,
  SNAP_LABEL,
  SNAP_MARK,
  bestSnap,
  type SnapSettings,
  type SnapType,
} from '../cad/snapping';
import {
  DEFAULT_POLAR_ANGLES,
  angleDeg,
  parseCoordinateInput,
  type CoordinateInputMode,
} from '../cad/units';
import { createHostedOpening, wallFromObject } from '../cad/architectural-objects';
import { planToScreen, renderCanvas, screenToPlan, type CanvasView } from './canvas-renderer';

type ActiveTool = CadTool | EditTool;

interface DrawingDetail {
  drawing: {
    id: string;
    number: string;
    title: string;
    status: string;
    revision: string;
    scale: string;
    units: string;
    discipline: string;
    project_id: string;
    native_data: unknown;
    building_id?: string | null;
    floor_id?: string | null;
    updated_at?: string;
  };
  versions: {
    id: string;
    revision: string;
    description: string | null;
    approval_status: string;
    created_at: string;
    created_by_name: string | null;
  }[];
  comments: {
    id: string;
    body: string;
    author_name: string | null;
    created_at: string;
    resolved_at: string | null;
    x: number | null;
    y: number | null;
  }[];
  canEdit: boolean;
  canApprove: boolean;
}

interface FloorRecord {
  id: string;
  name: string;
  level: number;
  elevation_m: number | string;
  height_m: number | string;
  building_id: string | null;
}

interface ProjectContext {
  project: { id: string; name: string };
  buildings: { id: string; name: string; floors_count?: number }[];
  floors: FloorRecord[];
  drawings: { id: string; number: string; title: string; floor_id: string | null; building_id: string | null }[];
}

interface FloorDraft {
  id: string | null;
  name: string;
  level: string;
  elevation: string;
  height: string;
}

const EDIT_IDS = new Set<string>(EDIT_TOOLS.map((tool) => tool.id));
const QUICK_TOOLS = new Set<string>(['delete', 'join', 'fillet', 'chamfer', 'array', 'align']);

function isEditTool(tool: ActiveTool): tool is EditTool {
  return EDIT_IDS.has(tool);
}

function toolLabel(tool: ActiveTool): string {
  return [...CAD_TOOLS, ...EDIT_TOOLS].find((entry) => entry.id === tool)?.label ?? 'Select';
}

function toolHint(tool: ActiveTool): string {
  return [...CAD_TOOLS, ...EDIT_TOOLS].find((entry) => entry.id === tool)?.hint ?? '';
}

function formatMm(mm: number, units: GeometryUnits, precision = 0): string {
  return units.format(mm, precision);
}

/** Areas follow the active display unit: ft² for imperial, m² otherwise. */
function formatArea(mm2: number, units: GeometryUnits): string {
  if (units.value === 'ft' || units.value === 'in' || units.value === 'ftin') return `${(mm2 / 92_903.04).toFixed(2)} ft²`;
  return `${(mm2 / 1_000_000).toFixed(2)} m²`;
}

function layerIsHidden(layers: GeometryLayer[], object: GeometryObject): boolean {
  const layer = layers.find((entry) => entry.id === object.layerId);
  return Boolean(layer && !layer.visible);
}

function layerIsLocked(layers: GeometryLayer[], object: GeometryObject): boolean {
  const layer = layers.find((entry) => entry.id === object.layerId);
  return Boolean(layer?.locked);
}

/**
 * Layer that a drawing tool should create into, so rooms never land on the wall
 * layer and structural elements land on structural layers. Falls back to the
 * active layer when no themed layer exists.
 */
function layerForTool(tool: ActiveTool, layers: GeometryLayer[]): GeometryLayer | undefined {
  const wanted: RegExp | null =
    tool === 'room' ? /room|space/i
      : tool === 'door' || tool === 'window' ? /door|window|opening/i
      : tool === 'slab' || tool === 'column' || tool === 'beam' || tool === 'stair' ? /slab|column|beam|stair|structur/i
      : tool === 'text' || tool === 'note' || tool.endsWith('dimension') ? /annot|dimension/i
      : null;
  if (!wanted) return undefined;
  return layers.find((layer) => wanted.test(layer.name) || wanted.test(layer.id));
}

/**
 * Grips that can be dragged to reshape an object. Polygon-based objects expose
 * every vertex; rectangles, circles and ellipses expose their bounding corners
 * so a room stored as x/y/width/height can still be resized by its corners.
 */
function editableGrips(object: GeometryObject): Point[] {
  if (object.points && object.points.length >= 2 && object.type !== 'circle' && object.type !== 'ellipse') {
    return object.points;
  }
  const box = boundsOf(object);
  return [
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y },
    { x: box.x + box.width, y: box.y + box.height },
    { x: box.x, y: box.y + box.height },
  ];
}

/**
 * View that fits a drawing's real extent with padding. Empty drawings open at a
 * comfortable working zoom where a one-foot grid interval is clearly visible.
 */
function fitViewFor(
  bounds: { x: number; y: number; width: number; height: number },
  canvas: HTMLCanvasElement | null,
): { zoom: number; pan: Point } {
  const width = canvas?.clientWidth || 900;
  const height = canvas?.clientHeight || 520;
  if (bounds.width <= 0 || bounds.height <= 0) {
    return { zoom: 0.12, pan: { x: width / 2 - 3000 * 0.12, y: height / 2 - 2000 * 0.12 } };
  }
  const padding = 48;
  const zoom = Math.min(
    Math.max(0.002, (width - padding * 2) / bounds.width),
    Math.max(0.002, (height - padding * 2) / bounds.height),
  );
  return {
    zoom,
    pan: {
      x: width / 2 - (bounds.x + bounds.width / 2) * zoom,
      y: height / 2 - (bounds.y + bounds.height / 2) * zoom,
    },
  };
}

const LINE_TYPES: LineType[] = ['solid', 'dashed', 'dot', 'dash-dot', 'dash-dot-dot', 'center', 'hidden'];

export function DesignStudioPage({ drawingId }: { drawingId: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { has } = useAuth();
  const canEdit = has('drawings.edit');

  const pushToast = (options: { title: string; description?: string; tone?: 'danger' | 'info' }) => {
    if (options.tone === 'danger') toast.error(options.title, options.description);
    else if (options.tone === 'info') toast.info(options.title, options.description);
    else toast.success(options.title, options.description);
  };

  const detail = useQuery({
    queryKey: ['drawing', drawingId],
    queryFn: () => api.get<DrawingDetail>(`drawings/${drawingId}`),
    enabled: Boolean(drawingId),
  });

  const drawing = detail.data?.drawing;

  const [geometry, setGeometry] = useState<NormalizedGeometry>(() => normalizeGeometry(null));
  const [history, setHistory] = useState<{ past: NormalizedGeometry[]; future: NormalizedGeometry[] }>({
    past: [],
    future: [],
  });
  const [selection, setSelection] = useState<string[]>([]);
  const [tool, setTool] = useState<ActiveTool>('select');
  const [activeLayerId, setActiveLayerId] = useState<string>('');
  const [pending, setPending] = useState<Point[]>([]);
  const [staged, setStaged] = useState<Point[]>([]);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [snap, setSnap] = useState<{ point: Point; type: SnapType; label: string; mark: string; objectId?: string } | null>(null);
  const [marquee, setMarquee] = useState<{ a: Point; b: Point; crossing: boolean } | null>(null);
  const [view, setView] = useState<CanvasView>({ zoom: 0.08, pan: { x: 0, y: 0 } });
  const [size, setSize] = useState({ width: 900, height: 600 });
  const [unitsValue, setUnitsValue] = useState<GeometryUnits['value']>('ftin');
  const [gridMm, setGridMm] = useState(304.8);
  const [showGrid, setShowGrid] = useState(true);
  const [ortho, setOrtho] = useState(true);
  const [polar, setPolar] = useState(true);
  const [snapSettings, setSnapSettings] = useState<SnapSettings>(DEFAULT_SNAP_SETTINGS);
  const [coordText, setCoordText] = useState('');
  const [coordMode, setCoordMode] = useState<CoordinateInputMode>('absolute');
  const [textLabel, setTextLabel] = useState('Text');
  const [offsetDistance, setOffsetDistance] = useState(300);
  const [filletRadius, setFilletRadius] = useState(150);
  const [chamferDistance, setChamferDistance] = useState(150);
  const [scaleFactor, setScaleFactor] = useState(2);
  const [arrayMode, setArrayMode] = useState<ArrayMode>('rectangular');
  const [arrayCount, setArrayCount] = useState(3);
  const [arrayDx, setArrayDx] = useState(1200);
  const [arrayDy, setArrayDy] = useState(0);
  const [alignMode, setAlignMode] = useState<AlignMode>('left');
  const [panelTab, setPanelTab] = useState<'properties' | 'layers' | 'floors' | 'structure' | 'revisions' | 'comments'>('properties');
  const [dirty, setDirty] = useState(false);
  const [showSnapSettings, setShowSnapSettings] = useState(false);
  const [showRevisionModal, setShowRevisionModal] = useState(false);
  const [showLayerModal, setShowLayerModal] = useState(false);
  const [floorBuildingId, setFloorBuildingId] = useState<string | null>(null);
  const [floorDraft, setFloorDraft] = useState<FloorDraft | null>(null);
  const [floorToDelete, setFloorToDelete] = useState<FloorRecord | null>(null);
  const [revisionCode, setRevisionCode] = useState('');
  const [revisionNote, setRevisionNote] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [compare, setCompare] = useState<{ versionId: string; revision: string; geometry: NormalizedGeometry } | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [spacePan, setSpacePan] = useState(false);
  const [panMode, setPanMode] = useState(false);

  const geometryRef = useRef(geometry);
  const structuralReport = useMemo(() => analyzeStructure(geometry), [geometry]);
  geometryRef.current = geometry;
  const viewRef = useRef(view);
  viewRef.current = view;
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  const stagedRef = useRef(staged);
  stagedRef.current = staged;
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const loadedRef = useRef<string | null>(null);
  const fittedRef = useRef<string | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ mode: 'none' | 'pan' | 'marquee' | 'grip'; startScreen: Point; startWorld: Point; lastScreen: Point }>({
    mode: 'none',
    startScreen: { x: 0, y: 0 },
    startWorld: { x: 0, y: 0 },
    lastScreen: { x: 0, y: 0 },
  });
  const spaceRef = useRef(false);
  const touchPointsRef = useRef(new Map<number, Point>());
  const pinchRef = useRef<{ distance: number; mid: Point; zoom: number; pan: Point } | null>(null);
  const activeGripRef = useRef<{ objectId: string; index: number; mode: 'points' | 'rect' } | null>(null);
  const dragOriginalRef = useRef<NormalizedGeometry | null>(null);
  const dragFinalRef = useRef<NormalizedGeometry | null>(null);

  const units = UNITS[unitsValue];

  // ---------------------------------------------------------------- floors
  const projectId = drawing?.project_id ?? '';
  const projectContext = useQuery({
    queryKey: ['engineering-project', projectId],
    queryFn: () => api.get<ProjectContext>(`engineering/project/${projectId}`),
    enabled: Boolean(projectId),
  });
  const projectFloors = projectContext.data?.floors ?? [];
  const projectBuildings = projectContext.data?.buildings ?? [];
  const buildingForFloors = floorBuildingId ?? drawing?.building_id ?? projectBuildings[0]?.id ?? null;
  const floors = useMemo(
    () =>
      projectFloors
        .filter((floor) => !buildingForFloors || floor.building_id === buildingForFloors)
        .sort((a, b) => a.level - b.level || Number(a.elevation_m) - Number(b.elevation_m)),
    [buildingForFloors, projectFloors],
  );
  const currentFloor = projectFloors.find((floor) => floor.id === drawing?.floor_id) ?? null;
  const floorBuildingName = projectBuildings.find((building) => building.id === (currentFloor?.building_id ?? buildingForFloors))?.name ?? null;
  const drawingsOnFloor = (floorId: string) =>
    (projectContext.data?.drawings ?? []).filter((entry) => entry.floor_id === floorId);

  const refreshFloorContext = () => {
    queryClient.invalidateQueries({ queryKey: ['engineering-project', projectId] });
    queryClient.invalidateQueries({ queryKey: ['drawing', drawingId] });
  };

  const saveFloorMutation = useMutation({
    mutationFn: async (draft: { id: string | null; name: string; level: number; elevation: number; height: number }) => {
      if (!draft.id && !buildingForFloors) throw new Error('Select a building before adding floors');
      if (draft.id) {
        return api.patch<{ row: FloorRecord }>(`resources/floors/${draft.id}`, {
          name: draft.name,
          level: draft.level,
          elevation_m: draft.elevation,
          height_m: draft.height,
        });
      }
      return api.post<{ row: FloorRecord }>('resources/floors', {
        projectId,
        building_id: buildingForFloors,
        name: draft.name,
        level: draft.level,
        elevation_m: draft.elevation,
        height_m: draft.height,
      });
    },
    onSuccess: (_result, draft) => {
      refreshFloorContext();
      setFloorDraft(null);
      pushToast({ title: draft.id ? 'Floor updated' : 'Floor added', description: draft.name });
    },
    onError: (error) => pushToast({ title: 'Could not save floor', description: errorMessage(error), tone: 'danger' }),
  });

  const duplicateFloorMutation = useMutation({
    mutationFn: (floor: FloorRecord) =>
      api.post<{ floor: FloorRecord; counts: { drawings: number; rooms: number } }>(`engineering/floors/${floor.id}/duplicate`, {}),
    onSuccess: (result) => {
      refreshFloorContext();
      const { drawings, rooms } = result.counts;
      pushToast({
        title: 'Floor duplicated',
        description: `New storey above the top level with ${drawings} drawing${drawings === 1 ? '' : 's'} and ${rooms} room${rooms === 1 ? '' : 's'} copied. Source floor unchanged.`,
      });
    },
    onError: (error) => pushToast({ title: 'Could not duplicate floor', description: errorMessage(error), tone: 'danger' }),
  });

  const deleteFloorMutation = useMutation({
    mutationFn: (floor: FloorRecord) => api.delete<{ deleted: boolean }>(`resources/floors/${floor.id}`),
    onSuccess: () => {
      refreshFloorContext();
      setFloorToDelete(null);
      pushToast({ title: 'Floor deleted' });
    },
    onError: (error) => pushToast({ title: 'Could not delete floor', description: errorMessage(error), tone: 'danger' }),
  });

  const assignFloorMutation = useMutation({
    mutationFn: (floor: FloorRecord) =>
      api.patch<{ ok: boolean }>(`drawings/${drawingId}`, {
        floorId: floor.id,
        buildingId: floor.building_id ?? drawing?.building_id ?? null,
      }),
    onSuccess: (_result, floor) => {
      refreshFloorContext();
      pushToast({ title: 'Drawing floor set', description: floor.name });
    },
    onError: (error) => pushToast({ title: 'Could not set drawing floor', description: errorMessage(error), tone: 'danger' }),
  });

  const openFloorEditor = (floor: FloorRecord | null) => {
    if (floor) {
      setFloorDraft({
        id: floor.id,
        name: floor.name,
        level: String(floor.level),
        elevation: String(Number(floor.elevation_m)),
        height: String(Number(floor.height_m)),
      });
      return;
    }
    const top = floors.reduce<FloorRecord | null>((highest, entry) => (!highest || entry.level > highest.level ? entry : highest), null);
    setFloorDraft({
      id: null,
      name: `Level ${top ? top.level + 1 : 0}`,
      level: String(top ? top.level + 1 : 0),
      elevation: String(top ? Number((Number(top.elevation_m) + Number(top.height_m)).toFixed(3)) : 0),
      height: top ? String(Number(top.height_m)) : '3',
    });
  };

  const submitFloor = () => {
    if (!floorDraft) return;
    const name = floorDraft.name.trim();
    const level = Number(floorDraft.level);
    const elevation = Number(floorDraft.elevation);
    const height = Number(floorDraft.height);
    if (!name) {
      pushToast({ title: 'Floor name is required', tone: 'danger' });
      return;
    }
    if (![level, elevation, height].every(Number.isFinite) || height <= 0) {
      pushToast({ title: 'Enter a valid level, elevation and height', description: 'Height must be greater than zero.', tone: 'danger' });
      return;
    }
    saveFloorMutation.mutate({ id: floorDraft.id, name, level, elevation, height });
  };

  // ---------------------------------------------------------------- load / fit
  useEffect(() => {
    if (!drawing || loadedRef.current === drawing.id) return;
    const normalized = normalizeGeometry(drawing.native_data);
    setGeometry(normalized);
    setSelection([]);
    setPending([]);
    setStaged([]);
    setTool('select');
    setActiveLayerId(normalized.layers[0]?.id ?? '');
    setUnitsValue((normalized.units as GeometryUnits['value']) ?? 'mm');
    setDirty(false);
    setHistory({ past: [], future: [] });
    setCompare(null);
    setNotice(null);
    loadedRef.current = drawing.id;
    fittedRef.current = drawing.id;
    setView(fitViewFor(geometryBounds(normalized), canvasRef.current));
  }, [drawing]);

  const fitToDrawing = useCallback(() => {
    setView(fitViewFor(geometryBounds(geometryRef.current), canvasRef.current));
  }, []);

  useEffect(() => {
    if (fittedRef.current === drawingId || !drawing) return;
    if (!size.width || !size.height) return;
    fittedRef.current = drawingId;
    fitToDrawing();
  }, [drawing, drawingId, fitToDrawing, size.height, size.width]);

  // ---------------------------------------------------------------- resize
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const measure = () => setSize({ width: Math.max(180, canvas.clientWidth), height: Math.max(180, canvas.clientHeight) });
    const observer = new ResizeObserver(() => measure());
    observer.observe(canvas);
    window.addEventListener('resize', measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [detail.isLoading, fullscreen]);

  const dpr = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1);

  // ---------------------------------------------------------------- history
  const commit = useCallback((next: NormalizedGeometry, options: { message?: string; keepSelection?: string[] } = {}) => {
    const current = geometryRef.current;
    setHistory((previous) => ({ past: [...previous.past.slice(-59), current], future: [] }));
    setGeometry(next);
    setDirty(true);
    setNotice(null);
    if (options.keepSelection) setSelection(options.keepSelection);
    if (options.message) pushToast({ title: options.message });
  }, [toast]);

  const undo = useCallback(() => {
    setHistory((previous) => {
      if (!previous.past.length) return previous;
      const target = previous.past[previous.past.length - 1];
      setGeometry(target);
      setDirty(true);
      setNotice(null);
      return { past: previous.past.slice(0, -1), future: [geometryRef.current, ...previous.future].slice(0, 60) };
    });
    setSelection([]);
    setPending([]);
    setStaged([]);
  }, []);

  const redo = useCallback(() => {
    setHistory((previous) => {
      if (!previous.future.length) return previous;
      const target = previous.future[0];
      setGeometry(target);
      setDirty(true);
      return { past: [...previous.past, geometryRef.current].slice(-60), future: previous.future.slice(1) };
    });
    setSelection([]);
    setPending([]);
    setStaged([]);
  }, []);

  const applyEdit = useCallback((result: EditResult) => {
    if (result.warning && !result.objects.length) {
      setNotice(result.warning);
      return;
    }
    const next: NormalizedGeometry = {
      ...geometryRef.current,
      objects: refreshDimensions(result.objects, UNITS[unitsValue]),
    };
    commit(next, {
      message: result.warning ?? (result.created ? `${result.created} object(s) created` : 'Geometry updated'),
      keepSelection: result.selection,
    });
    setPending([]);
    setStaged([]);
  }, [commit, unitsValue]);

  // ---------------------------------------------------------------- mutations
  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = serializeGeometry(geometryRef.current);
      return api.put<{ savedAt: string; objectCount: number }>(`drawings/${drawingId}/geometry`, {
        objects: payload.objects,
        layers: payload.layers,
        units: unitsValue,
      });
    },
    onSuccess: (response) => {
      setDirty(false);
      pushToast({ title: 'Drawing saved', description: `${response.objectCount} objects · ${dateTime(response.savedAt)}` });
      queryClient.invalidateQueries({ queryKey: ['drawing', drawingId] });
    },
    onError: (error) => pushToast({ title: 'Could not save drawing', description: errorMessage(error), tone: 'danger' }),
  });

  const revisionMutation = useMutation({
    mutationFn: async () => api.post<{ versionId: string }>(`drawings/${drawingId}/versions`, {
      revision: revisionCode.trim(),
      description: revisionNote.trim() || null,
    }),
    onSuccess: () => {
      setShowRevisionModal(false);
      setRevisionNote('');
      pushToast({ title: 'Revision issued', description: 'The current geometry was snapshotted as an immutable version.' });
      queryClient.invalidateQueries({ queryKey: ['drawing', drawingId] });
    },
    onError: (error) => pushToast({ title: 'Could not issue revision', description: errorMessage(error), tone: 'danger' }),
  });

  const commentMutation = useMutation({
    mutationFn: async () => api.post(`drawings/${drawingId}/comments`, {
      body: commentBody.trim(),
      x: cursor?.x ?? null,
      y: cursor?.y ?? null,
    }),
    onSuccess: () => {
      setCommentBody('');
      pushToast({ title: 'Comment added' });
      queryClient.invalidateQueries({ queryKey: ['drawing', drawingId] });
    },
    onError: (error) => pushToast({ title: 'Could not add comment', description: errorMessage(error), tone: 'danger' }),
  });

  const loadCompare = useCallback(async (versionId: string, revision: string) => {
    try {
      const response = await api.get<{ current: unknown; comparison: unknown; comparisonRevision: string }>(
        `drawings/${drawingId}/compare?versionId=${versionId}`,
      );
      setCompare({ versionId, revision: response.comparisonRevision ?? revision, geometry: normalizeGeometry(response.comparison) });
      pushToast({ title: `Comparing with revision ${response.comparisonRevision}`, description: 'The older revision is drawn as a grey underlay.' });
    } catch (error) {
      pushToast({ title: 'Could not load comparison', description: errorMessage(error), tone: 'danger' });
    }
  }, [drawingId, toast]);

  // ---------------------------------------------------------------- geometry helpers
  const activeLayer = useMemo(() => {
    return geometry.layers.find((layer) => layer.id === activeLayerId) ?? geometry.layers[0] ?? null;
  }, [activeLayerId, geometry.layers]);

  const selectedObjects = useMemo(
    () => geometry.objects.filter((object) => selection.includes(object.id)),
    [geometry.objects, selection],
  );

  const singleSelected = selectedObjects.length === 1 ? selectedObjects[0] : null;

  const updateObject = useCallback((id: string, patch: Partial<GeometryObject>) => {
    const next: NormalizedGeometry = {
      ...geometryRef.current,
      objects: geometryRef.current.objects.map((object) => (object.id === id ? { ...object, ...patch, updatedAt: new Date().toISOString() } : object)),
    };
    commit(refreshDimensionsSafe(next, unitsValue), { keepSelection: selectionRef.current });
  }, [commit, unitsValue]);

  const updateObjectProps = useCallback((id: string, patch: Record<string, unknown>) => {
    const next: NormalizedGeometry = {
      ...geometryRef.current,
      objects: geometryRef.current.objects.map((object) =>
        object.id === id
          ? { ...object, props: { ...(object.props ?? {}), ...patch }, updatedAt: new Date().toISOString() }
          : object,
      ),
    };
    commit(refreshDimensionsSafe(next, unitsValue), { keepSelection: selectionRef.current });
  }, [commit, unitsValue]);

  const updateLayer = useCallback((id: string, patch: Partial<GeometryLayer>) => {
    commit({
      ...geometryRef.current,
      layers: geometryRef.current.layers.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer)),
    });
  }, [commit]);

  const addLayer = useCallback((name: string, discipline: GeometryLayer['discipline'], color: string) => {
    const layer: GeometryLayer = {
      id: `${layerSlug(name)}-${makeObjectId().slice(0, 4)}`,
      name,
      color,
      visible: true,
      locked: false,
      lineWeight: 0.25,
      lineType: 'solid',
      transparency: 0,
      discipline,
      sortOrder: geometryRef.current.layers.length,
      isDefault: false,
    };
    commit({ ...geometryRef.current, layers: [...geometryRef.current.layers, layer] });
    setActiveLayerId(layer.id);
    setShowLayerModal(false);
    pushToast({ title: `Layer “${name}” added` });
  }, [commit, toast]);

  const removeLayer = useCallback((id: string) => {
    const used = geometryRef.current.objects.filter((object) => object.layerId === id).length;
    const fallback = geometryRef.current.layers.find((layer) => layer.id !== id && layer.isDefault) ?? geometryRef.current.layers.find((layer) => layer.id !== id);
    if (!fallback) {
      pushToast({ title: 'A drawing needs at least one layer', tone: 'danger' });
      return;
    }
    const next: NormalizedGeometry = {
      ...geometryRef.current,
      layers: geometryRef.current.layers.filter((layer) => layer.id !== id),
      objects: geometryRef.current.objects.map((object) => (object.layerId === id ? { ...object, layerId: fallback.id } : object)),
    };
    commit(next);
    if (activeLayerId === id) setActiveLayerId(fallback.id);
    pushToast({ title: 'Layer removed', description: used ? `${used} object(s) moved to “${fallback.name}”` : undefined });
  }, [activeLayerId, commit, toast]);

  // ---------------------------------------------------------------- tool actions
  const finishDrawing = useCallback((points: Point[], snapObjects?: (string | undefined)[]) => {
    const currentTool = toolRef.current;
    if (isEditTool(currentTool) || currentTool === 'select') return;
    const activeLayer = geometryRef.current.layers.find((entry) => entry.id === activeLayerId) ?? geometryRef.current.layers[0];
    const layer = layerForTool(currentTool, geometryRef.current.layers) ?? activeLayer;
    if (!layer) return;
    if (layer.locked) {
      setNotice(`Layer “${layer.name}” is locked. Unlock it or pick another layer.`);
      return;
    }
    const object = createObjectFromPoints({
      type: currentTool as GeometryType,
      layer,
      points,
      units: UNITS[unitsValue],
      heightMm: 3000,
      label: (currentTool === 'text' || currentTool === 'note') ? textLabel : currentTool === 'room' ? 'Room' : undefined,
    });
    if (!object) {
      setNotice('That geometry is not valid — check the points and try again.');
      return;
    }
    if ((object.type === 'linear-dimension' || object.type === 'aligned-dimension') && snapObjects?.[0] && snapObjects[1]) {
      const reference = (objectId: string, point: Point) => {
        const target = geometryRef.current.objects.find((entry) => entry.id === objectId);
        if (!target?.points?.length) return null;
        let bestIndex = 0;
        let bestDistance = Infinity;
        target.points.forEach((candidate, index) => {
          const gap = Math.hypot(candidate.x - point.x, candidate.y - point.y);
          if (gap < bestDistance) {
            bestDistance = gap;
            bestIndex = index;
          }
        });
        return bestDistance < 1 ? { objectId, pointIndex: bestIndex } : null;
      };
      const a = reference(snapObjects[0], points[0]);
      const b = reference(snapObjects[1], points[points.length - 1]);
      if (a && b) object.props = { ...(object.props ?? {}), references: [a, b] };
    }
    const next: NormalizedGeometry = { ...geometryRef.current, objects: [...geometryRef.current.objects, object] };
    commit(refreshDimensionsSafe(next, unitsValue), { keepSelection: [object.id], message: `${toolLabel(currentTool)} created` });
    setPending([]);
    setStaged([]);
  }, [activeLayerId, commit, textLabel, unitsValue]);

  const hostOpening = useCallback((point: Point, kind: 'door' | 'window') => {
    const walls = geometryRef.current.objects
      .filter((object) => object.type === 'wall' && !layerIsLocked(geometryRef.current.layers, object) && !layerIsHidden(geometryRef.current.layers, object))
      .map((object) => ({ object, wall: wallFromObject(object) }))
      .filter((entry): entry is { object: GeometryObject; wall: NonNullable<ReturnType<typeof wallFromObject>> } => Boolean(entry.wall));
    if (!walls.length) {
      setNotice('There is no wall to host this opening. Draw a wall first.');
      return;
    }
    let best: { object: GeometryObject; wall: NonNullable<ReturnType<typeof wallFromObject>>; distance: number } | null = null;
    for (const entry of walls) {
      const { start, end, thicknessMm } = entry.wall;
      const distance = distanceToSegment(point, start, end);
      if (!best || distance < best.distance) best = { ...entry, distance };
    }
    if (!best || best.distance > best.wall.thicknessMm + 600) {
      setNotice('Click on a wall to host the opening.');
      return;
    }
    const length = Math.hypot(best.wall.end.x - best.wall.start.x, best.wall.end.y - best.wall.start.y) || 1;
    const along = Math.max(
      0,
      Math.min(length, ((point.x - best.wall.start.x) * (best.wall.end.x - best.wall.start.x) + (point.y - best.wall.start.y) * (best.wall.end.y - best.wall.start.y)) / length),
    );
    const layer = geometryRef.current.layers.find((entry) => entry.id === best!.object.layerId) ?? activeLayer;
    if (!layer) return;
    const { object } = createHostedOpening(best.wall, kind, along, {
      widthMm: kind === 'door' ? 900 : 1500,
      heightMm: kind === 'door' ? 2100 : 1500,
      sillHeightMm: kind === 'door' ? 0 : 900,
    });
    const created: GeometryObject = { ...object, layerId: layer.id, color: layer.color, discipline: layer.discipline, category: 'opening' };
    const next: NormalizedGeometry = { ...geometryRef.current, objects: [...geometryRef.current.objects, created] };
    commit(next, { keepSelection: [created.id], message: `${kind === 'door' ? 'Door' : 'Window'} hosted on wall` });
  }, [activeLayer, commit]);

  const runQuickTool = useCallback((quick: EditTool) => {
    const objects = geometryRef.current.objects;
    const ids = selectionRef.current;
    if (!ids.length) {
      setNotice('Select the objects for this operation first.');
      return;
    }
    const locked = ids.some((id) => {
      const object = objects.find((entry) => entry.id === id);
      return object ? layerIsLocked(geometryRef.current.layers, object) : false;
    });
    if (locked) {
      setNotice('The selection includes objects on a locked layer.');
      return;
    }
    let result: EditResult | null = null;
    if (quick === 'delete') result = deleteObjects(objects, ids);
    if (quick === 'join') result = joinObjects(objects, ids);
    if (quick === 'fillet') result = filletObjects(objects, ids, filletRadius);
    if (quick === 'chamfer') result = chamferObjects(objects, ids, chamferDistance);
    if (quick === 'array') {
      const bounds = ids.map((id) => objects.find((entry) => entry.id === id)).filter(Boolean).map((object) => boundsOf(object as GeometryObject));
      const centre = bounds.length
        ? {
            x: bounds.reduce((total, box) => total + box.cx, 0) / bounds.length,
            y: bounds.reduce((total, box) => total + box.cy, 0) / bounds.length,
          }
        : undefined;
      result = arrayObjects(objects, ids, { mode: arrayMode, count: arrayCount, dx: arrayDx, dy: arrayDy, angle: 360, centre });
    }
    if (quick === 'align') {
      const target = cursor ?? { x: 0, y: 0 };
      result = alignObjects(objects, ids, alignMode, target);
    }
    if (result) applyEdit(result);
  }, [alignMode, applyEdit, arrayCount, arrayDx, arrayDy, arrayMode, chamferDistance, cursor, filletRadius]);

  const selectTool = useCallback((next: ActiveTool) => {
    setPending([]);
    setStaged([]);
    setSnap(null);
    setTool(next);
    if (isEditTool(next) && QUICK_TOOLS.has(next)) runQuickTool(next);
  }, [runQuickTool]);

  const applyTransformAt = useCallback((point: Point) => {
    const objects = geometryRef.current.objects;
    const ids = selectionRef.current;
    const currentTool = toolRef.current;
    if (!ids.length) {
      setNotice('Select the objects to modify first.');
      return;
    }
    if (ids.some((id) => {
      const object = objects.find((entry) => entry.id === id);
      return object ? layerIsLocked(geometryRef.current.layers, object) : false;
    })) {
      setNotice('The selection includes objects on a locked layer.');
      return;
    }
    if (currentTool === 'scale') {
      if (!stagedRef.current.length) {
        setStaged([point]);
        return;
      }
      applyEdit(scaleObjectsByBase(objects, ids, stagedRef.current[0], scaleFactor));
      return;
    }
    if (currentTool === 'rotate') {
      if (!stagedRef.current.length) {
        setStaged([point]);
        return;
      }
      const base = stagedRef.current[0];
      applyEdit(rotateObjects(objects, ids, base, angleDeg(base, point)));
      return;
    }
    if (currentTool === 'mirror') {
      if (!stagedRef.current.length) {
        setStaged([point]);
        return;
      }
      applyEdit(mirrorObjects(objects, ids, stagedRef.current[0], point));
      return;
    }
    if (currentTool === 'offset') {
      applyEdit(offsetObjects(objects, ids, offsetDistance, point));
      return;
    }
    if (currentTool === 'move' || currentTool === 'copy') {
      if (!stagedRef.current.length) {
        setStaged([point]);
        return;
      }
      const base = stagedRef.current[0];
      const dx = point.x - base.x;
      const dy = point.y - base.y;
      if (!dx && !dy) {
        setNotice('Zero displacement — movement cancelled.');
        return;
      }
      applyEdit(currentTool === 'move' ? moveObjects(objects, ids, dx, dy) : copyObjects(objects, ids, dx, dy));
      return;
    }
    if (currentTool === 'trim') {
      applyEdit(trimObjects(objects, ids, point));
      return;
    }
    if (currentTool === 'extend') {
      applyEdit(extendObjects(objects, ids, point));
      return;
    }
    if (currentTool === 'break') {
      applyEdit(breakObjects(objects, ids, point));
    }
  }, [applyEdit, offsetDistance, scaleFactor]);

  const handleWorldClick = useCallback((rawPoint: Point) => {
    const currentTool = toolRef.current;
    const currentGeometry = geometryRef.current;
    const layer = currentGeometry.layers.find((entry) => entry.id === activeLayerId) ?? currentGeometry.layers[0];

    if (currentTool === 'select') {
      const tolerance = 8 / viewRef.current.zoom;
      const candidates = currentGeometry.objects
        .filter((object) => !layerIsHidden(currentGeometry.layers, object) && !layerIsLocked(currentGeometry.layers, object))
        .filter((object) => hitTest(object, rawPoint, tolerance));
      const hit = candidates[candidates.length - 1];
      if (hit) {
        setSelection((previous) => (previous.includes(hit.id) ? previous.filter((id) => id !== hit.id) : [...previous, hit.id]));
      } else {
        setSelection([]);
      }
      return;
    }

    if (currentTool === 'door' || currentTool === 'window') {
      hostOpening(rawPoint, currentTool);
      return;
    }

    if (isEditTool(currentTool)) {
      applyTransformAt(rawPoint);
      return;
    }

    if (layer?.locked) {
      setNotice(`Layer “${layer.name}” is locked.`);
      return;
    }

    const definition = CAD_TOOLS.find((entry) => entry.id === currentTool);
    const collected = [...pendingRef.current, rawPoint];
    const clickCount = definition?.clickCount;

    if (clickCount && collected.length >= clickCount) {
      finishDrawing(collected, snapRef.current?.objectId ? [snapRef.current.objectId, snapRef.current.objectId] : undefined);
      return;
    }
    setPending(collected);
  }, [activeLayerId, applyTransformAt, finishDrawing, hostOpening]);

  // ---------------------------------------------------------------- snapping
  const resolvePoint = useCallback((world: Point): { point: Point; snap: ReturnType<typeof bestSnap> } => {
    const current = geometryRef.current;
    const zoom = viewRef.current.zoom;
    const context = {
      objects: current.objects,
      layers: current.layers,
      gridMm,
      settings: snapSettings,
      toleranceMm: 12 / Math.max(0.0005, zoom),
      zoom,
      pan: viewRef.current.pan,
    };
    const base = pendingRef.current[pendingRef.current.length - 1] ?? stagedRef.current[0] ?? null;
    let point = world;

    const candidate = bestSnap(world, context);
    if (candidate) {
      point = candidate.point;
      return { point, snap: candidate };
    }

    if (base && ortho) {
      if (Math.abs(world.x - base.x) >= Math.abs(world.y - base.y)) point = { x: world.x, y: base.y };
      else point = { x: base.x, y: world.y };
    }

    if (base && polar) {
      const delta = { x: world.x - base.x, y: world.y - base.y };
      const length = Math.hypot(delta.x, delta.y);
      if (length > 1) {
        const angle = (Math.atan2(delta.y, delta.x) * 180) / Math.PI;
        let bestAngle: number | null = null;
        let bestGap = 4;
        for (const candidateAngle of DEFAULT_POLAR_ANGLES) {
          for (const offset of [0, 180, -180, 360]) {
            const gap = Math.abs(angle - (candidateAngle + offset));
            if (gap < bestGap) {
              bestGap = gap;
              bestAngle = candidateAngle + offset;
            }
          }
        }
        if (bestAngle !== null) {
          const radians = (bestAngle * Math.PI) / 180;
          point = { x: base.x + Math.cos(radians) * length, y: base.y + Math.sin(radians) * length };
        }
      }
    }

    if (snapSettings.grid) {
      point = { x: Math.round(point.x / gridMm) * gridMm, y: Math.round(point.y / gridMm) * gridMm };
    }
    return { point, snap: null };
  }, [gridMm, ortho, polar, snapSettings]);

  const readWorld = useCallback((event: { clientX: number; clientY: number }): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return screenToPlan({ x: event.clientX - rect.left, y: event.clientY - rect.top }, viewRef.current);
  }, []);

  // -------------------------------------------------- viewport: wheel & space pan
  // Native listener with passive:false so the browser allows us to prevent
  // page scrolling while the pointer is over the drawing canvas.
  const wheelRef = useRef<(event: WheelEvent) => void>(() => {});
  wheelRef.current = (event: WheelEvent) => {
    event.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const screen = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    // Responsive exponential zoom. A fixed 12% step per wheel event felt slow
    // on a mouse and far too coarse on a trackpad; scaling with the real delta
    // (and normalising line/page delta modes) keeps the feel consistent.
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    const delta = event.deltaY * unit;
    const factor = Math.min(2.4, Math.max(0.42, Math.exp(-delta * 0.0018)));
    setView((previous) => {
      const zoom = Math.max(0.0015, Math.min(8, previous.zoom * factor));
      const ratio = zoom / previous.zoom;
      return {
        zoom,
        pan: {
          x: screen.x - (screen.x - previous.pan.x) * ratio,
          y: screen.y - (screen.y - previous.pan.y) * ratio,
        },
      };
    });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handler = (event: WheelEvent) => wheelRef.current(event);
    canvas.addEventListener('wheel', handler, { passive: false });
    return () => canvas.removeEventListener('wheel', handler);
  }, [detail.isLoading, fullscreen]);

  useEffect(() => {
    const isTyping = (target: EventTarget | null) => {
      const element = target as HTMLElement | null;
      return Boolean(element && ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName));
    };
    const down = (event: KeyboardEvent) => {
      if (event.code === 'Space' && !isTyping(event.target)) {
        spaceRef.current = true;
        setSpacePan(true);
      }
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        spaceRef.current = false;
        setSpacePan(false);
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const zoomBy = useCallback((factor: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const centre = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
    setView((previous) => {
      const zoom = Math.max(0.0015, Math.min(8, previous.zoom * factor));
      const ratio = zoom / previous.zoom;
      return {
        zoom,
        pan: {
          x: centre.x - (centre.x - previous.pan.x) * ratio,
          y: centre.y - (centre.y - previous.pan.y) * ratio,
        },
      };
    });
  }, []);

  const resetView = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setView({ zoom: 0.08, pan: { x: canvas.clientWidth / 2 - 6000 * 0.08, y: canvas.clientHeight / 2 - 4000 * 0.08 } });
  }, []);

  // ---------------------------------------------------------------- pointer
  const handleCanvasDoubleClick = useCallback((event: React.MouseEvent<HTMLCanvasElement>) => {
    if (pendingRef.current.length >= 2) {
      finishDrawing(pendingRef.current, undefined);
      return;
    }
    if (toolRef.current !== 'select' || selectionRef.current.length !== 1) return;
    const current = geometryRef.current;
    const selectedObject = current.objects.find((object) => object.id === selectionRef.current[0]);
    if (!selectedObject?.points || selectedObject.points.length < 3) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const world = screenToPlan({ x: event.clientX - rect.left, y: event.clientY - rect.top }, viewRef.current);
    const resolved = resolvePoint(world);
    const tolerance = 12 / Math.max(0.0005, viewRef.current.zoom);
    let bestIndex = -1;
    let bestDistance = tolerance;
    for (let index = 0; index < selectedObject.points.length; index += 1) {
      const start = selectedObject.points[index];
      const end = selectedObject.points[(index + 1) % selectedObject.points.length];
      const distance = distanceToSegment(resolved.point, start, end);
      if (distance <= bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    }
    if (bestIndex < 0) return;
    const candidatePoints = [...selectedObject.points];
    candidatePoints.splice(bestIndex + 1, 0, resolved.point);
    if (!polygonIsValid(candidatePoints)) {
      setNotice('That corner would create an invalid or self-crossing shape.');
      return;
    }
    const next: NormalizedGeometry = {
      ...current,
      objects: current.objects.map((object) =>
        object.id === selectedObject.id ? { ...object, points: candidatePoints, updatedAt: new Date().toISOString() } : object,
      ),
    };
    commit(next, { keepSelection: [selectedObject.id], message: 'Corner added' });
  }, [commit, finishDrawing, resolvePoint]);

  const onPointerDown = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.focus();
    const rect = canvas.getBoundingClientRect();
    const screen = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const world = readWorld(event);

    if (event.pointerType === 'touch') {
      touchPointsRef.current.set(event.pointerId, screen);
      if (touchPointsRef.current.size === 2) {
        const [a, b] = [...touchPointsRef.current.values()];
        pinchRef.current = {
          distance: Math.hypot(b.x - a.x, b.y - a.y) || 1,
          mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          zoom: viewRef.current.zoom,
          pan: viewRef.current.pan,
        };
        pointerRef.current = { mode: 'none', startScreen: screen, startWorld: world, lastScreen: screen };
        try { canvas.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
        return;
      }
      try { canvas.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
    }

    if (event.button === 1 || (event.button === 0 && (event.altKey || spaceRef.current || panMode))) {
      pointerRef.current = { mode: 'pan', startScreen: screen, startWorld: world, lastScreen: screen };
      try { canvas.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
      return;
    }
    if (event.button !== 0) return;

    const resolved = resolvePoint(world);
    setSnap(resolved.snap ? { point: resolved.snap.point, type: resolved.snap.type, label: SNAP_LABEL[resolved.snap.type], mark: SNAP_MARK[resolved.snap.type], objectId: resolved.snap.objectId } : null);

    if (toolRef.current === 'select') {
      const tolerance = 8 / viewRef.current.zoom;
      const current = geometryRef.current;

      // Alt-click removes a vertex from a selected polygon when the result stays valid.
      if (selectionRef.current.length === 1 && event.altKey) {
        const selectedObject = current.objects.find((object) => object.id === selectionRef.current[0]);
        if (selectedObject?.points && selectedObject.points.length >= 4) {
          const tolerance = 8 / viewRef.current.zoom;
          let gripIndex = -1;
          let bestDistance = tolerance;
          selectedObject.points.forEach((point, index) => {
            const distance = Math.hypot(point.x - resolved.point.x, point.y - resolved.point.y);
            if (distance <= bestDistance) {
              bestDistance = distance;
              gripIndex = index;
            }
          });
          if (gripIndex >= 0) {
            const candidatePoints = selectedObject.points.filter((_, index) => index !== gripIndex);
            if (polygonIsValid(candidatePoints)) {
              const next: NormalizedGeometry = {
                ...current,
                objects: current.objects.map((object) =>
                  object.id === selectedObject.id ? { ...object, points: candidatePoints, updatedAt: new Date().toISOString() } : object,
                ),
              };
              commit(next, { keepSelection: [selectedObject.id], message: 'Corner removed' });
              return;
            }
            setNotice('That corner cannot be removed without making the shape invalid.');
          }
        }
      }

      // Dragging a vertex/corner of the selected object edits its real geometry.
      if (selectionRef.current.length === 1 && !event.shiftKey) {
        const selectedObject = current.objects.find((object) => object.id === selectionRef.current[0]);
        if (selectedObject) {
          const grips = editableGrips(selectedObject);
          let gripIndex = -1;
          let bestDistance = tolerance;
          grips.forEach((point, index) => {
            const distance = Math.hypot(point.x - resolved.point.x, point.y - resolved.point.y);
            if (distance <= bestDistance) {
              bestDistance = distance;
              gripIndex = index;
            }
          });
          if (gripIndex >= 0) {
            activeGripRef.current = {
              objectId: selectedObject.id,
              index: gripIndex,
              mode: selectedObject.points && selectedObject.points.length >= 2 ? 'points' : 'rect',
            };
            dragOriginalRef.current = current;
            dragFinalRef.current = current;
            pointerRef.current = { mode: 'grip', startScreen: screen, startWorld: resolved.point, lastScreen: screen };
            try { canvas.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
            return;
          }
        }
      }

      const hit = current.objects
        .filter((object) => !layerIsHidden(current.layers, object) && !layerIsLocked(current.layers, object))
        .filter((object) => hitTest(object, resolved.point, tolerance))
        .pop();
      pointerRef.current = { mode: hit ? 'none' : 'marquee', startScreen: screen, startWorld: resolved.point, lastScreen: screen };
      if (!hit) {
        setMarquee({ a: resolved.point, b: resolved.point, crossing: false });
        try { canvas.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
      } else {
        setSelection((previous) => (event.shiftKey ? (previous.includes(hit.id) ? previous.filter((id) => id !== hit.id) : [...previous, hit.id]) : [hit.id]));
      }
      return;
    }

    handleWorldClick(resolved.point);
  }, [handleWorldClick, panMode, readWorld, resolvePoint]);

  const onPointerMove = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const screen = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const pointer = pointerRef.current;

    if (event.pointerType === 'touch') touchPointsRef.current.set(event.pointerId, screen);
    const pinch = pinchRef.current;
    if (event.pointerType === 'touch' && pinch && touchPointsRef.current.size >= 2) {
      const [a, b] = [...touchPointsRef.current.values()];
      const distance = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const zoom = Math.max(0.0015, Math.min(8, pinch.zoom * (distance / pinch.distance)));
      const ratio = zoom / pinch.zoom;
      setView({
        zoom,
        pan: {
          x: mid.x - (pinch.mid.x - pinch.pan.x) * ratio,
          y: mid.y - (pinch.mid.y - pinch.pan.y) * ratio,
        },
      });
      return;
    }

    if (pointer.mode === 'pan') {
      const dx = screen.x - pointer.lastScreen.x;
      const dy = screen.y - pointer.lastScreen.y;
      pointerRef.current = { ...pointer, lastScreen: screen };
      setView((previous) => ({ ...previous, pan: { x: previous.pan.x + dx, y: previous.pan.y + dy } }));
      return;
    }

    const world = readWorld(event);
    const resolved = resolvePoint(world);
    setCursor(resolved.point);
    setSnap(resolved.snap ? { point: resolved.snap.point, type: resolved.snap.type, label: SNAP_LABEL[resolved.snap.type], mark: SNAP_MARK[resolved.snap.type], objectId: resolved.snap.objectId } : null);

    if (pointer.mode === 'grip' && activeGripRef.current) {
      const grip = activeGripRef.current;
      const target = geometryRef.current.objects.find((object) => object.id === grip.objectId);
      if (target) {
        const isPolygon = target.type === 'room' || target.type === 'polygon' || target.type === 'slab';
        if (grip.mode === 'points' && target.points && grip.index < target.points.length) {
          // Four-sided right-angled rooms resize as rectangles: dragging one
          // corner moves its neighbours too, so ordinary editing never turns a
          // rectangular room into a skewed quadrilateral.
          const candidatePoints =
            (target.type === 'room' || target.type === 'slab') && isAxisAlignedRectangle(target.points)
              ? resizeRectangleCorner(target.points, grip.index, resolved.point)
              : target.points.map((point, index) => (index === grip.index ? resolved.point : point));
          if (!isPolygon || polygonIsValid(candidatePoints)) {
            const next: NormalizedGeometry = {
              ...geometryRef.current,
              objects: geometryRef.current.objects.map((object) =>
                object.id === target.id ? { ...object, points: candidatePoints, updatedAt: new Date().toISOString() } : object,
              ),
            };
            dragFinalRef.current = next;
            setGeometry(next);
          } else {
            setNotice('That edit would create an invalid or self-crossing shape.');
          }
        } else if (grip.mode === 'rect') {
          const box = boundsOf(target);
          const opposite = {
            x: grip.index === 0 || grip.index === 3 ? box.x + box.width : box.x,
            y: grip.index < 2 ? box.y + box.height : box.y,
          };
          const x = Math.min(opposite.x, resolved.point.x);
          const y = Math.min(opposite.y, resolved.point.y);
          const width = Math.abs(opposite.x - resolved.point.x);
          const height = Math.abs(opposite.y - resolved.point.y);
          if (width > 50 && height > 50) {
            const next: NormalizedGeometry = {
              ...geometryRef.current,
              objects: geometryRef.current.objects.map((object) =>
                object.id === target.id ? { ...object, x, y, width, height, updatedAt: new Date().toISOString() } : object,
              ),
            };
            dragFinalRef.current = next;
            setGeometry(next);
          }
        }
      }
      return;
    }

    if (pointer.mode === 'marquee') {
      setMarquee({ a: pointer.startWorld, b: resolved.point, crossing: screen.x < pointer.startScreen.x });
    }
  }, [readWorld, resolvePoint]);

  const onPointerUp = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    try { if (canvas?.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId); } catch { /* pointer already released */ }
    if (event.pointerType === 'touch') {
      touchPointsRef.current.delete(event.pointerId);
      if (touchPointsRef.current.size < 2) pinchRef.current = null;
    }
    const pointer = pointerRef.current;
    pointerRef.current = { ...pointer, mode: 'none' };
    if (pointer.mode === 'grip' && activeGripRef.current) {
      const original = dragOriginalRef.current;
      const final = dragFinalRef.current;
      if (original && final && JSON.stringify(original) !== JSON.stringify(final)) {
        setHistory((previous) => ({ past: [...previous.past.slice(-59), original], future: [] }));
        setGeometry(final);
        setDirty(true);
        setNotice('Shape edited');
      }
      activeGripRef.current = null;
      dragOriginalRef.current = null;
      dragFinalRef.current = null;
    }

    if (pointer.mode === 'marquee' && marquee) {
      const current = geometryRef.current;
      const crossing = marquee.crossing;
      const ids = current.objects
        .filter((object) => !layerIsHidden(current.layers, object) && !layerIsLocked(current.layers, object))
        .filter((object) => (crossing ? crossesWindow(object, marquee.a, marquee.b) : isInsideWindow(object, marquee.a, marquee.b)))
        .map((object) => object.id);
      if (ids.length) setSelection((previous) => (event.shiftKey ? [...new Set([...previous, ...ids])] : ids));
      setMarquee(null);
      return;
    }
    setMarquee(null);
  }, [marquee]);

  // ---------------------------------------------------------------- preview
  const preview = useMemo(() => {
    const currentTool = tool;
    const objects: GeometryObject[] = [];
    if (currentTool === 'select' || !cursor) return objects;

    if (isEditTool(currentTool) && staged.length && selection.length) {
      const base = staged[0];
      const dx = cursor.x - base.x;
      const dy = cursor.y - base.y;
      const chosen = geometry.objects.filter((object) => selection.includes(object.id));
      if (currentTool === 'move' || currentTool === 'copy') {
        return chosen.map((object) => moveObjectPreview(object, dx, dy));
      }
      if (currentTool === 'mirror') {
        const a = base;
        const b = cursor;
        return chosen.map((object) => mirrorPreview(object, a, b));
      }
      if (currentTool === 'rotate') {
        return chosen.map((object) => rotatePreview(object, base, angleDeg(base, cursor)));
      }
      return objects;
    }

    if (!isEditTool(currentTool) && pending.length && activeLayer) {
      const previewObject = createObjectFromPoints({
        type: currentTool as GeometryType,
        layer: activeLayer,
        points: [...pending, cursor],
        units,
        heightMm: 3000,
        label: (currentTool === 'text' || currentTool === 'note') ? textLabel : currentTool === 'room' ? 'Room' : undefined,
      });
      if (previewObject) objects.push(previewObject);
    }

    if ((currentTool === 'door' || currentTool === 'window') && cursor) {
      const tolerance = 12 / Math.max(0.0005, view.zoom);
      const wall = geometry.objects.find((object) => object.type === 'wall' && hitTest(object, cursor, tolerance));
      if (wall) objects.push({ ...wall, id: 'preview-wall', color: '#52E0A4', opacity: 1, lineType: 'solid' });
    }
    return objects;
  }, [activeLayer, cursor, geometry.objects, pending, selection, staged, textLabel, tool, units, view.zoom]);

  const underlay = useMemo(() => (compare ? compare.geometry.objects : []), [compare]);

  // ---------------------------------------------------------------- draw
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    const draw = () => {
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderCanvas(context, {
        geometry: {
          objects: [
            ...underlay.map((object) => ({ ...object, color: '#697687', opacity: 0.5, lineType: 'dashed' as LineType })),
            ...geometry.objects,
          ],
          layers: geometry.layers,
        },
        view,
        width: size.width,
        height: size.height,
        gridMm,
        showGrid,
        selection: new Set(selection),
        hoverId: snap?.objectId ?? null,
        preview,
        marquee,
        snap: snap ? { point: snap.point, label: snap.label, mark: snap.mark } : null,
        cursor,
        structuralHighlights:
          panelTab === 'structure'
            ? new Map(structuralReport.elements.map((element) => [element.id, statusColor(element.status)]))
            : undefined,
      });
    };
    draw();
  }, [cursor, dpr, geometry, gridMm, marquee, panelTab, preview, selection, showGrid, size.height, size.width, snap, structuralReport, underlay, view]);

  // ---------------------------------------------------------------- keyboard
  const onKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
    const meta = event.ctrlKey || event.metaKey;

    if (meta && event.key.toLowerCase() === 's') {
      event.preventDefault();
      if (canEdit) saveMutation.mutate();
      return;
    }
    if (meta && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if (meta && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      redo();
      return;
    }
    if (event.key === 'Escape') {
      setPending([]);
      setStaged([]);
      setSnap(null);
      setMarquee(null);
      setTool('select');
      setSelection([]);
      return;
    }
    if (event.key === 'Enter') {
      if (pending.length >= 2) finishDrawing(pending, undefined);
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (selection.length) runQuickTool('delete');
      return;
    }
    if (event.key.toLowerCase() === 'g') {
      setSnapSettings((previous) => ({ ...previous, grid: !previous.grid }));
      return;
    }
    if (event.key.toLowerCase() === 'o') {
      setOrtho((previous) => !previous);
      return;
    }
    if (event.key === 'F8') {
      event.preventDefault();
      setOrtho((previous) => !previous);
      return;
    }
    const shortcut = [...CAD_TOOLS, ...EDIT_TOOLS].find((entry) => entry.shortcut === event.key.toUpperCase());
    if (shortcut) selectTool(shortcut.id);
  }, [canEdit, finishDrawing, pending, redo, runQuickTool, saveMutation, selectTool, selection.length, undo]);

  // ---------------------------------------------------------------- numeric input
  const feedCoordinate = useCallback(() => {
    const base = pendingRef.current[pendingRef.current.length - 1] ?? stagedRef.current[0] ?? { x: 0, y: 0 };
    const parsed = parseCoordinateInput(coordText, base, coordMode, units);
    if (!parsed) {
      setNotice('Enter a coordinate such as 1200,900 · @1200,0 · 1200<45');
      return;
    }
    setCoordText('');
    handleWorldClick({ x: parsed.x, y: parsed.y });
  }, [coordMode, coordText, handleWorldClick, units]);

  const toggleFullscreen = useCallback(async () => {
    const shell = (canvasRef.current?.closest('.studio-shell') as HTMLElement | null) ?? shellRef.current;
    if (!shell) return;
    try {
      if (!document.fullscreenElement) {
        await shell.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setFullscreen((previous) => !previous);
    }
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const objectSummary = useMemo(() => {
    const counts = new Map<string, number>();
    geometry.objects.forEach((object) => counts.set(object.type, (counts.get(object.type) ?? 0) + 1));
    return counts;
  }, [geometry.objects]);

  if (detail.isLoading) return <Spinner label="Loading drawing workspace" />;
  if (detail.isError || !drawing) {
    return (
      <EmptyState
        title="Drawing not available"
        description={errorMessage(detail.error)}
        action={<Link to="/design" className="text-[12px] accent-text">Back to the drawing register</Link>}
      />
    );
  }

  const readOnly = !detail.data?.canEdit || !canEdit;

  return (
    <div
      ref={shellRef}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className={`flex flex-col gap-3 outline-none ${fullscreen ? 'h-screen overflow-hidden bg-canvas p-3' : ''}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline/70 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link to="/design" className="flex h-8 w-8 items-center justify-center rounded-lg border border-hairline/80 text-ink-muted transition-colors hover:text-ink" aria-label="Back to drawings">
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="numeric text-[11px] font-semibold tracking-[0.1em] text-ink-faint">{drawing.number}</span>
              <h1 className="truncate text-[15px] font-semibold text-ink">{drawing.title}</h1>
              <StatusBadge status={drawing.status} />
              <button
                type="button"
                onClick={() => setPanelTab('floors')}
                title="Manage floors and set this drawing's floor"
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] transition-colors ${
                  currentFloor
                    ? 'border-hairline-strong/70 text-ink-muted hover:text-ink'
                    : 'border-amber-500/40 text-amber-300 hover:text-amber-200'
                }`}
              >
                <Layers className="h-3 w-3" />
                {currentFloor ? `${floorBuildingName ? `${floorBuildingName} · ` : ''}${currentFloor.name}` : 'No floor assigned'}
              </button>
              <Badge>Rev {drawing.revision}</Badge>
              {dirty ? <Badge tone="warning">Unsaved</Badge> : <Badge tone="positive">Saved</Badge>}
              {compare ? <Badge tone="info">Compare rev {compare.revision}</Badge> : null}
            </div>
            <p className="mt-0.5 text-[11px] text-ink-faint">
              {objectSummary.size ? `${geometry.objects.length} objects · ${geometry.layers.length} layers` : 'Empty drawing'}
              {drawing.updated_at ? ` · saved ${date(drawing.updated_at)}` : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={undo} disabled={!history.past.length} title="Undo (Ctrl+Z)">
            <Undo2 className="h-3.5 w-3.5" /> Undo
          </Button>
          <Button size="sm" variant="ghost" onClick={redo} disabled={!history.future.length} title="Redo (Ctrl+Shift+Z)">
            <Redo2 className="h-3.5 w-3.5" /> Redo
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setShowRevisionModal(true)} disabled={readOnly}>
            <Layers className="h-3.5 w-3.5" /> Revision
          </Button>
          <a
            className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-hairline-strong/70 px-2.5 text-[12px] text-ink-muted transition-colors hover:text-ink"
            href={`/api/drawings/${drawingId}/export.svg`}
            target="_blank"
            rel="noreferrer"
          >
            <Download className="h-3.5 w-3.5" /> SVG
          </a>
          <Button size="sm" variant="ghost" onClick={() => window.print()} title="Print">
            <Printer className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={toggleFullscreen} title="Full screen">
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </Button>
          <Button size="sm" variant="primary" onClick={() => saveMutation.mutate()} disabled={readOnly || saveMutation.isPending}>
            <Save className="h-3.5 w-3.5" /> {saveMutation.isPending ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </header>

      {/* tool ribbon */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-hairline/70 bg-surface-raised/40 px-2 py-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {CAD_TOOLS.map((definition) => (
            <button
              key={definition.id}
              type="button"
              onClick={() => selectTool(definition.id)}
              title={`${definition.hint}${definition.shortcut ? ` (${definition.shortcut})` : ''}`}
              className={`rounded-md px-2 py-1 text-[11.5px] transition-colors ${
                tool === definition.id ? 'accent-soft-bg accent-text' : 'text-ink-muted hover:bg-surface-hover/60 hover:text-ink'
              }`}
            >
              {definition.label}
            </button>
          ))}
        </div>
        <span className="mx-1 h-5 w-px bg-hairline-strong/70" />
        <div className="flex flex-wrap items-center gap-1">
          {EDIT_TOOLS.map((definition) => (
            <button
              key={definition.id}
              type="button"
              onClick={() => selectTool(definition.id)}
              disabled={definition.needsSelection && !selection.length}
              title={`${definition.hint}${definition.needsSelection && !selection.length ? ' — select objects first' : ''}`}
              className={`rounded-md px-2 py-1 text-[11.5px] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                tool === definition.id ? 'accent-soft-bg accent-text' : 'text-ink-muted hover:bg-surface-hover/60 hover:text-ink'
              }`}
            >
              {definition.label}
            </button>
          ))}
        </div>
      </div>

      {notice ? <InlineError message={notice} /> : null}

      <div className={`grid min-h-0 gap-3 ${fullscreen ? 'flex-1' : 'lg:grid-cols-[minmax(0,1fr)_330px]'}`}>
        <div className="flex min-h-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-hairline/70 bg-surface-raised/40 px-2 py-1.5">
            <label className="flex items-center gap-1.5 text-[11px] text-ink-muted">
              <input type="checkbox" checked={snapSettings.grid} onChange={(event) => setSnapSettings({ ...snapSettings, grid: event.target.checked })} /> Grid snap
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-ink-muted">
              <input type="checkbox" checked={ortho} onChange={(event) => setOrtho(event.target.checked)} /> Ortho
              <span className="text-[10px] text-ink-faint">F8</span>
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-ink-muted">
              <input type="checkbox" checked={polar} onChange={(event) => setPolar(event.target.checked)} /> Polar
            </label>
            <button
              type="button"
              onClick={() => setShowSnapSettings((previous) => !previous)}
              className="rounded-md border border-hairline-strong/70 px-2 py-1 text-[11px] text-ink-muted hover:text-ink"
            >
              Object snaps · {Object.entries(snapSettings).filter(([key, value]) => key !== 'grid' && value).length} on
            </button>
            <select
              value={gridMm}
              onChange={(event) => setGridMm(Number(event.target.value))}
              className="h-7 rounded-md border border-hairline-strong/70 bg-surface/60 px-1.5 text-[11px] text-ink"
              aria-label="Grid spacing"
            >
              {[25.4, 76.2, 152.4, 304.8, 609.6, 1524, 3048].map((value) => <option key={value} value={value}>Grid {formatMm(value, units, 1)}</option>)}
            </select>
            <label className="flex items-center gap-1.5 text-[11px] text-ink-muted">
              <input type="checkbox" checked={showGrid} onChange={(event) => setShowGrid(event.target.checked)} /> Grid
            </label>
            <span className="mx-1 h-5 w-px bg-hairline-strong/70" />
            <select
              value={unitsValue}
              onChange={(event) => {
                setUnitsValue(event.target.value as GeometryUnits['value']);
                setDirty(true);
              }}
              className="h-7 rounded-md border border-hairline-strong/70 bg-surface/60 px-1.5 text-[11px] text-ink"
              aria-label="Display units"
            >
              {Object.values(UNITS).map((unit) => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
            </select>
            <span className="text-[10.5px] text-ink-faint">Stored in millimetres</span>
            <span className="mx-1 h-5 w-px bg-hairline-strong/70" />
            <div className="flex items-center gap-1">
              <select
                value={coordMode}
                onChange={(event) => setCoordMode(event.target.value as CoordinateInputMode)}
                className="h-7 rounded-md border border-hairline-strong/70 bg-surface/60 px-1.5 text-[11px] text-ink"
                aria-label="Coordinate input mode"
              >
                <option value="absolute">Absolute x,y</option>
                <option value="relative">Relative @dx,dy</option>
                <option value="polar">Polar @len&lt;angle</option>
                <option value="length-angle">L&lt;len&gt; A&lt;angle&gt;</option>
              </select>
              <Input
                value={coordText}
                onChange={(event) => setCoordText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    feedCoordinate();
                  }
                }}
                placeholder="1200,900"
                className="h-7 w-[130px] text-[11px]"
                aria-label="Coordinate input"
              />
              <Button size="sm" variant="ghost" onClick={feedCoordinate}>Go</Button>
            </div>
            {(tool === 'text' || tool === 'note') ? (
              <Input value={textLabel} onChange={(event) => setTextLabel(event.target.value)} className="h-7 w-[150px] text-[11px]" aria-label="Annotation text" />
            ) : null}
          </div>

          {showSnapSettings ? (
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-hairline/70 bg-surface-raised/40 p-2 sm:grid-cols-4">
              {(Object.keys(snapSettings) as (keyof SnapSettings)[]).map((key) => (
                <label key={key} className="flex items-center gap-1.5 text-[11px] capitalize text-ink-muted">
                  <input
                    type="checkbox"
                    checked={snapSettings[key]}
                    onChange={(event) => setSnapSettings({ ...snapSettings, [key]: event.target.checked })}
                  />
                  {key === 'grid' ? 'Grid' : SNAP_LABEL[key as SnapType] ?? key}
                </label>
              ))}
            </div>
          ) : null}

          {/* contextual options */}
          {(tool === 'offset' || tool === 'fillet' || tool === 'chamfer' || tool === 'scale' || tool === 'array' || tool === 'align') ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-hairline/70 bg-surface-raised/40 px-2 py-1.5 text-[11px] text-ink-muted">
              {tool === 'offset' ? (
                <label className="flex items-center gap-1.5">Distance
                  <Input value={offsetDistance} onChange={(event) => setOffsetDistance(Number(event.target.value) || 0)} className="h-7 w-20 text-[11px]" />
                  mm
                </label>
              ) : null}
              {tool === 'fillet' ? (
                <label className="flex items-center gap-1.5">Radius
                  <Input value={filletRadius} onChange={(event) => setFilletRadius(Number(event.target.value) || 0)} className="h-7 w-20 text-[11px]" />
                  mm
                </label>
              ) : null}
              {tool === 'chamfer' ? (
                <label className="flex items-center gap-1.5">Distance
                  <Input value={chamferDistance} onChange={(event) => setChamferDistance(Number(event.target.value) || 0)} className="h-7 w-20 text-[11px]" />
                  mm
                </label>
              ) : null}
              {tool === 'scale' ? (
                <label className="flex items-center gap-1.5">Factor
                  <Input value={scaleFactor} onChange={(event) => setScaleFactor(Number(event.target.value) || 1)} className="h-7 w-20 text-[11px]" />
                </label>
              ) : null}
              {tool === 'array' ? (
                <>
                  <select value={arrayMode} onChange={(event) => setArrayMode(event.target.value as ArrayMode)} className="h-7 rounded-md border border-hairline-strong/70 bg-surface/60 px-1.5 text-[11px]">
                    <option value="rectangular">Rectangular</option>
                    <option value="polar">Polar</option>
                  </select>
                  <label className="flex items-center gap-1.5">Count
                    <Input value={arrayCount} onChange={(event) => setArrayCount(Number(event.target.value) || 2)} className="h-7 w-16 text-[11px]" />
                  </label>
                  {arrayMode === 'rectangular' ? (
                    <>
                      <label className="flex items-center gap-1.5">dx
                        <Input value={arrayDx} onChange={(event) => setArrayDx(Number(event.target.value) || 0)} className="h-7 w-20 text-[11px]" />
                      </label>
                      <label className="flex items-center gap-1.5">dy
                        <Input value={arrayDy} onChange={(event) => setArrayDy(Number(event.target.value) || 0)} className="h-7 w-20 text-[11px]" />
                      </label>
                    </>
                  ) : <span>Full 360° sweep</span>}
                  <Button size="sm" variant="secondary" onClick={() => runQuickTool('array')}>Apply array</Button>
                </>
              ) : null}
              {tool === 'align' ? (
                <>
                  <select value={alignMode} onChange={(event) => setAlignMode(event.target.value as AlignMode)} className="h-7 rounded-md border border-hairline-strong/70 bg-surface/60 px-1.5 text-[11px]">
                    {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as AlignMode[]).map((mode) => <option key={mode} value={mode}>{mode}</option>)}
                  </select>
                  <Button size="sm" variant="secondary" onClick={() => runQuickTool('align')}>Apply align</Button>
                </>
              ) : null}
            </div>
          ) : null}

          <div className="relative min-h-[380px] flex-1 overflow-hidden rounded-xl border border-hairline/80 bg-[#0d1116]">
            <canvas
              ref={canvasRef}
              tabIndex={0}
              data-view={`${view.zoom.toFixed(4)}:${Math.round(view.pan.x)}:${Math.round(view.pan.y)}`}
              style={{ touchAction: 'none' }}
              className={`block h-full w-full ${spacePan || panMode ? 'cursor-grab' : tool === 'select' ? 'cursor-default' : 'cursor-crosshair'}`}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerLeave={() => {
                setCursor(null);
                setSnap(null);
              }}
              onPointerCancel={onPointerUp}
              onDoubleClick={handleCanvasDoubleClick}
              onContextMenu={(event) => event.preventDefault()}
            />
            <div className="absolute right-2 top-2 flex flex-col gap-1">
              <button
                type="button"
                onClick={() => zoomBy(1.25)}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-black/55 text-white/85 backdrop-blur transition-colors hover:bg-black/75"
                aria-label="Zoom in"
                title="Zoom in"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => zoomBy(1 / 1.25)}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-black/55 text-white/85 backdrop-blur transition-colors hover:bg-black/75"
                aria-label="Zoom out"
                title="Zoom out"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPanMode((previous) => !previous)}
                aria-pressed={panMode}
                className={`flex h-7 w-7 items-center justify-center rounded-md border backdrop-blur transition-colors ${
                  panMode ? 'border-teal/60 bg-teal/25 text-white' : 'border-white/15 bg-black/55 text-white/85 hover:bg-black/75'
                }`}
                aria-label="Pan tool"
                title="Pan — or hold Space / middle mouse button"
              >
                <Move className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={fitToDrawing}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-black/55 text-white/85 backdrop-blur transition-colors hover:bg-black/75"
                aria-label="Fit drawing to screen"
                title="Fit drawing"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={resetView}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-black/55 text-white/85 backdrop-blur transition-colors hover:bg-black/75"
                aria-label="Reset viewport"
                title="Reset view"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-white/5 bg-black/45 px-3 py-1.5 text-[10.5px] text-ink-muted backdrop-blur">
              <span className="flex flex-wrap items-center gap-3">
                <span className="accent-text">{toolLabel(tool)}</span>
                <span className="max-w-[420px] truncate text-ink-faint">{toolHint(tool)}</span>
                {pending.length ? <span className="text-amber">{pending.length} point(s) — Enter to finish, Esc to cancel</span> : null}
                {staged.length ? <span className="text-amber">Base point set — click the destination</span> : null}
              </span>
              <span className="flex flex-wrap items-center gap-3 numeric">
                <span>{cursor ? `${units.format(cursor.x, 1)}, ${units.format(cursor.y, 1)}` : '—'}</span>
                <span className="text-ink-faint">Zoom {Math.round(view.zoom * 100)}%</span>
                <span className="text-ink-faint">Units {unitsValue}</span>
                <span className="text-ink-faint">{selection.length} selected</span>
                {snap ? <span className="text-approve">{snap.mark} {snap.label}</span> : null}
              </span>
            </div>
          </div>
        </div>

        {/* inspector */}
        <aside className={`flex min-h-0 flex-col gap-2 ${fullscreen ? 'hidden' : ''}`}>
          <Tabs
            tabs={[
              { value: 'properties', label: 'Properties' },
              { value: 'layers', label: 'Layers', count: geometry.layers.length },
              { value: 'floors', label: 'Floors', count: floors.length },
              { value: 'structure', label: 'Structure', count: structuralReport.summary.warningCount },
              { value: 'revisions', label: 'Revisions', count: detail.data?.versions.length ?? 0 },
              { value: 'comments', label: 'Notes', count: detail.data?.comments.length ?? 0 },
            ]}
            value={panelTab}
            onChange={setPanelTab}
          />

          <div className="panel flex min-h-0 flex-1 flex-col overflow-y-auto scroll-thin p-3">
            {panelTab === 'properties' ? (
              <div className="flex flex-col gap-3">
                {!singleSelected ? (
                  <div className="text-[11.5px] text-ink-muted">
                    <p className="mb-2">{selectedObjects.length ? `${selectedObjects.length} objects selected` : 'Nothing selected'}</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[...objectSummary.entries()].map(([type, count]) => (
                        <div key={type} className="flex items-center justify-between rounded-md border border-hairline/70 px-2 py-1 text-[11px]">
                          <span className="capitalize text-ink-muted">{type.replace(/-/g, ' ')}</span>
                          <span className="numeric text-ink">{count}</span>
                        </div>
                      ))}
                    </div>
                    {compare ? (
                      <Button size="sm" variant="ghost" className="mt-3" onClick={() => setCompare(null)}>Hide comparison underlay</Button>
                    ) : null}
                    <div className="mt-3 flex flex-col gap-1.5">
                      <Link to={`/engineering/model/${drawingId}`} className="text-[11.5px] accent-text">Open in 3D Models →</Link>
                      <Link to={`/engineering/bim/${drawingId}`} className="text-[11.5px] accent-text">Building model →</Link>
                      <Link to={`/engineering/quantities/${drawingId}`} className="text-[11.5px] accent-text">Engineering quantities →</Link>
                    </div>
                  </div>
                ) : (
                  <ObjectInspector
                    object={singleSelected}
                    layers={geometry.layers}
                    units={units}
                    readOnly={readOnly}
                    onPatch={(patch) => updateObject(singleSelected.id, patch)}
                    onProps={(patch) => updateObjectProps(singleSelected.id, patch)}
                  />
                )}
              </div>
            ) : null}

            {panelTab === 'layers' ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-ink-faint">Drawing layers</p>
                  <Button size="sm" variant="ghost" onClick={() => setShowLayerModal(true)} disabled={readOnly}>+ Layer</Button>
                </div>
                {geometry.layers.map((layer) => (
                  <div key={layer.id} className={`rounded-lg border px-2 py-2 ${layer.id === activeLayer?.id ? 'border-accent/50 bg-accent/5' : 'border-hairline/70'}`}>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={layer.color}
                        onChange={(event) => updateLayer(layer.id, { color: event.target.value })}
                        className="h-6 w-6 cursor-pointer rounded border border-hairline-strong/70 bg-transparent"
                        aria-label={`${layer.name} colour`}
                      />
                      <button type="button" onClick={() => setActiveLayerId(layer.id)} className="min-w-0 flex-1 truncate text-left text-[12px] text-ink">
                        {layer.name}
                      </button>
                      <label className="flex items-center gap-1 text-[10px] text-ink-muted" title="Visible">
                        <input type="checkbox" checked={layer.visible} onChange={(event) => updateLayer(layer.id, { visible: event.target.checked })} />
                      </label>
                      <label className="flex items-center gap-1 text-[10px] text-ink-muted" title="Locked">
                        <input type="checkbox" checked={layer.locked} onChange={(event) => updateLayer(layer.id, { locked: event.target.checked })} />
                      </label>
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      <select
                        value={layer.lineWeight}
                        onChange={(event) => updateLayer(layer.id, { lineWeight: Number(event.target.value) })}
                        className="h-6 rounded border border-hairline-strong/70 bg-surface/60 px-1 text-[10.5px] text-ink-muted"
                        aria-label="Line weight"
                      >
                        {[0.13, 0.18, 0.25, 0.35, 0.5, 0.7, 1].map((weight) => <option key={weight} value={weight}>{weight} mm</option>)}
                      </select>
                      <select
                        value={layer.lineType}
                        onChange={(event) => updateLayer(layer.id, { lineType: event.target.value as LineType })}
                        className="h-6 rounded border border-hairline-strong/70 bg-surface/60 px-1 text-[10.5px] text-ink-muted"
                        aria-label="Line type"
                      >
                        {LINE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                      </select>
                      <div className="col-span-2 flex items-center gap-1.5 text-[10px] text-ink-faint">
                        <span className="truncate">{layer.discipline}</span>
                        <input
                          type="range"
                          min={0}
                          max={0.9}
                          step={0.05}
                          value={layer.transparency}
                          onChange={(event) => updateLayer(layer.id, { transparency: Number(event.target.value) })}
                          className="flex-1"
                          aria-label="Transparency"
                        />
                        <span className="numeric">{Math.round(layer.transparency * 100)}%</span>
                        {!layer.isDefault ? (
                          <button type="button" onClick={() => removeLayer(layer.id)} className="text-danger/80 hover:text-danger">×</button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {panelTab === 'floors' ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-ink-faint">Floor manager</p>
                  <Button size="sm" variant="ghost" onClick={() => openFloorEditor(null)} disabled={readOnly || !buildingForFloors}>
                    + Floor
                  </Button>
                </div>

                {projectBuildings.length > 1 ? (
                  <label className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                    Building
                    <select
                      value={buildingForFloors ?? ''}
                      onChange={(event) => setFloorBuildingId(event.target.value || null)}
                      className="h-7 max-w-[190px] flex-1 rounded border border-hairline-strong/70 bg-surface/60 px-1 text-[11px] text-ink"
                      aria-label="Building for floor manager"
                    >
                      {projectBuildings.map((building) => (
                        <option key={building.id} value={building.id}>{building.name}</option>
                      ))}
                    </select>
                  </label>
                ) : null}

                {projectContext.isLoading ? <p className="text-[11.5px] text-ink-muted">Loading floors…</p> : null}
                {projectContext.isError ? <InlineError message={errorMessage(projectContext.error)} /> : null}
                {!projectContext.isLoading && !buildingForFloors ? (
                  <p className="rounded-md border border-amber-500/30 bg-amber-500/5 px-2 py-1.5 text-[11px] text-amber-200">
                    This project has no building yet. Create a building in the drawing register, then add floors here.
                  </p>
                ) : null}
                {!projectContext.isLoading && buildingForFloors && floors.length === 0 ? (
                  <p className="text-[11.5px] text-ink-muted">No floors in this building yet. Add the ground floor to start.</p>
                ) : null}

                {floors.map((floor) => {
                  const isCurrent = floor.id === drawing.floor_id;
                  const linked = drawingsOnFloor(floor.id);
                  const elevationMm = Number(floor.elevation_m) * 1000;
                  const heightMm = Number(floor.height_m) * 1000;
                  return (
                    <div
                      key={floor.id}
                      className={`rounded-lg border px-2 py-2 ${isCurrent ? 'border-accent/50 bg-accent/5' : 'border-hairline/70'}`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-ink">{floor.name}</span>
                        {isCurrent ? <Badge tone="positive">This drawing</Badge> : <span className="text-[10px] text-ink-faint">Level {floor.level}</span>}
                      </div>
                      <div className="mt-1 grid grid-cols-2 gap-1 text-[10.5px] text-ink-faint">
                        <span>Elevation {Number(floor.elevation_m).toFixed(3)} m</span>
                        <span>Height {Number(floor.height_m).toFixed(2)} m</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-ink-faint">
                        <span className="numeric">{UNITS.ftin.format(elevationMm, 0)}</span> above datum ·{' '}
                        <span className="numeric">{UNITS.ftin.format(heightMm, 0)}</span> storey · {linked.length} drawing{linked.length === 1 ? '' : 's'}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={readOnly || isCurrent || assignFloorMutation.isPending}
                          onClick={() => assignFloorMutation.mutate(floor)}
                          title={isCurrent ? 'This drawing already uses this floor' : 'Set this drawing to this floor'}
                        >
                          {isCurrent ? 'Current' : 'Use'}
                        </Button>
                        <Button size="sm" variant="ghost" disabled={readOnly} onClick={() => openFloorEditor(floor)}>Edit</Button>
                        <Button size="sm" variant="ghost" disabled={readOnly || duplicateFloorMutation.isPending} onClick={() => duplicateFloorMutation.mutate(floor)}>Duplicate</Button>
                        <Button size="sm" variant="ghost" className="ml-auto text-danger" disabled={readOnly} onClick={() => setFloorToDelete(floor)}>Delete</Button>
                      </div>
                    </div>
                  );
                })}

                {currentFloor ? (
                  <p className="mt-1 text-[10.5px] text-ink-faint">
                    Current floor: {currentFloor.name} · {Number(currentFloor.elevation_m).toFixed(3)} m elevation.{' '}
                    Changing the floor only relinks this drawing; saved geometry is not moved or deleted.
                  </p>
                ) : (
                  <p className="mt-1 text-[10.5px] text-amber-300/80">
                    This drawing is not linked to a floor. Choose a floor and press Use.
                  </p>
                )}
              </div>
            ) : null}

                         {panelTab === 'structure' ? (
              <div className="flex flex-col gap-3 text-[11.5px]">
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 text-[11px] text-amber-200">
                  {structuralReport.disclaimer}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-md border border-hairline/70 px-2 py-1.5"><div className="text-ink-faint">Elements</div><div className="numeric text-ink">{structuralReport.summary.elementCount}</div></div>
                  <div className="rounded-md border border-hairline/70 px-2 py-1.5"><div className="text-ink-faint">Warnings</div><div className="numeric text-ink">{structuralReport.summary.warningCount}</div></div>
                  <div className="rounded-md border border-hairline/70 px-2 py-1.5"><div className="text-ink-faint">Critical</div><div className="numeric text-ink">{structuralReport.summary.criticalCount}</div></div>
                  <div className="rounded-md border border-hairline/70 px-2 py-1.5"><div className="text-ink-faint">Review</div><div className="numeric text-ink">{structuralReport.summary.reviewRequiredCount}</div></div>
                </div>
                {structuralReport.globalWarnings.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    <p className="text-[11px] uppercase tracking-[0.12em] text-ink-faint">Global warnings</p>
                    {structuralReport.globalWarnings.map((warning) => (
                      <div key={warning} className="rounded-md border border-red-500/30 bg-red-500/5 px-2 py-1.5 text-red-200">{warning}</div>
                    ))}
                  </div>
                ) : null}
                <div className="flex flex-col gap-2">
                  {structuralReport.elements.map((element) => (
                    <button
                      key={element.id}
                      type="button"
                      onClick={() => setSelection([element.id])}
                      className="rounded-lg border border-hairline/70 p-2 text-left hover:border-accent/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-ink">{element.type} · {element.id.slice(0, 8)}</span>
                        <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ color: statusColor(element.status), borderColor: statusColor(element.status), border: '1px solid' }}>
                          {element.status}
                        </span>
                      </div>
                      <div className="mt-1 text-[10.5px] text-ink-muted">{element.geometry}</div>
                      {element.warnings.map((warning) => <div key={warning} className="mt-1 text-red-300">{warning}</div>)}
                      {element.missing.map((item) => <div key={item} className="mt-1 text-amber-300">Missing: {item}</div>)}
                      {element.connected.length > 0 ? <div className="mt-1 text-[10.5px] text-ink-muted">Connected: {element.connected.join(', ')}</div> : null}
                    </button>
                  ))}
                </div>
                <details className="rounded-lg border border-hairline/70 p-2">
                  <summary className="cursor-pointer text-[11px] text-ink-muted">Assumptions, equations and limitations</summary>
                  <div className="mt-2 flex flex-col gap-2">
                    <div>
                      <p className="text-[10.5px] uppercase tracking-[0.12em] text-ink-faint">Assumptions</p>
                      {structuralReport.assumptions.map((item) => <div key={item} className="text-[11px] text-ink-muted">{item}</div>)}
                    </div>
                    <div>
                      <p className="text-[10.5px] uppercase tracking-[0.12em] text-ink-faint">Equations</p>
                      {structuralReport.equations.map((item) => <div key={item} className="text-[11px] text-ink-muted">{item}</div>)}
                    </div>
                    <div>
                      <p className="text-[10.5px] uppercase tracking-[0.12em] text-ink-faint">Limitations</p>
                      {structuralReport.limitations.map((item) => <div key={item} className="text-[11px] text-ink-muted">{item}</div>)}
                    </div>
                  </div>
                </details>
              </div>
            ) : null}

             {panelTab === 'revisions' ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-ink-faint">Issued versions</p>
                  <Button size="sm" variant="ghost" onClick={() => setShowRevisionModal(true)} disabled={readOnly}>Issue</Button>
                </div>
                <Link to={`/engineering/revisions/${drawingId}`} className="text-[11.5px] accent-text">Model revision history →</Link>
                {(detail.data?.versions ?? []).length ? (
                  (detail.data?.versions ?? []).map((version) => (
                    <div key={version.id} className="rounded-lg border border-hairline/70 px-2 py-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-semibold text-ink">Rev {version.revision}</span>
                        <Badge>{version.approval_status}</Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-ink-muted">{version.description || 'No description'}</p>
                      <p className="mt-0.5 text-[10.5px] text-ink-faint">{version.created_by_name ?? 'System'} · {date(version.created_at)}</p>
                      <button type="button" onClick={() => loadCompare(version.id, version.revision)} className="mt-1 text-[11px] accent-text">
                        Compare with current
                      </button>
                    </div>
                  ))
                ) : (
                  <p className="text-[11.5px] text-ink-muted">No revisions issued yet. Issuing a revision snapshots the current geometry; history is never overwritten.</p>
                )}
              </div>
            ) : null}

            {panelTab === 'comments' ? (
              <div className="flex flex-col gap-2">
                <Textarea
                  rows={3}
                  value={commentBody}
                  onChange={(event) => setCommentBody(event.target.value)}
                  placeholder={cursor ? `Note at ${units.format(cursor.x, 0)}, ${units.format(cursor.y, 0)}` : 'Add a coordination note'}
                />
                <Button size="sm" variant="secondary" disabled={!commentBody.trim() || commentMutation.isPending} onClick={() => commentMutation.mutate()}>
                  Add note
                </Button>
                {(detail.data?.comments ?? []).map((comment) => (
                  <div key={comment.id} className="rounded-lg border border-hairline/70 px-2 py-1.5">
                    <p className="text-[11.5px] text-ink-soft">{comment.body}</p>
                    <p className="mt-1 text-[10.5px] text-ink-faint">
                      {comment.author_name ?? 'Workspace'} · {dateTime(comment.created_at)}
                      {comment.resolved_at ? ' · resolved' : ''}
                      {comment.x !== null && comment.y !== null ? ` · ${units.format(comment.x, 0)}, ${units.format(comment.y ?? 0, 0)}` : ''}
                    </p>
                  </div>
                ))}
                {(detail.data?.comments ?? []).length ? null : <p className="text-[11.5px] text-ink-muted">No notes on this drawing.</p>}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="ghost" onClick={fitToDrawing}>Fit drawing</Button>
            <Button size="sm" variant="ghost" onClick={() => setView((previous) => ({ ...previous, zoom: 0.1, pan: { x: 60, y: 60 } }))}>Reset view</Button>
            <Link to={`/engineering/model/${drawingId}`} className="inline-flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-[12px] text-ink-muted hover:text-ink">
              <Boxes className="h-3.5 w-3.5" /> 3D model
            </Link>
          </div>
        </aside>
      </div>

      {/* revision modal */}
      <Modal open={showRevisionModal} onClose={() => setShowRevisionModal(false)} title="Issue drawing revision">
        <div className="flex flex-col gap-3">
          <p className="text-[12px] text-ink-muted">
            The current geometry is stored as an immutable version. Existing revisions are never overwritten.
          </p>
          <Field label="Revision code" required>
            <Input value={revisionCode} onChange={(event) => setRevisionCode(event.target.value)} placeholder={drawing.revision} />
          </Field>
          <Field label="Description">
            <Textarea rows={3} value={revisionNote} onChange={(event) => setRevisionNote(event.target.value)} placeholder="What changed in this issue?" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowRevisionModal(false)}>Cancel</Button>
            <Button variant="primary" disabled={!revisionCode.trim() || revisionMutation.isPending} onClick={() => revisionMutation.mutate()}>
              {revisionMutation.isPending ? 'Issuing…' : 'Issue revision'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* floor editor */}
      <Modal
        open={Boolean(floorDraft)}
        onClose={() => setFloorDraft(null)}
        title={floorDraft?.id ? 'Edit floor' : 'Add floor'}
        description={floorDraft?.id ? 'Rename this floor or change its level, elevation and storey height.' : 'Floors are stored on the project building and shared with the 3D model.'}
        size="sm"
      >
        {floorDraft ? (
          <div className="flex flex-col gap-3">
            <Field label="Floor name" required>
              <Input
                value={floorDraft.name}
                onChange={(event) => setFloorDraft({ ...floorDraft, name: event.target.value })}
                placeholder="Ground Floor"
                autoFocus
              />
            </Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Level">
                <Input
                  type="number"
                  step={1}
                  value={floorDraft.level}
                  onChange={(event) => setFloorDraft({ ...floorDraft, level: event.target.value })}
                />
              </Field>
              <Field label="Elevation (m)">
                <Input
                  type="number"
                  step={0.001}
                  value={floorDraft.elevation}
                  onChange={(event) => setFloorDraft({ ...floorDraft, elevation: event.target.value })}
                />
              </Field>
              <Field label="Height (m)">
                <Input
                  type="number"
                  step={0.01}
                  value={floorDraft.height}
                  onChange={(event) => setFloorDraft({ ...floorDraft, height: event.target.value })}
                />
              </Field>
            </div>
            <p className="text-[11px] text-ink-faint">
              Elevation{' '}
              <span className="numeric">{UNITS.ftin.format(Number(floorDraft.elevation || 0) * 1000, 0)}</span> · storey height{' '}
              <span className="numeric">{UNITS.ftin.format(Number(floorDraft.height || 0) * 1000, 0)}</span>
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setFloorDraft(null)}>Cancel</Button>
              <Button variant="primary" onClick={submitFloor} disabled={saveFloorMutation.isPending}>
                {saveFloorMutation.isPending ? 'Saving…' : floorDraft.id ? 'Save floor' : 'Add floor'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* floor delete confirmation */}
      <Modal
        open={Boolean(floorToDelete)}
        onClose={() => setFloorToDelete(null)}
        title="Delete floor"
        description="This removes the floor from the building's storey stack."
        size="sm"
      >
        {floorToDelete ? (
          <div className="flex flex-col gap-3">
            <p className="text-[12px] text-ink-soft">
              Delete <span className="font-semibold text-ink">{floorToDelete.name}</span> from{' '}
              {projectBuildings.find((building) => building.id === floorToDelete.building_id)?.name ?? 'this building'}?
            </p>
            {drawingsOnFloor(floorToDelete.id).length ? (
              <div className="rounded-md border border-danger/40 bg-danger/5 px-2 py-1.5 text-[11.5px] text-danger">
                {drawingsOnFloor(floorToDelete.id).length} drawing(s) still use this floor:{' '}
                {drawingsOnFloor(floorToDelete.id).map((entry) => entry.number).join(', ')}. Move them to another floor before deleting.
              </div>
            ) : (
              <p className="text-[11.5px] text-ink-muted">No drawings use this floor. Saved geometry on other floors is unaffected.</p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setFloorToDelete(null)}>Cancel</Button>
              <Button
                variant="danger"
                onClick={() => deleteFloorMutation.mutate(floorToDelete)}
                disabled={drawingsOnFloor(floorToDelete.id).length > 0 || deleteFloorMutation.isPending}
              >
                {deleteFloorMutation.isPending ? 'Deleting…' : 'Delete floor'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <LayerModal open={showLayerModal} onClose={() => setShowLayerModal(false)} onCreate={addLayer} />
    </div>
  );
}

// ---------------------------------------------------------------- helpers

function refreshDimensionsSafe(geometry: NormalizedGeometry, unitsValue: GeometryUnits['value']): NormalizedGeometry {
  return { ...geometry, objects: refreshDimensions(geometry.objects, UNITS[unitsValue]) };
}

function moveObjectPreview(object: GeometryObject, dx: number, dy: number): GeometryObject {
  if (object.points?.length) return { ...object, points: object.points.map((point) => ({ x: point.x + dx, y: point.y + dy })) };
  return { ...object, x: (object.x ?? 0) + dx, y: (object.y ?? 0) + dy };
}

function mirrorPreview(object: GeometryObject, a: Point, b: Point): GeometryObject {
  const reflect = (point: Point): Point => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy || 1;
    const t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / length;
    const projection = { x: a.x + dx * t, y: a.y + dy * t };
    return { x: 2 * projection.x - point.x, y: 2 * projection.y - point.y };
  };
  if (object.points?.length) return { ...object, points: object.points.map(reflect) };
  const box = boundsOf(object);
  const centre = reflect({ x: box.cx, y: box.cy });
  return { ...object, x: centre.x - box.width / 2, y: centre.y - box.height / 2 };
}

function rotatePreview(object: GeometryObject, base: Point, degrees: number): GeometryObject {
  const radians = (degrees * Math.PI) / 180;
  const rotate = (point: Point): Point => {
    const dx = point.x - base.x;
    const dy = point.y - base.y;
    return { x: base.x + dx * Math.cos(radians) - dy * Math.sin(radians), y: base.y + dx * Math.sin(radians) + dy * Math.cos(radians) };
  };
  if (object.points?.length) return { ...object, points: object.points.map(rotate) };
  const box = boundsOf(object);
  const centre = rotate({ x: box.cx, y: box.cy });
  return { ...object, x: centre.x - box.width / 2, y: centre.y - box.height / 2, rotation: (object.rotation ?? 0) + degrees };
}

/**
 * Length entry that accepts any supported unit string (10', 10'-6", 126", 3200 mm)
 * and commits only once the value parses, so partial typing never corrupts geometry.
 */
function LengthInput({
  valueMm,
  units,
  onCommit,
  disabled,
  label,
  allowZero = false,
}: {
  valueMm: number;
  units: GeometryUnits;
  onCommit: (mm: number) => void;
  disabled?: boolean;
  label: string;
  allowZero?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const display = draft ?? units.format(valueMm, 1);

  const commit = () => {
    if (draft === null) return;
    const next = units.parse(draft);
    setDraft(null);
    if (!Number.isFinite(next) || next < 0 || (!allowZero && next === 0)) return;
    if (Math.abs(next - valueMm) < 0.5) return;
    onCommit(next);
  };

  return (
    <Input
      type="text"
      value={display}
      aria-label={label}
      disabled={disabled}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit();
        if (event.key === 'Escape') setDraft(null);
      }}
    />
  );
}

function ObjectInspector({
  object,
  layers,
  units,
  readOnly,
  onPatch,
  onProps,
}: {
  object: GeometryObject;
  layers: GeometryLayer[];
  units: GeometryUnits;
  readOnly: boolean;
  onPatch: (patch: Partial<GeometryObject>) => void;
  onProps: (patch: Record<string, unknown>) => void;
}) {
  const props = object.props ?? {};
  const box = boundsOf(object);
  const area = objectAreaMm2(object);
  const length = objectLengthMm(object);
  const points = object.points ?? [];
  const perim = points.length >= 3 ? perimeter(points) : points.length === 2 ? length * 2 : 2 * (box.width + box.height);
  const closedArea = points.length >= 3 ? polygonArea(points) : box.width * box.height;
  const numberValue = (value: unknown, fallback = 0) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <p className="text-[11px] uppercase tracking-[0.12em] text-ink-faint">Object</p>
        <Badge>{object.type.replace(/-/g, ' ')}</Badge>
      </div>
      <Field label="Label">
        <Input value={object.label ?? ''} onChange={(event) => onPatch({ label: event.target.value })} disabled={readOnly} />
      </Field>
      <Field label="Layer">
        <Select value={object.layerId ?? ''} onChange={(event) => onPatch({ layerId: event.target.value })} disabled={readOnly}>
          {layers.map((layer) => <option key={layer.id} value={layer.id}>{layer.name}</option>)}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Colour">
          <input
            type="color"
            value={object.color ?? '#cfd8e3'}
            onChange={(event) => onPatch({ color: event.target.value })}
            disabled={readOnly}
            className="h-9 w-full cursor-pointer rounded-[9px] border border-hairline-strong/70 bg-transparent"
          />
        </Field>
        <Field label="Line type">
          <Select value={object.lineType ?? 'solid'} onChange={(event) => onPatch({ lineType: event.target.value as LineType })} disabled={readOnly}>
            {LINE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
          </Select>
        </Field>
      </div>

      {object.type === 'wall' ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label={`Thickness (${units.label})`}>
            <LengthInput
              label="Wall thickness"
              valueMm={numberValue(props.thicknessMm, 200)}
              units={units}
              disabled={readOnly}
              onCommit={(mm) => { onProps({ thicknessMm: mm }); onPatch({ strokeWidth: mm }); }}
            />
          </Field>
          <Field label={`Height (${units.label})`}>
            <LengthInput label="Wall height" valueMm={numberValue(props.heightMm, 3000)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ heightMm: mm })} />
          </Field>
          <Field label={`Base elevation (${units.label})`}>
            <LengthInput label="Wall base elevation" valueMm={numberValue(props.baseElevationMm, 0)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ baseElevationMm: mm })} />
          </Field>
          <Field label="Load bearing">
            <Select
              value={props.loadBearing === true ? 'yes' : 'no'}
              onChange={(event) => onProps({ loadBearing: event.target.value === 'yes' })}
              disabled={readOnly}
            >
              <option value="no">No · partition</option>
              <option value="yes">Yes · load bearing</option>
            </Select>
          </Field>
          {points.length === 2 ? (
            <>
              <Field label={`Start X (${units.label})`}>
                <LengthInput
                  label="Wall start X"
                  allowZero
                  valueMm={points[0].x}
                  units={units}
                  disabled={readOnly}
                  onCommit={(mm) => onPatch({ points: [{ x: mm, y: points[0].y }, points[1]] })}
                />
              </Field>
              <Field label={`Start Y (${units.label})`}>
                <LengthInput
                  label="Wall start Y"
                  allowZero
                  valueMm={points[0].y}
                  units={units}
                  disabled={readOnly}
                  onCommit={(mm) => onPatch({ points: [{ x: points[0].x, y: mm }, points[1]] })}
                />
              </Field>
              <Field label={`End X (${units.label})`}>
                <LengthInput
                  label="Wall end X"
                  allowZero
                  valueMm={points[1].x}
                  units={units}
                  disabled={readOnly}
                  onCommit={(mm) => onPatch({ points: [points[0], { x: mm, y: points[1].y }] })}
                />
              </Field>
              <Field label={`End Y (${units.label})`}>
                <LengthInput
                  label="Wall end Y"
                  allowZero
                  valueMm={points[1].y}
                  units={units}
                  disabled={readOnly}
                  onCommit={(mm) => onPatch({ points: [points[0], { x: points[1].x, y: mm }] })}
                />
              </Field>
            </>
          ) : null}
          <Field label="Wall type">
            <Input value={String(props.wallType ?? 'partition')} onChange={(event) => onProps({ wallType: event.target.value })} disabled={readOnly} />
          </Field>
        </div>
      ) : null}

      {object.type === 'door' || object.type === 'window' ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label={`Width (${units.label})`}>
            <LengthInput label="Opening width" valueMm={numberValue(props.widthMm, 900)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ widthMm: mm })} />
          </Field>
          <Field label={`Height (${units.label})`}>
            <LengthInput label="Opening height" valueMm={numberValue(props.heightMm, 2100)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ heightMm: mm })} />
          </Field>
          <Field label={`Sill (${units.label})`}>
            <LengthInput label="Sill height" allowZero valueMm={numberValue(props.sillHeightMm, 0)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ sillHeightMm: mm })} />
          </Field>
          <Field label={`Position along wall (${units.label})`}>
            <LengthInput label="Position along wall" allowZero valueMm={numberValue(props.positionMm, 0)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ positionMm: mm })} />
          </Field>
          <Field label={object.type === 'door' ? 'Door type' : 'Window type'}>
            <Select
              value={String(props[object.type === 'door' ? 'doorType' : 'windowType'] ?? (object.type === 'door' ? 'single' : 'fixed'))}
              onChange={(event) => onProps(object.type === 'door' ? { doorType: event.target.value } : { windowType: event.target.value })}
              disabled={readOnly}
            >
              {(object.type === 'door'
                ? ['single', 'double', 'sliding', 'folding', 'glass', 'entrance', 'service']
                : ['fixed', 'sliding', 'casement', 'double-panel', 'bay', 'ventilation']
              ).map((option) => <option key={option} value={option}>{option.replace(/-/g, ' ')}</option>)}
            </Select>
          </Field>
          <Field label="Opening direction">
            <Select
              value={String(props.swing ?? 'left')}
              onChange={(event) => onProps({ swing: event.target.value })}
              disabled={readOnly}
            >
              <option value="left">Swing left</option>
              <option value="right">Swing right</option>
              <option value="in">Swing inward</option>
              <option value="out">Swing outward</option>
            </Select>
          </Field>
          <div className="col-span-2 text-[10.5px] text-ink-faint">
            Host wall: {String(props.hostWallId ?? '—')}
          </div>
        </div>
      ) : null}

      {object.type === 'room' ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Room name">
            <Input value={String(props.name ?? object.label ?? 'Room')} onChange={(event) => onProps({ name: event.target.value })} disabled={readOnly} />
          </Field>
          <Field label="Room number">
            <Input value={String(props.number ?? '')} onChange={(event) => onProps({ number: event.target.value })} disabled={readOnly} />
          </Field>
          <Field label={`Width (${units.label})`}>
            <LengthInput
              label="Room width"
              valueMm={box.width}
              units={units}
              disabled={readOnly || (points.length > 0 && points.length !== 4)}
              onCommit={(nextWidth) => {
                if (points.length !== 4) {
                  onPatch({ x: box.x, width: nextWidth });
                  return;
                }
                const xs = points.map((point) => point.x);
                const minX = Math.min(...xs);
                const currentWidth = Math.max(...xs) - minX;
                if (currentWidth <= 0) return;
                const scale = nextWidth / currentWidth;
                onPatch({ points: points.map((point) => ({ x: minX + (point.x - minX) * scale, y: point.y })) });
              }}
            />
          </Field>
          <Field label={`Length (${units.label})`}>
            <LengthInput
              label="Room length"
              valueMm={box.height}
              units={units}
              disabled={readOnly || (points.length > 0 && points.length !== 4)}
              onCommit={(nextHeight) => {
                if (points.length !== 4) {
                  onPatch({ y: box.y, height: nextHeight });
                  return;
                }
                const ys = points.map((point) => point.y);
                const minY = Math.min(...ys);
                const currentHeight = Math.max(...ys) - minY;
                if (currentHeight <= 0) return;
                const scale = nextHeight / currentHeight;
                onPatch({ points: points.map((point) => ({ x: point.x, y: minY + (point.y - minY) * scale })) });
              }}
            />
          </Field>
          <Field label={`Room height (${units.label})`}>
            <LengthInput label="Room height" valueMm={numberValue(props.heightMm, 3000)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ heightMm: mm })} />
          </Field>
          <Field label="Room category">
            <Select value={String(props.category ?? 'living')} onChange={(event) => onProps({ category: event.target.value })} disabled={readOnly}>
              {['living', 'bedroom', 'kitchen', 'bathroom', 'dining', 'study', 'balcony', 'utility', 'circulation', 'service'].map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </Select>
          </Field>
          <Field label="Floor finish">
            <Input value={String(props.floorFinish ?? '')} onChange={(event) => onProps({ floorFinish: event.target.value })} disabled={readOnly} />
          </Field>
          <Field label={`Ceiling height (${units.label})`}>
            <LengthInput label="Ceiling height" valueMm={numberValue(props.ceilingHeightMm, 3000)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ ceilingHeightMm: mm })} />
          </Field>
        </div>
      ) : null}

      {object.type === 'column' ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Section">
            <Select value={String(props.sectionShape ?? 'rectangular')} onChange={(event) => onProps({ sectionShape: event.target.value })} disabled={readOnly}>
              <option value="square">Square</option>
              <option value="rectangular">Rectangular</option>
              <option value="circular">Circular</option>
            </Select>
          </Field>
          <Field label={`Section width (${units.label})`}>
            <LengthInput label="Column width" valueMm={numberValue(props.sectionWidthMm, box.width || 400)} units={units} disabled={readOnly} onCommit={(mm) => onPatch({ width: mm, props: { ...props, sectionWidthMm: mm } })} />
          </Field>
          <Field label={`Section depth (${units.label})`}>
            <LengthInput label="Column depth" valueMm={numberValue(props.sectionDepthMm, box.height || 400)} units={units} disabled={readOnly} onCommit={(mm) => onPatch({ height: mm, props: { ...props, sectionDepthMm: mm } })} />
          </Field>
          <Field label={`Height (${units.label})`}>
            <LengthInput label="Column height" valueMm={numberValue(props.heightMm, 3000)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ heightMm: mm })} />
          </Field>
          <Field label="Material">
            <Input value={String(props.materialId ?? '')} onChange={(event) => onProps({ materialId: event.target.value })} disabled={readOnly} />
          </Field>
        </div>
      ) : null}

      {object.type === 'beam' ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label={`Section width (${units.label})`}>
            <LengthInput label="Beam width" valueMm={numberValue(props.widthMm, 230)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ widthMm: mm })} />
          </Field>
          <Field label={`Section depth (${units.label})`}>
            <LengthInput label="Beam depth" valueMm={numberValue(props.depthMm, 450)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ depthMm: mm })} />
          </Field>
          <Field label={`Top elevation (${units.label})`}>
            <LengthInput label="Beam elevation" allowZero valueMm={numberValue(props.baseElevationMm, 2400)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ baseElevationMm: mm })} />
          </Field>
          <Field label="Material">
            <Input value={String(props.materialId ?? '')} onChange={(event) => onProps({ materialId: event.target.value })} disabled={readOnly} />
          </Field>
        </div>
      ) : null}

      {object.type === 'slab' ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label={`Thickness (${units.label})`}>
            <LengthInput label="Slab thickness" valueMm={numberValue(props.thicknessMm, 200)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ thicknessMm: mm })} />
          </Field>
          <Field label={`Elevation (${units.label})`}>
            <LengthInput label="Slab elevation" allowZero valueMm={numberValue(props.elevationMm, 0)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ elevationMm: mm })} />
          </Field>
          <Field label="Slab type">
            <Select value={String(props.slabType ?? 'floor')} onChange={(event) => onProps({ slabType: event.target.value })} disabled={readOnly}>
              <option value="floor">Floor slab</option>
              <option value="roof">Roof slab</option>
              <option value="balcony">Balcony slab</option>
              <option value="raft">Raft foundation</option>
            </Select>
          </Field>
          <Field label="Material">
            <Input value={String(props.materialId ?? '')} onChange={(event) => onProps({ materialId: event.target.value })} disabled={readOnly} />
          </Field>
        </div>
      ) : null}

      {object.type === 'stair' ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Risers">
            <Input type="number" value={numberValue(props.risers, 16)} onChange={(event) => onProps({ risers: Number(event.target.value) })} disabled={readOnly} />
          </Field>
          <Field label="Flights">
            <Input type="number" value={numberValue(props.flights, 2)} onChange={(event) => onProps({ flights: Number(event.target.value) })} disabled={readOnly} />
          </Field>
          <Field label={`Height (${units.label})`}>
            <LengthInput label="Stair height" valueMm={numberValue(props.heightMm, 3000)} units={units} disabled={readOnly} onCommit={(mm) => onProps({ heightMm: mm })} />
          </Field>
          <Field label="Direction">
            <Select value={String(props.direction ?? 'up')} onChange={(event) => onProps({ direction: event.target.value })} disabled={readOnly}>
              <option value="up">Up</option>
              <option value="down">Down</option>
            </Select>
          </Field>
        </div>
      ) : null}

      <div className="rounded-lg border border-hairline/70 bg-surface-raised/40 px-2 py-2 text-[11px] text-ink-muted">
        <p className="mb-1 text-[10px] uppercase tracking-[0.12em] text-ink-faint">Geometry-derived (read only)</p>
        <div className="grid grid-cols-2 gap-1">
          <span>Length</span><span className="numeric text-ink">{formatMm(length, units, 1)}</span>
          <span>Plan area</span><span className="numeric text-ink">{formatArea(closedArea, units)}</span>
          <span>Perimeter</span><span className="numeric text-ink">{formatMm(perim, units, 1)}</span>
          {area ? <><span>Surface</span><span className="numeric text-ink">{formatArea(area, units)}</span></> : null}
          <span>Bounds</span><span className="numeric text-ink">{formatMm(box.width, units, 1)} × {formatMm(box.height, units, 1)}</span>
          <span>Vertices</span><span className="numeric text-ink">{object.points?.length || 'Rect'}</span>
        </div>
      </div>
      <p className="text-[10px] text-ink-faint">ID {object.id}</p>
    </div>
  );
}

function LayerModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string, discipline: GeometryLayer['discipline'], color: string) => void;
}) {
  const [name, setName] = useState('New layer');
  const [preset, setPreset] = useState(DEFAULT_DISCIPLINE_LAYERS[0].name);
  const [color, setColor] = useState('#7FB2F0');
  const chosen = DEFAULT_DISCIPLINE_LAYERS.find((entry) => entry.name === preset);

  useEffect(() => {
    if (chosen) {
      setColor(chosen.color);
      setName(chosen.name);
    }
  }, [chosen]);

  return (
    <Modal open={open} onClose={onClose} title="Add layer">
      <div className="flex flex-col gap-3">
        <Field label="Preset">
          <Select value={preset} onChange={(event) => setPreset(event.target.value)}>
            {DEFAULT_DISCIPLINE_LAYERS.map((entry) => <option key={entry.name} value={entry.name}>{entry.name} · {entry.discipline}</option>)}
          </Select>
        </Field>
        <Field label="Layer name" required>
          <Input value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Colour">
          <div className="flex items-center gap-2">
            <input type="color" value={color} onChange={(event) => setColor(event.target.value)} className="h-9 w-14 cursor-pointer rounded border border-hairline-strong/70 bg-transparent" />
            <Input value={color} onChange={(event) => setColor(event.target.value)} />
          </div>
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!name.trim()} onClick={() => onCreate(name.trim(), chosen?.discipline ?? 'architectural', color)}>
            <Check className="h-3.5 w-3.5" /> Add layer
          </Button>
        </div>
      </div>
    </Modal>
  );
}

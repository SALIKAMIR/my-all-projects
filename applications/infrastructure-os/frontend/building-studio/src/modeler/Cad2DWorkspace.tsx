import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SKETCH_LAYERS,
  entityPolyline,
  hitTestSketch,
  isClosedProfile,
  nextSketchId,
  parseCoordinateInput,
  profileArea,
  sketchBounds,
  snapSketch,
  type SketchDocument,
  type SketchEntity,
  type SketchPoint,
  type SketchSnap,
} from './cad2d';
import type { SceneObject } from './scene-model';

type CadTool = 'select' | 'line' | 'polyline' | 'rectangle' | 'circle' | 'arc' | 'dimension' | 'erase';

interface Cad2DWorkspaceProps {
  sketch: SketchDocument;
  objects: SceneObject[];
  onChange: (sketch: SketchDocument, message?: string) => void;
  onExtrude: (entities: SketchEntity[], heightMm: number) => void;
  onProject: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onStatus: (message: string) => void;
}

const TOOL_INFO: Record<CadTool, { label: string; hint: string; key: string }> = {
  select: { label: 'Select', hint: 'Click an entity to select, drag to move. Delete removes it.', key: 'S' },
  line: { label: 'Line', hint: 'Pick the start point, then the end point.', key: 'L' },
  polyline: { label: 'Polyline', hint: 'Pick points. Enter or double-click finishes the polyline.', key: 'P' },
  rectangle: { label: 'Rectangle', hint: 'Pick one corner, then the opposite corner.', key: 'R' },
  circle: { label: 'Circle', hint: 'Pick the centre, then a point on the circle.', key: 'C' },
  arc: { label: 'Arc', hint: 'Pick the start, a point on the arc, then the end.', key: 'A' },
  dimension: { label: 'Dimension', hint: 'Pick the two points to dimension.', key: 'D' },
  erase: { label: 'Erase', hint: 'Click an entity to delete it.', key: 'E' },
};

const LAYER_COLORS: Record<string, string> = {
  '0': '#1a1d21',
  WALLS: '#1a1d21',
  OPENINGS: '#1f4e79',
  GRID: '#6b7280',
  ANNOTATION: '#5b3a8c',
};

interface ViewState {
  zoom: number;
  panX: number;
  panY: number;
}

const DEFAULT_VIEW: ViewState = { zoom: 0.06, panX: 0, panY: 0 };

export function Cad2DWorkspace({
  sketch,
  objects,
  onChange,
  onExtrude,
  onProject,
  onUndo,
  onRedo,
  onStatus,
}: Cad2DWorkspaceProps) {
  const [tool, setTool] = useState<CadTool>('line');
  const [draft, setDraft] = useState<SketchPoint[]>([]);
  const [cursor, setCursor] = useState<SketchPoint | null>(null);
  const [snap, setSnap] = useState<SketchSnap | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW);
  const [size, setSize] = useState({ width: 900, height: 560 });
  const [gridSnap, setGridSnap] = useState(true);
  const [objectSnap, setObjectSnap] = useState(true);
  const [ortho, setOrtho] = useState(false);
  const [gridSize, setGridSize] = useState(250);
  const [layer, setLayer] = useState<string>('0');
  const [extrudeHeight, setExtrudeHeight] = useState(3000);
  const [dragPreview, setDragPreview] = useState<SketchEntity[] | null>(null);
  const [commandLog, setCommandLog] = useState<string[]>(['ESSENZIAT CAD · millimetres · type a command or pick a point']);
  const [commandText, setCommandText] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    mode: 'move' | 'pan';
    startX: number;
    startY: number;
    startWorld: SketchPoint;
    ids: string[];
    original: SketchEntity[];
    moved: boolean;
  } | null>(null);

  const entities = dragPreview ?? sketch.entities;
  const selectedEntities = useMemo(
    () => sketch.entities.filter((entity) => selected.includes(entity.id)),
    [sketch.entities, selected],
  );

  const pushLog = useCallback((line: string) => {
    setCommandLog((current) => [...current.slice(-40), line]);
  }, []);

  const worldFromScreen = useCallback(
    (clientX: number, clientY: number): SketchPoint => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      const originX = rect.width / 2 + view.panX;
      const originY = rect.height / 2 + view.panY;
      return {
        x: (clientX - rect.left - originX) / view.zoom,
        y: -(clientY - rect.top - originY) / view.zoom,
      };
    },
    [view],
  );

  const resolvePoint = useCallback(
    (raw: SketchPoint): { point: SketchPoint; snap: SketchSnap } => {
      const result = snapSketch(entities, raw, {
        gridSize,
        tolerance: 12 / view.zoom,
        grid: gridSnap,
        entitySnap: objectSnap,
      });
      let point = result.point;
      if (ortho && draft.length) {
        const base = draft[draft.length - 1];
        const dx = Math.abs(point.x - base.x);
        const dy = Math.abs(point.y - base.y);
        point = dx >= dy ? { x: point.x, y: base.y } : { x: base.x, y: point.y };
      }
      return { point, snap: { ...result, point } };
    },
    [draft, entities, gridSize, gridSnap, objectSnap, ortho, view.zoom],
  );

  // ---------------------------------------------------------------------
  // Sketch mutation
  // ---------------------------------------------------------------------

  const addEntity = useCallback(
    (entity: Omit<SketchEntity, 'id' | 'layer'>) => {
      const created: SketchEntity = { ...entity, id: nextSketchId(), layer };
      onChange(
        {
          ...sketch,
          entities: [...sketch.entities, created],
          nextNumber: sketch.nextNumber + 1,
        },
        `${TOOL_INFO[tool].label} created`,
      );
      pushLog(`${TOOL_INFO[tool].label.toLowerCase()} · ${created.id.slice(-4)}`);
    },
    [layer, onChange, pushLog, sketch, tool],
  );

  const deleteSelected = useCallback(() => {
    if (!selected.length) return;
    onChange(
      { ...sketch, entities: sketch.entities.filter((entity) => !selected.includes(entity.id)) },
      `${selected.length} entit${selected.length === 1 ? 'y' : 'ies'} erased`,
    );
    setSelected([]);
  }, [onChange, selected, sketch]);

  const finishPolyline = useCallback(() => {
    if (tool === 'polyline' && draft.length >= 2) {
      addEntity({ type: 'polyline', points: draft, closed: false });
    }
    setDraft([]);
    setCursor(null);
  }, [addEntity, draft, tool]);

  const handlePoint = useCallback(
    (point: SketchPoint, additive = false) => {
      if (tool === 'select') {
        const tolerance = 10 / view.zoom;
        const hit = hitTestSketch(sketch.entities, point, tolerance);
        if (hit) {
          setSelected((current) =>
            additive
              ? current.includes(hit.id)
                ? current.filter((id) => id !== hit.id)
                : [...current, hit.id]
              : [hit.id],
          );
        } else if (!additive) {
          setSelected([]);
        }
        return;
      }
      if (tool === 'erase') {
        const hit = hitTestSketch(sketch.entities, point, 10 / view.zoom);
        if (hit) {
          onChange(
            { ...sketch, entities: sketch.entities.filter((entity) => entity.id !== hit.id) },
            'Entity erased',
          );
        }
        return;
      }
      if (tool === 'line') {
        if (!draft.length) {
          setDraft([point]);
          return;
        }
        addEntity({ type: 'line', points: [draft[0], point] });
        setDraft([]);
        return;
      }
      if (tool === 'rectangle') {
        if (!draft.length) {
          setDraft([point]);
          return;
        }
        addEntity({ type: 'rectangle', points: [draft[0], point] });
        setDraft([]);
        return;
      }
      if (tool === 'circle') {
        if (!draft.length) {
          setDraft([point]);
          return;
        }
        const radius = Math.hypot(point.x - draft[0].x, point.y - draft[0].y);
        addEntity({ type: 'circle', points: [draft[0]], radius });
        setDraft([]);
        return;
      }
      if (tool === 'arc') {
        if (draft.length < 2) {
          setDraft([...draft, point]);
          return;
        }
        addEntity({ type: 'arc', points: [draft[0], draft[1], point] });
        setDraft([]);
        return;
      }
      if (tool === 'dimension') {
        if (!draft.length) {
          setDraft([point]);
          return;
        }
        const length = Math.hypot(point.x - draft[0].x, point.y - draft[0].y);
        addEntity({
          type: 'dimension',
          points: [draft[0], point],
          label: `${length.toFixed(0)} mm`,
        });
        setDraft([]);
        return;
      }
      if (tool === 'polyline') {
        setDraft([...draft, point]);
      }
    },
    [addEntity, draft, onChange, sketch, tool, view.zoom],
  );

  // ---------------------------------------------------------------------
  // Pointer interaction
  // ---------------------------------------------------------------------

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(event.pointerId);
    const world = worldFromScreen(event.clientX, event.clientY);
    if (event.button === 1 || (event.button === 0 && event.altKey)) {
      dragRef.current = {
        mode: 'pan',
        startX: event.clientX,
        startY: event.clientY,
        startWorld: world,
        ids: [],
        original: [],
        moved: false,
      };
      return;
    }
    if (event.button !== 0) return;

    if (tool === 'select') {
      const hit = hitTestSketch(sketch.entities, world, 10 / view.zoom);
      if (hit) {
        const ids = selected.includes(hit.id) ? selected : [hit.id];
        if (!selected.includes(hit.id)) setSelected(ids);
        dragRef.current = {
          mode: 'move',
          startX: event.clientX,
          startY: event.clientY,
          startWorld: world,
          ids,
          original: sketch.entities.filter((entity) => ids.includes(entity.id)).map((entity) => ({
            ...entity,
            points: entity.points.map((point) => ({ ...point })),
          })),
          moved: false,
        };
      } else {
        dragRef.current = null;
        if (!event.shiftKey) setSelected([]);
      }
      return;
    }

    const resolved = resolvePoint(world);
    handlePoint(resolved.point, event.shiftKey);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const world = worldFromScreen(event.clientX, event.clientY);
    const drag = dragRef.current;
    if (drag) {
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (Math.hypot(dx, dy) > 3) drag.moved = true;
      if (drag.mode === 'pan') {
        setView((current) => ({ ...current, panX: current.panX + dx, panY: current.panY + dy }));
        drag.startX = event.clientX;
        drag.startY = event.clientY;
        drag.startWorld = world;
        return;
      }
      if (drag.mode === 'move' && drag.moved) {
        const offset = { x: world.x - drag.startWorld.x, y: world.y - drag.startWorld.y };
        if (gridSnap) {
          offset.x = Math.round(offset.x / gridSize) * gridSize;
          offset.y = Math.round(offset.y / gridSize) * gridSize;
        }
        setDragPreview(
          sketch.entities.map((entity) => {
            const original = drag.original.find((entry) => entry.id === entity.id);
            if (!original) return entity;
            return {
              ...entity,
              points: original.points.map((point) => ({ x: point.x + offset.x, y: point.y + offset.y })),
            };
          }),
        );
      }
      return;
    }
    const resolved = resolvePoint(world);
    setCursor(resolved.point);
    setSnap(resolved.snap);
  };

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    canvas?.releasePointerCapture(event.pointerId);
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.mode === 'move' && drag.moved && dragPreview) {
      onChange({ ...sketch, entities: dragPreview }, 'Entities moved');
      setDragPreview(null);
    } else if (drag?.mode === 'move') {
      setDragPreview(null);
    }
    if (drag?.mode === 'pan') return;
    if (tool !== 'select' && tool !== 'erase' && event.button === 0) {
      // Point already handled on pointerdown for drawing tools.
    }
  };

  const onWheel = (event: React.WheelEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const before = worldFromScreen(event.clientX, event.clientY);
    const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    setView((current) => {
      const zoom = Math.min(6, Math.max(0.002, current.zoom * factor));
      const originX = rect.width / 2 + current.panX;
      const originY = rect.height / 2 + current.panY;
      const panX = event.clientX - rect.left - before.x * zoom - rect.width / 2;
      const panY = event.clientY - rect.top + before.y * zoom - rect.height / 2;
      void originX;
      void originY;
      return { zoom, panX, panY };
    });
  };

  // ---------------------------------------------------------------------
  // Keyboard (sketch-local; global undo lives in the shell)
  // ---------------------------------------------------------------------

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key === 'Escape') {
        setDraft([]);
        setCursor(null);
        return;
      }
      if (event.key === 'Enter') {
        finishPolyline();
        return;
      }
      if (event.key === 'Delete') {
        deleteSelected();
        return;
      }
      if (event.key === 'F8') {
        event.preventDefault();
        setOrtho((current) => !current);
        return;
      }
      if (event.key === 'F9') {
        event.preventDefault();
        setGridSnap((current) => !current);
        return;
      }
      const key = event.key.toLowerCase();
      const entry = (Object.entries(TOOL_INFO) as [CadTool, (typeof TOOL_INFO)[CadTool]][]).find(
        ([, info]) => info.key.toLowerCase() === key,
      );
      if (entry && !event.ctrlKey && !event.metaKey && !event.altKey) {
        setTool(entry[0]);
        setDraft([]);
        pushLog(`tool · ${entry[1].label}`);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleteSelected, finishPolyline, pushLog]);

  // ---------------------------------------------------------------------
  // Canvas sizing + rendering
  // ---------------------------------------------------------------------

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const observer = new ResizeObserver(() => {
      setSize({ width: Math.max(1, wrap.clientWidth), height: Math.max(1, wrap.clientHeight) });
    });
    observer.observe(wrap);
    setSize({ width: Math.max(1, wrap.clientWidth), height: Math.max(1, wrap.clientHeight) });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    const context = canvas.getContext('2d');
    if (!context) return;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawCad(context, {
      width: size.width,
      height: size.height,
      view,
      entities,
      selected,
      draft,
      cursor,
      snap,
      gridSize,
      tool,
    });
  }, [cursor, draft, entities, gridSize, selected, size, snap, tool, view]);

  const zoomExtents = useCallback(() => {
    const bounds = sketchBounds(sketch.entities);
    const padding = 80;
    const zoom = Math.min(
      (size.width - padding * 2) / Math.max(500, bounds.width),
      (size.height - padding * 2) / Math.max(500, bounds.height),
    );
    setView({
      zoom: Math.min(0.4, Math.max(0.002, zoom)),
      panX: -bounds.center.x * Math.min(0.4, Math.max(0.002, zoom)),
      panY: bounds.center.y * Math.min(0.4, Math.max(0.002, zoom)),
    });
  }, [size.height, size.width, sketch.entities]);

  // ---------------------------------------------------------------------
  // Command line
  // ---------------------------------------------------------------------

  const runCommand = useCallback(
    (raw: string) => {
      const text = raw.trim();
      if (!text) return;
      pushLog(`> ${text}`);
      const base = draft.length ? draft[draft.length - 1] : { x: 0, y: 0 };
      const coordinate = parseCoordinateInput(text, base, 0);
      if (coordinate) {
        handlePoint(coordinate.point);
        return;
      }
      const word = text.split(/\s+/)[0].toLowerCase();
      const heightArg = Number(text.split(/\s+/)[1]);
      if (['line', 'l'].includes(word)) setTool('line');
      else if (['polyline', 'pl', 'p'].includes(word)) setTool('polyline');
      else if (['rect', 'rectangle', 'rec', 'r'].includes(word)) setTool('rectangle');
      else if (['circle', 'c'].includes(word)) setTool('circle');
      else if (['arc', 'a'].includes(word)) setTool('arc');
      else if (['dim', 'dimension', 'd'].includes(word)) setTool('dimension');
      else if (['erase', 'e', 'delete'].includes(word)) setTool('erase');
      else if (['select', 's'].includes(word)) setTool('select');
      else if (word === 'extrude') {
        const height = Number.isFinite(heightArg) && heightArg > 0 ? heightArg : extrudeHeight;
        setExtrudeHeight(height);
        const targets = sketch.entities.filter(isClosedProfile);
        if (targets.length) onExtrude(targets, height);
        else onStatus('No closed profile to extrude. Draw a closed polyline, rectangle or circle.');
      } else if (word === 'project') {
        onProject();
      } else if (['zoom', 'ze', 'extents'].includes(word)) {
        zoomExtents();
      } else if (['undo', 'u'].includes(word)) {
        onUndo();
      } else if (['redo'].includes(word)) {
        onRedo();
      } else if (['help', '?'].includes(word)) {
        pushLog('commands · line, polyline, rect, circle, arc, dim, erase, select, extrude <mm>, project, zoom, undo');
      } else {
        pushLog(`unknown command: ${word}`);
      }
      setDraft([]);
    },
    [draft, extrudeHeight, handlePoint, onExtrude, onProject, onRedo, onStatus, onUndo, pushLog, sketch.entities, zoomExtents],
  );

  // ---------------------------------------------------------------------
  // Panels
  // ---------------------------------------------------------------------

  const profileCount = sketch.entities.filter(isClosedProfile).length;
  const areaMm2 = profileArea(sketch.entities);
  const selectedDetail = selectedEntities[0] ?? null;

  return (
    <div className="cad-root">
      <div className="cad-ribbon">
        <div className="cad-ribbon-group">
          <span className="cad-ribbon-label">Draw</span>
          <div className="cad-ribbon-buttons">
            {(['line', 'polyline', 'rectangle', 'circle', 'arc'] as CadTool[]).map((entry) => (
              <button
                key={entry}
                type="button"
                className={`cad-ribbon-btn${tool === entry ? ' is-active' : ''}`}
                onClick={() => {
                  setTool(entry);
                  setDraft([]);
                }}
                title={`${TOOL_INFO[entry].label} (${TOOL_INFO[entry].key})`}
              >
                {TOOL_INFO[entry].label}
              </button>
            ))}
          </div>
        </div>
        <div className="cad-ribbon-group">
          <span className="cad-ribbon-label">Modify</span>
          <div className="cad-ribbon-buttons">
            <button
              type="button"
              className={`cad-ribbon-btn${tool === 'select' ? ' is-active' : ''}`}
              onClick={() => setTool('select')}
              title="Select / move (S)"
            >
              Select
            </button>
            <button
              type="button"
              className={`cad-ribbon-btn${tool === 'erase' ? ' is-active' : ''}`}
              onClick={() => setTool('erase')}
              title="Erase (E)"
            >
              Erase
            </button>
            <button type="button" className="cad-ribbon-btn" onClick={deleteSelected} title="Delete selection">
              Delete
            </button>
          </div>
        </div>
        <div className="cad-ribbon-group">
          <span className="cad-ribbon-label">Annotate</span>
          <div className="cad-ribbon-buttons">
            <button
              type="button"
              className={`cad-ribbon-btn${tool === 'dimension' ? ' is-active' : ''}`}
              onClick={() => setTool('dimension')}
              title="Dimension (D)"
            >
              Linear dim
            </button>
          </div>
        </div>
        <div className="cad-ribbon-group cad-ribbon-grow">
          <span className="cad-ribbon-label">3D link</span>
          <div className="cad-ribbon-buttons">
            <button
              type="button"
              className="cad-ribbon-btn cad-ribbon-primary"
              onClick={() => onExtrude(sketch.entities.filter(isClosedProfile), extrudeHeight)}
              disabled={!profileCount}
              title="Extrude every closed profile into a 3D object"
            >
              Extrude {profileCount} profile{profileCount === 1 ? '' : 's'}
            </button>
            <button type="button" className="cad-ribbon-btn" onClick={onProject} title="Project 3D objects to this sketch">
              Project 3D
            </button>
          </div>
        </div>
      </div>

      <div className="cad-body">
        <div className="cad-tool-palette">
          {(Object.keys(TOOL_INFO) as CadTool[]).map((entry) => (
            <button
              key={entry}
              type="button"
              className={`cad-tool${tool === entry ? ' is-active' : ''}`}
              onClick={() => {
                setTool(entry);
                setDraft([]);
              }}
              title={`${TOOL_INFO[entry].label} (${TOOL_INFO[entry].key})`}
            >
              <span className="cad-tool-key">{TOOL_INFO[entry].key}</span>
              <span className="cad-tool-name">{TOOL_INFO[entry].label}</span>
            </button>
          ))}
          <div className="cad-tool-spacer" />
          <button type="button" className="cad-tool" onClick={zoomExtents} title="Zoom extents">
            <span className="cad-tool-key">ZE</span>
            <span className="cad-tool-name">Extents</span>
          </button>
        </div>

        <div ref={wrapRef} className="cad-canvas-wrap">
          <canvas
            ref={canvasRef}
            className="cad-canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onWheel={onWheel}
            onDoubleClick={() => finishPolyline()}
            style={{ width: size.width, height: size.height }}
          />
          <div className="cad-hud">
            <span>{tool.toUpperCase()} · {TOOL_INFO[tool].hint}</span>
            {draft.length > 0 ? <span className="cad-hud-draft">{draft.length} point(s) picked</span> : null}
          </div>
          <div className="cad-status-strip">
            <span className={gridSnap ? 'is-on' : ''}>GRID {gridSnap ? 'ON' : 'OFF'} (F9)</span>
            <span className={objectSnap ? 'is-on' : ''}>OSNAP {objectSnap ? 'ON' : 'OFF'}</span>
            <span className={ortho ? 'is-on' : ''}>ORTHO {ortho ? 'ON' : 'OFF'} (F8)</span>
            <span>1:{Math.round(1 / Math.max(0.0001, view.zoom * 1000) * 1000)}</span>
            <span>{objects.length} 3D object(s)</span>
          </div>
        </div>

        <aside className="cad-props">
          <div className="cad-props-title">Properties</div>
          <div className="cad-prop-row">
            <span>Layer</span>
            <select value={layer} onChange={(event) => setLayer(event.target.value)}>
              {SKETCH_LAYERS.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </select>
          </div>
          <div className="cad-prop-row">
            <span>Grid</span>
            <input
              type="number"
              value={gridSize}
              min={10}
              step={10}
              onChange={(event) => setGridSize(Math.max(10, Number(event.target.value) || 10))}
            />
          </div>
          <label className="cad-check">
            <input type="checkbox" checked={gridSnap} onChange={(event) => setGridSnap(event.target.checked)} />
            Snap to grid
          </label>
          <label className="cad-check">
            <input type="checkbox" checked={objectSnap} onChange={(event) => setObjectSnap(event.target.checked)} />
            Snap to endpoints / midpoints
          </label>
          <label className="cad-check">
            <input type="checkbox" checked={ortho} onChange={(event) => setOrtho(event.target.checked)} />
            Ortho mode
          </label>

          <div className="cad-props-title">Sketch</div>
          <div className="cad-prop-stat">
            <span>Entities</span>
            <strong>{sketch.entities.length}</strong>
          </div>
          <div className="cad-prop-stat">
            <span>Closed profiles</span>
            <strong>{profileCount}</strong>
          </div>
          <div className="cad-prop-stat">
            <span>Footprint</span>
            <strong>{(areaMm2 / 1_000_000).toFixed(2)} m²</strong>
          </div>

          <div className="cad-props-title">3D link</div>
          <div className="cad-prop-row">
            <span>Height (mm)</span>
            <input
              type="number"
              value={extrudeHeight}
              min={10}
              step={100}
              onChange={(event) => setExtrudeHeight(Math.max(10, Number(event.target.value) || 10))}
            />
          </div>
          <button
            type="button"
            className="cad-action"
            disabled={!profileCount}
            onClick={() => onExtrude(sketch.entities.filter(isClosedProfile), extrudeHeight)}
          >
            Extrude closed profiles → 3D
          </button>
          <button type="button" className="cad-action" onClick={onProject}>
            Project 3D objects → sketch
          </button>

          {selectedDetail ? (
            <>
              <div className="cad-props-title">Selection</div>
              <div className="cad-prop-stat">
                <span>Type</span>
                <strong>{selectedDetail.type}</strong>
              </div>
              <div className="cad-prop-stat">
                <span>Layer</span>
                <strong>{selectedDetail.layer ?? '0'}</strong>
              </div>
              <div className="cad-prop-stat">
                <span>Points</span>
                <strong>{selectedDetail.points.length}</strong>
              </div>
              {selectedDetail.radius ? (
                <div className="cad-prop-stat">
                  <span>Radius</span>
                  <strong>{selectedDetail.radius.toFixed(0)} mm</strong>
                </div>
              ) : null}
              <div className="cad-prop-coords">
                {selectedDetail.points.map((point, index) => (
                  <span key={index}>
                    P{index + 1}: {point.x.toFixed(0)}, {point.y.toFixed(0)}
                  </span>
                ))}
              </div>
              <button type="button" className="cad-action cad-action-danger" onClick={deleteSelected}>
                Erase selection
              </button>
            </>
          ) : null}
        </aside>
      </div>

      <div className="cad-command">
        <div className="cad-command-log">
          {commandLog.slice(-3).map((line, index) => (
            <div key={index}>{line}</div>
          ))}
        </div>
        <div className="cad-command-input">
          <span className="cad-command-prompt">
            {draft.length ? 'Specify next point' : TOOL_INFO[tool].hint} ▸
          </span>
          <input
            value={commandText}
            placeholder="line · rect · circle · extrude 3000 · 1200,800 · @500<90"
            onChange={(event) => setCommandText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                if (commandText.trim()) runCommand(commandText);
                setCommandText('');
              }
            }}
          />
          <button type="button" onClick={() => { if (commandText.trim()) runCommand(commandText); setCommandText(''); }}>
            Run
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Canvas rendering
// ---------------------------------------------------------------------------

interface DrawState {
  width: number;
  height: number;
  view: ViewState;
  entities: SketchEntity[];
  selected: string[];
  draft: SketchPoint[];
  cursor: SketchPoint | null;
  snap: SketchSnap | null;
  gridSize: number;
  tool: CadTool;
}

function drawCad(context: CanvasRenderingContext2D, state: DrawState) {
  const { width, height, view, entities, selected, draft, cursor, snap, gridSize } = state;
  context.clearRect(0, 0, width, height);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);

  const originX = width / 2 + view.panX;
  const originY = height / 2 + view.panY;
  const toScreen = (point: SketchPoint) => ({
    x: originX + point.x * view.zoom,
    y: originY - point.y * view.zoom,
  });

  // Adaptive grid step in millimetres.
  const steps = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000];
  let step = steps[steps.length - 1];
  for (const candidate of steps) {
    if (candidate * view.zoom >= 9) {
      step = candidate;
      break;
    }
  }

  const topLeft = { x: (0 - originX) / view.zoom, y: -(0 - originY) / view.zoom };
  const bottomRight = { x: (width - originX) / view.zoom, y: -(height - originY) / view.zoom };
  const startX = Math.floor(topLeft.x / step) * step;
  const endX = Math.ceil(bottomRight.x / step) * step;
  const startY = Math.floor(bottomRight.y / step) * step;
  const endY = Math.ceil(topLeft.y / step) * step;

  context.lineWidth = 1;
  for (let x = startX; x <= endX; x += step) {
    const screen = toScreen({ x, y: 0 }).x;
    const major = Math.abs(x % (step * 5)) < 1e-6;
    context.strokeStyle = major ? '#cfd3d9' : '#e6e8eb';
    context.beginPath();
    context.moveTo(screen, 0);
    context.lineTo(screen, height);
    context.stroke();
  }
  for (let y = startY; y <= endY; y += step) {
    const screen = toScreen({ x: 0, y }).y;
    const major = Math.abs(y % (step * 5)) < 1e-6;
    context.strokeStyle = major ? '#cfd3d9' : '#e6e8eb';
    context.beginPath();
    context.moveTo(0, screen);
    context.lineTo(width, screen);
    context.stroke();
  }

  // Axes
  context.strokeStyle = '#c63b3b';
  context.beginPath();
  context.moveTo(0, originY);
  context.lineTo(width, originY);
  context.stroke();
  context.strokeStyle = '#2e7d32';
  context.beginPath();
  context.moveTo(originX, 0);
  context.lineTo(originX, height);
  context.stroke();
  context.fillStyle = '#6b7280';
  context.font = '10px ui-monospace, monospace';
  context.fillText(`${step} mm`, 10, height - 10);

  // Entities
  for (const entity of entities) {
    const isSelected = selected.includes(entity.id);
    const color = isSelected ? '#1f6feb' : LAYER_COLORS[entity.layer ?? '0'] ?? '#1a1d21';
    context.strokeStyle = color;
    context.fillStyle = color;
    context.lineWidth = isSelected ? 2.2 : 1.4;

    if (entity.type === 'dimension' && entity.points.length >= 2) {
      drawDimension(context, entity, toScreen);
      continue;
    }

    const polyline = entityPolyline(entity);
    if (!polyline.length) continue;
    context.beginPath();
    polyline.forEach((point, index) => {
      const screen = toScreen(point);
      if (index === 0) context.moveTo(screen.x, screen.y);
      else context.lineTo(screen.x, screen.y);
    });
    if (isClosedProfile(entity)) context.closePath();
    context.stroke();

    if (entity.type === 'circle' && entity.points[0]) {
      const center = toScreen(entity.points[0]);
      context.beginPath();
      context.arc(center.x, center.y, 2.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  // Draft preview
  if (draft.length) {
    context.strokeStyle = '#d97a2d';
    context.setLineDash([5, 4]);
    context.lineWidth = 1.3;
    context.beginPath();
    draft.forEach((point, index) => {
      const screen = toScreen(point);
      if (index === 0) context.moveTo(screen.x, screen.y);
      else context.lineTo(screen.x, screen.y);
    });
    if (cursor) {
      const screen = toScreen(cursor);
      context.lineTo(screen.x, screen.y);
    }
    context.stroke();
    context.setLineDash([]);
    draft.forEach((point) => {
      const screen = toScreen(point);
      context.fillStyle = '#d97a2d';
      context.fillRect(screen.x - 3, screen.y - 3, 6, 6);
    });
  }

  // Snap marker
  if (snap && snap.kind !== 'none' && cursor) {
    const screen = toScreen(snap.point);
    context.strokeStyle = '#8fd0ff';
    context.lineWidth = 1.5;
    if (snap.kind === 'endpoint') {
      context.strokeRect(screen.x - 5, screen.y - 5, 10, 10);
    } else if (snap.kind === 'midpoint') {
      context.beginPath();
      context.moveTo(screen.x, screen.y - 6);
      context.lineTo(screen.x + 6, screen.y + 4);
      context.lineTo(screen.x - 6, screen.y + 4);
      context.closePath();
      context.stroke();
    } else if (snap.kind === 'center') {
      context.beginPath();
      context.arc(screen.x, screen.y, 5, 0, Math.PI * 2);
      context.moveTo(screen.x - 8, screen.y);
      context.lineTo(screen.x + 8, screen.y);
      context.moveTo(screen.x, screen.y - 8);
      context.lineTo(screen.x, screen.y + 8);
      context.stroke();
    } else {
      context.beginPath();
      context.moveTo(screen.x - 4, screen.y);
      context.lineTo(screen.x + 4, screen.y);
      context.moveTo(screen.x, screen.y - 4);
      context.lineTo(screen.x, screen.y + 4);
      context.stroke();
    }
  }

  // Crosshair + coordinate readout
  if (cursor) {
    const screen = toScreen(cursor);
    context.strokeStyle = 'rgba(0,0,0,0.10)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(0, screen.y);
    context.lineTo(width, screen.y);
    context.moveTo(screen.x, 0);
    context.lineTo(screen.x, height);
    context.stroke();
    context.fillStyle = 'rgba(255,255,255,0.92)';
    context.fillRect(screen.x + 12, screen.y + 12, 118, 20);
    context.strokeStyle = 'rgba(0,0,0,0.12)';
    context.strokeRect(screen.x + 12, screen.y + 12, 118, 20);
    context.fillStyle = '#1a1d21';
    context.font = '11px ui-monospace, monospace';
    context.fillText(`${cursor.x.toFixed(0)}, ${cursor.y.toFixed(0)}`, screen.x + 18, screen.y + 26);
  }

  // UCS icon
  context.strokeStyle = '#c65b5b';
  context.beginPath();
  context.moveTo(originX, originY);
  context.lineTo(originX + 46, originY);
  context.stroke();
  context.strokeStyle = '#5cae6a';
  context.beginPath();
  context.moveTo(originX, originY);
  context.lineTo(originX, originY - 46);
  context.stroke();
  context.fillStyle = '#c65b5b';
  context.fillText('X', originX + 50, originY + 4);
  context.fillStyle = '#5cae6a';
  context.fillText('Y', originX - 4, originY - 52);
}

function drawDimension(
  context: CanvasRenderingContext2D,
  entity: SketchEntity,
  toScreen: (point: SketchPoint) => { x: number; y: number },
) {
  const [a, b] = entity.points;
  if (!a || !b) return;
  const sa = toScreen(a);
  const sb = toScreen(b);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  const offset = 260; // mm above the measured line
  const nx = (-dy / length) * offset;
  const ny = (dx / length) * offset;
  const ea = toScreen({ x: a.x + nx, y: a.y + ny });
  const eb = toScreen({ x: b.x + nx, y: b.y + ny });

  context.strokeStyle = '#5b3a8c';
  context.fillStyle = '#5b3a8c';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(sa.x, sa.y);
  context.lineTo(ea.x, ea.y);
  context.moveTo(sb.x, sb.y);
  context.lineTo(eb.x, eb.y);
  context.moveTo(ea.x, ea.y);
  context.lineTo(eb.x, eb.y);
  context.stroke();

  const angle = Math.atan2(eb.y - ea.y, eb.x - ea.x);
  for (const [start, direction] of [
    [ea, angle],
    [eb, angle + Math.PI],
  ] as const) {
    const tip = { x: start.x + Math.cos(direction) * 9, y: start.y + Math.sin(direction) * 9 };
    context.beginPath();
    context.moveTo(tip.x, tip.y);
    context.lineTo(tip.x + Math.cos(direction + 2.6) * 8, tip.y + Math.sin(direction + 2.6) * 8);
    context.lineTo(tip.x + Math.cos(direction - 2.6) * 8, tip.y + Math.sin(direction - 2.6) * 8);
    context.closePath();
    context.fill();
  }

  const label = entity.label ?? `${Math.hypot(dx, dy).toFixed(0)} mm`;
  const mid = { x: (ea.x + eb.x) / 2, y: (ea.y + eb.y) / 2 };
  context.font = '11px ui-monospace, monospace';
  const textWidth = context.measureText(label).width;
  context.fillStyle = '#ffffff';
  context.fillRect(mid.x - textWidth / 2 - 4, mid.y - 14, textWidth + 8, 15);
  context.strokeStyle = '#5b3a8c';
  context.strokeRect(mid.x - textWidth / 2 - 4, mid.y - 14, textWidth + 8, 15);
  context.fillStyle = '#5b3a8c';
  context.fillText(label, mid.x - textWidth / 2, mid.y - 3);
}

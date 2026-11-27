import { useEffect, useRef } from 'react';
import type { Mesh, Vec3 } from './mesh-core';
import { ModelerViewport, type ViewPreset, type ViewportState } from './viewport-3d';

interface Viewport3DProps {
  state: ViewportState;
  onReady: (viewport: ModelerViewport | null) => void;
  onPickObject: (id: string | null, additive: boolean) => void;
  onPickFace: (faceIndex: number, additive: boolean) => void;
  onPickVertex: (vertexIndex: number, additive: boolean) => void;
  onTransform: (id: string, transform: { position: Vec3; rotation: Vec3; scale: Vec3 }) => void;
  onMeshEdit: (id: string, mesh: Mesh) => void;
  onPlacementMove?: (point: Vec3) => void;
  onPlacementCommit?: (point: Vec3) => void;
}

const NAV_CUBE: { preset: ViewPreset; label: string; hint: string }[] = [
  { preset: 'top', label: 'TOP', hint: 'Top view (numpad 7)' },
  { preset: 'front', label: 'FRONT', hint: 'Front view (numpad 1)' },
  { preset: 'right', label: 'RIGHT', hint: 'Right view (numpad 3)' },
  { preset: 'left', label: 'LEFT', hint: 'Left view' },
  { preset: 'back', label: 'BACK', hint: 'Back view' },
  { preset: 'bottom', label: 'BOT', hint: 'Bottom view' },
  { preset: 'iso', label: 'ISO', hint: 'Isometric view' },
];

/** Thin React wrapper; the controller owns all three.js objects. */
export function Viewport3D({
  state,
  onReady,
  onPickObject,
  onPickFace,
  onPickVertex,
  onTransform,
  onMeshEdit,
  onPlacementMove,
  onPlacementCommit,
}: Viewport3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<ModelerViewport | null>(null);
  const callbacksRef = useRef({
    onPickObject,
    onPickFace,
    onPickVertex,
    onTransform,
    onMeshEdit,
    onPlacementMove,
    onPlacementCommit,
  });
  callbacksRef.current = {
    onPickObject,
    onPickFace,
    onPickVertex,
    onTransform,
    onMeshEdit,
    onPlacementMove,
    onPlacementCommit,
  };

  useEffect(() => {
    if (!canvasRef.current || !containerRef.current) return;
    const viewport = new ModelerViewport(canvasRef.current, containerRef.current, {
      onPickObject: (id, additive) => callbacksRef.current.onPickObject(id, additive),
      onPickFace: (faceIndex, additive) => callbacksRef.current.onPickFace(faceIndex, additive),
      onPickVertex: (vertexIndex, additive) => callbacksRef.current.onPickVertex(vertexIndex, additive),
      onTransform: (id, transform) => callbacksRef.current.onTransform(id, transform),
      onMeshEdit: (id, mesh) => callbacksRef.current.onMeshEdit(id, mesh),
      onStatus: () => undefined,
      onPlacementMove: (point) => callbacksRef.current.onPlacementMove?.(point),
      onPlacementCommit: (point) => callbacksRef.current.onPlacementCommit?.(point),
    });
    viewportRef.current = viewport;
    onReady(viewport);
    return () => {
      onReady(null);
      viewport.dispose();
      viewportRef.current = null;
    };
    // The viewport is created once; state syncing happens below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    viewportRef.current?.sync(state);
  }, [state]);

  return (
    <div ref={containerRef} className="mws-viewport" data-testid="modeler-viewport">
      <canvas ref={canvasRef} className="mws-canvas" />
      <div className="mws-viewport-corner" aria-hidden>
        <span className="mws-axis-label mws-axis-x">X</span>
        <span className="mws-axis-label mws-axis-y">Y</span>
        <span className="mws-axis-label mws-axis-z">Z</span>
      </div>
      {/* Real navigation cube: each face calls the same camera preset the
          numpad shortcuts use, so the control label and the action agree. */}
      <div className="mws-navcube" role="group" aria-label="Navigation cube">
        {NAV_CUBE.map((entry) => (
          <button
            key={entry.preset}
            type="button"
            className="mws-navcube-face"
            title={entry.hint}
            onClick={() => viewportRef.current?.setViewPreset(entry.preset)}
          >
            {entry.label}
          </button>
        ))}
      </div>
    </div>
  );
}

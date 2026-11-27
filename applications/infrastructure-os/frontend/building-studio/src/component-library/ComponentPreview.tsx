import { useEffect, useRef, useState } from 'react';
import { Box, Grid3x3, Maximize2, RotateCcw, Sun } from 'lucide-react';
import {
  BACKGROUND_PRESETS,
  ComponentPreview as PreviewScene,
  DEFAULT_PREVIEW_SETTINGS,
  type PreviewBackground,
  type PreviewLighting,
  type PreviewProjection,
  type PreviewSettings,
  type PreviewView,
} from './preview3d';

const VIEWS: { value: PreviewView; label: string }[] = [
  { value: 'iso', label: '3D' },
  { value: 'front', label: 'Front' },
  { value: 'side', label: 'Side' },
  { value: 'top', label: 'Top' },
  { value: 'back', label: 'Back' },
];

const LIGHTING: { value: PreviewLighting; label: string }[] = [
  { value: 'studio', label: 'Studio' },
  { value: 'daylight', label: 'Daylight' },
  { value: 'soft', label: 'Soft' },
  { value: 'contrast', label: 'Contrast' },
];

export function ComponentPreview({
  name,
  kind,
  widthMm,
  depthMm,
  heightMm,
  color,
  props,
}: {
  name: string;
  kind: string;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  color: string;
  props?: Record<string, unknown>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<PreviewScene | null>(null);
  const [settings, setSettings] = useState<PreviewSettings>({ ...DEFAULT_PREVIEW_SETTINGS });
  const [view, setView] = useState<PreviewView>('iso');

  useEffect(() => {
    if (!canvasRef.current || !containerRef.current) return;
    const scene = new PreviewScene({ canvas: canvasRef.current, container: containerRef.current });
    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setComponent({ kind, widthMm, depthMm, heightMm, color, props });
  }, [kind, widthMm, depthMm, heightMm, color, props]);

  useEffect(() => {
    sceneRef.current?.setSettings(settings);
  }, [settings]);

  useEffect(() => {
    sceneRef.current?.setProjection(settings.projection);
  }, [settings.projection]);

  const pickBackground = (background: PreviewBackground) => setSettings((current) => ({ ...current, background }));

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-hairline/70 bg-[#0F171F]">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline/60 px-2.5 py-2">
        <div className="min-w-0">
          <p className="truncate text-[12px] font-semibold text-ink">{name}</p>
          <p className="text-[9.5px] uppercase tracking-[0.12em] text-ink-faint">Real 3D preview · parametric</p>
        </div>
        <div className="flex items-center gap-1">
          {VIEWS.map((entry) => (
            <button
              key={entry.value}
              type="button"
              onClick={() => {
                setView(entry.value);
                sceneRef.current?.frame(entry.value);
              }}
              className={`h-6 rounded border px-1.5 text-[10px] transition-colors ${
                view === entry.value
                  ? 'border-[var(--accent)]/60 bg-[var(--accent)]/10 accent-text'
                  : 'border-hairline-strong/50 text-ink-muted hover:text-ink'
              }`}
            >
              {entry.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setView('iso');
              sceneRef.current?.reset();
            }}
            className="h-6 rounded border border-hairline-strong/50 px-1.5 text-ink-muted hover:text-ink"
            aria-label="Reset camera"
            title="Reset camera"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      </header>

      <div ref={containerRef} className="relative min-h-[260px] flex-1">
        <canvas ref={canvasRef} className="block h-full w-full touch-none" aria-label={`3D preview of ${name}`} />
        <div className="pointer-events-none absolute left-2 top-2 rounded bg-black/25 px-1.5 py-0.5 text-[9px] text-white/90">
          Drag to orbit · scroll to zoom · right-drag to pan
        </div>
        <div className="pointer-events-none absolute bottom-2 right-2 rounded bg-black/25 px-1.5 py-0.5 text-[9px] text-white/90">
          {widthMm} × {depthMm} × {heightMm} mm
        </div>
      </div>

      <div className="space-y-2 border-t border-hairline/60 px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[9px] uppercase tracking-[0.12em] text-ink-faint">Preview background</span>
          {BACKGROUND_PRESETS.map((preset) => (
            <button
              key={preset.value}
              type="button"
              onClick={() => pickBackground(preset.value)}
              className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                settings.background === preset.value ? 'border-white ring-1 ring-[var(--accent)]' : 'border-white/40'
              }`}
              style={{ background: preset.color }}
              title={preset.label}
              aria-label={`${preset.label} background`}
            />
          ))}
          <label className="relative h-5 w-5 cursor-pointer overflow-hidden rounded-full border border-white/40" title="Custom background colour">
            <input
              type="color"
              value={settings.customColor}
              onChange={(event) => setSettings((current) => ({ ...current, background: 'custom', customColor: event.target.value }))}
              className="absolute -left-2 -top-2 h-9 w-9 cursor-pointer border-0 bg-transparent p-0"
              aria-label="Custom preview background colour"
            />
            <span className="pointer-events-none absolute inset-0 rounded-full" style={{ background: settings.background === 'custom' ? settings.customColor : 'conic-gradient(#f87171, #facc15, #4ade80, #22d3ee, #a78bfa, #f87171)' }} />
          </label>
          <label className="ml-1 flex items-center gap-1 text-[10px] text-ink-muted">
            <input
              type="checkbox"
              checked={settings.gradient}
              onChange={(event) => setSettings((current) => ({ ...current, gradient: event.target.checked }))}
            />
            Gradient
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10px] text-ink-muted">
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={settings.grid}
              onChange={(event) => setSettings((current) => ({ ...current, grid: event.target.checked }))}
            />
            <Grid3x3 className="h-3 w-3" /> Grid
          </label>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={settings.ground}
              onChange={(event) => setSettings((current) => ({ ...current, ground: event.target.checked }))}
            />
            <Box className="h-3 w-3" /> Ground
          </label>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={settings.wireframe}
              onChange={(event) => setSettings((current) => ({ ...current, wireframe: event.target.checked }))}
            />
            Wireframe
          </label>
          <label className="flex items-center gap-1">
            <Sun className="h-3 w-3" />
            <select
              value={settings.lighting}
              onChange={(event) => setSettings((current) => ({ ...current, lighting: event.target.value as PreviewLighting }))}
              className="h-6 rounded border border-hairline-strong/60 bg-surface px-1 text-[10px] text-ink"
              aria-label="Preview lighting"
            >
              {LIGHTING.map((entry) => (
                <option key={entry.value} value={entry.value}>{entry.label}</option>
              ))}
            </select>
          </label>
          <div className="ml-auto flex items-center gap-1">
            {(['perspective', 'orthographic'] as PreviewProjection[]).map((projection) => (
              <button
                key={projection}
                type="button"
                onClick={() => setSettings((current) => ({ ...current, projection }))}
                className={`h-6 rounded border px-1.5 text-[9.5px] ${
                  settings.projection === projection
                    ? 'border-[var(--accent)]/60 accent-text'
                    : 'border-hairline-strong/50 text-ink-muted hover:text-ink'
                }`}
              >
                {projection === 'perspective' ? '3D' : 'Ortho'}
              </button>
            ))}
            <button
              type="button"
              onClick={() => sceneRef.current?.frame(view)}
              className="h-6 rounded border border-hairline-strong/50 px-1.5 text-ink-muted hover:text-ink"
              aria-label="Fit preview to panel"
              title="Fit to panel"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useId, useMemo, useState } from 'react';
import { Check, Pipette, Plus, RotateCcw } from 'lucide-react';

/**
 * Colour selection architecture for engineering workspaces.
 *
 * Supports HEX, RGB and HSL entry plus opacity, curated technical presets,
 * recently used colours and a saved custom palette. Values are emitted as
 * CSS colour strings so 2D canvas and 3D materials can consume them directly.
 */

const PRESETS = [
  '#F1F6FC', '#8EA2B7', '#465664', '#0A111A',
  '#4B98FF', '#246BCE', '#A1D0FF', '#1D527F',
  '#1FC9BC', '#0F9F9A', '#55E0D2', '#164E59',
  '#F2942B', '#FFAA4D', '#FFC36E', '#B75C20',
  '#9376F5', '#B39AFF', '#583DB3', '#402D85',
  '#32B77D', '#53D69B', '#83E5B4', '#176D4B',
  '#F06A6A', '#FF8585', '#F08A5D', '#8F303A',
];

const RECENT_KEY = 'ess.color.recent';
const SAVED_KEY = 'ess.color.saved';

function readList(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === 'string').slice(0, 24) : [];
  } catch {
    return [];
  }
}

function writeList(key: string, values: string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(values.slice(0, 24)));
  } catch {
    /* palette persistence is best-effort */
  }
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((char) => char + char).join('') : clean;
  const value = full.padEnd(6, '0').slice(0, 6);
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function splitAlpha(color: string): { hex: string; alpha: number } {
  const rgba = color.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\s*\)/i);
  if (rgba) {
    const toHex = (part: string) => Number(part).toString(16).padStart(2, '0');
    return {
      hex: `#${toHex(rgba[1])}${toHex(rgba[2])}${toHex(rgba[3])}`,
      alpha: rgba[4] !== undefined ? Number(rgba[4]) : 1,
    };
  }
  const hex = color.startsWith('#') ? color.slice(0, 7) : '#4B98FF';
  return { hex: hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex, alpha: 1 };
}

function toHsl(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return `${Math.round(h * 360)}°, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%`;
}

export function ColorField({
  value,
  onChange,
  label = 'Colour',
  disabled = false,
  compact = false,
}: {
  value: string;
  onChange: (next: string) => void;
  label?: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  const id = useId();
  const { hex, alpha } = useMemo(() => splitAlpha(value), [value]);
  const [hexDraft, setHexDraft] = useState(hex);
  const [recent, setRecent] = useState<string[]>(() => readList(RECENT_KEY));
  const [saved, setSaved] = useState<string[]>(() => readList(SAVED_KEY));

  const commit = (nextHex: string, nextAlpha = alpha) => {
    const normalised = nextHex.startsWith('#') ? nextHex : `#${nextHex}`;
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(normalised)) return;
    const output = nextAlpha < 1 ? hexToRgba(normalised, nextAlpha) : normalised;
    setHexDraft(normalised);
    const nextRecent = [normalised, ...recent.filter((entry) => entry.toLowerCase() !== normalised.toLowerCase())].slice(0, 12);
    setRecent(nextRecent);
    writeList(RECENT_KEY, nextRecent);
    onChange(output);
  };

  const saveCustom = () => {
    const next = [hex, ...saved.filter((entry) => entry.toLowerCase() !== hex.toLowerCase())].slice(0, 16);
    setSaved(next);
    writeList(SAVED_KEY, next);
  };

  return (
    <div className={`flex flex-col gap-2 ${compact ? 'text-[11px]' : 'text-xs'}`}>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[10px] font-medium uppercase tracking-[0.12em] text-ink-muted">
          {label}
        </label>
        <span className="numeric font-mono text-[10px] text-ink-faint">{alpha < 1 ? `${hex} · ${Math.round(alpha * 100)}%` : hex.toUpperCase()}</span>
      </div>

      <div className="flex items-center gap-1.5">
        <span
          className="relative h-8 w-8 shrink-0 overflow-hidden rounded-md border border-hairline-strong"
          style={{ background: value }}
        >
          <input
            id={id}
            type="color"
            value={hex}
            disabled={disabled}
            onChange={(event) => commit(event.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            aria-label={`${label} swatch`}
          />
          <Pipette className="pointer-events-none absolute inset-0 m-auto h-3.5 w-3.5 text-white/70 mix-blend-difference" />
        </span>
        <input
          value={hexDraft}
          disabled={disabled}
          onChange={(event) => setHexDraft(event.target.value)}
          onBlur={() => commit(hexDraft)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit(hexDraft);
          }}
          spellCheck={false}
          className="h-8 min-w-0 flex-1 rounded-md border border-hairline-strong bg-surface px-2 font-mono text-[11px] uppercase text-ink focus:border-accent/60 focus:outline-none"
          aria-label={`${label} hex value`}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={saveCustom}
          title="Save to custom palette"
          className="flex h-8 w-7 items-center justify-center rounded-md border border-hairline-strong text-ink-faint hover:text-ink disabled:opacity-40"
          aria-label="Save colour to custom palette"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[10px]">
        <div className="rounded-md border border-hairline/70 bg-surface/60 px-2 py-1">
          <p className="text-ink-faint">RGB</p>
          <p className="numeric font-mono text-ink-soft">
            {parseInt(hex.slice(1, 3), 16)}, {parseInt(hex.slice(3, 5), 16)}, {parseInt(hex.slice(5, 7), 16)}
          </p>
        </div>
        <div className="rounded-md border border-hairline/70 bg-surface/60 px-2 py-1">
          <p className="text-ink-faint">HSL</p>
          <p className="numeric font-mono text-ink-soft">{toHsl(hex)}</p>
        </div>
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[10px] text-ink-faint">Opacity</span>
          <span className="numeric text-[10px] text-ink-muted">{Math.round(alpha * 100)}%</span>
        </div>
        <input
          type="range"
          min={5}
          max={100}
          value={Math.round(alpha * 100)}
          disabled={disabled}
          onChange={(event) => {
            const nextAlpha = Number(event.target.value) / 100;
            onChange(nextAlpha < 1 ? hexToRgba(hex, nextAlpha) : hex);
          }}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-surface-hover accent-[var(--accent)]"
          aria-label={`${label} opacity`}
        />
      </div>

      <div>
        <p className="mb-1 text-[10px] text-ink-faint">Technical presets</p>
        <div className="grid grid-cols-10 gap-1">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={disabled}
              onClick={() => commit(preset)}
              title={preset}
              aria-label={`Use colour ${preset}`}
              className={`flex h-4 w-full items-center justify-center rounded-[3px] border ${
                preset.toLowerCase() === hex.toLowerCase() ? 'border-white/80' : 'border-black/40'
              } transition-transform hover:scale-110 disabled:opacity-40`}
              style={{ background: preset }}
            >
              {preset.toLowerCase() === hex.toLowerCase() ? <Check className="h-2.5 w-2.5 text-white mix-blend-difference" /> : null}
            </button>
          ))}
        </div>
      </div>

      {recent.length ? (
        <div>
          <div className="mb-1 flex items-center justify-between">
            <p className="text-[10px] text-ink-faint">Recent</p>
            <button
              type="button"
              onClick={() => {
                setRecent([]);
                writeList(RECENT_KEY, []);
              }}
              className="flex items-center gap-1 text-[10px] text-ink-faint hover:text-ink-soft"
            >
              <RotateCcw className="h-2.5 w-2.5" /> clear
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {recent.map((entry) => (
              <button
                key={entry}
                type="button"
                onClick={() => commit(entry)}
                className="h-4 w-4 rounded-[3px] border border-black/40 hover:scale-110"
                style={{ background: entry }}
                aria-label={`Use recent colour ${entry}`}
              />
            ))}
          </div>
        </div>
      ) : null}

      {saved.length ? (
        <div>
          <p className="mb-1 text-[10px] text-ink-faint">Saved palette</p>
          <div className="flex flex-wrap gap-1">
            {saved.map((entry) => (
              <button
                key={entry}
                type="button"
                onClick={() => commit(entry)}
                className="h-4 w-4 rounded-[3px] border border-white/25 hover:scale-110"
                style={{ background: entry }}
                aria-label={`Use saved colour ${entry}`}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

import { useRef, useState } from 'react';
import { Check, Palette, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import { ColorField } from '@/components/ui/ColorField';
import {
  DEFAULT_APPEARANCE,
  readAppearance,
  saveAppearance,
  type AccentOverride,
  type AmbientLevel,
  type Appearance,
  type ChartPaletteKey,
  type Density,
  type MotionPreference,
} from '@/lib/theme';

const ACCENTS: { value: AccentOverride; label: string; color: string }[] = [
  { value: 'module', label: 'Workspace identity', color: 'linear-gradient(120deg,#4B98FF,#1FC9BC,#F2942B)' },
  { value: 'blue', label: 'Engineering blue', color: '#4B98FF' },
  { value: 'teal', label: 'Coordination teal', color: '#1FC9BC' },
  { value: 'amber', label: 'Construction amber', color: '#F2942B' },
  { value: 'violet', label: 'Planning violet', color: '#9376F5' },
  { value: 'emerald', label: 'Verified emerald', color: '#32B77D' },
];

const PALETTES: { value: ChartPaletteKey; label: string; colors: string[] }[] = [
  { value: 'engineering', label: 'Engineering', colors: ['#4B98FF', '#1FC9BC', '#9376F5', '#F2942B', '#32B77D'] },
  { value: 'spectrum', label: 'Spectrum', colors: ['#F2942B', '#4B98FF', '#32B77D', '#9376F5', '#1FC9BC'] },
  { value: 'cool', label: 'Cool technical', colors: ['#4B98FF', '#1FC9BC', '#73B5FF', '#9376F5', '#32B77D'] },
];

function OptionRow<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <div className="mb-1.5">
        <p className="text-[11px] font-semibold text-ink-soft">{label}</p>
        {hint ? <p className="text-[10.5px] text-ink-faint">{hint}</p> : null}
      </div>
      <div className="grid grid-cols-3 gap-1 rounded-lg border border-hairline/70 bg-surface/50 p-1">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              aria-pressed={active}
              className={`rounded-md px-2 py-1.5 text-[11px] transition-colors ${
                active ? 'bg-surface-hover text-ink shadow-sm' : 'text-ink-muted hover:bg-surface-hover/50 hover:text-ink-soft'
              }`}
            >
              {active ? <Check className="mr-1 inline h-3 w-3 accent-text" /> : null}
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AppearancePanel() {
  const [appearance, setAppearance] = useState<Appearance>(() => readAppearance());
  const latest = useRef(appearance);

  const update = (patch: Partial<Appearance>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setAppearance(next);
    saveAppearance(next);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2 rounded-lg border border-hairline/70 bg-surface/40 px-3 py-2">
        <Palette className="mt-0.5 h-4 w-4 shrink-0 accent-text" />
        <p className="text-[11px] leading-relaxed text-ink-muted">
          Workspace appearance is stored on this workstation. Each module keeps its own accent and ambient
          atmosphere; these preferences control density, motion and chart colour.
        </p>
      </div>

      <div>
        <p className="mb-2 text-[11px] font-semibold text-ink-soft">Accent identity</p>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {ACCENTS.map((accent) => {
            const active = appearance.accent === accent.value;
            return (
              <button
                key={accent.value}
                type="button"
                onClick={() => update({ accent: accent.value })}
                aria-pressed={active}
                className={`flex items-center gap-2 rounded-lg border px-2 py-2 text-left text-[11px] transition-colors ${
                  active ? 'accent-border bg-surface-hover text-ink' : 'border-hairline/70 text-ink-muted hover:bg-surface-hover/50'
                }`}
              >
                <span
                  className="h-4 w-4 shrink-0 rounded-[4px] border border-white/15"
                  style={{ background: accent.color }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate">{accent.label}</span>
                {active ? <Check className="h-3 w-3 shrink-0 accent-text" /> : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <OptionRow<AmbientLevel>
          label="Ambient depth"
          hint="Colour atmosphere behind the workspace"
          value={appearance.ambient}
          onChange={(value) => update({ ambient: value })}
          options={[
            { value: 'subtle', label: 'Subtle' },
            { value: 'balanced', label: 'Balanced' },
            { value: 'vivid', label: 'Vivid' },
          ]}
        />
        <OptionRow<Density>
          label="Data density"
          hint="Table and panel spacing"
          value={appearance.density}
          onChange={(value) => update({ density: value })}
          options={[
            { value: 'comfortable', label: 'Comfortable' },
            { value: 'compact', label: 'Compact' },
          ]}
        />
      </div>

      <OptionRow<MotionPreference>
        label="Motion"
        hint="Animations respect the operating system preference by default"
        value={appearance.motion}
        onChange={(value) => update({ motion: value })}
        options={[
          { value: 'system', label: 'System default' },
          { value: 'reduced', label: 'Reduced motion' },
        ]}
      />

      <div>
        <p className="mb-1.5 text-[11px] font-semibold text-ink-soft">Chart palette</p>
        <div className="space-y-1.5">
          {PALETTES.map((palette) => {
            const active = appearance.chartPalette === palette.value;
            return (
              <button
                key={palette.value}
                type="button"
                onClick={() => update({ chartPalette: palette.value })}
                aria-pressed={active}
                className={`flex w-full items-center gap-3 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  active ? 'accent-border bg-surface-hover' : 'border-hairline/70 hover:bg-surface-hover/50'
                }`}
              >
                <span className="flex gap-0.5" aria-hidden>
                  {palette.colors.map((color) => (
                    <span key={color} className="h-3.5 w-3.5 rounded-[3px]" style={{ background: color }} />
                  ))}
                </span>
                <span className={`flex-1 text-[11px] ${active ? 'text-ink' : 'text-ink-muted'}`}>{palette.label}</span>
                {active ? <Check className="h-3 w-3 accent-text" /> : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-hairline/70 bg-surface/40 p-3">
        <div className="mb-2 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-ink-soft">Drawing defaults</p>
            <p className="text-[10.5px] text-ink-faint">Applied to new objects created in the CAD studio</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <ColorField
            label="New object colour"
            value={appearance.drawingColor}
            onChange={(value) => update({ drawingColor: value })}
            compact
          />
          <ColorField
            label="Canvas background"
            value={appearance.canvasColor}
            onChange={(value) => update({ canvasColor: value })}
            compact
          />
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-ink-faint">
          Drawing colours are a separate system from interface accents: layers, objects and annotations can use any
          custom colour independently of the workspace theme.
        </p>
      </div>

      <div className="flex items-center justify-between border-t border-hairline/70 pt-3">
        <p className="text-[10.5px] text-ink-faint">Preferences apply immediately.</p>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            latest.current = DEFAULT_APPEARANCE;
            setAppearance(DEFAULT_APPEARANCE);
            saveAppearance(DEFAULT_APPEARANCE);
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset appearance
        </Button>
      </div>
    </div>
  );
}

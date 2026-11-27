/**
 * ESSENZIAT workspace theming.
 *
 * Each top-level workspace gets its own accent and ambient composition while
 * remaining part of one visual language. Engineering canvas colours are a
 * separate system (see appearance.drawingColor and the ColorField component).
 */

export type ModuleKey =
  | 'command'
  | 'delivery'
  | 'engineering'
  | 'commercial'
  | 'site'
  | 'supply'
  | 'finance'
  | 'information'
  | 'admin';

export interface ModuleTheme {
  key: ModuleKey;
  label: string;
  /** Primary accent used for charts, rails and focus states. */
  accent: string;
  /** Secondary accent for gradients. */
  accent2: string;
  /** Ambient atmospheric hue, used behind the workspace. */
  atmosphere: string;
}

export const MODULE_THEMES: Record<ModuleKey, ModuleTheme> = {
  command: { key: 'command', label: 'Command Center', accent: '#4B98FF', accent2: '#9376F5', atmosphere: '#246BCE' },
  delivery: { key: 'delivery', label: 'Project Delivery', accent: '#4B98FF', accent2: '#1FC9BC', atmosphere: '#29568C' },
  engineering: { key: 'engineering', label: 'Engineering Studio', accent: '#1FC9BC', accent2: '#4B98FF', atmosphere: '#0F7779' },
  commercial: { key: 'commercial', label: 'Quantity & Commercial', accent: '#F2942B', accent2: '#F08A5D', atmosphere: '#B75C20' },
  site: { key: 'site', label: 'Site Operations', accent: '#F08A5D', accent2: '#F2942B', atmosphere: '#C94A36' },
  supply: { key: 'supply', label: 'Supply Chain', accent: '#FFAA4D', accent2: '#9376F5', atmosphere: '#B75C20' },
  finance: { key: 'finance', label: 'Finance & Controls', accent: '#32B77D', accent2: '#4B98FF', atmosphere: '#176D4B' },
  information: { key: 'information', label: 'Information Hub', accent: '#9376F5', accent2: '#4B98FF', atmosphere: '#583DB3' },
  admin: { key: 'admin', label: 'Administration', accent: '#8EA2B7', accent2: '#4B98FF', atmosphere: '#465664' },
};

const MODULE_ROUTES: { prefix: string; module: ModuleKey }[] = [
  { prefix: '/design', module: 'engineering' },
  { prefix: '/viewer', module: 'engineering' },
  { prefix: '/drawings', module: 'engineering' },
  { prefix: '/takeoff', module: 'commercial' },
  { prefix: '/boq', module: 'commercial' },
  { prefix: '/resources/contracts', module: 'commercial' },
  { prefix: '/resources/contractors', module: 'commercial' },
  { prefix: '/resources/suppliers', module: 'supply' },
  { prefix: '/procurement', module: 'supply' },
  { prefix: '/inventory', module: 'supply' },
  { prefix: '/site', module: 'site' },
  { prefix: '/labour', module: 'site' },
  { prefix: '/equipment', module: 'site' },
  { prefix: '/quality', module: 'site' },
  { prefix: '/safety', module: 'site' },
  { prefix: '/resources/site-diaries', module: 'site' },
  { prefix: '/finance', module: 'finance' },
  { prefix: '/billing', module: 'finance' },
  { prefix: '/analytics', module: 'finance' },
  { prefix: '/schedule', module: 'delivery' },
  { prefix: '/projects', module: 'command' },
  { prefix: '/settings', module: 'admin' },
  { prefix: '/documents', module: 'information' },
  { prefix: '/rfis', module: 'information' },
  { prefix: '/approvals', module: 'information' },
  { prefix: '/meetings', module: 'information' },
  { prefix: '/messages', module: 'information' },
  { prefix: '/reports', module: 'information' },
  { prefix: '/automation', module: 'information' },
  { prefix: '/assistant', module: 'information' },
  { prefix: '/client-portal', module: 'information' },
];

export function moduleForPath(pathname: string): ModuleTheme {
  const match = MODULE_ROUTES.find(
    (entry) => pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`),
  );
  return MODULE_THEMES[match?.module ?? 'command'];
}

/* ------------------------------------------------------------------ *
 * Chart palettes
 * ------------------------------------------------------------------ */

export const CHART_PALETTES = {
  engineering: ['#4B98FF', '#1FC9BC', '#9376F5', '#F2942B', '#32B77D', '#F06A6A', '#73B5FF', '#B39AFF'],
  spectrum: ['#F2942B', '#4B98FF', '#32B77D', '#9376F5', '#1FC9BC', '#F06A6A', '#FFAA4D', '#B39AFF'],
  cool: ['#4B98FF', '#1FC9BC', '#73B5FF', '#9376F5', '#32B77D', '#8EA2B7', '#B39AFF', '#F08A5D'],
} as const;

export type ChartPaletteKey = keyof typeof CHART_PALETTES;

/** Semantic data colours — consistent across every chart. */
export const SERIES = {
  planned: '#4B98FF',
  actual: '#1FC9BC',
  forecast: '#9376F5',
  completed: '#32B77D',
  delayed: '#F2942B',
  critical: '#F06A6A',
  neutral: '#8EA2B7',
  budget: '#3D536B',
} as const;

/* ------------------------------------------------------------------ *
 * Appearance preferences
 * ------------------------------------------------------------------ */

export type Density = 'comfortable' | 'compact';
export type AmbientLevel = 'balanced' | 'subtle' | 'vivid';
export type MotionPreference = 'system' | 'reduced';
export type AccentOverride = 'module' | 'blue' | 'amber' | 'violet' | 'emerald' | 'teal';

export interface Appearance {
  density: Density;
  ambient: AmbientLevel;
  motion: MotionPreference;
  accent: AccentOverride;
  chartPalette: ChartPaletteKey;
  /** Default colour applied to new drawing objects. */
  drawingColor: string;
  /** Background of the engineering canvas preview. */
  canvasColor: string;
}

const STORAGE_KEY = 'ess.appearance';

export const DEFAULT_APPEARANCE: Appearance = {
  density: 'comfortable',
  ambient: 'balanced',
  motion: 'system',
  accent: 'module',
  chartPalette: 'engineering',
  drawingColor: '#7DD3FC',
  canvasColor: '#0A121B',
};

export function readAppearance(): Appearance {
  if (typeof window === 'undefined') return DEFAULT_APPEARANCE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_APPEARANCE;
    return { ...DEFAULT_APPEARANCE, ...(JSON.parse(raw) as Partial<Appearance>) };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function applyAppearance(appearance: Appearance = readAppearance()): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.density = appearance.density;
  root.dataset.ambient = appearance.ambient;
  root.dataset.motion = appearance.motion;
  if (appearance.accent === 'module') delete root.dataset.accent;
  else root.dataset.accent = appearance.accent;
  root.dataset.chartPalette = appearance.chartPalette;
}

export function saveAppearance(appearance: Appearance): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
  } catch {
    /* preferences are non-critical */
  }
  applyAppearance(appearance);
}

export function chartPalette(kind?: ChartPaletteKey): readonly string[] {
  return CHART_PALETTES[kind ?? readAppearance().chartPalette] ?? CHART_PALETTES.engineering;
}

export function moduleAccent(pathname: string): string {
  return moduleForPath(pathname).accent;
}

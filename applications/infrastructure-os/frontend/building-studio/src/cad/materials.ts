/**
 * Engineering material system.
 *
 * Materials are plain data so they can be persisted, edited in the BIM
 * inspector and reused by quantity, clash and scene modules. Full-spectrum
 * colours are allowed: engineering materials are not limited to theme tokens.
 */

export interface MaterialDefinition {
  id: string;
  name: string;
  category: 'concrete' | 'steel' | 'glass' | 'timber' | 'masonry' | 'stone' | 'metal' | 'generic';
  color: string;
  opacity: number;
  roughness: number;
  metalness: number;
  /** kg/m³ — used by geometry-derived mass where a volume is known. */
  densityKgM3: number;
  /** Thermal conductivity W/mK, informative only. */
  thermalConductivity?: number;
  isCustom?: boolean;
}

export const MATERIAL_LIBRARY: MaterialDefinition[] = [
  { id: 'mat-concrete', name: 'Concrete', category: 'concrete', color: '#B8BCC2', opacity: 1, roughness: 0.9, metalness: 0.02, densityKgM3: 2400, thermalConductivity: 1.7 },
  { id: 'mat-reinforced-concrete', name: 'Reinforced concrete', category: 'concrete', color: '#A7A9AC', opacity: 1, roughness: 0.85, metalness: 0.05, densityKgM3: 2500, thermalConductivity: 2.3 },
  { id: 'mat-structural-steel', name: 'Structural steel', category: 'steel', color: '#5F6A76', opacity: 1, roughness: 0.45, metalness: 0.85, densityKgM3: 7850, thermalConductivity: 50 },
  { id: 'mat-glass', name: 'Glass', category: 'glass', color: '#A8D8F0', opacity: 0.35, roughness: 0.05, metalness: 0.1, densityKgM3: 2500 },
  { id: 'mat-timber', name: 'Timber', category: 'timber', color: '#C58B5A', opacity: 1, roughness: 0.75, metalness: 0.02, densityKgM3: 650, thermalConductivity: 0.14 },
  { id: 'mat-brick', name: 'Brick', category: 'masonry', color: '#B5643F', opacity: 1, roughness: 0.95, metalness: 0, densityKgM3: 1800, thermalConductivity: 0.6 },
  { id: 'mat-masonry', name: 'Masonry block', category: 'masonry', color: '#C9C3B6', opacity: 1, roughness: 0.95, metalness: 0, densityKgM3: 1450, thermalConductivity: 0.5 },
  { id: 'mat-stone', name: 'Stone', category: 'stone', color: '#9A9A94', opacity: 1, roughness: 0.8, metalness: 0.02, densityKgM3: 2600, thermalConductivity: 2.2 },
  { id: 'mat-aluminium', name: 'Aluminium', category: 'metal', color: '#C8CED4', opacity: 1, roughness: 0.3, metalness: 0.9, densityKgM3: 2700, thermalConductivity: 205 },
  { id: 'mat-generic', name: 'Generic / custom', category: 'generic', color: '#7FB2F0', opacity: 1, roughness: 0.6, metalness: 0.1, densityKgM3: 1000 },
];

export function materialById(id: string | undefined | null, extra: readonly MaterialDefinition[] = []): MaterialDefinition {
  const all = [...MATERIAL_LIBRARY, ...extra];
  return all.find((material) => material.id === id) ?? all[all.length - 1];
}

export function customMaterial(input: Partial<MaterialDefinition> & { name: string }): MaterialDefinition {
  return {
    id: `mat-custom-${input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Math.random().toString(36).slice(2, 6)}`,
    name: input.name,
    category: input.category ?? 'generic',
    color: input.color ?? '#7FB2F0',
    opacity: input.opacity ?? 1,
    roughness: input.roughness ?? 0.6,
    metalness: input.metalness ?? 0.1,
    densityKgM3: input.densityKgM3 ?? 1000,
    isCustom: true,
  };
}

/** Mass in kg for a solid volume given in mm³. */
export function massKg(volumeMm3: number, densityKgM3: number): number {
  return (volumeMm3 / 1_000_000_000) * densityKgM3;
}

// Construction material catalog — Indian / Delhi context.
// Prices are indicative 2026 retail rates (INR) and are user-editable in the
// studio; densities follow IS / typical Indian practice. Nothing here is
// authoritative — the builder always overrides with their own quote.

export type MaterialUnit = 'kg' | 'tonne' | 'm3' | 'm2' | 'litre' | 'bag' | 'piece' | 'sqft';

export interface MaterialSpec {
  id: string;
  name: string;
  category: string;
  densityKgM3: number;
  priceInr: number;
  unit: MaterialUnit;
  packSize?: number; // for bags: kg per bag
  defaultColor: string;
  note?: string;
  /** Embodied carbon factor; falls back to a category average when omitted. */
  carbonKgPerUnit?: number;
}

export const MATERIALS: MaterialSpec[] = [
  { id: 'concrete_m20', name: 'Concrete M20 (1:1.5:3)', category: 'Concrete', densityKgM3: 2400, priceInr: 6200, unit: 'm3', defaultColor: '#a8a9ad', note: 'Slabs, beams, footings' },
  { id: 'concrete_m25', name: 'Concrete M25 (1:1:2)', category: 'Concrete', densityKgM3: 2400, priceInr: 6900, unit: 'm3', defaultColor: '#9ea0a4', note: 'Columns, shear walls' },
  { id: 'concrete_m30', name: 'Concrete M30', category: 'Concrete', densityKgM3: 2450, priceInr: 7600, unit: 'm3', defaultColor: '#93959a' },
  { id: 'cement_opc53', name: 'Cement OPC 53 (50 kg bag)', category: 'Binder', densityKgM3: 1440, priceInr: 395, unit: 'bag', packSize: 50, defaultColor: '#d9d5cc', note: 'Delhi retail ≈ ₹395/bag' },
  { id: 'cement_ppc', name: 'Cement PPC (50 kg bag)', category: 'Binder', densityKgM3: 1440, priceInr: 360, unit: 'bag', packSize: 50, defaultColor: '#ddd8cf' },
  { id: 'steel_fe500', name: 'TMT Rebar Fe500D', category: 'Steel', densityKgM3: 7850, priceInr: 72, unit: 'kg', defaultColor: '#6b7280', note: 'Delhi ≈ ₹70-74/kg' },
  { id: 'steel_structural', name: 'Structural steel IS 2062', category: 'Steel', densityKgM3: 7850, priceInr: 78, unit: 'kg', defaultColor: '#5b6168' },
  { id: 'sand_river', name: 'River sand (fine)', category: 'Aggregate', densityKgM3: 1600, priceInr: 1650, unit: 'm3', defaultColor: '#d9c9a3', note: 'Delhi ≈ ₹1600-1700/m³' },
  { id: 'sand_m', name: 'M-sand (manufactured)', category: 'Aggregate', densityKgM3: 1750, priceInr: 1350, unit: 'm3', defaultColor: '#cbbd9a' },
  { id: 'aggregate_20', name: 'Coarse aggregate 20 mm', category: 'Aggregate', densityKgM3: 1550, priceInr: 1250, unit: 'm3', defaultColor: '#b8b2a8' },
  { id: 'bituminous_mix', name: 'Bituminous mix (DBM / BC)', category: 'Bitumen', densityKgM3: 2350, priceInr: 8400, unit: 'tonne', defaultColor: '#3a3a3f', note: 'Indicative hot-mix plant rate — replace with your quotation' },
  { id: 'brick_class_a', name: 'Clay brick (class A)', category: 'Masonry', densityKgM3: 1800, priceInr: 9.5, unit: 'piece', defaultColor: '#b86b4a', note: 'Standard 230×115×75 mm' },
  { id: 'brick_modular', name: 'Modular brick', category: 'Masonry', densityKgM3: 1800, priceInr: 8, unit: 'piece', defaultColor: '#b06544' },
  { id: 'aac_block', name: 'AAC block 600×200×200', category: 'Masonry', densityKgM3: 650, priceInr: 3200, unit: 'm3', defaultColor: '#d4d0c6' },
  { id: 'flyash_brick', name: 'Fly-ash brick', category: 'Masonry', densityKgM3: 1700, priceInr: 6.5, unit: 'piece', defaultColor: '#9b8f84' },
  { id: 'timber_pine', name: 'Timber (pine / deodar)', category: 'Timber', densityKgM3: 520, priceInr: 1850, unit: 'm3', defaultColor: '#b08968' },
  { id: 'plywood_bwp', name: 'Plywood BWP 19 mm', category: 'Timber', densityKgM3: 650, priceInr: 1450, unit: 'sqft', defaultColor: '#c9a27a' },
  { id: 'glass_clear', name: 'Clear float glass 6 mm', category: 'Glazing', densityKgM3: 2500, priceInr: 95, unit: 'sqft', defaultColor: '#bfe3f0' },
  { id: 'aluminium_section', name: 'Aluminium section', category: 'Metal', densityKgM3: 2700, priceInr: 260, unit: 'kg', defaultColor: '#c8ccd1' },
  { id: 'paint_emulsion', name: 'Emulsion paint', category: 'Finish', densityKgM3: 1300, priceInr: 420, unit: 'litre', defaultColor: '#f0ece2' },
  { id: 'tiles_vitrified', name: 'Vitrified floor tile', category: 'Finish', densityKgM3: 2200, priceInr: 55, unit: 'sqft', defaultColor: '#e3e0d8' },
  { id: 'waterproof_bitumen', name: 'Bitumen waterproofing', category: 'Waterproofing', densityKgM3: 1050, priceInr: 180, unit: 'litre', defaultColor: '#2a2a2a' },
  { id: 'roofing_sheet', name: 'GI roofing sheet 0.5 mm', category: 'Roofing', densityKgM3: 7850, priceInr: 95, unit: 'sqft', defaultColor: '#8fa3b8' },
  { id: 'insulation_eps', name: 'EPS insulation board', category: 'Insulation', densityKgM3: 25, priceInr: 180, unit: 'sqft', defaultColor: '#f5f1e6' },
  { id: 'gypsum_board', name: 'Gypsum board 12.5 mm', category: 'Drywall', densityKgM3: 800, priceInr: 38, unit: 'sqft', defaultColor: '#f2efe6' },
  { id: 'waterproof_membrane', name: 'APP waterproofing membrane 3 mm', category: 'Waterproofing', densityKgM3: 1100, priceInr: 42, unit: 'sqft', defaultColor: '#2b2b2b', note: 'Terrace / wet-area membrane' },
  { id: 'pvc_pipe', name: 'PVC drainage pipe 110 mm', category: 'MEP', densityKgM3: 1400, priceInr: 210, unit: 'kg', defaultColor: '#d7d9dc' },
  { id: 'gi_duct', name: 'GI ducting (24 gauge)', category: 'MEP', densityKgM3: 7850, priceInr: 118, unit: 'kg', defaultColor: '#aeb7c2' },
  { id: 'copper_pipe', name: 'Copper pipe 22 mm', category: 'MEP', densityKgM3: 8940, priceInr: 940, unit: 'kg', defaultColor: '#b8734a' },
  { id: 'conduit_pvc', name: 'PVC conduit 25 mm', category: 'MEP', densityKgM3: 1400, priceInr: 95, unit: 'kg', defaultColor: '#e2e4e7' },
  { id: 'cable_tray', name: 'GI cable tray 300 mm', category: 'MEP', densityKgM3: 7850, priceInr: 165, unit: 'kg', defaultColor: '#98a2ad' },
];

/** Typical embodied-carbon factors (kgCO2e per material unit) for early-stage screening only. */
export function carbonKgPerUnit(mat: MaterialSpec): number {
  if (mat.carbonKgPerUnit !== undefined) return mat.carbonKgPerUnit;
  switch (mat.category) {
    case 'Concrete': return mat.unit === 'm3' ? 300 : 0.12;
    case 'Binder': return 0.93; // per kg of cement
    case 'Steel': return 2.0;
    case 'Metal': return 8.2;
    case 'Aggregate': return mat.unit === 'm3' ? 5 : 0.01;
    case 'Bitumen': return 45;
    case 'Masonry': return mat.unit === 'piece' ? 0.28 : mat.unit === 'm3' ? 180 : 0.25;
    case 'Timber': return mat.unit === 'm3' ? 120 : 0.6;
    case 'Glazing': return 12.5;
    case 'Finish': return mat.unit === 'litre' ? 2.9 : 1.9;
    case 'Waterproofing': return mat.unit === 'litre' ? 2.2 : 2.6;
    case 'Roofing': return 9.5;
    case 'Insulation': return 0.9;
    case 'Drywall': return 1.1;
    case 'MEP': return mat.unit === 'kg' ? 2.4 : 1.2;
    default: return 1;
  }
}

/** Catalogue lookup that keeps "not found" distinguishable from a real material. */
export function findMaterial(id: string | undefined): MaterialSpec | null {
  if (!id) return null;
  return MATERIALS.find((m) => m.id === id) ?? null;
}

/**
 * Placeholder for an object with no (or an unknown) material.
 *
 * The previous implementation silently returned M25 concrete, so an object with
 * a missing material was priced and weighed as concrete. This placeholder has
 * zero density and zero price; the BOM reports the bill as unavailable instead.
 */
export const UNSPECIFIED_MATERIAL: MaterialSpec = {
  id: 'unspecified',
  name: 'Unspecified material',
  category: 'Unspecified',
  densityKgM3: 0,
  priceInr: 0,
  unit: 'm3',
  defaultColor: '#8c8f94',
  note: 'Assign a real material before relying on cost or mass.',
};

export function materialById(id: string | undefined): MaterialSpec {
  return findMaterial(id) ?? UNSPECIFIED_MATERIAL;
}

export function materialCategories(): string[] {
  return [...new Set(MATERIALS.map((m) => m.category))];
}

import { measureSurface, measureVolume, transformedMesh } from '../core/measure';
import { evaluateMesh, type SceneObject } from './scene-model';

export type MeasurementStatus = 'calculated' | 'partial' | 'unavailable';

export interface BomLine {
  objectId: string;
  objectName: string;
  materialId: string;
  materialName: string;
  category: string;
  /** Actual enclosed volume of the evaluated, transformed solid, m³. */
  volumeM3: number;
  /** Actual total surface area of the evaluated, transformed solid, m². */
  surfaceAreaM2: number;
  massKg: number;
  quantity: number; // in material unit
  unit: MaterialUnit;
  /** Which measurement the quantity came from, so the UI can explain it. */
  basis: 'volume' | 'mass' | 'area' | 'count';
  /** Why a value is missing or was clamped, in the user's words. */
  notes: string[];
  measurement: MeasurementStatus;
  costInr: number;
  carbonKg: number;
  color: string;
  /** True when the object has no material in the catalogue. */
  isMissingMaterial: boolean;
}

export interface BomResult {
  lines: BomLine[];
  totalCostInr: number;
  totalMassKg: number;
  totalVolumeM3: number;
  totalSurfaceAreaM2: number;
  totalCarbonKg: number;
  /** Objects whose geometry could not be measured reliably. */
  unmeasuredObjects: number;
  /** Objects excluded from the bill because they are helpers (cutters, guides). */
  helperObjects: number;
  /** Objects billed with no material assigned. */
  missingMaterialObjects: number;
}

/**
 * Bill of materials from actual measured geometry.
 *
 * The previous implementation multiplied the mesh volume by x·y·z and derived
 * surface-area materials from 6·V^(2/3). Both are wrong for anything that is
 * not a cube: a 200 mm wall scaled along its length gets the right volume and a
 * badly wrong painted area. Here the modifier stack is evaluated, the object
 * transform is applied to the vertices, and the solid is measured exactly.
 *
 * `scene` is needed only for boolean modifiers, which reference another object.
 */
export function estimateBom(
  objects: SceneObject[],
  priceOverride?: Record<string, number>,
  scene: SceneObject[] = objects,
): BomResult {
  const lines: BomLine[] = [];
  let totalCostInr = 0;
  let totalMassKg = 0;
  let totalVolumeM3 = 0;
  let totalSurfaceAreaM2 = 0;
  let totalCarbonKg = 0;
  let unmeasuredObjects = 0;
  let helperObjects = 0;
  let missingMaterialObjects = 0;

  for (const obj of objects) {
    if (!obj.visible) continue;
    if (obj.role === 'helper') {
      // A boolean cutter exists to shape another object. Counting its volume
      // would bill the same concrete twice (or bill a void as material).
      helperObjects += 1;
      continue;
    }
    const found = findMaterial(obj.materialId);
    const mat = found ?? UNSPECIFIED_MATERIAL;
    const priceInr = priceOverride?.[mat.id] ?? mat.priceInr;

    const evaluated = evaluateMesh(obj, scene);
    const world = transformedMesh(evaluated, { scale: obj.scale, position: obj.position });
    const volume = measureVolume(world);
    const surface = measureSurface(world);
    const notes = [...volume.issues, ...surface.issues].map((issue) => issue.detail);

    const volumeM3 = volume.volumeM3;
    const surfaceAreaM2 = surface.areaM2;
    const massKg = volumeM3 * mat.densityKgM3;

    let quantity = 0;
    let basis: BomLine['basis'] = 'volume';
    switch (mat.unit) {
      case 'm3':
        quantity = volumeM3;
        basis = 'volume';
        break;
      case 'kg':
        quantity = massKg;
        basis = 'mass';
        break;
      case 'tonne':
        quantity = massKg / 1000;
        basis = 'mass';
        break;
      case 'bag':
        quantity = Math.ceil(massKg / (mat.packSize ?? 50));
        basis = 'mass';
        break;
      case 'piece': {
        // Count from the solid volume against one manufactured unit.
        const brickVol = 0.23 * 0.115 * 0.075;
        quantity = Math.ceil(volumeM3 / brickVol);
        basis = 'count';
        notes.push('Piece count divides the measured volume by one 230 × 115 × 75 mm unit; mortar and bond are not deducted.');
        break;
      }
      case 'm2':
        quantity = surfaceAreaM2;
        basis = 'area';
        break;
      case 'sqft':
        quantity = surfaceAreaM2 * 10.7639104;
        basis = 'area';
        break;
      case 'litre':
        quantity = volumeM3 * 1000;
        basis = 'volume';
        break;
      default:
        quantity = volumeM3;
        basis = 'volume';
    }

    // Status follows the measurement the material is actually billed against.
    // A flat surface can never support a cubic-metre concrete quantity, and
    // reporting 0 m³ as if it were measured would be a lie.
    const needed = basis === 'area' ? surface.status : volume.status;
    let measurement: MeasurementStatus =
      needed !== 'calculated'
        ? 'unavailable'
        : volume.status === 'calculated' && surface.status === 'calculated'
          ? 'calculated'
          : 'partial';

    if (!found) {
      missingMaterialObjects += 1;
      measurement = 'unavailable';
      notes.push(
        'No catalogue material is assigned, so cost, mass and embodied carbon are not reported. Assign a material in the Material panel.',
      );
    }

    if (measurement === 'unavailable') {
      unmeasuredObjects += 1;
      quantity = 0;
      notes.push(
        basis === 'area'
          ? 'No area is reported because the surface could not be measured.'
          : 'No quantity is reported because the solid could not be measured. Repair the mesh instead of accepting a substitute number.',
      );
    }

    const billable = measurement !== 'unavailable';
    const costInr = billable ? quantity * priceInr : 0;
    const carbonKg = billable ? quantity * carbonKgPerUnit(mat) : 0;
    lines.push({
      objectId: obj.id,
      objectName: obj.name,
      materialId: mat.id,
      materialName: mat.name,
      category: mat.category,
      volumeM3,
      surfaceAreaM2,
      massKg,
      quantity,
      unit: mat.unit,
      basis,
      notes,
      measurement,
      costInr,
      carbonKg,
      color: obj.color,
      isMissingMaterial: !found,
    });
    totalCostInr += costInr;
    totalMassKg += massKg;
    totalVolumeM3 += volumeM3;
    totalSurfaceAreaM2 += surfaceAreaM2;
    totalCarbonKg += carbonKg;
  }
  return {
    lines,
    totalCostInr,
    totalMassKg,
    totalVolumeM3,
    totalSurfaceAreaM2,
    totalCarbonKg,
    unmeasuredObjects,
    helperObjects,
    missingMaterialObjects,
  };
}

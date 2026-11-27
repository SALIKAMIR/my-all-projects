/**
 * Construction-specific quantity rules.
 *
 * Geometry gives volume and area. A builder needs bricks, bags, litres of
 * paint, tonnes of bitumen and cubic metres of cut. Each calculator below:
 *
 *  - takes explicit, inspectable inputs (nothing is guessed silently),
 *  - returns every intermediate step so the number can be checked by hand,
 *  - reports `unavailable` with a reason when an input is missing or invalid,
 *  - states the assumptions and limitations along with the result.
 *
 * Units are SI (m, m², m³, kg, litre, tonne) and money is not computed here.
 */

export type CalcStatus = 'calculated' | 'unavailable';

export interface CalcStep {
  label: string;
  formula: string;
  value: number;
  unit: string;
}

export interface CalcResult {
  status: CalcStatus;
  /** Primary result, in the unit named by `primaryUnit`. */
  value: number;
  primaryUnit: string;
  steps: CalcStep[];
  assumptions: string[];
  limitations: string[];
  /** Non-fatal data problems worth surfacing to the user. */
  warnings: string[];
}

export interface DetailValue {
  label: string;
  value: number;
  unit: string;
}

export interface DetailedCalcResult extends CalcResult {
  details: DetailValue[];
}

function unavailable(
  reason: string,
  primaryUnit: string,
  extras: Partial<Pick<CalcResult, 'assumptions' | 'limitations' | 'warnings'>> = {},
): DetailedCalcResult {
  return {
    status: 'unavailable',
    value: 0,
    primaryUnit,
    steps: [],
    details: [],
    assumptions: extras.assumptions ?? [],
    limitations: extras.limitations ?? [],
    warnings: [reason, ...(extras.warnings ?? [])],
  };
}

const positive = (...values: number[]): boolean => values.every((value) => Number.isFinite(value) && value > 0);
const nonNegative = (...values: number[]): boolean => values.every((value) => Number.isFinite(value) && value >= 0);

// ---------------------------------------------------------------------------
// Concrete, reinforcement and formwork
// ---------------------------------------------------------------------------

export interface RccInput {
  /** Net concrete volume from measured geometry, m³. */
  concreteVolumeM3: number;
  concreteGrade?: string;
  /** Steel as kg per m³ of concrete (a design ratio the user supplies). */
  steelKgPerM3?: number;
  /** Concrete contact area of the formwork, m² — measured, not assumed. */
  formworkAreaM2?: number;
  wastagePercent?: number;
}

export interface RccResult extends DetailedCalcResult {
  concreteNetM3: number;
  concreteWithWastageM3: number;
  steelKg: number;
  formworkAreaM2: number;
}

export function rccQuantity(input: RccInput): RccResult {
  const wastage = input.wastagePercent ?? 3;
  const limitations = [
    'Concrete volume is the geometric volume of the modelled solid. Reinforcement is derived from the kg/m³ ratio you supply, not from a bar-bending schedule.',
    'Formwork area counts square metres of concrete contact surface; it excludes props, bracing and re-use allowances.',
    'No mix design, slump, pumpability or pour-sequence check is performed.',
  ];

  if (!positive(input.concreteVolumeM3)) {
    return {
      ...unavailable('A positive concrete volume is required.', 'm³', { limitations }),
      concreteNetM3: 0,
      concreteWithWastageM3: 0,
      steelKg: 0,
      formworkAreaM2: 0,
    };
  }
  if (!nonNegative(wastage)) {
    return {
      ...unavailable('Wastage must be zero or greater.', 'm³', { limitations }),
      concreteNetM3: 0,
      concreteWithWastageM3: 0,
      steelKg: 0,
      formworkAreaM2: 0,
    };
  }

  const concreteNetM3 = input.concreteVolumeM3;
  const concreteWithWastageM3 = concreteNetM3 * (1 + wastage / 100);
  const steelKg = input.steelKgPerM3 !== undefined ? concreteNetM3 * input.steelKgPerM3 : 0;
  const formworkAreaM2 = input.formworkAreaM2 ?? 0;

  const steps: CalcStep[] = [
    { label: 'Net concrete', formula: 'volume from measured geometry', value: concreteNetM3, unit: 'm³' },
    {
      label: 'Concrete with wastage',
      formula: `V × (1 + ${wastage}%)`,
      value: concreteWithWastageM3,
      unit: 'm³',
    },
  ];
  if (input.steelKgPerM3 !== undefined) {
    steps.push({
      label: 'Reinforcement',
      formula: `V × ${input.steelKgPerM3} kg/m³`,
      value: steelKg,
      unit: 'kg',
    });
  }
  if (formworkAreaM2 > 0) {
    steps.push({ label: 'Formwork contact area', formula: 'measured contact faces', value: formworkAreaM2, unit: 'm²' });
  }

  const warnings: string[] = [];
  if (input.steelKgPerM3 === undefined) {
    warnings.push('No reinforcement ratio supplied, so steel quantity is omitted rather than estimated.');
  }
  if (formworkAreaM2 === 0) {
    warnings.push('No formwork contact area supplied, so shuttering quantity is omitted.');
  }

  return {
    status: 'calculated',
    value: concreteNetM3,
    primaryUnit: 'm³',
    steps,
    details: [
      { label: 'Concrete (net)', value: concreteNetM3, unit: 'm³' },
      { label: 'Concrete (incl. wastage)', value: concreteWithWastageM3, unit: 'm³' },
      { label: 'Reinforcement steel', value: steelKg, unit: 'kg' },
      { label: 'Formwork contact area', value: formworkAreaM2, unit: 'm²' },
    ],
    assumptions: [
      `Concrete grade recorded as ${input.concreteGrade ?? 'not specified'}.`,
      `Wastage allowance ${wastage}%.`,
      input.steelKgPerM3 !== undefined
        ? `Reinforcement ratio ${input.steelKgPerM3} kg/m³ applied to the net volume.`
        : 'Reinforcement ratio was not supplied.',
    ],
    limitations,
    warnings,
    concreteNetM3,
    concreteWithWastageM3,
    steelKg,
    formworkAreaM2,
  };
}

// ---------------------------------------------------------------------------
// Masonry
// ---------------------------------------------------------------------------

export interface BrickSpec {
  /** Brick dimensions in millimetres, as manufactured. */
  lengthMm: number;
  widthMm: number;
  heightMm: number;
}

export interface MasonryInput {
  /** Net wall area (openings already deducted), m². */
  wallAreaM2: number;
  /** Wall thickness, m. */
  thicknessM: number;
  brick: BrickSpec;
  /** Mortar joint thickness, m. */
  jointM?: number;
  wastagePercent?: number;
  /** Dry mortar volume per cubic metre of finished masonry, m³. */
  dryMortarPerM3?: number;
}

export interface MasonryResult extends DetailedCalcResult {
  mortarVolumeM3: number;
  mortarDryVolumeM3: number;
  brickCount: number;
  bricksPerM3: number;
}

export function masonryQuantity(input: MasonryInput): MasonryResult {
  const joint = input.jointM ?? 0.01;
  const wastage = input.wastagePercent ?? 5;
  const dryMortarPerM3 = input.dryMortarPerM3 ?? 1.3;
  const limitations = [
    'Mortar is reported as wet and dry volume only. Cement and sand split depends on the mix proportion you adopt for the project.',
    'No allowance for bonding pattern, pilasters, sills or reinforcement in the masonry.',
  ];
  const base = { mortarVolumeM3: 0, mortarDryVolumeM3: 0, brickCount: 0, bricksPerM3: 0 };

  if (!positive(input.wallAreaM2, input.thicknessM)) {
    return { ...unavailable('Wall area and thickness must both be positive.', 'nr', { limitations }), ...base };
  }
  if (!positive(input.brick.lengthMm, input.brick.widthMm, input.brick.heightMm)) {
    return { ...unavailable('Brick length, width and height must all be positive.', 'nr', { limitations }), ...base };
  }
  if (!nonNegative(joint, wastage)) {
    return { ...unavailable('Joint thickness and wastage must be zero or greater.', 'nr', { limitations }), ...base };
  }

  const wallVolumeM3 = input.wallAreaM2 * input.thicknessM;
  const brickL = input.brick.lengthMm / 1000;
  const brickW = input.brick.widthMm / 1000;
  const brickH = input.brick.heightMm / 1000;
  const brickVolumeM3 = brickL * brickW * brickH;
  // Nominal volume = one brick plus half a joint on every face it shares.
  const nominalVolumeM3 = (brickL + joint) * (brickW + joint) * (brickH + joint);
  const bricksPerM3 = 1 / nominalVolumeM3;
  const brickCountExact = wallVolumeM3 * bricksPerM3;
  const brickCount = Math.ceil(brickCountExact * (1 + wastage / 100));
  const mortarVolumeM3 = Math.max(0, wallVolumeM3 - brickCountExact * brickVolumeM3);
  const mortarDryVolumeM3 = mortarVolumeM3 * dryMortarPerM3;

  const steps: CalcStep[] = [
    { label: 'Wall volume', formula: `area ${input.wallAreaM2} m² × thickness ${input.thicknessM} m`, value: wallVolumeM3, unit: 'm³' },
    {
      label: 'Nominal brick module',
      formula: '(L + joint) × (W + joint) × (H + joint)',
      value: nominalVolumeM3,
      unit: 'm³',
    },
    { label: 'Bricks per m³', formula: '1 / nominal module', value: bricksPerM3, unit: 'nr/m³' },
    { label: 'Mortar (wet)', formula: 'wall volume − brick volume', value: mortarVolumeM3, unit: 'm³' },
    { label: 'Mortar (dry)', formula: `wet × ${dryMortarPerM3}`, value: mortarDryVolumeM3, unit: 'm³' },
  ];

  return {
    status: 'calculated',
    value: brickCount,
    primaryUnit: 'nr',
    steps,
    details: [
      { label: 'Wall volume', value: wallVolumeM3, unit: 'm³' },
      { label: 'Bricks (incl. wastage)', value: brickCount, unit: 'nr' },
      { label: 'Bricks per m³', value: bricksPerM3, unit: 'nr/m³' },
      { label: 'Mortar (wet)', value: mortarVolumeM3, unit: 'm³' },
      { label: 'Mortar (dry)', value: mortarDryVolumeM3, unit: 'm³' },
    ],
    assumptions: [
      `Brick ${input.brick.lengthMm} × ${input.brick.widthMm} × ${input.brick.heightMm} mm with ${(joint * 1000).toFixed(0)} mm joints.`,
      `Wastage allowance ${wastage}%.`,
      `Dry mortar factor ${dryMortarPerM3} × wet volume.`,
    ],
    limitations,
    warnings: [],
    mortarVolumeM3,
    mortarDryVolumeM3,
    brickCount,
    bricksPerM3,
  };
}

// ---------------------------------------------------------------------------
// Painting
// ---------------------------------------------------------------------------

export interface PaintInput {
  netAreaM2: number;
  coats: number;
  /** Spreading rate of the chosen product, m² per litre per coat. */
  coverageM2PerLitre: number;
  wastagePercent?: number;
}

export function paintQuantity(input: PaintInput): DetailedCalcResult {
  const wastage = input.wastagePercent ?? 5;
  const limitations = [
    'Coverage is the manufacturer-declared spreading rate; porous or rough substrates need more paint.',
    'Primer, putty and surface preparation are separate items and are not included.',
  ];
  if (!positive(input.netAreaM2, input.coats, input.coverageM2PerLitre)) {
    return unavailable('Area, coat count and coverage must all be positive.', 'litre', { limitations });
  }
  const totalArea = input.netAreaM2 * input.coats;
  const litres = totalArea / input.coverageM2PerLitre;
  const litresWithWastage = litres * (1 + wastage / 100);

  return {
    status: 'calculated',
    value: litresWithWastage,
    primaryUnit: 'litre',
    steps: [
      { label: 'Painted area', formula: `net area × ${input.coats} coats`, value: totalArea, unit: 'm²' },
      { label: 'Paint', formula: `area / ${input.coverageM2PerLitre} m²/litre`, value: litres, unit: 'litre' },
      { label: 'Paint with wastage', formula: `litres × (1 + ${wastage}%)`, value: litresWithWastage, unit: 'litre' },
    ],
    details: [
      { label: 'Painted area', value: totalArea, unit: 'm²' },
      { label: 'Paint (net)', value: litres, unit: 'litre' },
      { label: 'Paint (incl. wastage)', value: litresWithWastage, unit: 'litre' },
    ],
    assumptions: [
      `Net area excludes openings (already deducted upstream).`,
      `${input.coats} coat(s) at ${input.coverageM2PerLitre} m²/litre.`,
    ],
    limitations,
    warnings: [],
  };
}

// ---------------------------------------------------------------------------
// Flooring and tiling
// ---------------------------------------------------------------------------

export interface TileInput {
  areaM2: number;
  tileLengthMm: number;
  tileWidthMm: number;
  jointMm?: number;
  cuttingWastePercent?: number;
  adhesiveKgPerM2?: number;
  groutKgPerM2?: number;
}

export function tileQuantity(input: TileInput): DetailedCalcResult {
  const joint = input.jointMm ?? 3;
  const waste = input.cuttingWastePercent ?? 8;
  const adhesive = input.adhesiveKgPerM2 ?? 4;
  const grout = input.groutKgPerM2 ?? 0.5;
  const limitations = [
    'Cutting waste is a percentage allowance. Layout, skirting and pattern direction are not modelled.',
    'Adhesive and grout rates are typical values; use the product datasheet for procurement.',
  ];
  if (!positive(input.areaM2, input.tileLengthMm, input.tileWidthMm)) {
    return unavailable('Floor area and tile dimensions must all be positive.', 'nr', { limitations });
  }
  if (!nonNegative(joint, waste)) {
    return unavailable('Joint and waste values must be zero or greater.', 'nr', { limitations });
  }
  const moduleArea = ((input.tileLengthMm + joint) / 1000) * ((input.tileWidthMm + joint) / 1000);
  const tilesExact = input.areaM2 / moduleArea;
  const tiles = Math.ceil(tilesExact * (1 + waste / 100));
  const adhesiveKg = input.areaM2 * adhesive;
  const groutKg = input.areaM2 * grout;

  return {
    status: 'calculated',
    value: tiles,
    primaryUnit: 'nr',
    steps: [
      {
        label: 'Tile module',
        formula: '(L + joint) × (W + joint)',
        value: moduleArea,
        unit: 'm²',
      },
      { label: 'Tiles before waste', formula: `area / module`, value: tilesExact, unit: 'nr' },
      { label: 'Tiles after waste', formula: `× (1 + ${waste}%)`, value: tiles, unit: 'nr' },
      { label: 'Adhesive', formula: `${adhesive} kg/m²`, value: adhesiveKg, unit: 'kg' },
      { label: 'Grout', formula: `${grout} kg/m²`, value: groutKg, unit: 'kg' },
    ],
    details: [
      { label: 'Tiles', value: tiles, unit: 'nr' },
      { label: 'Adhesive', value: adhesiveKg, unit: 'kg' },
      { label: 'Grout', value: groutKg, unit: 'kg' },
    ],
    assumptions: [`Tile ${input.tileLengthMm} × ${input.tileWidthMm} mm, ${joint} mm joints.`, `Cutting waste ${waste}%.`],
    limitations,
    warnings: [],
  };
}

// ---------------------------------------------------------------------------
// Road layers
// ---------------------------------------------------------------------------

export interface RoadLayerInput {
  lengthM: number;
  /** Average finished width, m (a widening section can be split into runs). */
  widthM: number;
  /** Compacted layer thickness, m. */
  thicknessM: number;
  /** Density of the compacted material, tonne/m³. */
  densityTPerM3: number;
  /** Loose-to-compacted volume factor (e.g. 1.25 for GSB). */
  looseFactor?: number;
  wastagePercent?: number;
}

export function roadLayerQuantity(input: RoadLayerInput): DetailedCalcResult {
  const looseFactor = input.looseFactor ?? 1;
  const wastage = input.wastagePercent ?? 2;
  const limitations = [
    'A constant width and thickness is assumed over the run. Use one calculation per chainage band where the cross-section changes.',
    'Compaction is expressed as a volume factor, not as a field density/moisture test.',
  ];
  if (!positive(input.lengthM, input.widthM, input.thicknessM, input.densityTPerM3)) {
    return unavailable('Length, width, thickness and density must all be positive.', 'm³', { limitations });
  }
  const compactedM3 = input.lengthM * input.widthM * input.thicknessM;
  const withWastage = compactedM3 * (1 + wastage / 100);
  const looseM3 = withWastage * looseFactor;
  const tonnage = withWastage * input.densityTPerM3;

  return {
    status: 'calculated',
    value: compactedM3,
    primaryUnit: 'm³',
    steps: [
      { label: 'Compacted volume', formula: 'L × W × t', value: compactedM3, unit: 'm³' },
      { label: 'With wastage', formula: `× (1 + ${wastage}%)`, value: withWastage, unit: 'm³' },
      { label: 'Loose volume', formula: `× ${looseFactor}`, value: looseM3, unit: 'm³' },
      { label: 'Tonnage', formula: `× ${input.densityTPerM3} t/m³`, value: tonnage, unit: 't' },
    ],
    details: [
      { label: 'Compacted volume', value: compactedM3, unit: 'm³' },
      { label: 'Loose volume', value: looseM3, unit: 'm³' },
      { label: 'Tonnage', value: tonnage, unit: 't' },
    ],
    assumptions: [
      `Average width ${input.widthM} m over ${input.lengthM} m.`,
      `Compacted thickness ${input.thicknessM} m.`,
      `Density ${input.densityTPerM3} t/m³; loose factor ${looseFactor}.`,
    ],
    limitations,
    warnings: [],
  };
}

// ---------------------------------------------------------------------------
// Earthwork
// ---------------------------------------------------------------------------

export interface EarthworkSection {
  /** Chainage from the start of the work, m. */
  stationM: number;
  /** Cross-sectional cut or fill area at that chainage, m². */
  areaM2: number;
}

export interface EarthworkInput {
  sections: EarthworkSection[];
  /** Bulking factor for excavated material (loose volume / bank volume). */
  swellFactor?: number;
  /** Compaction factor for fill placed in layers. */
  shrinkageFactor?: number;
}

/**
 * Average end area method:
 *
 *   V = Σ (A₁ + A₂) / 2 · (x₂ − x₁)
 *
 * Sections must be supplied in ascending chainage order; unsorted input is
 * sorted rather than silently mis-integrated. Duplicate chainages are rejected
 * because they would make the interval zero and hide a survey error.
 */
export function earthworkVolume(input: EarthworkInput): DetailedCalcResult {
  const swell = input.swellFactor ?? 1.25;
  const shrinkage = input.shrinkageFactor ?? 1.1;
  const limitations = [
    'Average end area assumes a linear change of section between chainages. Closely spaced sections are needed where the ground folds.',
    'Surface-based (grid/DTM) volume is not implemented here; this method needs surveyed cross-section areas.',
  ];
  const sections = [...input.sections].sort((a, b) => a.stationM - b.stationM);
  if (sections.length < 2) {
    return unavailable('At least two cross-sections are required for a volume.', 'm³', { limitations });
  }
  const duplicates = sections.filter((section, index) => index > 0 && section.stationM === sections[index - 1].stationM);
  if (duplicates.length) {
    return unavailable(`Duplicate chainage at ${duplicates[0].stationM} m; the interval would be zero.`, 'm³', {
      limitations,
    });
  }
  if (sections.some((section) => !nonNegative(section.stationM, section.areaM2))) {
    return unavailable('Chainage and area must be zero or greater.', 'm³', { limitations });
  }

  let bankM3 = 0;
  const steps: CalcStep[] = [];
  for (let i = 1; i < sections.length; i += 1) {
    const a = sections[i - 1];
    const b = sections[i];
    const interval = b.stationM - a.stationM;
    const volume = ((a.areaM2 + b.areaM2) / 2) * interval;
    bankM3 += volume;
    steps.push({
      label: `Interval ${a.stationM}–${b.stationM} m`,
      formula: `(${a.areaM2.toFixed(2)} + ${b.areaM2.toFixed(2)}) / 2 × ${interval.toFixed(2)}`,
      value: volume,
      unit: 'm³',
    });
  }
  const looseM3 = bankM3 * swell;
  const fillM3 = bankM3 * shrinkage;

  steps.push({ label: 'Bank volume', formula: 'Σ interval volumes', value: bankM3, unit: 'm³' });
  steps.push({ label: 'Loose (haulage) volume', formula: `× ${swell}`, value: looseM3, unit: 'm³' });
  steps.push({ label: 'Compacted fill volume', formula: `× ${shrinkage}`, value: fillM3, unit: 'm³' });

  return {
    status: 'calculated',
    value: bankM3,
    primaryUnit: 'm³',
    steps,
    details: [
      { label: 'Bank volume', value: bankM3, unit: 'm³' },
      { label: 'Loose volume', value: looseM3, unit: 'm³' },
      { label: 'Compacted fill', value: fillM3, unit: 'm³' },
    ],
    assumptions: [
      `${sections.length} cross-sections between ${sections[0].stationM} m and ${sections[sections.length - 1].stationM} m.`,
      `Swell factor ${swell}; shrinkage factor ${shrinkage}.`,
    ],
    limitations,
    warnings: [],
  };
}

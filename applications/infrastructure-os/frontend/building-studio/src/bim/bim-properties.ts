/**
 * BIM property and drawing-model relationship types.
 *
 * This is an internal data model, not an IFC layer. It exists so elements carry
 * traceable classification, material, quantity and source-drawing metadata, and
 * so the inspector can differentiate calculated properties from user-edited ones.
 */

export type ElementCategory =
  | 'wall'
  | 'door'
  | 'window'
  | 'opening'
  | 'room'
  | 'column'
  | 'beam'
  | 'slab'
  | 'stair'
  | 'text'
  | 'annotation'
  | 'dimension'
  | 'component'
  | 'structural'
  | 'mep'
  | 'site';

export type ElementType =
  | 'partition'
  | 'loadbearing'
  | 'curtain'
  | 'single-door'
  | 'double-door'
  | 'sliding-door'
  | 'fixed-window'
  | 'openable-window'
  | 'slab-edge'
  | 'structural-column'
  | 'structural-beam'
  | 'stair-flight'
  | 'furniture'
  | 'fixture'
  | 'generic';

export interface ElementClass {
  id?: string;
  code: string;
  name: string;
  category: ElementCategory;
  family?: string;
  type?: ElementType;
  description?: string | null;
}

export interface MaterialDefinition {
  id?: string;
  code: string;
  name: string;
  category: MaterialCategory;
  color: string;
  opacity: number;
  roughness: number;
  metalness: number;
  description?: string | null;
}

export type MaterialCategory =
  | 'concrete'
  | 'reinforced-concrete'
  | 'structural-steel'
  | 'glass'
  | 'timber'
  | 'brick'
  | 'masonry'
  | 'stone'
  | 'aluminium'
  | 'generic';

export const DEFAULT_MATERIALS: MaterialDefinition[] = [
  { id: 'mat-concrete', code: 'MAT-CONCRETE', name: 'Concrete', category: 'concrete', color: '#d8dde4', opacity: 1, roughness: 0.9, metalness: 0.02, description: 'Plain reinforced concrete finish.' },
  { id: 'mat-reinforced-concrete', code: 'MAT-RC', name: 'Reinforced concrete', category: 'reinforced-concrete', color: '#c7ccd4', opacity: 1, roughness: 0.85, metalness: 0.05, description: 'Reinforced concrete with mild rebar tone.' },
  { id: 'mat-structural-steel', code: 'MAT-STRUCTSTEEL', name: 'Structural steel', category: 'structural-steel', color: '#9aa3b2', opacity: 1, roughness: 0.4, metalness: 0.7, description: 'Fireproofed structural steel.' },
  { id: 'mat-glass', code: 'MAT-GLASS', name: 'Glass', category: 'glass', color: '#cfe6f5', opacity: 0.4, roughness: 0.05, metalness: 0.1, description: 'Building glazing.' },
  { id: 'mat-timber', code: 'MAT-TIMBER', name: 'Timber', category: 'timber', color: '#b08d57', opacity: 1, roughness: 0.7, metalness: 0.02, description: 'Structural timber.' },
  { id: 'mat-brick', code: 'MAT-BRICK', name: 'Brick', category: 'brick', color: '#b07a57', opacity: 1, roughness: 0.95, metalness: 0, description: 'Mortar-faced brickwork.' },
  { id: 'mat-masonry', code: 'MAT-MASONRY', name: 'Masonry', category: 'masonry', color: '#c2b6a6', opacity: 1, roughness: 0.95, metalness: 0, description: 'Concrete blockwork.' },
  { id: 'mat-stone', code: 'MAT-STONE', name: 'Stone', category: 'stone', color: '#a0988a', opacity: 1, roughness: 0.8, metalness: 0.02, description: 'Natural stone cladding.' },
  { id: 'mat-aluminium', code: 'MAT-ALUMINIUM', name: 'Aluminium', category: 'aluminium', color: '#c2ced9', opacity: 1, roughness: 0.35, metalness: 0.75, description: 'Curtain wall and fenestration.' },
  { id: 'mat-generic', code: 'MAT-GENERIC', name: 'Generic', category: 'generic', color: '#d8dde4', opacity: 1, roughness: 0.7, metalness: 0.1, description: 'Unspecified material.' },
];

export interface ModelElement {
  id: string;
  type: ElementCategory;
  elementType?: ElementType;
  name?: string | null;
  description?: string | null;
  buildingId?: string | null;
  floorId?: string | null;
  drawingId?: string | null;
  layerId?: string | null;
  materialId?: string | null;
  classificationId?: string | null;
  constructionStatus?: 'design' | 'approved' | 'in_production' | 'on_site' | 'installed' | 'as_built';
  manufacturerInfo?: string | null;
  customProperties?: Record<string, unknown>;
  createdAt?: string;
  updatedAt?: string;
}

export interface ElementDimensions {
  lengthMm?: number | null;
  widthMm?: number | null;
  depthMm?: number | null;
  heightMm?: number | null;
  thicknessMm?: number | null;
  sillHeightMm?: number | null;
  positionMm?: number | null;
  spanMm?: number | null;
}

export interface ElementQuantities {
  lengthMm?: number | null;
  areaMm2?: number | null;
  volumeMm3?: number | null;
  perimeterMm?: number | null;
  count?: number | null;
  wallLengthMm?: number | null;
  wallSurfaceAreaMm2?: number | null;
  wallVolumeMm3?: number | null;
  roomAreaMm2?: number | null;
  roomPerimeterMm?: number | null;
  slabAreaMm2?: number | null;
  slabVolumeMm3?: number | null;
  columnVolumeMm3?: number | null;
  beamVolumeMm3?: number | null;
  doorCount?: number | null;
  windowCount?: number | null;
}

export interface ModelPropertySet {
  element: ModelElement;
  dimensions: ElementDimensions;
  quantities: ElementQuantities;
  calculatedAt?: string;
  sourceGeometryId?: string;
  sourceDrawingId?: string | null;
  sourceFloorId?: string | null;
  sourceBuildingId?: string | null;
  status: 'calculated' | 'estimated' | 'unavailable' | 'reviewed';
  note?: string | null;
}

export type SyncStatus = 'synced' | 'out_of_sync' | 'unsynchronized' | 'pending_update';

export interface DrawingModelLink {
  drawingId: string;
  modelElementId: string;
  role: 'source' | 'reference' | 'derived';
  syncedRevision?: string | null;
  lastSyncedAt?: string | null;
  status: SyncStatus;
  notes?: string | null;
}

export interface ElementPropertyEditor {
  name: string;
  category: 'identity' | 'location' | 'dimensions' | 'material' | 'classification' | 'status' | 'custom';
  editable: boolean;
  calculated: boolean;
  value: string;
  unit?: string;
  options?: { value: string; label: string }[];
}

export function isCalculatedQuantity(label: string): boolean {
  return label.startsWith('wall_') || label.startsWith('room_') || label.startsWith('slab_') || label.startsWith('column_') || label.startsWith('beam_') || label.startsWith('door_count') || label.startsWith('window_count') || label.startsWith('length_') || label.startsWith('area_') || label.startsWith('volume_') || label.startsWith('perimeter_') || label.startsWith('count_');
}

export function formatQuantityValue(value: number | null | undefined, unit = 'mm', precision = 3): string {
  if (value == null || !Number.isFinite(value)) return '—';
  if (unit === 'mm' && Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(precision)} m`;
  }
  if (unit === 'm') {
    return `${value.toFixed(precision)} m`;
  }
  return `${value.toFixed(precision)} ${unit}`;
}

export function mmToCubicMetres(mm3: number | null | undefined): number | null {
  if (mm3 == null || !Number.isFinite(mm3)) return null;
  return mm3 / 1e9;
}

export function mmToSquareMetres(mm2: number | null | undefined): number | null {
  if (mm2 == null || !Number.isFinite(mm2)) return null;
  return mm2 / 1e6;
}

export function mmToMetres(mm: number | null | undefined): number | null {
  if (mm == null || !Number.isFinite(mm)) return null;
  return mm / 1000;
}
